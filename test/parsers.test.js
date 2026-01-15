import test from "node:test";
import assert from "node:assert/strict";

import {
  Grid,
  Color,
  parseGrid,
  parseHexColor,
  parseManualTimestamps,
  parseTimestampPosition,
  parseCommaSeparatedStrings,
  parseMetadataPosition,
  prettyToSeconds,
  prettyDuration,
} from "../src/parsers.js";

test("grid parsing", () => {
  const g = parseGrid("4x4");
  assert.equal(g.x, 4);
  assert.equal(g.y, 4);
  assert.deepEqual(new Grid(4, 4), new Grid(4, 4));
  assert.notDeepEqual(new Grid(4, 4), new Grid(3, 4));

  assert.throws(() => parseGrid("ax4"));
  assert.throws(() => parseGrid("4.1x4"));
  assert.throws(() => parseGrid("-1x4"));
  assert.throws(() => parseGrid("4xa"));
  assert.throws(() => parseGrid("4x4.1"));
  assert.throws(() => parseGrid("4x-1"));
  assert.throws(() => parseGrid(""));
  assert.throws(() => parseGrid("4xx4"));
  assert.throws(() => parseGrid("4x1x4"));
  assert.throws(() => parseGrid("4"));

  assert.equal(new Grid(2, 2).toString(), "2x2");
  assert.equal(new Grid(10, 0).toString(), "10x0");
});

test("hex color parsing + formatting", () => {
  assert.deepEqual(parseHexColor("101010"), new Color(0x10, 0x10, 0x10, 0xff));
  assert.deepEqual(parseHexColor("10101000"), new Color(0x10, 0x10, 0x10, 0x00));
  assert.deepEqual(parseHexColor("ffffff"), new Color(0xff, 0xff, 0xff, 0xff));
  assert.deepEqual(parseHexColor("ffffff00"), new Color(0xff, 0xff, 0xff, 0x00));
  assert.throws(() => parseHexColor("abcdeff"));
  assert.throws(() => parseHexColor("abcdfg"));
  assert.equal(new Color(255, 255, 255, 255).toString(), "FFFFFFFF");
});

test("manual timestamps parsing", () => {
  assert.deepEqual(parseManualTimestamps("1:11:11.111,2:22:22.222"), [
    "1:11:11.111",
    "2:22:22.222",
  ]);
  assert.throws(() => parseManualTimestamps("1:11:a1.111,2:22:b2.222"));
  assert.throws(() => parseManualTimestamps("1:1:1:1.111,2:2.222"));
  assert.deepEqual(parseManualTimestamps(""), []);
});

test("timestamp position parsing", () => {
  assert.equal(parseTimestampPosition("north"), "north");
  assert.notEqual(parseTimestampPosition("south"), "north");
  assert.throws(() => parseTimestampPosition("whatever"));
});

test("comma separated strings", () => {
  assert.deepEqual(parseCommaSeparatedStrings("a, b, c"), ["a", "b", "c"]);
  assert.deepEqual(parseCommaSeparatedStrings("a b, c"), ["a b", "c"]);
});

test("metadata position parsing", () => {
  assert.equal(parseMetadataPosition("top"), "top");
  assert.equal(parseMetadataPosition("TOP"), "top");
  assert.throws(() => parseMetadataPosition("whatever"));
});

test("pretty duration and prettyToSeconds", () => {
  assert.equal(prettyToSeconds("1:11:11.111"), 4271.111);
  assert.equal(prettyToSeconds("1:11:11"), 4271);
  assert.equal(prettyToSeconds("1:01:00"), 3660);
  assert.throws(() => prettyToSeconds("1:01:01:01:00"));

  assert.equal(prettyDuration(1.9999, { showCentis: true }), "00:01.99");
  assert.equal(prettyDuration(1.9999, { showMillis: true }), "00:01.999");
});

