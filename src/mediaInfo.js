import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  humanReadableSize,
  basenameFromFfprobeFilename,
  errorExit,
} from "./util.js";
import { prettyDuration } from "./parsers.js";

const execFileAsync = promisify(execFile);

function parseFfprobeDurationValue(v) {
  if (v == null) return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const s = String(v).trim();
  if (!s.length) return null;
  // plain seconds (e.g. "634.533333")
  const asFloat = Number.parseFloat(s);
  if (Number.isFinite(asFloat) && /^[0-9]+(\.[0-9]+)?$/.test(s)) return asFloat;

  // tag-style timecode (e.g. "00:00:09.040000000")
  const m = s.match(/^(\d+):(\d+):(\d+)(?:\.(\d+))?$/);
  if (m) {
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    const ss = Number(m[3]);
    const frac = m[4] ? Number(`0.${m[4]}`) : 0;
    if ([hh, mm, ss, frac].every((n) => Number.isFinite(n))) {
      return hh * 3600 + mm * 60 + ss + frac;
    }
  }
  return null;
}

function parseRate(rate) {
  if (!rate) return null;
  const s = String(rate);
  const [aS, bS] = s.split("/");
  const a = Number.parseFloat(aS);
  const b = bS != null ? Number.parseFloat(bS) : 1;
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  return a / b;
}

export class MediaInfo {
  constructor(ffprobeDict) {
    this.ffprobeDict = ffprobeDict;
    this.findVideoStream();
    this.findAudioStream();
    this.computeDisplayResolution();
    this.computeFormat();
    this.parseAttributes();
  }

  static async probe(pathOrUrl) {
    const args = [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      "--",
      pathOrUrl,
    ];
    try {
      const { stdout } = await execFileAsync("ffprobe", args, {
        maxBuffer: 10 * 1024 * 1024,
      });
      return new MediaInfo(JSON.parse(stdout));
    } catch (e) {
      if (e?.code === "ENOENT") {
        errorExit(
          "Could not find 'ffprobe' executable. Please make sure ffmpeg/ffprobe is installed and is in your PATH.",
        );
      }
      throw e;
    }
  }

  findVideoStream() {
    this.video_stream = undefined;
    for (const stream of this.ffprobeDict?.streams ?? []) {
      if (stream?.codec_type === "video") {
        this.video_stream = stream;
        break;
      }
    }
  }

  findAudioStream() {
    this.audio_stream = undefined;
    for (const stream of this.ffprobeDict?.streams ?? []) {
      if (stream?.codec_type === "audio") {
        this.audio_stream = stream;
        break;
      }
    }
  }

  computeDisplayResolution() {
    const vs = this.video_stream ?? {};
    this.sample_width = Number.parseInt(vs.width ?? "0", 10);
    this.sample_height = Number.parseInt(vs.height ?? "0", 10);

    let rotation;
    try {
      rotation = Number.parseInt(vs.tags?.rotate ?? "", 10);
      if (!Number.isFinite(rotation)) rotation = undefined;
    } catch {
      rotation = undefined;
    }

    if (rotation === 90 || rotation === 270) {
      [this.sample_width, this.sample_height] = [this.sample_height, this.sample_width];
    }

    const sar = vs.sample_aspect_ratio ?? "1:1";
    if (sar === "1:1") {
      this.display_width = this.sample_width;
      this.display_height = this.sample_height;
    } else {
      const [swS, shS] = String(sar).split(":");
      const sw = Number.parseInt(swS ?? "1", 10);
      const sh = Number.parseInt(shS ?? "1", 10);
      this.display_width = Math.floor((this.sample_width * sw) / sh);
      this.display_height = this.sample_height;
    }

    if (this.display_width === 0) this.display_width = this.sample_width;
    if (this.display_height === 0) this.display_height = this.sample_height;
  }

  computeFormat() {
    const formatDict = this.ffprobeDict?.format ?? {};

    // Try stream duration first, then format duration
    let durationSeconds = parseFfprobeDurationValue(this.video_stream?.duration);
    if (durationSeconds == null) durationSeconds = parseFfprobeDurationValue(formatDict.duration);
    if (durationSeconds == null) durationSeconds = parseFfprobeDurationValue(this.video_stream?.tags?.DURATION);
    if (durationSeconds == null) durationSeconds = parseFfprobeDurationValue(formatDict.tags?.DURATION);

    // Fallback: derive from frames / frame rate if possible.
    if (durationSeconds == null) {
      const nbFrames = this.video_stream?.nb_frames != null ? Number(this.video_stream.nb_frames) : null;
      const fps = parseRate(this.video_stream?.avg_frame_rate) ?? parseRate(this.video_stream?.r_frame_rate);
      if (Number.isFinite(nbFrames) && Number.isFinite(fps) && fps > 0) {
        durationSeconds = nbFrames / fps;
      }
    }

    if (durationSeconds == null || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      errorExit(
        "Could not determine media duration from ffprobe output. Is this a valid video file?",
      );
    }
    this.duration_seconds = durationSeconds;
    this.duration = prettyDuration(durationSeconds);

    const ffName = String(formatDict.filename ?? "");
    this.filename = basenameFromFfprobeFilename(ffName);
    this.file_path = ffName;

    this.size_bytes = Number.parseInt(formatDict.size ?? "0", 10);
    this.size = humanReadableSize(this.size_bytes);
  }

