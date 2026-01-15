import fs from "node:fs/promises";
import path from "node:path";

import pLimit from "p-limit";

import { MediaInfo } from "./mediaInfo.js";
import { Frame, MediaCapture, makeTempDir } from "./capture.js";
import {
  chunks,
  best,
  selectColorVariety,
  timestampGenerator,
  normalizeManualTimestamps,
  totalDelaySeconds,
} from "./core.js";
import { prettyDuration } from "./parsers.js";
import { composeContactSheet, encodeCanvas } from "./compose.js";
import { ensureDir, errorExit } from "./util.js";

export async function selectSharpestImages({ mediaInfo, mediaCapture, args, tempDir }) {
  const desiredSize = {
    ...args.desiredSize,
  };

  let timestamps;
  if (!args.manualTimestamps) timestamps = [...timestampGenerator(mediaInfo, args)];
  else timestamps = normalizeManualTimestamps(args.manualTimestamps);

  const doCapture = async (ts, i) => {
    const ext = args.fast ? "jpg" : "bmp";
    const filename = path.join(tempDir, `cap-${String(i).padStart(4, "0")}.${ext}`);
    await mediaCapture.makeCapture({
      timePretty: ts.pretty,
      width: desiredSize.width,
      height: desiredSize.height,
      outPath: filename,
    });

    let blurriness = 1;
    let avgColor = 0;
    if (!args.fast) {
      blurriness = await mediaCapture.computeBlurriness(filename);
      avgColor = await mediaCapture.computeAvgIntensity(filename);
    }

    return new Frame({
      filename,
      blurriness,
      timestamp: ts.seconds,
      avgColor,
    });
  };

  const frames = [];
  if (args.fast) {
    const limit = pLimit(Math.max(2, args.concurrency ?? 4));
    const tasks = timestamps.map((t, i) =>
      limit(async () => {
        if (!args.quiet) {
          process.stdout.write(`Starting task... ${i + 1}/${timestamps.length}\r`);
        }
        return doCapture(t, i);
      }),
    );
    const results = await Promise.all(tasks);
    if (!args.quiet) process.stdout.write("\n");
    frames.push(...results);
  } else {
    for (let i = 0; i < timestamps.length; i += 1) {
      if (!args.quiet) process.stdout.write(`Sampling... ${i + 1}/${timestamps.length}\r`);
      // eslint-disable-next-line no-await-in-loop
      frames.push(await doCapture(timestamps[i], i));
    }
    if (!args.quiet) process.stdout.write("\n");
  }

  const timeSorted = [...frames].sort((a, b) => a.timestamp - b.timestamp);

  let selectedItems;
  if (args.numGroups > 1) {
    const groupSize = Math.max(1, Math.floor(timeSorted.length / args.numGroups));
    const groups = chunks(timeSorted, groupSize);
    selectedItems = groups.map((g) => best(g));
  } else {
    selectedItems = timeSorted;
  }

  selectedItems = selectColorVariety(selectedItems, args.numSelected);
  return { selectedFrames: selectedItems, allFrames: timeSorted };
}

