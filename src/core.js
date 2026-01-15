import { prettyDuration, parseDurationParts, prettyToSeconds } from "./parsers.js";

export function gridDesiredSize({ grid, mediaInfo, width, horizontalMargin }) {
  const desiredWidth = Math.floor((width - (grid.x - 1) * horizontalMargin) / grid.x);
  const desired = mediaInfo.desiredSize(desiredWidth);
  return { width: desired.width, height: desired.height };
}

export function totalDelaySeconds(mediaInfo, args) {
  const startDelaySeconds = Math.floor((mediaInfo.duration_seconds * args.startDelayPercent) / 100);
  const endDelaySeconds = Math.floor((mediaInfo.duration_seconds * args.endDelayPercent) / 100);
  return startDelaySeconds + endDelaySeconds;
}

export function* timestampGenerator(mediaInfo, args) {
  const delay = totalDelaySeconds(mediaInfo, args);
  let captureInterval = (mediaInfo.duration_seconds - delay) / (args.numSamples + 1);
  if (args.interval != null) {
    captureInterval = Number(args.interval.totalSeconds());
  }
  const startDelaySeconds = Math.floor((mediaInfo.duration_seconds * args.startDelayPercent) / 100);
  let time = startDelaySeconds + captureInterval;
  for (let i = 0; i < args.numSamples; i += 1) {
    yield { seconds: time, pretty: prettyDuration(time, { showMillis: true }) };
    time += captureInterval;
  }
}

export function computeTimestampBox({
  timestampPosition,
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
}) {
  let xOffset = 0;
  if (["west", "nw", "sw"].includes(timestampPosition)) {
    xOffset = timestampHorizontalMargin;
  } else if (["north", "center", "south"].includes(timestampPosition)) {
    xOffset = desiredWidth / 2 - textWidth / 2 - rectangleHPadding;
  } else {
    xOffset = desiredWidth - textWidth - timestampHorizontalMargin - 2 * rectangleHPadding;
  }

  let yOffset = 0;
  if (["nw", "north", "ne"].includes(timestampPosition)) {
    yOffset = timestampVerticalMargin;
  } else if (["west", "center", "east"].includes(timestampPosition)) {
    yOffset = desiredHeight / 2 - textHeight / 2 - rectangleVPadding;
  } else {
    yOffset = desiredHeight - textHeight - timestampVerticalMargin - 2 * rectangleVPadding;
  }

  const upperLeft = { x: w + xOffset, y: h + yOffset };
  const bottomRight = {
    x: upperLeft.x + textWidth + 2 * rectangleHPadding,
    y: upperLeft.y + textHeight + 2 * rectangleVPadding,
  };
  return { upperLeft, bottomRight };
}

export function formatTimestampText({
  timestampFormat,
  frameSeconds,
  durationSeconds,
  thumbnailNumber,
}) {
  const timestampTime = prettyDuration(frameSeconds, { showCentis: true });
  const timestampDuration = prettyDuration(durationSeconds, { showCentis: true });
  const parsedTime = parseDurationParts(frameSeconds);
  const parsedDuration = parseDurationParts(durationSeconds);

  const vars = {
    TIME: timestampTime,
    DURATION: timestampDuration,
    THUMBNAIL_NUMBER: thumbnailNumber,
    H: String(parsedTime.hours).padStart(2, "0"),
    M: String(parsedTime.minutes).padStart(2, "0"),
    S: String(parsedTime.seconds).padStart(2, "0"),
    c: String(parsedTime.centis).padStart(2, "0"),
    m: String(parsedTime.millis).padStart(3, "0"),
    dH: String(parsedDuration.hours).padStart(2, "0"),
    dM: String(parsedDuration.minutes).padStart(2, "0"),
    dS: String(parsedDuration.seconds).padStart(2, "0"),
    dc: String(parsedDuration.centis).padStart(2, "0"),
    dm: String(parsedDuration.millis).padStart(3, "0"),
  };

  // Python uses format(**vars). We'll implement a minimal {KEY} replacer.
  return String(timestampFormat).replace(/\{([A-Za-z_]+)\}/g, (_m, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : `{${key}}`,
  );
}

export function chunks(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

export function best(frames) {
  // least blurry
  return [...frames].sort((a, b) => a.blurriness - b.blurriness)[0];
}

export function selectColorVariety(frames, numSelected) {
  const sortedByColor = [...frames].sort((a, b) => a.avgColor - b.avgColor);
  const minColor = sortedByColor[0]?.avgColor ?? 0;
  const maxColor = sortedByColor[sortedByColor.length - 1]?.avgColor ?? 0;
  const colorSpan = maxColor - minColor;
  const minColorDistance = Math.floor(colorSpan * 0.05);

  const blurrinessSorted = [...frames].sort((a, b) => b.blurriness - a.blurriness);

  const selected = [];
  const unselected = [];
  while (blurrinessSorted.length) {
    const frame = blurrinessSorted.pop();
    if (!selected.length) {
      selected.push(frame);
      continue;
    }
    const colorDistance = Math.min(...selected.map((x) => Math.abs(frame.avgColor - x.avgColor)));
    if (colorDistance < minColorDistance) {
      unselected.push({ frame, colorDistance });
    } else {
      selected.push(frame);
    }
  }

  const missing = numSelected - selected.length;
  if (missing > 0) {
    const remaining = [...unselected].sort((a, b) => a.frame.blurriness - b.frame.blurriness);
    selected.push(...remaining.slice(0, missing).map((x) => x.frame));
  }
  return selected;
}

export function normalizeManualTimestamps(manualTimestamps) {
  // match Python: list of strings -> list of {seconds, pretty}
  return manualTimestamps.map((t) => ({ seconds: prettyToSeconds(t), pretty: t }));
}

