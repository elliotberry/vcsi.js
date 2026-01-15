export const DEFAULT_CONFIG_SECTION = "vcsi";
export const DEFAULT_CONFIG_FILE = `${process.env.HOME ?? ""}/.config/vcsi.json`;

export const DEFAULT_METADATA_FONT_SIZE = 16;
export const DEFAULT_TIMESTAMP_FONT_SIZE = 12;

const LOCAL_DEJAVU_FONT_PATH = decodeURIComponent(new URL("../DejaVuSans.ttf", import.meta.url).pathname);

export const DEFAULT_METADATA_FONT = LOCAL_DEJAVU_FONT_PATH;

export const DEFAULT_TIMESTAMP_FONT = LOCAL_DEJAVU_FONT_PATH;

export const FALLBACK_FONTS = [];

export const DEFAULT_CONTACT_SHEET_WIDTH = 1500;
export const DEFAULT_DELAY_PERCENT = null;
export const DEFAULT_START_DELAY_PERCENT = 7;
export const DEFAULT_END_DELAY_PERCENT = DEFAULT_START_DELAY_PERCENT;
export const DEFAULT_GRID_SPACING = null;
export const DEFAULT_GRID_HORIZONTAL_SPACING = 5;
export const DEFAULT_GRID_VERTICAL_SPACING = DEFAULT_GRID_HORIZONTAL_SPACING;
export const DEFAULT_METADATA_POSITION = "top"; // top|bottom|hidden
export const DEFAULT_METADATA_FONT_COLOR = "ffffff";
export const DEFAULT_BACKGROUND_COLOR = "000000";
export const DEFAULT_TIMESTAMP_FONT_COLOR = "ffffff";
export const DEFAULT_TIMESTAMP_BACKGROUND_COLOR = "000000aa";
export const DEFAULT_TIMESTAMP_BORDER_COLOR = "000000";
export const DEFAULT_TIMESTAMP_BORDER_SIZE = 1;
export const DEFAULT_ACCURATE_DELAY_SECONDS = 1;
export const DEFAULT_METADATA_MARGIN = 10;
export const DEFAULT_METADATA_HORIZONTAL_MARGIN = DEFAULT_METADATA_MARGIN;
export const DEFAULT_METADATA_VERTICAL_MARGIN = DEFAULT_METADATA_MARGIN;
export const DEFAULT_CAPTURE_ALPHA = 255;
export const DEFAULT_GRID_SIZE = { x: 4, y: 4 };
export const DEFAULT_TIMESTAMP_HORIZONTAL_PADDING = 3;
export const DEFAULT_TIMESTAMP_VERTICAL_PADDING = 3;
export const DEFAULT_TIMESTAMP_HORIZONTAL_MARGIN = 5;
export const DEFAULT_TIMESTAMP_VERTICAL_MARGIN = 5;
export const DEFAULT_IMAGE_QUALITY = 100;
export const DEFAULT_IMAGE_FORMAT = "jpg";
export const DEFAULT_TIMESTAMP_POSITION = "se"; // one of: north|south|east|west|ne|nw|se|sw|center
export const DEFAULT_FRAME_TYPE = null; // I|P|B|key|null
export const DEFAULT_INTERVAL = null;

export const VALID_TIMESTAMP_POSITIONS = [
  "north",
  "south",
  "east",
  "west",
  "ne",
  "nw",
  "se",
  "sw",
  "center",
];

export const VALID_METADATA_POSITIONS = ["top", "bottom", "hidden"];

