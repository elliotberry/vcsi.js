import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { loadImage, createCanvas } from "@napi-rs/canvas";

import { runFfmpeg } from "./ffmpeg.js";
import { prettyDuration, prettyToSeconds } from "./parsers.js";

export class Frame {
  constructor({ filename, blurriness, timestamp, avgColor }) {
    this.filename = filename;
    this.blurriness = blurriness;
    this.timestamp = timestamp; // seconds
    this.avgColor = avgColor; // scalar 0..255 for variety
  }
}

export class MediaCapture {
  constructor({ pathOrUrl, accurate = false, skipDelaySeconds = 1, frameType = null }) {
    this.path = pathOrUrl;
    this.accurate = accurate;
    this.skipDelaySeconds = skipDelaySeconds;
    this.frameType = frameType;
  }

  async makeCapture({ timePretty, width, height, outPath }) {
    const baseArgs = [
      "-hide_banner",
      "-v",
      "error",
      "-nostdin",
      "-ss",
      timePretty,
      "-i",
      this.path,
      "-vframes",
      "1",
      "-s",
      `${width}x${height}`,
    ];

    const vf = [];
    if (this.frameType) {
      if (this.frameType === "key") vf.push("select=key");
      else vf.push(`select='eq(frame_type\\,${this.frameType})'`);
    }
    const args = [...baseArgs];
    if (vf.length) args.push("-vf", vf.join(","));
    args.push("-y", outPath);

    if (!this.accurate) {
      await runFfmpeg(args);
      return;
    }

    const timeSeconds = prettyToSeconds(timePretty);
    const skipTimeSeconds = timeSeconds - this.skipDelaySeconds;
    const skipDelay = prettyDuration(this.skipDelaySeconds, { showMillis: true });

    // If skipTime < 0, fall back to input-first then -ss (Python behavior)
    if (skipTimeSeconds < 0) {
      const args2 = [
        "-hide_banner",
        "-v",
        "error",
        "-nostdin",
        "-i",
        this.path,
        "-ss",
        timePretty,
        "-vframes",
        "1",
        "-s",
        `${width}x${height}`,
      ];
      if (vf.length) args2.push("-vf", vf.join(","));
      args2.push("-y", outPath);
      await runFfmpeg(args2);
      return;
    }

    const skipTime = prettyDuration(skipTimeSeconds, { showMillis: true });
    const args3 = [
      "-hide_banner",
      "-v",
      "error",
      "-nostdin",
      "-ss",
      skipTime,
      "-i",
      this.path,
      "-ss",
      skipDelay,
      "-vframes",
      "1",
      "-s",
      `${width}x${height}`,
    ];
    if (vf.length) args3.push("-vf", vf.join(","));
    args3.push("-y", outPath);
    await runFfmpeg(args3);
  }

  async computeAvgIntensity(imagePath) {
    const img = await loadImage(imagePath);
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, img.width, img.height);
    let sum = 0;
    const n = img.width * img.height;
    for (let i = 0; i < data.length; i += 4) {
      // luma-ish
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      sum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    return n ? sum / n : 0;
  }

  async computeBlurriness(imagePath) {
    // Use inverse Laplacian variance as a practical sharpness proxy.
    // Lower value => sharper, aligning with Python's "small value means less blurry".
    const img = await loadImage(imagePath);
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, img.width, img.height);

    const w = img.width;
    const h = img.height;
    const gray = new Float32Array(w * h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        gray[y * w + x] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
    }

    const lap = [];
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const c = gray[y * w + x];
        const up = gray[(y - 1) * w + x];
        const down = gray[(y + 1) * w + x];
        const left = gray[y * w + (x - 1)];
        const right = gray[y * w + (x + 1)];
        lap.push(up + down + left + right - 4 * c);
      }
    }

    const n = lap.length;
    if (!n) return 1;
    let mean = 0;
    for (const v of lap) mean += v;
    mean /= n;
    let variance = 0;
    for (const v of lap) {
      const d = v - mean;
      variance += d * d;
    }
    variance /= n;
    const eps = 1e-6;
    return 1 / (variance + eps);
  }
}

export async function makeTempDir(prefix = "vcsi-") {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  return dir;
}

