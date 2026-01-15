import {
  VALID_METADATA_POSITIONS,
  VALID_TIMESTAMP_POSITIONS,
  DEFAULT_BACKGROUND_COLOR,
} from "./constants.js";
import { errorExit, sanitizeHexString } from "./util.js";

export class Grid {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }
  toString() {
    return `${this.x}x${this.y}`;
  }
}

export class Color {
  constructor(r, g, b, a = 255) {
    this.r = r;
    this.g = g;
    this.b = b;
    this.a = a;
  }
  #toHex(component) {
    return Number(component).toString(16).toUpperCase().padStart(2, "0");
  }
  toString() {
    return [this.r, this.g, this.b, this.a].map((c) => this.#toHex(c)).join("");
  }
}

export function parseGrid(mxn) {
  const s = String(mxn);
  const split = s.split("x");
  if (split.length !== 2) errorExit("Grid must be of the form mxn, where m is the number of columns and n is the number of rows.");
  const x = Number(split[0]);
  const y = Number(split[1]);
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) {
    errorExit("Grid must be of the form mxn, where m is the number of columns and n is the number of rows.");
  }
  return new Grid(x, y);
}

export function parseMetadataPosition(pos) {
  const p = String(pos).toLowerCase();
  if (!VALID_METADATA_POSITIONS.includes(p)) {
    errorExit(`Metadata header position must be one of ${JSON.stringify(VALID_METADATA_POSITIONS)}`);
  }
  return p;
}

export function parseHexColor(hex) {
  const s = sanitizeHexString(hex);
  if (!(s.length === 6 || s.length === 8) || !/^[0-9a-f]+$/i.test(s)) {
    errorExit("Color must be an hexadecimal number, for example 'AABBCC'");
  }
  const r = Number.parseInt(s.slice(0, 2), 16);
  const g = Number.parseInt(s.slice(2, 4), 16);
  const b = Number.parseInt(s.slice(4, 6), 16);
  const a = s.length === 8 ? Number.parseInt(s.slice(6, 8), 16) : 255;
  return new Color(r, g, b, a);
}

export function parseManualTimestamps(csv) {
  const s = String(csv ?? "");
  const timestamps = s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  for (const t of timestamps) {
    prettyToSeconds(t); // validate
  }
  return timestamps;
}

export function parseTimestampPosition(pos) {
  const p = String(pos);
  if (!VALID_TIMESTAMP_POSITIONS.includes(p)) {
    errorExit(`Invalid timestamp position: ${p}. Valid positions are: ${VALID_TIMESTAMP_POSITIONS.join(", ")}`);
  }
  return p;
}

export function parseCommaSeparatedStrings(csv) {
  return String(csv ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter((x) => x.length > 0);
}

export function normalizeBackgroundColor(c) {
  // For convenience: accept undefined and use default.
  return parseHexColor(c ?? DEFAULT_BACKGROUND_COLOR);
}

export function prettyToSeconds(prettyDuration) {
  const s = String(prettyDuration);
  const millisSplit = s.split(".");
  let millis = 0;
  let left = s;
  if (millisSplit.length === 2) {
    millis = Number(millisSplit[1]);
    left = millisSplit[0];
  }
  const leftSplit = left.split(":");
  if (leftSplit.length > 3) errorExit(`Timestamp ${s} ill formatted`);
  let hours = 0;
  let minutes = 0;
  let seconds = 0;
  if (leftSplit.length < 3) {
    minutes = Number(leftSplit[0]);
    seconds = Number(leftSplit[1]);
  } else {
    hours = Number(leftSplit[0]);
    minutes = Number(leftSplit[1]);
    seconds = Number(leftSplit[2]);
  }
  if (![hours, minutes, seconds, millis].every((n) => Number.isFinite(n))) {
    errorExit(`Timestamp ${s} ill formatted`);
  }
  return millis / 1000.0 + seconds + minutes * 60 + hours * 3600;
}

export function prettyDuration(seconds, { showCentis = false, showMillis = false } = {}) {
  const total = Number(seconds);
  const hours = Math.floor(total / 3600);
  let remaining = total - 3600 * hours;
  const minutes = Math.floor(remaining / 60);
  remaining = remaining - 60 * minutes;

  let out = "";
  if (hours > 0) out += `${hours}:`;
  out += `${String(minutes).padStart(2, "0")}:${String(Math.floor(remaining)).padStart(2, "0")}`;

  if (showCentis || showMillis) {
    const coeff = showMillis ? 1000 : 100;
    const digits = showMillis ? 3 : 2;
    const sub = Math.floor((remaining - Math.floor(remaining)) * coeff);
    out += `.${String(sub).padStart(digits, "0")}`;
  }
  return out;
}

export function parseDurationParts(seconds) {
  const total = Number(seconds);
  const hours = Math.floor(total / 3600);
  let remaining = total - 3600 * hours;
  const minutes = Math.floor(remaining / 60);
  remaining = remaining - 60 * minutes;
  const secs = Math.floor(remaining);
  const millis = Math.floor((remaining - Math.floor(remaining)) * 1000);
  const centis = Math.floor((remaining - Math.floor(remaining)) * 100);
  return { hours, minutes, seconds: secs, centis, millis };
}

