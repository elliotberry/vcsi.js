/**
 * Minimal "lint" script with zero external dependencies.
 * This is intentionally lightweight to keep the port simple and modern.
 * You can replace it with ESLint later if desired.
 */
import { execFileSync } from "node:child_process";

const files = [
  "bin/vcsi.js",
  "src/cli.js",
  "src/constants.js",
  "src/config.js",
  "src/core.js",
  "src/capture.js",
  "src/compose.js",
  "src/ffmpeg.js",
  "src/mediaInfo.js",
  "src/parsers.js",
  "src/pipeline.js",
  "src/util.js",
];

execFileSync(process.execPath, ["--check", ...files], { stdio: "inherit" });

