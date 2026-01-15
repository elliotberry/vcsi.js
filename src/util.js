import fs from "node:fs/promises";
import path from "node:path";

export class VcsiError extends Error {
  constructor(message) {
    super(message);
    this.name = "VcsiError";
  }
}

export function errorExit(message, exitCode = 1) {
  // Keep the same spirit as Python: prefix with [ERROR]
  // (But throw so it is testable / composable).
  const err = new VcsiError(message);
  err.exitCode = exitCode;
  throw err;
}

export async function fileExists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function isDirectory(p) {
  try {
    const stat = await fs.stat(p);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

export async function ensureDir(p) {
  await fs.mkdir(p, { recursive: true });
}

export function sanitizeHexString(hex) {
  return String(hex).trim().replace(/^#/, "").toLowerCase();
}

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function pad3(n) {
  return String(n).padStart(3, "0");
}

export function humanReadableSize(bytes, suffix = "B") {
  let num = Number(bytes);
  const units = ["", "Ki", "Mi", "Gi", "Ti", "Pi", "Ei", "Zi"];
  for (const unit of units) {
    if (Math.abs(num) < 1024.0) return `${num.toFixed(1)} ${unit}${suffix}`;
    num /= 1024.0;
  }
  return `${num.toFixed(1)} Yi${suffix}`;
}

export function basenameFromFfprobeFilename(filename) {
  // ffprobe "filename" is usually a path; for URLs it can be the URL.
  try {
    const u = new URL(filename);
    const last = u.pathname.split("/").filter(Boolean).pop();
    return last?.length ? last : "out";
  } catch {
    return path.basename(filename);
  }
}