  desiredSize(width) {
    const ratio = width / Number(this.display_width);
    const desiredHeight = Math.floor(this.display_height * ratio);
    return { width, height: desiredHeight };
  }

  parseAttributes() {
    const vs = this.video_stream ?? {};
    this.video_codec = vs.codec_name ?? null;
    this.video_codec_long = vs.codec_long_name ?? null;
    this.video_bit_rate = vs.bit_rate != null ? Number.parseInt(vs.bit_rate, 10) : null;
    this.sample_aspect_ratio = vs.sample_aspect_ratio ?? null;
    this.display_aspect_ratio = vs.display_aspect_ratio ?? null;

    // avg_frame_rate like "24000/1001"
    try {
      const fr = String(vs.avg_frame_rate ?? "");
      const splits = fr.split("/");
      let n;
      if (splits.length === 2) {
        const a = Number.parseInt(splits[0], 10);
        const b = Number.parseInt(splits[1], 10);
        n = b === 0 ? NaN : a / b;
      } else {
        n = Number.parseInt(fr, 10);
      }
      this.frame_rate = Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null;
    } catch {
      this.frame_rate = null;
    }

    const as = this.audio_stream ?? {};
    this.audio_codec = as.codec_name ?? null;
    this.audio_codec_long = as.codec_long_name ?? null;
    this.audio_sample_rate = as.sample_rate != null ? Number.parseInt(as.sample_rate, 10) : null;
    this.audio_bit_rate = as.bit_rate != null ? Number.parseInt(as.bit_rate, 10) : null;
  }

  templateAttributes() {
    return {
      size: this.size,
      size_bytes: this.size_bytes,
      filename: this.filename,
      file_path: this.file_path,
      duration: this.duration,
      sample_width: this.sample_width,
      sample_height: this.sample_height,
      display_width: this.display_width,
      display_height: this.display_height,
      video_codec: this.video_codec,
      video_codec_long: this.video_codec_long,
      video_bit_rate: this.video_bit_rate,
      display_aspect_ratio: this.display_aspect_ratio,
      sample_aspect_ratio: this.sample_aspect_ratio,
      audio_codec: this.audio_codec,
      audio_codec_long: this.audio_codec_long,
      audio_sample_rate: this.audio_sample_rate,
      audio_bit_rate: this.audio_bit_rate,
      frame_rate: this.frame_rate,
    };
  }

  static listTemplateAttributes() {
    return [
      { name: "size", description: "File size (pretty format)", example: "128.3 MiB" },
      { name: "size_bytes", description: "File size (bytes)", example: "4662788373" },
      { name: "filename", description: "File name", example: "video.mkv" },
      { name: "file_path", description: "Full file path", example: "/home/user/vids/video.mkv" },
      { name: "duration", description: "Duration (pretty format)", example: "03:07" },
      { name: "sample_width", description: "Sample width (pixels)", example: "1920" },
      { name: "sample_height", description: "Sample height (pixels)", example: "1080" },
      { name: "display_width", description: "Display width (pixels)", example: "1920" },
      { name: "display_height", description: "Display height (pixels)", example: "1080" },
      { name: "video_codec", description: "Video codec", example: "h264" },
      {
        name: "video_codec_long",
        description: "Video codec (long name)",
        example: "H.264 / AVC / MPEG-4 AVC / MPEG-4 part 10",
      },
      { name: "video_bit_rate", description: "Video bitrate", example: "4000" },
      { name: "display_aspect_ratio", description: "Display aspect ratio", example: "16:9" },
      { name: "sample_aspect_ratio", description: "Sample aspect ratio", example: "1:1" },
      { name: "audio_codec", description: "Audio codec", example: "aac" },
      {
        name: "audio_codec_long",
        description: "Audio codec (long name)",
        example: "AAC (Advanced Audio Coding)",
      },
      { name: "audio_sample_rate", description: "Audio sample rate (Hz)", example: "44100" },
      { name: "audio_bit_rate", description: "Audio bit rate (bits/s)", example: "192000" },
      { name: "frame_rate", description: "Frame rate (frames/s)", example: "23.974" },
    ];
  }
}

