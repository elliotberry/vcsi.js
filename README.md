# vcsi

Create video contact sheets (thumbnail grids) from local files or URLs. The tool probes media with `ffprobe`, samples frames with `ffmpeg`, and assembles a single image using `@napi-rs/canvas`.

## Highlights
- Auto-selects sharp, color-varied frames; supports interval- or manual timestamp-driven captures.
- Customizable grid, spacing, sizing, fonts, colors, timestamp styling, and header metadata (Nunjucks templates).
- Recursive directory processing, output directory support, safe `--no-overwrite`, and optional thumbnail export.
- Works with local files, glob patterns, directories, or HTTP/HTTPS/file URLs.

## Requirements
- Node.js >= 20
- `ffmpeg` and `ffprobe` available on `PATH`
- npm (or pnpm/yarn) to install dependencies

## Install
```bash
git clone https://github.com/<your-org>/vcsi.git
cd vcsi
npm install
```

The package declares a `vcsi` bin entry; from the repo you can run the CLI directly:
```bash
node index.js --help
```

## Quick start
```bash
# Basic contact sheet (1500px wide, 4x4 grid)
node index.js video.mp4

# Larger grid with timestamps
node index.js -g 5x4 --show-timestamp video.mp4

# Interval-based sampling (grid inferred when set to 0)
node index.js --interval "2m" --grid 0x0 video.mp4

# Manual timestamps (grid inferred)
node index.js --manual "00:10,01:00,02:30" --grid 0x0 video.mp4

# Recursive processing into an output directory, skipping failures
node index.js --recursive --ignore-errors --output ./out ~/Videos
```

## Common options
- `-o, --output <file|dir>`: Save result to file or directory (directory auto-names per input).
- `-w, --width <px>`: Final contact sheet width (default 1500). Mutually exclusive with `--actual-size`.
- `-g, --grid <mxn>`: Grid columns x rows (default 4x4). Use `0` for either dimension to auto-calc with `--interval`/`--manual`.
- `--grid-spacing / --grid-horizontal-spacing / --grid-vertical-spacing`: Pixel spacing.
- `-s, --num-samples <n>`: Frames to sample before picking the sharpest set.
- `-t, --show-timestamp`: Render timestamps on captures.
- `--timestamp-position <pos>`: One of `north|south|east|west|ne|nw|se|sw|center` (default `se`).
- `--timestamp-format <fmt>`: Defaults to `{TIME}`; placeholders described below.
- `--metadata-position <top|bottom|hidden>` and `--template <path>`: Control header placement/content.
- `--background-color`, `--metadata-font-color`, `--timestamp-*`: Hex color controls.
- `--format <png|jpg|webp>` and `--quality <0-100>`: Output format and quality.
- `-a, --accurate`: More accurate captures (slower); tweak with `--accurate-delay-seconds`.
- `--fast`: Prioritize speed (uses JPEG captures, skips sharpness scoring).
- `-r, --recursive`: Walk directories; combine with `--ignore-errors` and `--exclude-extensions`.
- `-O, --thumbnail-output <dir>`: Copy individual thumbnails alongside the sheet.
- `--actual-size`: Use native video resolution per capture (ignores `--width`).
- `--list-template-attributes`: Print available template variables.
- `--no-overwrite`: Skip if output already exists.

## Templates and metadata
- Default header template:
  ```
  {{filename}}
  File size: {{size}}
  Duration: {{duration}}
  Dimensions: {{sample_width}}x{{sample_height}}
  ```
- Custom templates use Nunjucks; call `--list-template-attributes` to see all variables exposed by `MediaInfo` (e.g., `video_codec`, `frame_rate`, `display_width`, `size_bytes`, etc.).
- Timestamp text supports placeholders: `{TIME}`, `{DURATION}`, `{THUMBNAIL_NUMBER}`, `{H}{M}{S}{c}{m}` and duration-prefixed variants (`dH`, `dM`, `dS`, `dc`, `dm`).

## Configuration file
Defaults are loaded from `~/.config/vcsi.json` (section `vcsi`). Any key from `Config.defaults()` can be overridden. Example:
```json
{
  "vcsi": {
    "contact_sheet_width": 1800,
    "grid_size": { "x": 5, "y": 4 },
    "metadata_position": "top",
    "format": "png",
    "quality": 90,
    "timestamp_font_color": "ffffff",
    "background_color": "000000",
    "fallback_fonts": ["/System/Library/Fonts/Supplemental/Arial.ttf"]
  }
}
```

## Notes
- Inputs can be local paths, glob patterns, directories, or URLs (`http`, `https`, `file`).
- When `--interval` or `--manual` is used with `--grid 0x0`, the grid size auto-expands to fit all captures.
- `--actual-size` overrides computed sizing; omit `--width` when using it.
- Fonts: `DejaVuSans.ttf` is bundled and used by default; you can point to other TTFs or supply `fallback_fonts` in config.

## Development
- Run tests: `npm test` (uses Node’s built-in test runner).
- Linting: not configured; rely on `npm test` and Node 20.
- License: MIT
