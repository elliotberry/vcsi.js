import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

import { MediaInfo } from "../src/mediaInfo.js";

const FFPROBE_EXAMPLE_JSON_PATH = new URL("../tests/data/bbb_ffprobe.json", import.meta.url);

test("MediaInfo parses ffprobe fixture similarly to Python version", async () => {
  const dict = JSON.parse(await fs.readFile(FFPROBE_EXAMPLE_JSON_PATH, "utf8"));
  const mi = new MediaInfo(dict);

  assert.equal(mi.display_width, 1920);
  assert.equal(mi.display_height, 1080);
  assert.equal(mi.filename, "bbb_sunflower_1080p_60fps_normal.mp4");
  assert.equal(mi.duration_seconds, 634.533333);
  assert.equal(mi.duration, "10:34");
  assert.equal(mi.size_bytes, 355856562);
  assert.equal(mi.size, "339.4 MiB");

  const attrs = mi.templateAttributes();
  assert.equal(attrs.audio_codec, "mp3");
  assert.equal(attrs.video_codec, "h264");
});

