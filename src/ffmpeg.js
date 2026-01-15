import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { errorExit } from "./util.js";

const execFileAsync = promisify(execFile);

export async function runFfmpeg(args) {
  try {
    await execFileAsync("ffmpeg", args, {
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024,
    });
  } catch (e) {
    if (e?.code === "ENOENT") {
      errorExit(
        "Could not find 'ffmpeg' executable. Please make sure ffmpeg/ffprobe is installed and is in your PATH.",
      );
    }
    // ffmpeg returns non-zero often with stderr details; forward them.
    throw e;
  }
}

