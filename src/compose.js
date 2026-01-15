import fs from "node:fs/promises";

import { createCanvas, loadImage, GlobalFonts } from "@napi-rs/canvas";
import nunjucks from "nunjucks";

import { FALLBACK_FONTS } from "./constants.js";
import { computeTimestampBox, formatTimestampText, gridDesiredSize } from "./core.js";

async function tryRegisterFont(fontPath, family) {
  try {
    if (!fontPath) return false;
    await fs.access(fontPath);
    GlobalFonts.registerFromPath(fontPath, family);
    return true;
  } catch {
    // ignore and try fallbacks
  }
  return false;
}

export async function loadFonts({ metadataFontPath, timestampFontPath, fallbackFonts = FALLBACK_FONTS }) {
  // Load system fonts first to increase chance of usable defaults.
  try {
    GlobalFonts.loadSystemFonts();
  } catch {
    // ignore
  }

  const metadataFamily = "VCSI-Metadata";
  const timestampFamily = "VCSI-Timestamp";

  const tryFallbackFonts = async (family) => {
    for (const p of fallbackFonts) {
      // eslint-disable-next-line no-await-in-loop
      if (await tryRegisterFont(p, family)) return true;
    }
    return false;
  };

  const metaOk =
    (await tryRegisterFont(metadataFontPath, metadataFamily)) ||
    (await tryFallbackFonts(metadataFamily));
  const tsOk =
    (await tryRegisterFont(timestampFontPath, timestampFamily)) ||
    (await tryFallbackFonts(timestampFamily));

  return {
    metadataFamily: metaOk ? `"${metadataFamily}"` : "sans-serif",
    timestampFamily: tsOk ? `"${timestampFamily}"` : "sans-serif",
  };
}

export async function prepareMetadataTextLines({
  mediaInfo,
  width,
  headerMargin,
  headerFont,
  templatePath,
  measureText,
}) {
  let template = "";
  if (!templatePath) {
    template = `{{filename}}
File size: {{size}}
Duration: {{duration}}
Dimensions: {{sample_width}}x{{sample_height}}`;
  } else {
    template = await fs.readFile(templatePath, "utf8");
  }

  const rendered = nunjucks.renderString(template, mediaInfo.templateAttributes());
  const templateLines = rendered
    .split("\n")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);

  const maxWidth = width - 2 * headerMargin;

  const wrapLine = (line) => {
    const out = [];
    const words = line.split(/\s+/).filter(Boolean);
    let cur = "";
    for (const w of words) {
      const candidate = cur ? `${cur} ${w}` : w;
      if (measureText(candidate) <= maxWidth) {
        cur = candidate;
      } else {
        if (cur) out.push(cur);
        // If a single word is too long, hard-break it by chars.
        if (measureText(w) > maxWidth) {
          let chunk = "";
          for (const ch of w) {
            const cand2 = `${chunk}${ch}`;
            if (measureText(cand2) <= maxWidth) chunk = cand2;
            else {
              if (chunk) out.push(chunk);
              chunk = ch;
            }
          }
          if (chunk) out.push(chunk);
          cur = "";
        } else {
          cur = w;
        }
      }
    }
    if (cur) out.push(cur);
    return out;
  };

  const lines = [];
  for (const line of templateLines) lines.push(...wrapLine(line));
  return lines;
}