export async function processFileNode({ inputPath, outputPath, opts }) {
  const args = { ...opts };

  // Normalize margins (Python behavior)
  if (args.metadataMargin !== 10) {
    args.metadataHorizontalMargin = args.metadataMargin;
    args.metadataVerticalMargin = args.metadataMargin;
  }

  const mediaInfo = await MediaInfo.probe(inputPath);

  // Grid and sample sizing logic (mirrors Python’s process_file)
  args.numGroups = 5;

  if (args.interval == null && args.manualTimestamps == null && (args.grid.x === 0 || args.grid.y === 0)) {
    errorExit("Row or column of size zero is only supported with --interval or --manual.");
  }

  if (args.interval != null) {
    const totalDelay = totalDelaySeconds(mediaInfo, args);
    const selectedDuration = mediaInfo.duration_seconds - totalDelay;
    args.numSamples = Math.floor(selectedDuration / args.interval.totalSeconds());
    args.numSelected = args.numSamples;
    args.numGroups = args.numSamples;
  }

  if (args.manualTimestamps != null) {
    const m = args.manualTimestamps.length;
    args.numSelected = m;
    args.numSamples = m;
    args.numGroups = m;
  }

  if (args.interval != null || args.manualTimestamps != null) {
    const squareSide = Math.ceil(Math.sqrt(args.numSamples));
    const defaultGrid = args.gridIsDefault === true;

    if (defaultGrid) args.grid = { x: squareSide, y: squareSide };
    else if (args.grid.x === 0 && args.grid.y === 0) args.grid = { x: squareSide, y: squareSide };
    else if (args.grid.x === 0) args.grid = { x: Math.ceil(args.numSamples / args.grid.y), y: args.grid.y };
    else if (args.grid.y === 0) args.grid = { x: args.grid.x, y: Math.ceil(args.numSamples / args.grid.x) };
  }

  args.numSelected = args.grid.x * args.grid.y;
  if (args.numSamples == null) args.numSamples = args.numSelected;
  if (args.numGroups == null) args.numGroups = args.numSelected;

  if (args.interval == null && args.manualTimestamps == null) {
    if (args.numSelected > args.numGroups) args.numGroups = args.numSelected;
    if (args.numSelected > args.numSamples) args.numSamples = args.numSelected;
    if (args.numSamples < args.numSelected || args.numSamples < args.numGroups) {
      args.numSamples = args.numSelected;
      args.numGroups = args.numSelected;
    }
  }

  if (args.gridSpacing != null) {
    args.gridHorizontalSpacing = args.gridSpacing;
    args.gridVerticalSpacing = args.gridSpacing;
  }

  if (args.actualSize) {
    const x = args.grid.x;
    const w = mediaInfo.display_width;
    args.vcsWidth = x * w + (x - 1) * args.gridHorizontalSpacing;
  }

  // Compute desired thumbnail size now that args are normalized
  const desiredWidth = Math.floor((args.vcsWidth - (args.grid.x - 1) * args.gridHorizontalSpacing) / args.grid.x);
  const desired = mediaInfo.desiredSize(desiredWidth);
  args.desiredSize = { width: desired.width, height: desired.height };

  const mediaCapture = new MediaCapture({
    pathOrUrl: inputPath,
    accurate: args.accurate,
    skipDelaySeconds: args.accurateDelaySeconds,
    frameType: args.frameType ?? null,
  });

  const tempDir = await makeTempDir("vcsi-");

  const { selectedFrames, allFrames } = await selectSharpestImages({
    mediaInfo,
    mediaCapture,
    args,
    tempDir,
  });

  if (!args.quiet) console.log("Composing contact sheet...");
  const { canvas } = await composeContactSheet({
    mediaInfo,
    frames: selectedFrames,
    args,
  });

  const buf = encodeCanvas({ canvas, format: args.imageFormat, quality: args.imageQuality });
  if (!buf) errorExit(`Unsupported image format: ${args.imageFormat}.`);

  // Thumbnails copy
  if (args.thumbnailOutputPath) {
    await ensureDir(args.thumbnailOutputPath);
    if (!args.quiet) console.log(`Copying thumbnails to ${args.thumbnailOutputPath} ...`);
    const sorted = [...selectedFrames].sort((a, b) => a.timestamp - b.timestamp);
    for (let i = 0; i < sorted.length; i += 1) {
      const f = sorted[i];
      const ext = f.filename.toLowerCase().split(".").pop();
      const tn = `${path.basename(inputPath)}.${String(i).padStart(4, "0")}.${ext}`;
      const dest = path.join(args.thumbnailOutputPath, tn);
      // eslint-disable-next-line no-await-in-loop
      await fs.copyFile(f.filename, dest);
    }
  }

  await fs.writeFile(outputPath, buf);

  if (!args.quiet) console.log("Cleaning up temporary files...");
  for (const f of allFrames) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await fs.unlink(f.filename);
    } catch {
      // ignore
    }
  }
  try {
    await fs.rm(tempDir, { recursive: true, force: true });
  } catch {
    // ignore
  }

  if (!args.quiet) {
    const dur = prettyDuration(mediaInfo.duration_seconds);
    console.log(`Saved ${outputPath} (${args.grid.x}x${args.grid.y}, duration ${dur})`);
  }
}

