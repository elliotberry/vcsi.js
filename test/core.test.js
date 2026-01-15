import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

import { MediaInfo } from "../src/mediaInfo.js";
import { Grid } from "../src/parsers.js";
import { gridDesiredSize, timestampGenerator, computeTimestampBox } from "../src/core.js";

const FFPROBE_EXAMPLE_JSON_PATH = new URL("../tests/data/bbb_ffprobe.json", import.meta.url);

test("gridDesiredSize matches Python logic", async () => {
  const dict = JSON.parse(await fs.readFile(FFPROBE_EXAMPLE_JSON_PATH, "utf8"));
  const mi = new MediaInfo(dict);

  const grid = new Grid(2, 3);
  const width = 800;
  const hmargin = 20;
  const s = gridDesiredSize({ grid, mediaInfo: mi, width, horizontalMargin: hmargin });
  const expectedWidth = (width - (2 - 1) * hmargin) / 2;
  assert.equal(s.width, Math.floor(expectedWidth));
});

test("timestampGenerator matches Python test's expectation", async () => {
  const dict = JSON.parse(await fs.readFile(FFPROBE_EXAMPLE_JSON_PATH, "utf8"));
  const mi = new MediaInfo(dict);
  mi.duration_seconds = 100;

  const startDelayPercent = 7;
  const endDelayPercent = 7;
  const interval = mi.duration_seconds - (startDelayPercent + endDelayPercent);
  const numSamples = interval - 1;

  const args = {
    interval: null,
    numSamples,
    startDelayPercent,
    endDelayPercent,
  };

  let expected = startDelayPercent + 1;
  for (const t of timestampGenerator(mi, args)) {
    assert.equal(Math.trunc(t.seconds), expected);
    expected += 1;
  }
});

test("computeTimestampBox matches Python compute_timestamp_position example", () => {
  const w = 1000;
  const h = 500;
  const textWidth = 10;
  const textHeight = 10;
  const desiredWidth = 20;
  const desiredHeight = 20;
  const rectangleHPadding = 5;
  const rectangleVPadding = 5;
  const timestampHorizontalMargin = 10;
  const timestampVerticalMargin = 10;

  const west = computeTimestampBox({
    timestampPosition: "west",
    timestampHorizontalMargin,
    timestampVerticalMargin,
    w,
    h,
    textWidth,
    textHeight,
    desiredWidth,
    desiredHeight,
    rectangleHPadding,
    rectangleVPadding,
  });
  assert.deepEqual(
    { ul: west.upperLeft, br: west.bottomRight },
    { ul: { x: 1010, y: 500 }, br: { x: 1030, y: 520 } },
  );

  const north = computeTimestampBox({
    timestampPosition: "north",
    timestampHorizontalMargin,
    timestampVerticalMargin,
    w,
    h,
    textWidth,
    textHeight,
    desiredWidth,
    desiredHeight,
    rectangleHPadding,
    rectangleVPadding,
  });
  assert.deepEqual(
    { ul: north.upperLeft, br: north.bottomRight },
    { ul: { x: 1000, y: 510 }, br: { x: 1020, y: 530 } },
  );

  const se = computeTimestampBox({
    timestampPosition: "se",
    timestampHorizontalMargin,
    timestampVerticalMargin,
    w,
    h,
    textWidth,
    textHeight,
    desiredWidth,
    desiredHeight,
    rectangleHPadding,
    rectangleVPadding,
  });
  assert.deepEqual(
    { ul: se.upperLeft, br: se.bottomRight },
    { ul: { x: 990, y: 490 }, br: { x: 1010, y: 510 } },
  );
});