export async function composeContactSheet({
  mediaInfo,
  frames, // selected frames sorted by timestamp
  args,
}) {
  const desiredSize = gridDesiredSize({
    grid: args.grid,
    mediaInfo,
    width: args.vcsWidth,
    horizontalMargin: args.gridHorizontalSpacing,
  });

  const gridWidth =
    args.grid.x * (desiredSize.width + args.gridHorizontalSpacing) - args.gridHorizontalSpacing;
  const gridHeight =
    args.grid.y * (desiredSize.height + args.gridVerticalSpacing) - args.gridVerticalSpacing;

  const { metadataFamily, timestampFamily } = await loadFonts({
    metadataFontPath: args.metadataFont,
    timestampFontPath: args.timestampFont,
    fallbackFonts: args.fallbackFonts,
  });

  // Temp canvas for measuring text.
  const measureCanvas = createCanvas(10, 10);
  const measureCtx = measureCanvas.getContext("2d");
  measureCtx.font = `${args.metadataFontSize}px ${metadataFamily}`;
  const measureText = (s) => measureCtx.measureText(String(s)).width;

  const headerLines = await prepareMetadataTextLines({
    mediaInfo,
    width: gridWidth,
    headerMargin: args.metadataHorizontalMargin,
    headerFont: measureCtx.font,
    templatePath: args.metadataTemplatePath,
    measureText,
  });

  const lineSpacingCoefficient = 1.2;
  const headerLineHeight = Math.trunc(args.metadataFontSize * lineSpacingCoefficient);
  let headerHeight = 2 * args.metadataMargin + headerLines.length * headerLineHeight;
  if (args.metadataPosition === "hidden") headerHeight = 0;

  const finalWidth = gridWidth;
  const finalHeight = gridHeight + headerHeight;

  const canvas = createCanvas(finalWidth, finalHeight);
  const ctx = canvas.getContext("2d");

  // Background
  ctx.fillStyle = `#${args.backgroundColor.toString().slice(0, 6)}`;
  ctx.fillRect(0, 0, finalWidth, finalHeight);

  let yOffset = 0;

  // Draw header (top)
  if (args.metadataPosition === "top") {
    ctx.font = `${args.metadataFontSize}px ${metadataFamily}`;
    ctx.fillStyle = `#${args.metadataFontColor.toString().slice(0, 6)}`;
    let y = args.metadataVerticalMargin + args.metadataMargin;
    for (const line of headerLines) {
      ctx.fillText(line, args.metadataHorizontalMargin, y);
      y += headerLineHeight;
    }
    yOffset = headerHeight;
  }

  // Draw grid
  ctx.globalAlpha = Math.min(1, Math.max(0, args.captureAlpha / 255));
  let w = 0;
  let h = yOffset;

  const sortedFrames = [...frames].sort((a, b) => a.timestamp - b.timestamp);

  // Preload all images sequentially to avoid excessive memory spikes.
  const loadedImages = [];
  for (const f of sortedFrames) {
    // If a capture failed, it might be missing; skip.
    try {
      loadedImages.push({ frame: f, image: await loadImage(f.filename) });
    } catch {
      loadedImages.push({ frame: f, image: null });
    }
  }

  ctx.globalAlpha = 1;

  let idx = 0;
  for (const { frame, image } of loadedImages) {
    if (image) {
      ctx.globalAlpha = Math.min(1, Math.max(0, args.captureAlpha / 255));
      ctx.drawImage(image, w, h, desiredSize.width, desiredSize.height);
      ctx.globalAlpha = 1;
    }

    // Timestamp
    if (args.showTimestamp) {
      const text = formatTimestampText({
        timestampFormat: args.timestampFormat,
        frameSeconds: frame.timestamp,
        durationSeconds: mediaInfo.duration_seconds,
        thumbnailNumber: idx + 1,
      });

      ctx.font = `${args.timestampFontSize}px ${timestampFamily}`;
      const metrics = ctx.measureText(text);
      const textWidth = metrics.width;
      // Canvas doesn't provide consistent font height; approximate.
      const textHeight = args.timestampFontSize;

      const rect = computeTimestampBox({
        timestampPosition: args.timestampPosition,
        timestampHorizontalMargin: args.timestampHorizontalMargin,
        timestampVerticalMargin: args.timestampVerticalMargin,
        w,
        h,
        textWidth,
        textHeight,
        desiredWidth: desiredSize.width,
        desiredHeight: desiredSize.height,
        rectangleHPadding: args.timestampHorizontalPadding,
        rectangleVPadding: args.timestampVerticalPadding,
      });

      const rx = rect.upperLeft.x;
      const ry = rect.upperLeft.y;
      const rw = rect.bottomRight.x - rect.upperLeft.x;
      const rh = rect.bottomRight.y - rect.upperLeft.y;

      if (!args.timestampBorderMode) {
        ctx.fillStyle = `#${args.timestampBackgroundColor.toString().slice(0, 8)}`;
        // 8-digit hex includes alpha; canvas doesn't accept #RRGGBBAA reliably.
        // Convert to rgba.
        const c = args.timestampBackgroundColor;
        ctx.fillStyle = `rgba(${c.r},${c.g},${c.b},${c.a / 255})`;
        ctx.fillRect(rx, ry, rw, rh);
      } else {
        const bc = args.timestampBorderColor;
        ctx.fillStyle = `rgba(${bc.r},${bc.g},${bc.b},${bc.a / 255})`;
        const offsets = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ];
        for (let k = 1; k <= args.timestampBorderSize; k += 1) {
          for (const [ox, oy] of offsets) {
            ctx.fillText(
              text,
              rx + args.timestampHorizontalPadding + ox * k,
              ry + args.timestampVerticalPadding + textHeight + oy * k,
            );
          }
        }
      }

      const fc = args.timestampFontColor;
      ctx.fillStyle = `rgba(${fc.r},${fc.g},${fc.b},${fc.a / 255})`;
      ctx.fillText(
        text,
        rx + args.timestampHorizontalPadding,
        ry + args.timestampVerticalPadding + textHeight,
      );
    }

    // Advance grid position
    w += desiredSize.width + args.gridHorizontalSpacing;
    if ((idx + 1) % args.grid.x === 0) {
      h += desiredSize.height + args.gridVerticalSpacing;
      w = 0;
    }
    idx += 1;
  }

  // Draw header (bottom)
  if (args.metadataPosition === "bottom") {
    ctx.font = `${args.metadataFontSize}px ${metadataFamily}`;
    ctx.fillStyle = `#${args.metadataFontColor.toString().slice(0, 6)}`;
    const startY = gridHeight + args.metadataVerticalMargin;
    let y = startY + args.metadataMargin;
    for (const line of headerLines) {
      ctx.fillText(line, args.metadataHorizontalMargin, y);
      y += headerLineHeight;
    }
  }

  return { canvas, width: finalWidth, height: finalHeight };
}

export function encodeCanvas({ canvas, format, quality }) {
  const fmt = String(format).toLowerCase();
  if (fmt === "jpg" || fmt === "jpeg") {
    return canvas.toBuffer("image/jpeg", { quality: Math.max(0, Math.min(1, quality / 100)) });
  }
  if (fmt === "png") {
    return canvas.toBuffer("image/png");
  }
  if (fmt === "webp") {
    return canvas.toBuffer("image/webp", { quality: Math.max(0, Math.min(100, quality)) });
  }
  return null;
}

