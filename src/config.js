import fs from "node:fs/promises";
import {
  DEFAULT_CONFIG_FILE,
  DEFAULT_CONFIG_SECTION,
  DEFAULT_METADATA_FONT_SIZE,
  DEFAULT_METADATA_FONT,
  DEFAULT_TIMESTAMP_FONT_SIZE,
  DEFAULT_TIMESTAMP_FONT,
  FALLBACK_FONTS,
  DEFAULT_CONTACT_SHEET_WIDTH,
  DEFAULT_DELAY_PERCENT,
  DEFAULT_START_DELAY_PERCENT,
  DEFAULT_END_DELAY_PERCENT,
  DEFAULT_GRID_SPACING,
  DEFAULT_GRID_HORIZONTAL_SPACING,
  DEFAULT_GRID_VERTICAL_SPACING,
  DEFAULT_METADATA_POSITION,
  DEFAULT_METADATA_FONT_COLOR,
  DEFAULT_BACKGROUND_COLOR,
  DEFAULT_TIMESTAMP_FONT_COLOR,
  DEFAULT_TIMESTAMP_BACKGROUND_COLOR,
  DEFAULT_TIMESTAMP_BORDER_COLOR,
  DEFAULT_TIMESTAMP_BORDER_SIZE,
  DEFAULT_ACCURATE_DELAY_SECONDS,
  DEFAULT_METADATA_MARGIN,
  DEFAULT_METADATA_HORIZONTAL_MARGIN,
  DEFAULT_METADATA_VERTICAL_MARGIN,
  DEFAULT_CAPTURE_ALPHA,
  DEFAULT_GRID_SIZE,
  DEFAULT_TIMESTAMP_HORIZONTAL_PADDING,
  DEFAULT_TIMESTAMP_VERTICAL_PADDING,
  DEFAULT_TIMESTAMP_HORIZONTAL_MARGIN,
  DEFAULT_TIMESTAMP_VERTICAL_MARGIN,
  DEFAULT_IMAGE_QUALITY,
  DEFAULT_IMAGE_FORMAT,
  DEFAULT_TIMESTAMP_POSITION,
  DEFAULT_FRAME_TYPE,
  DEFAULT_INTERVAL,
} from "./constants.js";
import { parseCommaSeparatedStrings } from "./parsers.js";

export class Config {
  static defaults() {
    return {
      metadata_font_size: DEFAULT_METADATA_FONT_SIZE,
      metadata_font: DEFAULT_METADATA_FONT,
      timestamp_font_size: DEFAULT_TIMESTAMP_FONT_SIZE,
      timestamp_font: DEFAULT_TIMESTAMP_FONT,
      fallback_fonts: FALLBACK_FONTS,
      contact_sheet_width: DEFAULT_CONTACT_SHEET_WIDTH,
      delay_percent: DEFAULT_DELAY_PERCENT,
      start_delay_percent: DEFAULT_START_DELAY_PERCENT,
      end_delay_percent: DEFAULT_END_DELAY_PERCENT,
      grid_spacing: DEFAULT_GRID_SPACING,
      grid_horizontal_spacing: DEFAULT_GRID_HORIZONTAL_SPACING,
      grid_vertical_spacing: DEFAULT_GRID_VERTICAL_SPACING,
      metadata_position: DEFAULT_METADATA_POSITION,
      metadata_font_color: DEFAULT_METADATA_FONT_COLOR,
      background_color: DEFAULT_BACKGROUND_COLOR,
      timestamp_font_color: DEFAULT_TIMESTAMP_FONT_COLOR,
      timestamp_background_color: DEFAULT_TIMESTAMP_BACKGROUND_COLOR,
      timestamp_border_color: DEFAULT_TIMESTAMP_BORDER_COLOR,
      timestamp_border_size: DEFAULT_TIMESTAMP_BORDER_SIZE,
      accurate_delay_seconds: DEFAULT_ACCURATE_DELAY_SECONDS,
      metadata_margin: DEFAULT_METADATA_MARGIN,
      metadata_horizontal_margin: DEFAULT_METADATA_HORIZONTAL_MARGIN,
      metadata_vertical_margin: DEFAULT_METADATA_VERTICAL_MARGIN,
      capture_alpha: DEFAULT_CAPTURE_ALPHA,
      grid_size: DEFAULT_GRID_SIZE,
      timestamp_horizontal_padding: DEFAULT_TIMESTAMP_HORIZONTAL_PADDING,
      timestamp_vertical_padding: DEFAULT_TIMESTAMP_VERTICAL_PADDING,
      timestamp_horizontal_margin: DEFAULT_TIMESTAMP_HORIZONTAL_MARGIN,
      timestamp_vertical_margin: DEFAULT_TIMESTAMP_VERTICAL_MARGIN,
      quality: DEFAULT_IMAGE_QUALITY,
      format: DEFAULT_IMAGE_FORMAT,
      timestamp_position: DEFAULT_TIMESTAMP_POSITION,
      frame_type: DEFAULT_FRAME_TYPE,
      interval: DEFAULT_INTERVAL,
    };
  }

  static async load(filename = DEFAULT_CONFIG_FILE) {
    const defaults = Config.defaults();
    if (!filename) return defaults;
    try {
      await fs.access(filename);
    } catch {
      return defaults;
    }

    let parsed = {};
    try {
      parsed = JSON.parse(await fs.readFile(filename, "utf8"));
    } catch {
      return defaults;
    }

    const section = parsed?.[DEFAULT_CONFIG_SECTION] ?? parsed ?? {};

    const out = { ...defaults };
    for (const [k, v] of Object.entries(section)) {
      out[k] = v;
    }

    if (section.fallback_fonts != null) {
      if (Array.isArray(section.fallback_fonts)) {
        out.fallback_fonts = section.fallback_fonts;
      } else if (typeof section.fallback_fonts === "string") {
        out.fallback_fonts = parseCommaSeparatedStrings(section.fallback_fonts);
      }
    }

    return out;
  }
}

