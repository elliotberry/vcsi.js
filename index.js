import fs from "node:fs/promises";
import path from "node:path";
import { Command } from "commander";
import fg from "fast-glob";
import parseDuration from "parse-duration";

import { Config } from "./src/config.js";
import { MediaInfo } from "./src/mediaInfo.js";
import {
  DEFAULT_CONFIG_FILE,
  DEFAULT_CONTACT_SHEET_WIDTH,
  DEFAULT_IMAGE_FORMAT,
  DEFAULT_TIMESTAMP_POSITION,
} from "./src/constants.js";
import {
  parseCommaSeparatedStrings,
  parseGrid,
  parseHexColor,
  parseManualTimestamps,
  parseMetadataPosition,
  parseTimestampPosition,
} from "./src/parsers.js";
import { VcsiError, ensureDir, errorExit, fileExists, isDirectory } from "./src/util.js";
import { processFileNode } from "./src/pipeline.js";

function listTemplateAttributes() {
  const rows = MediaInfo.listTemplateAttributes();
  // Simple aligned output (no external table dep).
  const cols = ["Attribute name", "Description", "Example"];
  const widths = [
    Math.max(cols[0].length, ...rows.map((r) => r.name.length)),
    Math.max(cols[1].length, ...rows.map((r) => r.description.length)),
    Math.max(cols[2].length, ...rows.map((r) => r.example.length)),
  ];
  const pad = (s, w) => String(s).padEnd(w, " ");
  console.log(`${pad(cols[0], widths[0])}  ${pad(cols[1], widths[1])}  ${pad(cols[2], widths[2])}`);
  for (const r of rows) {
    console.log(`${pad(r.name, widths[0])}  ${pad(r.description, widths[1])}  ${pad(r.example, widths[2])}`);
  }
}

function looksLikeUrl(s) {
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" || u.protocol === "file:";
  } catch {
    return false;
  }
}

function defaultOutputPathForInput(input, imageFormat) {
  if (looksLikeUrl(input)) {
    const u = new URL(input);
    const p = u.pathname.replaceAll("/", "_").replaceAll("\\", "_");
    const base = p.length ? p : "out";
    return `${base}.${imageFormat}`;
  }
  return `${input}.${imageFormat}`;
}

async function resolveOutputPath(outputArg, inputPath, imageFormat) {
  if (!outputArg) return defaultOutputPathForInput(inputPath, imageFormat);
  if (await isDirectory(outputArg))
    return path.join(outputArg, `${path.basename(inputPath)}.${imageFormat}`);
  return outputArg;
}

function validateInterval(v) {
  const ms = parseDuration(v);
  if (!ms || ms <= 0) errorExit(`Invalid interval format: ${v}`);
  return { totalSeconds: () => Math.floor(ms / 1000) };
}

async function processFile(inputPath, args, cfg) {
  // Map CLI opts to the pipeline's expected names (keeps core modules decoupled from commander).
  const pipelineOpts = {
    // file/paths
    metadataTemplatePath: args.template ?? null,
    thumbnailOutputPath: args.thumbnailOutput ?? null,

    // behavior
    showTimestamp: Boolean(args.showTimestamp),
    accurate: Boolean(args.accurate),
    accurateDelaySeconds: Number(args.accurateDelaySeconds),
    fast: Boolean(args.fast),
    quiet: false,

    // grid/layout
    vcsWidth: Number(args.width),
    grid: args.grid,
    gridIsDefault: args.grid === parseGrid("4x4") ? true : false, // overridden below with better check
    gridSpacing: args.gridSpacing ?? null,
    gridHorizontalSpacing: Number(args.gridHorizontalSpacing),
    gridVerticalSpacing: Number(args.gridVerticalSpacing),
    actualSize: Boolean(args.actualSize),

    // delays/sampling
    delayPercent: args.delayPercent ?? null,
    startDelayPercent: Number(args.startDelayPercent),
    endDelayPercent: Number(args.endDelayPercent),
    numSamples: args.numSamples ?? null,
    interval: args.interval ?? null,
    manualTimestamps: args.manual ?? null,

    // text + colors
    metadataFontSize: Number(args.metadataFontSize),
    metadataFont: String(args.metadataFont),
    timestampFontSize: Number(args.timestampFontSize),
    timestampFont: String(args.timestampFont),
    // Defaults from config (or internal defaults if config absent).
    fallbackFonts: cfg?.fallback_fonts,
    metadataPosition: String(args.metadataPosition),
    metadataMargin: Number(args.metadataMargin),
    metadataHorizontalMargin: Number(args.metadataHorizontalMargin),
    metadataVerticalMargin: Number(args.metadataVerticalMargin),
    backgroundColor: args.backgroundColor,
    metadataFontColor: args.metadataFontColor,
    timestampFontColor: args.timestampFontColor,
    timestampBackgroundColor: args.timestampBackgroundColor,
    timestampBorderColor: args.timestampBorderColor,
    timestampBorderMode: Boolean(args.timestampBorderMode),
    timestampBorderSize: Number(args.timestampBorderSize),
    timestampHorizontalPadding: Number(args.timestampHorizontalPadding),
    timestampVerticalPadding: Number(args.timestampVerticalPadding),
    timestampHorizontalMargin: Number(args.timestampHorizontalMargin),
    timestampVerticalMargin: Number(args.timestampVerticalMargin),
    timestampPosition: String(args.timestampPosition),
    timestampFormat: String(args.timestampFormat),

    // capture rendering
    captureAlpha: Number(args.captureAlpha),
    frameType: args.frameType ?? null,

    // output
    imageQuality: Number(args.quality),
    imageFormat: String(args.format),
  };

  // Better default-grid detection: commander constructs a Grid instance; compare to current defaults.
  pipelineOpts.gridIsDefault = pipelineOpts.grid?.x === 4 && pipelineOpts.grid?.y === 4;

  await processFileNode({
    inputPath,
    outputPath: args.outputPath,
    opts: pipelineOpts,
  });
}

async function main(argv) {
  // First pass to allow overriding config path (like Python pre-parser)
  let configPath = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "-c" || argv[i] === "--config") {
      configPath = argv[i + 1] ?? null;
      break;
    }
  }

  if (configPath && !(await fileExists(configPath))) {
    errorExit("Could find config file");
  }

  const cfg = await Config.load(configPath ?? DEFAULT_CONFIG_FILE);

  const program = new Command();
  program
    .name("vcsi")
    .description("Create a video contact sheet")
    .argument("<filenames...>")
    .option("-o, --output <outputPath>", "save to output file")
    .option("-c, --config <config>", "Config file to load defaults from", DEFAULT_CONFIG_FILE)
    .option("--start-delay-percent <n>", "do not capture frames in the first n percent of total time", Number, Number(cfg.start_delay_percent))
    .option("--end-delay-percent <n>", "do not capture frames in the last n percent of total time", Number, Number(cfg.end_delay_percent))
    .option("--delay-percent <n>", "do not capture frames in the first and last n percent of total time", (v) => Number(v), cfg.delay_percent ?? undefined)
    .option("--grid-spacing <n>", "number of pixels spacing captures both vertically and horizontally", (v) => Number(v), cfg.grid_spacing ?? undefined)
    .option("--grid-horizontal-spacing <n>", "number of pixels spacing captures horizontally", (v) => Number(v), Number(cfg.grid_horizontal_spacing))
    .option("--grid-vertical-spacing <n>", "number of pixels spacing captures vertically", (v) => Number(v), Number(cfg.grid_vertical_spacing))
    .option("-w, --width <n>", "width of the generated contact sheet", (v) => Number(v), Number(cfg.contact_sheet_width ?? DEFAULT_CONTACT_SHEET_WIDTH))
    .option("-g, --grid <mxn>", "display frames on a mxn grid (for example 4x5).", parseGrid, parseGrid(`${cfg.grid_size?.x ?? 4}x${cfg.grid_size?.y ?? 4}`))
    .option("-s, --num-samples <n>", "number of samples", (v) => Number(v))
    .option("-t, --show-timestamp", "display timestamp for each frame", false)
    .option("--metadata-font-size <n>", "size of the font used for metadata", (v) => Number(v), Number(cfg.metadata_font_size))
    .option("--metadata-font <path>", "TTF font used for metadata", cfg.metadata_font)
    .option("--timestamp-font-size <n>", "size of the font used for timestamps", (v) => Number(v), Number(cfg.timestamp_font_size))
    .option("--timestamp-font <path>", "TTF font used for timestamps", cfg.timestamp_font)
    .option("--metadata-position <pos>", "Position of the metadata header. Must be one of ['top', 'bottom', 'hidden']", parseMetadataPosition, parseMetadataPosition(cfg.metadata_position))
    .option("--background-color <hex>", "Color of the background in hexadecimal, for example AABBCC", parseHexColor, parseHexColor(cfg.background_color))
    .option("--metadata-font-color <hex>", "Color of the metadata font in hexadecimal, for example AABBCC", parseHexColor, parseHexColor(cfg.metadata_font_color))
    .option("--timestamp-font-color <hex>", "Color of the timestamp font in hexadecimal, for example AABBCC", parseHexColor, parseHexColor(cfg.timestamp_font_color))
    .option("--timestamp-background-color <hex>", "Color of the timestamp background rectangle in hexadecimal, for example AABBCC", parseHexColor, parseHexColor(cfg.timestamp_background_color))
    .option("--timestamp-border-color <hex>", "Color of the timestamp border in hexadecimal, for example AABBCC", parseHexColor, parseHexColor(cfg.timestamp_border_color))
    .option("--template <path>", "Path to metadata template file")
    .option("-m, --manual <csv>", "Comma-separated list of frame timestamps to use", parseManualTimestamps)
    .option("-v, --verbose", "display verbose messages", false)
    .option("-a, --accurate", "Make accurate captures (slower).", false)
    .option("-A, --accurate-delay-seconds <n>", "Fast skip to N seconds before capture time, then do accurate capture", (v) => Number(v), Number(cfg.accurate_delay_seconds))
    .option("--metadata-margin <n>", "Margin (in pixels) in the metadata header.", (v) => Number(v), Number(cfg.metadata_margin))
    .option("--metadata-horizontal-margin <n>", "Horizontal margin (in pixels) in the metadata header.", (v) => Number(v), Number(cfg.metadata_horizontal_margin))
    .option("--metadata-vertical-margin <n>", "Vertical margin (in pixels) in the metadata header.", (v) => Number(v), Number(cfg.metadata_vertical_margin))
    .option("--timestamp-horizontal-padding <n>", "Horizontal padding (in pixels) for timestamps.", (v) => Number(v), Number(cfg.timestamp_horizontal_padding))
    .option("--timestamp-vertical-padding <n>", "Vertical padding (in pixels) for timestamps.", (v) => Number(v), Number(cfg.timestamp_vertical_padding))
    .option("--timestamp-horizontal-margin <n>", "Horizontal margin (in pixels) for timestamps.", (v) => Number(v), Number(cfg.timestamp_horizontal_margin))
    .option("--timestamp-vertical-margin <n>", "Vertical margin (in pixels) for timestamps.", (v) => Number(v), Number(cfg.timestamp_vertical_margin))
    .option("--quality <n>", "Output image quality. Must be an integer in the range 0-100. 100 = best quality.", (v) => Number(v), Number(cfg.quality))
    .option("-f, --format <fmt>", "Output image format. For example 'png' or 'jpg'.", String, String(cfg.format ?? DEFAULT_IMAGE_FORMAT))
    .option("-T, --timestamp-position <pos>", "Timestamp position.", parseTimestampPosition, parseTimestampPosition(cfg.timestamp_position ?? DEFAULT_TIMESTAMP_POSITION))
    .option("-r, --recursive", "Process every file in the specified directory recursively.", false)
    .option("--timestamp-border-mode", "Draw timestamp text with a border instead of the default rectangle.", false)
    .option("--timestamp-border-size <n>", "Size of the timestamp border in pixels (used only with --timestamp-border-mode).", (v) => Number(v), Number(cfg.timestamp_border_size))
    .option("--capture-alpha <n>", "Alpha channel value for the captures (0-255). Defaults to 255 (opaque)", (v) => Number(v), Number(cfg.capture_alpha))
    .option("--list-template-attributes", "List exposed metadata template attributes.", false)
    .option("--frame-type <type>", "Frame type passed to ffmpeg select filter. One of ('I','B','P','key').", String, cfg.frame_type ?? undefined)
    .option("--interval <interval>", "Capture frames at specified interval (e.g. '5m', '3 minutes 5 seconds').", validateInterval)
    .option("--ignore-errors", "Ignore any error encountered while processing files recursively and continue.", false)
    .option("--no-overwrite", "Do not overwrite output file if it already exists.", false)
    .option("--exclude-extensions <csv>", "Do not process files that end with the given extensions.", parseCommaSeparatedStrings, [])
    .option("--fast", "Fast mode. Prioritize speed over quality.", false)
    .option("-O, --thumbnail-output <dir>", "Save thumbnail files to the specified output directory.")
    .option("-S, --actual-size", "Make thumbnails of actual size (1:1 video resolution).", false)
    .option(
      "--timestamp-format <fmt>",
      "Use specified timestamp format. Default: '{TIME}'",
      "{TIME}",
    );

  program.allowUnknownOption(false);
  program.parse(argv);

  const opts = program.opts();
  const filenames = program.args;

  if (opts.listTemplateAttributes) {
    listTemplateAttributes();
    return;
  }

  // Expand inputs similarly to Python behavior
  const expanded = [];
  for (const input of filenames) {
    if (looksLikeUrl(input)) {
      expanded.push(input);
      continue;
    }

    if (await isDirectory(input)) {
      const entries = await fs.readdir(input);
      for (const e of entries) {
        const abs = path.join(input, e);
        if (!(await isDirectory(abs))) expanded.push(abs);
      }
      continue;
    }

    // Glob patterns
    const matches = await fg(input, {
      caseSensitiveMatch: false,
      onlyFiles: true,
      suppressErrors: true,
    });
    if (matches.length === 0) expanded.push(input);
    else expanded.push(...matches);
  }

  // Recursive mode: walk directories
  const toProcess = [];
  if (opts.recursive) {
    const walk = async (p) => {
      const entries = await fs.readdir(p, { withFileTypes: true });
      for (const ent of entries) {
        const abs = path.join(p, ent.name);
        if (ent.isDirectory()) {
          await walk(abs);
        } else {
          toProcess.push(abs);
        }
      }
    };
    for (const p of expanded) {
      if (await isDirectory(p)) await walk(p);
      else toProcess.push(p);
    }
  } else {
    toProcess.push(...expanded);
  }

  for (const inputPath of toProcess) {
    const processOne = async () => {
      if (!looksLikeUrl(inputPath) && !(await fileExists(inputPath))) {
        if (opts.ignoreErrors) {
          console.warn(`File does not exist, skipping: ${inputPath}`);
          return;
        }
        errorExit(`File does not exist: ${inputPath}`);
      }

      if (!looksLikeUrl(inputPath)) {
        const ext = inputPath.toLowerCase().split(".").pop();
        if (ext && opts.excludeExtensions.includes(ext)) {
          console.warn(`[WARN] Excluded extension ${ext}. Skipping.`);
          return;
        }
      }

      const outputPath = await resolveOutputPath(opts.output, inputPath, opts.format);
      if (opts.noOverwrite && (await fileExists(outputPath))) {
        console.log(`[INFO] contact-sheet already exists, skipping: ${outputPath}`);
        return;
      }

      if (opts.interval && opts.manual) errorExit("Cannot use --interval and --manual at the same time.");
      if (opts.width !== DEFAULT_CONTACT_SHEET_WIDTH && opts.actualSize) {
        errorExit("Cannot use --width and --actual-size at the same time.");
      }

      if (opts.delayPercent != null) {
        opts.startDelayPercent = opts.delayPercent;
        opts.endDelayPercent = opts.delayPercent;
      }

      // If user passed an output directory, ensure it exists.
      if (opts.output && (await isDirectory(opts.output))) await ensureDir(opts.output);

      console.log(`Processing ${inputPath}...`);
      await processFile(inputPath, { ...opts, outputPath }, cfg);
    };

    try {
      await processOne();
    } catch (e) {
      if (e instanceof VcsiError) {
        console.error(`[ERROR] ${e.message}`);
        process.exitCode = e.exitCode ?? 1;
        if (!opts.ignoreErrors) throw e;
        console.warn(`[WARN]: failed to process ${inputPath} ... skipping.`);
        continue;
      }
      if (!opts.ignoreErrors) throw e;
      console.warn(`[WARN]: failed to process ${inputPath} ... skipping.`);
    }
  }
}

main(process.argv).catch((err) => {
  console.error(`[FATAL] ${err.message}`);
  process.exit(1);
});

