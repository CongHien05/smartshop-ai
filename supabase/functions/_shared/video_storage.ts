import { createClient } from "@supabase/supabase-js";
import {
  DEFAULT_MEDIA_BUCKET,
  SIGNED_DOWNLOAD_TTL_SECONDS,
  StorageUnavailableError,
  UPLOAD_SESSION_TTL_SECONDS,
} from "./storage.ts";

export const ALLOWED_VIDEO_MIME = "video/mp4" as const;
export const MAX_VIDEO_BYTES = 50_000_000; // 50 MB decimal (API §12.1, Spec Q1)
export const MAX_VIDEO_DURATION_MS = 60_000; // 60 seconds (API §12.1, Spec Q1)
export const VIDEO_UPLOAD_TTL_SECONDS = UPLOAD_SESSION_TTL_SECONDS; // 30 minutes
export const VIDEO_PLAYBACK_TTL_SECONDS = SIGNED_DOWNLOAD_TTL_SECONDS; // 5 minutes

export const MAX_MOOV_BYTES = 2_000_000; // Q1 bounded metadata read
export const MAX_VERIFICATION_READ_BYTES = 2_000_000; // Q1 decimal bytes
export const MAX_VERIFICATION_RANGE_READS = 8;
export const DEFAULT_VERIFY_TIMEOUT_MS = 5_000;
const MAX_FIRST_SAMPLE_PROBE_BYTES = 65_536;
const MAX_SAMPLE_REGION_BYTES = 393_216; // 384 KiB coalesced window cap per Q1 sample region (head/mid/tail)
const MAX_TOP_LEVEL_BOXES = 256;
const MAX_NESTED_BOXES = 512;
const MAX_TRACK_SAMPLES = 36_000; // <= 60s * 600 samples/sec
const MAX_TRACK_CHUNKS = 36_000;

const ALLOWED_MP4_BRANDS = new Set([
  "isom",
  "iso2",
  "iso3",
  "iso4",
  "iso5",
  "iso6",
  "mp41",
  "mp42",
  "avc1",
  "M4V ",
  "dash",
  "msnv",
]);

const ALLOWED_VIDEO_CODECS = new Set(["avc1", "avc3"]);
const ALLOWED_AUDIO_CODECS = new Set(["mp4a"]);
// ISO/IEC 14496-1 objectTypeIndication values for AAC audio.
const ALLOWED_AAC_OBJECT_TYPES = new Set([0x40, 0x66, 0x67, 0x68]);

export function isAllowedVideoMime(
  value: string,
): value is typeof ALLOWED_VIDEO_MIME {
  return value === ALLOWED_VIDEO_MIME;
}

export function parseDeclaredSizeFromVideoPath(
  storagePath: string,
): number | null {
  const match = /^videos\/[a-f0-9-]{36}\/[a-f0-9-]{36}\/(\d+)\.mp4$/i.exec(
    storagePath,
  );
  if (!match) return null;
  const size = Number(match[1]);
  if (!Number.isSafeInteger(size) || size < 1 || size > MAX_VIDEO_BYTES) {
    return null;
  }
  return size;
}

// UploadGrant has no extra fields. The scoped URL carries TUS destination metadata;
// clients remove these query parameters from the endpoint and use them as Upload-Metadata.
function tusDestinationUrl(
  base: string,
  bucket: string,
  objectPath: string,
): string {
  const url = new URL(
    `${base.replace(/\/+$/, "")}/storage/v1/upload/resumable`,
  );
  url.searchParams.set("bucketName", bucket);
  url.searchParams.set("objectName", objectPath);
  return url.href;
}

export type TusUploadGrant = {
  transport: "tus";
  upload_url: string;
  upload_token: string;
  expires_at: string;
};

export type InspectedVideoObject =
  | { exists: false }
  | {
    exists: true;
    sizeBytes: number;
    readRange(start: number, endInclusive: number): Promise<Uint8Array>;
  };

export interface VideoStorageAdapter {
  createSignedTusUpload(
    objectPath: string,
    expiresAtIso: string,
  ): Promise<TusUploadGrant>;
  inspectVideoObject(objectPath: string): Promise<InspectedVideoObject>;
  createSignedPlayback(
    objectPath: string,
    ttlSeconds?: number,
  ): Promise<{ url: string; expires_at: string }>;
}

export type Mp4VerificationResult =
  | {
    valid: true;
    sizeBytes: number;
    durationMs: number;
    contentType: typeof ALLOWED_VIDEO_MIME;
    videoCodec: string;
    audioCodec: string | null;
  }
  | {
    valid: false;
    reason: string;
  };

function readFourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3],
  );
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint24BE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] << 16) |
    (bytes[offset + 1] << 8) |
    bytes[offset + 2]
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readUint64BE(bytes: Uint8Array, offset: number): bigint {
  const high = BigInt(readUint32BE(bytes, offset));
  const low = BigInt(readUint32BE(bytes, offset + 4));
  return (high << 32n) | low;
}

function durationToCeilMs(duration: bigint, timescale: bigint): number | null {
  if (timescale <= 0n || duration <= 0n) return null;
  const ms = (duration * 1000n + timescale - 1n) / timescale;
  if (ms > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(ms);
}

type BoxHeader = {
  type: string;
  start: number;
  headerSize: number;
  size: number;
  end: number;
};

type ByteInterval = {
  start: number;
  endExclusive: number;
};

function parseBoxHeader(
  bytes: Uint8Array,
  offset: number,
  containerEnd: number,
): BoxHeader | null {
  if (offset + 8 > containerEnd || offset + 8 > bytes.byteLength) return null;
  const rawSize = readUint32BE(bytes, offset);
  const type = readFourCC(bytes, offset + 4);
  let headerSize = 8;
  let size = rawSize;
  if (rawSize === 1) {
    if (offset + 16 > containerEnd || offset + 16 > bytes.byteLength) {
      return null;
    }
    const large = readUint64BE(bytes, offset + 8);
    if (large < 16n || large > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    headerSize = 16;
    size = Number(large);
  } else if (rawSize === 0) {
    size = containerEnd - offset;
  } else if (rawSize < 8) {
    return null;
  }
  const end = offset + size;
  if (end > containerEnd || end > bytes.byteLength) return null;
  return { type, start: offset, headerSize, size, end };
}

function parseChildBoxes(
  bytes: Uint8Array,
  start: number,
  end: number,
): BoxHeader[] | null {
  const boxes: BoxHeader[] = [];
  let offset = start;
  while (offset < end) {
    if (boxes.length >= MAX_NESTED_BOXES) return null;
    const box = parseBoxHeader(bytes, offset, end);
    if (!box) return null;
    boxes.push(box);
    offset = box.end;
  }
  return offset === end ? boxes : null;
}

function parseFtyp(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 16) return false;
  const majorBrand = readFourCC(bytes, 8);
  if (ALLOWED_MP4_BRANDS.has(majorBrand)) return true;
  for (let offset = 16; offset + 4 <= bytes.byteLength; offset += 4) {
    const compat = readFourCC(bytes, offset);
    if (ALLOWED_MP4_BRANDS.has(compat)) return true;
  }
  return false;
}

function parseMvhdTiming(
  bytes: Uint8Array,
  box: BoxHeader,
): { timescale: bigint; duration: bigint; durationMs: number } | null {
  const bodyStart = box.start + box.headerSize;
  const bodyLen = box.end - bodyStart;
  if (bodyLen < 20) return null;
  const version = bytes[bodyStart];
  let timescale: bigint;
  let duration: bigint;
  if (version === 0) {
    timescale = BigInt(readUint32BE(bytes, bodyStart + 12));
    duration = BigInt(readUint32BE(bytes, bodyStart + 16));
  } else if (version === 1) {
    if (bodyLen < 32) return null;
    timescale = BigInt(readUint32BE(bytes, bodyStart + 20));
    duration = readUint64BE(bytes, bodyStart + 24);
  } else {
    return null;
  }
  const durationMs = durationToCeilMs(duration, timescale);
  if (durationMs === null) return null;
  return { timescale, duration, durationMs };
}

function parseTkhdDurationMs(
  bytes: Uint8Array,
  box: BoxHeader,
  movieTimescale: bigint,
): number | null {
  const bodyStart = box.start + box.headerSize;
  const bodyLen = box.end - bodyStart;
  if (bodyLen < 24) return null;
  const version = bytes[bodyStart];
  let duration: bigint;
  if (version === 0) {
    if (bodyLen < 24) return null;
    duration = BigInt(readUint32BE(bytes, bodyStart + 20));
  } else if (version === 1) {
    if (bodyLen < 36) return null;
    duration = readUint64BE(bytes, bodyStart + 28);
  } else {
    return null;
  }
  if (duration === 0n) return null;
  return durationToCeilMs(duration, movieTimescale);
}

function parseMdhdTiming(
  bytes: Uint8Array,
  box: BoxHeader,
): { timescale: bigint; duration: bigint; durationMs: number } | null {
  const bodyStart = box.start + box.headerSize;
  const bodyLen = box.end - bodyStart;
  if (bodyLen < 20) return null;
  const version = bytes[bodyStart];
  let timescale: bigint;
  let duration: bigint;
  if (version === 0) {
    timescale = BigInt(readUint32BE(bytes, bodyStart + 12));
    duration = BigInt(readUint32BE(bytes, bodyStart + 16));
  } else if (version === 1) {
    if (bodyLen < 32) return null;
    timescale = BigInt(readUint32BE(bytes, bodyStart + 20));
    duration = readUint64BE(bytes, bodyStart + 24);
  } else {
    return null;
  }
  const durationMs = durationToCeilMs(duration, timescale);
  if (durationMs === null) return null;
  return { timescale, duration, durationMs };
}

function parseHdlrType(bytes: Uint8Array, box: BoxHeader): string | null {
  const bodyStart = box.start + box.headerSize;
  if (bodyStart + 12 > box.end) return null;
  return readFourCC(bytes, bodyStart + 8);
}

/**
 * Validates AVCDecoderConfigurationRecord (`avcC`, ISO/IEC 14496-15 §5.2.4.1.1):
 * - configurationVersion === 1, AVCProfileIndication > 0
 * - lengthSizeMinusOne in 0..3 -> returns nalLengthSize (1..4)
 * - >= 1 SPS with NAL unit_type === 7 and non-trivial payload
 * - >= 1 PPS with NAL unit_type === 8
 */
function parseAvcC(
  bytes: Uint8Array,
  avcCBox: BoxHeader,
): { ok: true; nalLengthSize: number } | { ok: false; reason: string } {
  const start = avcCBox.start + avcCBox.headerSize;
  const end = avcCBox.end;
  if (start + 7 > end) return { ok: false, reason: "avcC_truncated" };
  const configVersion = bytes[start];
  const profile = bytes[start + 1];
  const level = bytes[start + 3];
  if (configVersion !== 1 || profile === 0 || level === 0) {
    return { ok: false, reason: "invalid_avcC_header" };
  }
  const nalLengthSize = (bytes[start + 4] & 0x03) + 1;
  const numSps = bytes[start + 5] & 0x1f;
  if (numSps < 1) return { ok: false, reason: "avcC_missing_sps" };

  let pos = start + 6;
  for (let i = 0; i < numSps; i++) {
    if (pos + 2 > end) return { ok: false, reason: "avcC_sps_truncated" };
    const spsLen = readUint16BE(bytes, pos);
    pos += 2;
    if (spsLen < 4 || pos + spsLen > end) {
      return { ok: false, reason: "avcC_invalid_sps_length" };
    }
    const nalHeader = bytes[pos];
    if ((nalHeader & 0x80) !== 0 || (nalHeader & 0x1f) !== 7) {
      return { ok: false, reason: "avcC_invalid_sps_nal" };
    }
    pos += spsLen;
  }

  if (pos + 1 > end) return { ok: false, reason: "avcC_pps_count_truncated" };
  const numPps = bytes[pos++];
  if (numPps < 1) return { ok: false, reason: "avcC_missing_pps" };
  for (let i = 0; i < numPps; i++) {
    if (pos + 2 > end) return { ok: false, reason: "avcC_pps_truncated" };
    const ppsLen = readUint16BE(bytes, pos);
    pos += 2;
    if (ppsLen < 1 || pos + ppsLen > end) {
      return { ok: false, reason: "avcC_invalid_pps_length" };
    }
    const nalHeader = bytes[pos];
    if ((nalHeader & 0x80) !== 0 || (nalHeader & 0x1f) !== 8) {
      return { ok: false, reason: "avcC_invalid_pps_nal" };
    }
    pos += ppsLen;
  }

  return { ok: true, nalLengthSize };
}

/**
 * Inspects an `esds` box for MPEG-4 DecoderConfigDescriptor (tag 0x04)
 * to confirm AAC objectTypeIndication AND audio streamType (0x05).
 */
function hasValidAacEsds(bytes: Uint8Array, esdsBox: BoxHeader): boolean {
  const start = esdsBox.start + esdsBox.headerSize + 4; // skip FullBox version/flags
  if (start >= esdsBox.end) return false;

  let pos = start;
  function readDescrLength(): number | null {
    let length = 0;
    for (let i = 0; i < 4; i++) {
      if (pos >= esdsBox.end) return null;
      const b = bytes[pos++];
      length = (length << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) return length;
    }
    return length;
  }

  while (pos < esdsBox.end) {
    const tag = bytes[pos++];
    const len = readDescrLength();
    if (len === null || pos + len > esdsBox.end) return false;
    if (tag === 0x03) {
      if (len < 3) return false;
      const flags = bytes[pos + 2];
      pos += 3;
      if (flags & 0x80) pos += 2;
      if (flags & 0x40) {
        if (pos >= esdsBox.end) return false;
        const urlLen = bytes[pos++];
        pos += urlLen;
      }
      if (flags & 0x20) pos += 2;
      continue;
    }
    if (tag === 0x04) {
      if (len < 2 || pos + 1 >= esdsBox.end) return false;
      const objectTypeIndication = bytes[pos];
      const streamType = bytes[pos + 1] >>> 2; // top 6 bits; 0x05 = AudioStream
      return (
        ALLOWED_AAC_OBJECT_TYPES.has(objectTypeIndication) &&
        streamType === 0x05
      );
    }
    pos += len;
  }
  return false;
}

function parseStsdEntries(
  bytes: Uint8Array,
  stsdBox: BoxHeader,
  handlerType: "vide" | "soun",
):
  | { ok: true; codec: string; nalLengthSizes: number[] }
  | { ok: false; reason: string } {
  const bodyStart = stsdBox.start + stsdBox.headerSize;
  if (bodyStart + 8 > stsdBox.end) {
    return { ok: false, reason: "stsd_truncated" };
  }
  const entryCount = readUint32BE(bytes, bodyStart + 4);
  if (entryCount < 1 || entryCount > 16) {
    return { ok: false, reason: "stsd_invalid_entry_count" };
  }

  let offset = bodyStart + 8;
  let detectedCodec: string | null = null;
  const nalLengthSizes: number[] = [];

  for (let i = 0; i < entryCount; i++) {
    const entry = parseBoxHeader(bytes, offset, stsdBox.end);
    if (!entry) return { ok: false, reason: "stsd_entry_truncated" };
    const codec = entry.type;

    if (handlerType === "vide") {
      if (!ALLOWED_VIDEO_CODECS.has(codec)) {
        return { ok: false, reason: `unsupported_video_codec:${codec}` };
      }
      const entryBody = entry.start + entry.headerSize;
      const childStart = entryBody + 78;
      if (childStart > entry.end) {
        return { ok: false, reason: "visual_sample_entry_truncated" };
      }
      // VisualSampleEntry width & height sit at entryBody + 24 and + 26 (uint16).
      const width = readUint16BE(bytes, entryBody + 24);
      const height = readUint16BE(bytes, entryBody + 26);
      if (width === 0 || height === 0) {
        return { ok: false, reason: "invalid_video_dimensions" };
      }
      const children = parseChildBoxes(bytes, childStart, entry.end);
      const avcC = children?.find((b) => b.type === "avcC");
      if (!avcC) {
        return { ok: false, reason: "missing_avcC" };
      }
      const parsedAvcC = parseAvcC(bytes, avcC);
      if (!parsedAvcC.ok) return parsedAvcC;
      nalLengthSizes.push(parsedAvcC.nalLengthSize);
    } else {
      if (!ALLOWED_AUDIO_CODECS.has(codec)) {
        return { ok: false, reason: `unsupported_audio_codec:${codec}` };
      }
      const childStart = entry.start + entry.headerSize + 28;
      if (childStart > entry.end) {
        return { ok: false, reason: "audio_sample_entry_truncated" };
      }
      const children = parseChildBoxes(bytes, childStart, entry.end);
      const esds = children?.find((b) => b.type === "esds");
      if (!esds || !hasValidAacEsds(bytes, esds)) {
        return { ok: false, reason: "invalid_aac_esds" };
      }
      nalLengthSizes.push(0);
    }

    detectedCodec ??= codec;
    offset = entry.end;
  }

  return detectedCodec && offset === stsdBox.end
    ? { ok: true, codec: detectedCodec, nalLengthSizes }
    : { ok: false, reason: "stsd_trailing_bytes" };
}

function parseStts(
  bytes: Uint8Array,
  sttsBox: BoxHeader,
): { ok: true; totalSamples: number; totalDelta: bigint } | {
  ok: false;
  reason: string;
} {
  const start = sttsBox.start + sttsBox.headerSize;
  if (start + 8 > sttsBox.end) return { ok: false, reason: "stts_truncated" };
  const entryCount = readUint32BE(bytes, start + 4);
  if (entryCount < 1 || start + 8 + entryCount * 8 !== sttsBox.end) {
    return { ok: false, reason: "stts_invalid_layout" };
  }
  let totalSamples = 0;
  let totalDelta = 0n;
  let pos = start + 8;
  for (let i = 0; i < entryCount; i++) {
    const sampleCount = readUint32BE(bytes, pos);
    const sampleDelta = readUint32BE(bytes, pos + 4);
    if (sampleCount === 0) {
      return { ok: false, reason: "stts_zero_sample_count" };
    }
    totalSamples += sampleCount;
    if (totalSamples > MAX_TRACK_SAMPLES) {
      return { ok: false, reason: "too_many_track_samples" };
    }
    totalDelta += BigInt(sampleCount) * BigInt(sampleDelta);
    pos += 8;
  }
  if (totalSamples < 1 || totalDelta <= 0n) {
    return { ok: false, reason: "stts_zero_duration" };
  }
  return { ok: true, totalSamples, totalDelta };
}

function parseStsz(
  bytes: Uint8Array,
  stszBox: BoxHeader,
  totalFileSize: number,
): { ok: true; sampleSizes: Uint32Array } | { ok: false; reason: string } {
  const start = stszBox.start + stszBox.headerSize;
  if (start + 12 > stszBox.end) return { ok: false, reason: "stsz_truncated" };
  const defaultSize = readUint32BE(bytes, start + 4);
  const sampleCount = readUint32BE(bytes, start + 8);
  if (sampleCount < 1 || sampleCount > MAX_TRACK_SAMPLES) {
    return { ok: false, reason: "stsz_invalid_sample_count" };
  }
  const sizes = new Uint32Array(sampleCount);
  if (defaultSize !== 0) {
    if (defaultSize > totalFileSize || start + 12 !== stszBox.end) {
      return { ok: false, reason: "stsz_invalid_default_size" };
    }
    sizes.fill(defaultSize);
    return { ok: true, sampleSizes: sizes };
  }
  if (start + 12 + sampleCount * 4 !== stszBox.end) {
    return { ok: false, reason: "stsz_table_truncated" };
  }
  let pos = start + 12;
  for (let i = 0; i < sampleCount; i++) {
    const s = readUint32BE(bytes, pos);
    if (s === 0 || s > totalFileSize) {
      return { ok: false, reason: "stsz_invalid_entry_size" };
    }
    sizes[i] = s;
    pos += 4;
  }
  return { ok: true, sampleSizes: sizes };
}

function parseChunkOffsets(
  bytes: Uint8Array,
  box: BoxHeader,
  totalFileSize: number,
): { ok: true; offsets: number[] } | { ok: false; reason: string } {
  const start = box.start + box.headerSize;
  if (start + 8 > box.end) return { ok: false, reason: "stco_truncated" };
  const count = readUint32BE(bytes, start + 4);
  if (count < 1 || count > MAX_TRACK_CHUNKS) {
    return { ok: false, reason: "stco_invalid_chunk_count" };
  }
  const is64 = box.type === "co64";
  const elemSize = is64 ? 8 : 4;
  if (start + 8 + count * elemSize !== box.end) {
    return { ok: false, reason: "stco_table_truncated" };
  }
  const offsets: number[] = new Array(count);
  let pos = start + 8;
  for (let i = 0; i < count; i++) {
    if (is64) {
      const off64 = readUint64BE(bytes, pos);
      if (off64 >= BigInt(totalFileSize)) {
        return { ok: false, reason: "co64_offset_out_of_bounds" };
      }
      offsets[i] = Number(off64);
    } else {
      const off32 = readUint32BE(bytes, pos);
      if (off32 >= totalFileSize) {
        return { ok: false, reason: "stco_offset_out_of_bounds" };
      }
      offsets[i] = off32;
    }
    pos += elemSize;
  }
  return { ok: true, offsets };
}

function isInsideAnyMdat(
  start: number,
  endExclusive: number,
  mdatIntervals: readonly ByteInterval[],
): boolean {
  for (const interval of mdatIntervals) {
    if (start >= interval.start && endExclusive <= interval.endExclusive) {
      return true;
    }
  }
  return false;
}

/**
 * Cross-validates `stsc` + `stco`/`co64` + `stsz` so that:
 * 1. `stsc` maps the exact number of samples in `stsz` across all chunks.
 * 2. Every chunk's `[offset, offset + sum(sampleSizes))` lies completely within
 *    an `mdat` payload interval (never inside `ftyp`/`moov` or past EOF).
 * 3. No chunks within the track overlap each other.
 * Returns the exact byte offset & length of sample 0.
 */
function validateSampleLocations(
  bytes: Uint8Array,
  stscBox: BoxHeader,
  chunkOffsets: readonly number[],
  sampleSizes: Uint32Array,
  mdatIntervals: readonly ByteInterval[],
  totalFileSize: number,
  descriptionCount: number,
):
  | {
    ok: true;
    chunks: ByteInterval[];
    samples: { offset: number; size: number; descriptionIndex: number }[];
  }
  | { ok: false; reason: string } {
  const start = stscBox.start + stscBox.headerSize;
  if (start + 8 > stscBox.end) return { ok: false, reason: "stsc_truncated" };
  const entryCount = readUint32BE(bytes, start + 4);
  if (entryCount < 1 || start + 8 + entryCount * 12 !== stscBox.end) {
    return { ok: false, reason: "stsc_invalid_layout" };
  }

  const stscEntries: {
    firstChunk: number;
    samplesPerChunk: number;
    descriptionIndex: number;
  }[] = [];
  let pos = start + 8;
  let prevFirstChunk = 0;
  for (let i = 0; i < entryCount; i++) {
    const firstChunk = readUint32BE(bytes, pos);
    const samplesPerChunk = readUint32BE(bytes, pos + 4);
    const descrIndex = readUint32BE(bytes, pos + 8);
    if (
      firstChunk < 1 ||
      firstChunk <= prevFirstChunk ||
      firstChunk > chunkOffsets.length ||
      samplesPerChunk < 1 ||
      samplesPerChunk > MAX_TRACK_SAMPLES ||
      descrIndex < 1 || descrIndex > descriptionCount
    ) {
      return { ok: false, reason: "stsc_invalid_entry" };
    }
    if (i === 0 && firstChunk !== 1) {
      return { ok: false, reason: "stsc_must_start_at_chunk_1" };
    }
    stscEntries.push({
      firstChunk,
      samplesPerChunk,
      descriptionIndex: descrIndex - 1,
    });
    prevFirstChunk = firstChunk;
    pos += 12;
  }

  const chunkSpans: ByteInterval[] = [];
  const samples: { offset: number; size: number; descriptionIndex: number }[] =
    [];
  let sampleIdx = 0;
  for (let e = 0; e < stscEntries.length; e++) {
    const firstChunk1 = stscEntries[e].firstChunk;
    const nextChunk1 = e + 1 < stscEntries.length
      ? stscEntries[e + 1].firstChunk
      : chunkOffsets.length + 1;
    const spc = stscEntries[e].samplesPerChunk;

    for (let chunk1 = firstChunk1; chunk1 < nextChunk1; chunk1++) {
      if (sampleIdx + spc > sampleSizes.length) {
        return { ok: false, reason: "stsc_exceeds_stsz_count" };
      }
      let chunkByteLen = 0;
      for (let s = 0; s < spc; s++) {
        chunkByteLen += sampleSizes[sampleIdx + s];
      }
      const chunkStart = chunkOffsets[chunk1 - 1];
      const chunkEnd = chunkStart + chunkByteLen;
      if (
        chunkByteLen <= 0 ||
        chunkEnd > totalFileSize ||
        !isInsideAnyMdat(chunkStart, chunkEnd, mdatIntervals)
      ) {
        return { ok: false, reason: "sample_offset_outside_mdat" };
      }
      chunkSpans.push({ start: chunkStart, endExclusive: chunkEnd });
      let sampleOffset = chunkStart;
      for (let j = 0; j < spc; j++) {
        const size = sampleSizes[sampleIdx + j];
        if (size === 0) return { ok: false, reason: "zero_sample_size" };
        samples.push({
          offset: sampleOffset,
          size,
          descriptionIndex: stscEntries[e].descriptionIndex,
        });
        sampleOffset += size;
      }
      sampleIdx += spc;
    }
  }

  if (sampleIdx !== sampleSizes.length) {
    return { ok: false, reason: "stsc_stsz_sample_count_mismatch" };
  }

  // Ensure chunks do not overlap one another.
  chunkSpans.sort((a, b) => a.start - b.start);
  for (let i = 1; i < chunkSpans.length; i++) {
    if (chunkSpans[i].start < chunkSpans[i - 1].endExclusive) {
      return { ok: false, reason: "overlapping_chunks" };
    }
  }

  return {
    ok: true,
    chunks: chunkSpans,
    samples,
  };
}

function readNalLength(
  bytes: Uint8Array,
  offset: number,
  nalLengthSize: number,
): number {
  if (nalLengthSize === 4) return readUint32BE(bytes, offset);
  if (nalLengthSize === 2) return readUint16BE(bytes, offset);
  if (nalLengthSize === 3) return readUint24BE(bytes, offset);
  return bytes[offset];
}

function verifyH264SampleBuffer(
  buf: Uint8Array,
  nalLengthSize: number,
): { ok: true } | { ok: false; reason: string } {
  const sampleSize = buf.byteLength;
  if (sampleSize < nalLengthSize + 1) {
    return { ok: false, reason: "video_sample_too_small" };
  }
  let pos = 0;
  let nalCount = 0;
  let sawCodedSlice = false;
  while (pos < sampleSize) {
    if (nalCount >= 128 || pos + nalLengthSize + 1 > sampleSize) {
      return { ok: false, reason: "corrupt_h264_nal_framing" };
    }
    const nalLen = readNalLength(buf, pos, nalLengthSize);
    pos += nalLengthSize;
    if (nalLen < 1 || pos + nalLen > sampleSize) {
      return { ok: false, reason: "corrupt_h264_nal_length" };
    }
    const nalHeader = buf[pos];
    const forbiddenBit = nalHeader & 0x80;
    const nalType = nalHeader & 0x1f;
    if (forbiddenBit !== 0 || nalType === 0) {
      return { ok: false, reason: "corrupt_h264_nal_header" };
    }
    if (nalType === 1 || nalType === 5) sawCodedSlice = true;
    pos += nalLen;
    nalCount++;
  }
  if (pos !== sampleSize || !sawCodedSlice) {
    return { ok: false, reason: "missing_h264_coded_slice" };
  }
  return { ok: true };
}

/**
 * Verifies a single video sample's H.264 length-prefixed NAL framing
 * using bounded Range reads (fetches inline up to `inlineReadCap`, or walks
 * 5-byte NAL headers for oversized keyframes within the remaining Q1 budget).
 * Verifies:
 * - Every NAL header has forbidden_zero_bit === 0 and nal_unit_type in 1..31
 * - Length-prefixed NAL units align to exact `sampleSize` without truncation/overrun
 * - Contains at least one coded video slice NAL (type 1 non-IDR or type 5 IDR)
 */
async function verifyH264Sample(
  readExactRange: (start: number, endInclusive: number) => Promise<Uint8Array>,
  sampleOffset: number,
  sampleSize: number,
  nalLengthSize: number,
  inlineReadCap = MAX_FIRST_SAMPLE_PROBE_BYTES,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (sampleSize < nalLengthSize + 1) {
    return { ok: false, reason: "video_sample_too_small" };
  }

  if (sampleSize <= inlineReadCap) {
    const buf = await readExactRange(
      sampleOffset,
      sampleOffset + sampleSize - 1,
    );
    return verifyH264SampleBuffer(buf, nalLengthSize);
  }

  // Oversized keyframe (> inlineReadCap): walk NAL headers via 5-byte Range reads.
  let relPos = 0;
  let nalCount = 0;
  let sawCodedSlice = false;
  while (relPos < sampleSize) {
    if (nalCount >= 128 || relPos + nalLengthSize + 1 > sampleSize) {
      return { ok: false, reason: "corrupt_h264_nal_framing" };
    }
    const hdr = await readExactRange(
      sampleOffset + relPos,
      sampleOffset + relPos + nalLengthSize,
    );
    const nalLen = readNalLength(hdr, 0, nalLengthSize);
    if (nalLen < 1 || relPos + nalLengthSize + nalLen > sampleSize) {
      return { ok: false, reason: "corrupt_h264_nal_length" };
    }
    const nalHeader = hdr[nalLengthSize];
    const forbiddenBit = nalHeader & 0x80;
    const nalType = nalHeader & 0x1f;
    if (forbiddenBit !== 0 || nalType === 0) {
      return { ok: false, reason: "corrupt_h264_nal_header" };
    }
    if (nalType === 1 || nalType === 5) sawCodedSlice = true;
    relPos += nalLengthSize + nalLen;
    nalCount++;
  }
  if (relPos !== sampleSize || !sawCodedSlice) {
    return { ok: false, reason: "missing_h264_coded_slice" };
  }
  return { ok: true };
}

/**
 * Verifies an MP4 file from actual Storage bytes using bounded HTTP Range reads.
 * Enforces Q1 / AC11 + Sprint 10E Phase B media hardening:
 * - Size: 1..50,000,000 bytes and exact match with declaredSizeBytes
 * - Container: valid ISO-BMFF MP4 (`ftyp` + single `moov` <= 2 MB + non-empty `mdat`, exact EOF alignment)
 * - Video track: H.264 (`avc1`/`avc3`, valid `avcC` SPS/PPS, non-zero width/height)
 * - Audio track (optional): AAC (`mp4a`, valid `esds` AAC objectType & audio streamType)
 * - Duration: positive integer <= 60,000 ms, cross-checked across `mvhd`, `tkhd`, `mdhd`, and `stts`
 * - Sample tables: `stts`, `stsc`, `stsz`, `stco`/`co64` sample counts match and all chunk/sample
 *   offsets/lengths lie strictly inside `mdat` payload intervals without overlap or overrun
 * - Payload probe: bounded video samples H.264 length-prefixed NAL framing & coded slice presence
 * - Resource bounds: total Range bytes <= 2 MB, <= 8 requests and wall-clock timeout budget
 *
 * Throws `StorageUnavailableError` on transient Range/I/O/timeout or malformed Range responses
 * so callers map to 503 MEDIA_UNAVAILABLE without falsely rejecting the video.
 */
export async function verifyMp4Video(
  object: Extract<InspectedVideoObject, { exists: true }>,
  {
    declaredSizeBytes,
    timeoutMs = DEFAULT_VERIFY_TIMEOUT_MS,
    maxReadBytes = MAX_VERIFICATION_READ_BYTES,
  }: {
    declaredSizeBytes: number;
    timeoutMs?: number;
    maxReadBytes?: number;
  },
): Promise<Mp4VerificationResult> {
  const startedAt = Date.now();
  let totalReadBytes = 0;
  let readCount = 0;
  const budget = Math.min(MAX_VERIFICATION_READ_BYTES, maxReadBytes);
  let cached: Uint8Array | undefined;
  let prefix: Uint8Array | undefined;

  async function readBoundedRange(
    start: number,
    endInclusive: number,
  ): Promise<Uint8Array> {
    if (Date.now() - startedAt > timeoutMs) {
      throw new StorageUnavailableError("MP4 verification timed out.");
    }
    const expectedLen = endInclusive - start + 1;
    if (
      start < 0 ||
      expectedLen < 1 ||
      endInclusive >= object.sizeBytes ||
      totalReadBytes + expectedLen > budget ||
      readCount >= MAX_VERIFICATION_RANGE_READS
    ) {
      throw new StorageUnavailableError(
        "MP4 verification Range read exceeded bounds or memory budget.",
      );
    }

    readCount++;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      const remaining = Math.max(1, timeoutMs - (Date.now() - startedAt));
      timer = setTimeout(
        () => reject(new StorageUnavailableError("MP4 Range read timed out.")),
        remaining,
      );
    });

    let chunk: Uint8Array;
    try {
      chunk = await Promise.race([
        object.readRange(start, endInclusive),
        timeoutPromise,
      ]);
    } catch (err) {
      if (err instanceof StorageUnavailableError) throw err;
      throw new StorageUnavailableError("MP4 Range read failed.");
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }

    if (!(chunk instanceof Uint8Array) || chunk.byteLength !== expectedLen) {
      throw new StorageUnavailableError(
        `Invalid Range response length: expected ${expectedLen}, got ${
          chunk?.byteLength ?? 0
        }.`,
      );
    }
    totalReadBytes += expectedLen;
    return chunk;
  }

  async function readExactRange(
    start: number,
    endInclusive: number,
  ): Promise<Uint8Array> {
    if (Date.now() - startedAt > timeoutMs) {
      throw new StorageUnavailableError("MP4 verification timed out.");
    }
    if (cached) return cached.subarray(start, endInclusive + 1);
    if (prefix && start < prefix.byteLength) {
      if (endInclusive < prefix.byteLength) {
        return prefix.subarray(start, endInclusive + 1);
      }
      const headPart = prefix.subarray(start, prefix.byteLength);
      const tailPart = await readBoundedRange(prefix.byteLength, endInclusive);
      const merged = new Uint8Array(endInclusive - start + 1);
      merged.set(headPart, 0);
      merged.set(tailPart, headPart.byteLength);
      return merged;
    }
    return await readBoundedRange(start, endInclusive);
  }

  const totalSize = object.sizeBytes;
  if (
    !Number.isSafeInteger(totalSize) ||
    totalSize < 1 ||
    totalSize > MAX_VIDEO_BYTES
  ) {
    return { valid: false, reason: "size_out_of_range" };
  }
  if (totalSize !== declaredSizeBytes) {
    return { valid: false, reason: "size_mismatch" };
  }
  if (totalSize < 32) {
    return { valid: false, reason: "too_small_for_mp4" };
  }

  // Cache small objects within Q1's complete byte budget in two exact ranges.
  if (totalSize <= budget) {
    const head = await readBoundedRange(0, 15);
    const rest = await readBoundedRange(16, totalSize - 1);
    cached = new Uint8Array(totalSize);
    cached.set(head);
    cached.set(rest, 16);
  } else if (budget >= 65_536) {
    prefix = await readBoundedRange(0, 65_535);
  }

  // Walk top-level boxes via bounded range reads (supports moov at head or tail).
  let offset = 0;
  let boxCount = 0;
  let sawFtyp = false;
  let moovBox: { start: number; size: number; headerSize: number } | null =
    null;
  let mdatPayloadBytes = 0;
  const mdatIntervals: ByteInterval[] = [];

  while (offset < totalSize) {
    if (boxCount >= MAX_TOP_LEVEL_BOXES) {
      return { valid: false, reason: "too_many_boxes" };
    }
    if (offset + 8 > totalSize) {
      return { valid: false, reason: "truncated_top_level_header" };
    }
    const headerPeekEnd = Math.min(offset + 16, totalSize) - 1;
    const headerBytes = await readExactRange(offset, headerPeekEnd);

    const rawSize = readUint32BE(headerBytes, 0);
    const type = readFourCC(headerBytes, 4);
    let headerSize = 8;
    let size = rawSize;
    if (rawSize === 1) {
      if (headerBytes.byteLength < 16) {
        return { valid: false, reason: "truncated_largesize_header" };
      }
      const large = readUint64BE(headerBytes, 8);
      if (large < 16n || large > BigInt(totalSize - offset)) {
        return { valid: false, reason: "truncated_largesize_box" };
      }
      headerSize = 16;
      size = Number(large);
    } else if (rawSize === 0) {
      size = totalSize - offset;
    } else if (rawSize < 8) {
      return { valid: false, reason: "invalid_box_size" };
    }

    const end = offset + size;
    if (end > totalSize) {
      return { valid: false, reason: `truncated_box:${type}` };
    }

    if (boxCount === 0) {
      if (type !== "ftyp" || size > 4096) {
        return { valid: false, reason: "missing_ftyp" };
      }
      const ftypBytes = await readExactRange(offset, end - 1);
      if (!parseFtyp(ftypBytes)) {
        return { valid: false, reason: "disallowed_mp4_brand" };
      }
      sawFtyp = true;
    } else if (type === "moov") {
      if (moovBox) {
        return { valid: false, reason: "duplicate_moov" };
      }
      if (size > MAX_MOOV_BYTES) {
        throw new StorageUnavailableError(
          "MP4 metadata exceeds Q1 verification budget.",
        );
      }
      moovBox = { start: offset, size, headerSize };
    } else if (type === "moof" || type === "mvex") {
      // Fragmented MP4 is outside MVPmuxed-MP4 policy; reject cleanly as invalid media.
      return { valid: false, reason: "fragmented_mp4_not_supported" };
    } else if (type === "mdat") {
      const payloadLen = size - headerSize;
      if (payloadLen > 0) {
        mdatPayloadBytes += payloadLen;
        mdatIntervals.push({
          start: offset + headerSize,
          endExclusive: end,
        });
      }
    }

    boxCount++;
    offset = end;
  }

  if (!sawFtyp) return { valid: false, reason: "missing_ftyp" };
  if (!moovBox) return { valid: false, reason: "missing_moov" };
  if (mdatPayloadBytes <= 0 || mdatIntervals.length === 0) {
    return { valid: false, reason: "empty_mdat" };
  }

  // Read and parse full `moov` box.
  const moovBytes = await readExactRange(
    moovBox.start,
    moovBox.start + moovBox.size - 1,
  );

  const moovChildren = parseChildBoxes(
    moovBytes,
    moovBox.headerSize,
    moovBytes.byteLength,
  );
  if (!moovChildren) return { valid: false, reason: "malformed_moov" };

  const mvhdBoxes = moovChildren.filter((b) => b.type === "mvhd");
  if (mvhdBoxes.length !== 1) {
    return { valid: false, reason: "missing_or_duplicate_mvhd" };
  }
  const movieTiming = parseMvhdTiming(moovBytes, mvhdBoxes[0]);
  if (
    !movieTiming ||
    movieTiming.durationMs < 1 ||
    movieTiming.durationMs > MAX_VIDEO_DURATION_MS
  ) {
    return { valid: false, reason: "invalid_movie_duration" };
  }
  const movieDurationMs = movieTiming.durationMs;

  const trakBoxes = moovChildren.filter((b) => b.type === "trak");
  if (trakBoxes.length === 0 || trakBoxes.length > 8) {
    return { valid: false, reason: "missing_or_excessive_tracks" };
  }

  let videoCodec: string | null = null;
  let audioCodec: string | null = null;
  let videoTrackCount = 0;
  let videoSamples: {
    offset: number;
    size: number;
    descriptionIndex: number;
  }[] = [];
  let videoNalLengthSizes: number[] = [];
  const allChunks: ByteInterval[] = [];
  let maxDurationMs = movieDurationMs;

  for (const trak of trakBoxes) {
    const trakChildren = parseChildBoxes(
      moovBytes,
      trak.start + trak.headerSize,
      trak.end,
    );
    if (!trakChildren) return { valid: false, reason: "malformed_trak" };

    const tkhd = trakChildren.find((b) => b.type === "tkhd");
    if (tkhd) {
      const tkhdDurationMs = parseTkhdDurationMs(
        moovBytes,
        tkhd,
        movieTiming.timescale,
      );
      if (
        tkhdDurationMs === null ||
        tkhdDurationMs < 1 ||
        tkhdDurationMs > MAX_VIDEO_DURATION_MS
      ) {
        return { valid: false, reason: "invalid_tkhd_duration" };
      }
      maxDurationMs = Math.max(maxDurationMs, tkhdDurationMs);
      const tkhdDrift = Math.abs(tkhdDurationMs - movieDurationMs);
      if (tkhdDrift > 1000 && tkhdDrift > movieDurationMs * 0.1) {
        return { valid: false, reason: "conflicting_tkhd_duration" };
      }
    }

    const mdia = trakChildren.find((b) => b.type === "mdia");
    if (!mdia) return { valid: false, reason: "missing_mdia" };

    const mdiaChildren = parseChildBoxes(
      moovBytes,
      mdia.start + mdia.headerSize,
      mdia.end,
    );
    if (!mdiaChildren) return { valid: false, reason: "malformed_mdia" };

    const hdlr = mdiaChildren.find((b) => b.type === "hdlr");
    if (!hdlr) return { valid: false, reason: "missing_hdlr" };
    const handlerType = parseHdlrType(moovBytes, hdlr);
    if (handlerType !== "vide" && handlerType !== "soun") {
      return { valid: false, reason: `unsupported_track:${handlerType}` };
    }

    const mdhd = mdiaChildren.find((b) => b.type === "mdhd");
    if (!mdhd) return { valid: false, reason: "missing_mdhd" };
    const mdhdTiming = parseMdhdTiming(moovBytes, mdhd);
    if (
      !mdhdTiming ||
      mdhdTiming.durationMs < 1 ||
      mdhdTiming.durationMs > MAX_VIDEO_DURATION_MS
    ) {
      return { valid: false, reason: "invalid_track_duration" };
    }
    const trackDurationMs = mdhdTiming.durationMs;
    maxDurationMs = Math.max(maxDurationMs, trackDurationMs);

    const drift = Math.abs(trackDurationMs - movieDurationMs);
    if (drift > 1000 && drift > movieDurationMs * 0.1) {
      return { valid: false, reason: "conflicting_duration_metadata" };
    }

    const minf = mdiaChildren.find((b) => b.type === "minf");
    if (!minf) return { valid: false, reason: "missing_minf" };
    const minfChildren = parseChildBoxes(
      moovBytes,
      minf.start + minf.headerSize,
      minf.end,
    );
    if (!minfChildren) return { valid: false, reason: "malformed_minf" };

    const stbl = minfChildren.find((b) => b.type === "stbl");
    if (!stbl) return { valid: false, reason: "missing_stbl" };
    const stblChildren = parseChildBoxes(
      moovBytes,
      stbl.start + stbl.headerSize,
      stbl.end,
    );
    if (!stblChildren) return { valid: false, reason: "malformed_stbl" };

    const stsd = stblChildren.find((b) => b.type === "stsd");
    const stts = stblChildren.find((b) => b.type === "stts");
    const stsc = stblChildren.find((b) => b.type === "stsc");
    const stsz = stblChildren.find((b) => b.type === "stsz");
    const stco = stblChildren.find((b) =>
      b.type === "stco" || b.type === "co64"
    );
    if (!stsd || !stts || !stsc || !stsz || !stco) {
      return { valid: false, reason: "missing_sample_table_boxes" };
    }

    const codecCheck = parseStsdEntries(moovBytes, stsd, handlerType);
    if (!codecCheck.ok) {
      return { valid: false, reason: codecCheck.reason };
    }

    // Verify decode duration in stts matches mdhd/mvhd (defeats spoofed mvhd/mdhd headers).
    const sttsCheck = parseStts(moovBytes, stts);
    if (!sttsCheck.ok) return { valid: false, reason: sttsCheck.reason };
    const sttsDurationMs = durationToCeilMs(
      sttsCheck.totalDelta,
      mdhdTiming.timescale,
    );
    if (
      sttsDurationMs === null ||
      sttsDurationMs < 1 ||
      sttsDurationMs > MAX_VIDEO_DURATION_MS
    ) {
      return { valid: false, reason: "invalid_stts_duration" };
    }
    maxDurationMs = Math.max(maxDurationMs, sttsDurationMs);
    const sttsDrift = Math.abs(sttsDurationMs - trackDurationMs);
    if (sttsDrift > 1000 && sttsDrift > trackDurationMs * 0.1) {
      return { valid: false, reason: "spoofed_duration_stts_mismatch" };
    }

    // Verify sample sizes and chunk offsets point strictly into mdat.
    const stszCheck = parseStsz(moovBytes, stsz, totalSize);
    if (!stszCheck.ok) return { valid: false, reason: stszCheck.reason };
    if (stszCheck.sampleSizes.length !== sttsCheck.totalSamples) {
      return { valid: false, reason: "stts_stsz_sample_count_mismatch" };
    }

    const chunkCheck = parseChunkOffsets(moovBytes, stco, totalSize);
    if (!chunkCheck.ok) return { valid: false, reason: chunkCheck.reason };

    const locCheck = validateSampleLocations(
      moovBytes,
      stsc,
      chunkCheck.offsets,
      stszCheck.sampleSizes,
      mdatIntervals,
      totalSize,
      codecCheck.nalLengthSizes.length,
    );
    if (!locCheck.ok) return { valid: false, reason: locCheck.reason };

    allChunks.push(...locCheck.chunks);
    if (handlerType === "vide") {
      videoTrackCount++;
      videoCodec = codecCheck.codec;
      videoSamples = locCheck.samples;
      videoNalLengthSizes = codecCheck.nalLengthSizes;
    } else {
      audioCodec = codecCheck.codec;
    }
  }

  if (videoTrackCount !== 1 || !videoCodec || videoSamples.length === 0) {
    return { valid: false, reason: "missing_or_multiple_video_tracks" };
  }

  allChunks.sort((a, b) => a.start - b.start);
  for (let i = 1; i < allChunks.length; i++) {
    if (allChunks[i].start < allChunks[i - 1].endExclusive) {
      return { valid: false, reason: "cross_track_chunk_overlap" };
    }
  }
  // Q1 PA-1 (Approved): Mandatory full container/sample-table validation above +
  // bounded multi-point H.264 payload sampling derived from actual sample tables.
  // - Objects <= Q1 byte budget (`cached`): verify 100% of video samples in memory.
  // - Objects > Q1 byte budget: verify coalesced sample windows at Head (start),
  //   Middle (midpoint), and Tail (end) within <= 8 Range requests / <= 2 MB / <= 5s.
  // Never skips mandatory checks when budget runs out (fails closed 503).
  // Bounded sampling does not claim full decoder-level bitstream verification.
  if (cached) {
    for (const sample of videoSamples) {
      const probe = verifyH264SampleBuffer(
        cached.subarray(sample.offset, sample.offset + sample.size),
        videoNalLengthSizes[sample.descriptionIndex],
      );
      if (!probe.ok) return { valid: false, reason: probe.reason };
    }
  } else {
    const sampleCount = videoSamples.length;
    const midIdx = Math.floor(sampleCount / 2);
    const lastIdx = sampleCount - 1;
    const regionPlans: readonly {
      seed: number;
      neighbors: readonly number[];
    }[] = [
      { seed: 0, neighbors: [1, 2, 3] },
      { seed: midIdx, neighbors: [midIdx - 1, midIdx + 1, midIdx + 2] },
      { seed: lastIdx, neighbors: [lastIdx - 1, lastIdx - 2, lastIdx - 3] },
    ];
    const verifiedIndices = new Set<number>();
    const prefixLen = prefix?.byteLength ?? 0;
    const uncachedBytes = (start: number, endExclusive: number) =>
      Math.max(0, endExclusive - Math.max(start, prefixLen));

    for (let r = 0; r < regionPlans.length; r++) {
      const plan = regionPlans[r];
      if (verifiedIndices.has(plan.seed)) continue;

      let remainingRegions = 0;
      const seenSeeds = new Set<number>();
      for (let k = r; k < regionPlans.length; k++) {
        const sIdx = regionPlans[k].seed;
        if (!verifiedIndices.has(sIdx) && !seenSeeds.has(sIdx)) {
          seenSeeds.add(sIdx);
          remainingRegions++;
        }
      }

      const remainingByteBudget = budget - totalReadBytes;
      const regionWindowCap = Math.min(
        MAX_SAMPLE_REGION_BYTES,
        Math.max(
          0,
          Math.floor(remainingByteBudget / Math.max(1, remainingRegions)),
        ),
      );

      const seedSample = videoSamples[plan.seed];
      let spanStart = seedSample.offset;
      let spanEnd = seedSample.offset + seedSample.size;

      if (
        uncachedBytes(spanStart, spanEnd) <= regionWindowCap &&
        spanEnd - spanStart <= MAX_SAMPLE_REGION_BYTES + prefixLen
      ) {
        const selected: number[] = [plan.seed];
        for (const neighborIdx of plan.neighbors) {
          if (
            neighborIdx < 0 ||
            neighborIdx >= sampleCount ||
            verifiedIndices.has(neighborIdx) ||
            selected.includes(neighborIdx)
          ) {
            continue;
          }
          const cand = videoSamples[neighborIdx];
          const nextStart = Math.min(spanStart, cand.offset);
          const nextEnd = Math.max(spanEnd, cand.offset + cand.size);
          if (
            uncachedBytes(nextStart, nextEnd) > regionWindowCap ||
            nextEnd - nextStart > MAX_SAMPLE_REGION_BYTES + prefixLen
          ) {
            break;
          }
          selected.push(neighborIdx);
          spanStart = nextStart;
          spanEnd = nextEnd;
        }

        const windowBuf = await readExactRange(spanStart, spanEnd - 1);
        for (const idx of selected) {
          const s = videoSamples[idx];
          const relStart = s.offset - spanStart;
          const probe = verifyH264SampleBuffer(
            windowBuf.subarray(relStart, relStart + s.size),
            videoNalLengthSizes[s.descriptionIndex],
          );
          if (!probe.ok) return { valid: false, reason: probe.reason };
          verifiedIndices.add(idx);
        }
      } else {
        const probe = await verifyH264Sample(
          readExactRange,
          seedSample.offset,
          seedSample.size,
          videoNalLengthSizes[seedSample.descriptionIndex],
          regionWindowCap,
        );
        if (!probe.ok) return { valid: false, reason: probe.reason };
        verifiedIndices.add(plan.seed);
      }
    }

    if (
      !verifiedIndices.has(0) ||
      !verifiedIndices.has(midIdx) ||
      !verifiedIndices.has(lastIdx)
    ) {
      throw new StorageUnavailableError(
        "Incomplete mandatory Q1 payload sampling.",
      );
    }
  }

  return {
    valid: true,
    sizeBytes: totalSize,
    durationMs: maxDurationMs,
    contentType: ALLOWED_VIDEO_MIME,
    videoCodec,
    audioCodec,
  };
}

export function createMemoryVideoStorageAdapter(
  {
    baseUrl = "https://storage.smartshop.test",
    now = () => Date.now(),
  }: { baseUrl?: string; now?: () => number } = {},
) {
  const objects = new Map<string, Uint8Array>();
  const uploadGrants = new Map<
    string,
    { path: string; expiresAtMs: number; used: boolean }
  >();
  const playbackGrants = new Map<
    string,
    { path: string; expiresAtMs: number }
  >();
  let unavailable = false;
  let rangeMode: "normal" | "unavailable" | "short" | "full_ignore_range" =
    "normal";

  const adapter: VideoStorageAdapter & {
    setUnavailable(flag: boolean): void;
    setRangeUnavailable(flag: boolean): void;
    setRangeMode(
      mode: "normal" | "unavailable" | "short" | "full_ignore_range",
    ): void;
    seedObject(path: string, bytes: Uint8Array): void;
    deleteObject(path: string): void;
    hasObject(path: string): boolean;
    uploadWithTusGrant(
      token: string,
      bytes: Uint8Array,
    ): { ok: true } | { ok: false; reason: "invalid" | "expired" | "conflict" };
    readSignedPlayback(
      url: string,
      range?: { start: number; endInclusive: number },
    ):
      | { ok: true; status: 200 | 206; bytes: Uint8Array; totalBytes: number }
      | { ok: false; reason: "invalid" | "expired" | "missing" | "range" };
  } = {
    setUnavailable(flag: boolean) {
      unavailable = flag;
    },

    setRangeUnavailable(flag: boolean) {
      rangeMode = flag ? "unavailable" : "normal";
    },

    setRangeMode(mode) {
      rangeMode = mode;
    },

    seedObject(path: string, bytes: Uint8Array) {
      objects.set(path, new Uint8Array(bytes));
    },

    deleteObject(path: string) {
      objects.delete(path);
    },

    hasObject(path: string) {
      return objects.has(path);
    },

    createSignedTusUpload(objectPath: string, expiresAtIso: string) {
      if (unavailable) {
        return Promise.reject(new StorageUnavailableError());
      }
      const token = crypto.randomUUID();
      const parsedExp = Date.parse(expiresAtIso);
      const expiresAtMs = Number.isFinite(parsedExp)
        ? parsedExp
        : now() + VIDEO_UPLOAD_TTL_SECONDS * 1000;
      uploadGrants.set(token, { path: objectPath, expiresAtMs, used: false });
      return Promise.resolve({
        transport: "tus" as const,
        upload_url: tusDestinationUrl(
          baseUrl,
          DEFAULT_MEDIA_BUCKET,
          objectPath,
        ),
        upload_token: token,
        expires_at: new Date(expiresAtMs).toISOString(),
      });
    },

    uploadWithTusGrant(token: string, bytes: Uint8Array) {
      const grant = uploadGrants.get(token);
      if (!grant) return { ok: false as const, reason: "invalid" as const };
      if (now() >= grant.expiresAtMs) {
        return { ok: false as const, reason: "expired" as const };
      }
      if (grant.used || objects.has(grant.path)) {
        return { ok: false as const, reason: "conflict" as const };
      }
      grant.used = true;
      objects.set(grant.path, new Uint8Array(bytes));
      return { ok: true as const };
    },

    inspectVideoObject(objectPath: string) {
      if (unavailable) {
        return Promise.reject(new StorageUnavailableError());
      }
      const bytes = objects.get(objectPath);
      if (!bytes) return Promise.resolve({ exists: false as const });
      return Promise.resolve({
        exists: true as const,
        sizeBytes: bytes.byteLength,
        readRange(start: number, endInclusive: number) {
          if (unavailable || rangeMode === "unavailable") {
            return Promise.reject(
              new StorageUnavailableError("Range read unavailable."),
            );
          }
          if (rangeMode === "full_ignore_range") {
            // Simulates a broken upstream returning HTTP 200 full object instead of requested slice.
            return Promise.resolve(new Uint8Array(bytes));
          }
          if (
            start < 0 ||
            endInclusive < start ||
            endInclusive >= bytes.byteLength
          ) {
            return Promise.reject(
              new StorageUnavailableError(
                "Requested byte range out of bounds.",
              ),
            );
          }
          const slice = bytes.slice(start, endInclusive + 1);
          if (rangeMode === "short") {
            return Promise.resolve(
              slice.slice(0, Math.max(0, slice.byteLength - 1)),
            );
          }
          return Promise.resolve(slice);
        },
      });
    },

    createSignedPlayback(
      objectPath: string,
      ttlSeconds = VIDEO_PLAYBACK_TTL_SECONDS,
    ) {
      if (unavailable) {
        return Promise.reject(new StorageUnavailableError());
      }
      const token = crypto.randomUUID();
      const expiresAtMs = now() + ttlSeconds * 1000;
      playbackGrants.set(token, { path: objectPath, expiresAtMs });
      return Promise.resolve({
        url: `${baseUrl}/storage/v1/object/sign/${
          encodeURIComponent(objectPath)
        }?token=${token}`,
        expires_at: new Date(expiresAtMs).toISOString(),
      });
    },

    readSignedPlayback(
      url: string,
      range?: { start: number; endInclusive: number },
    ) {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        return { ok: false as const, reason: "invalid" as const };
      }
      const token = parsed.searchParams.get("token");
      if (!token) return { ok: false as const, reason: "invalid" as const };
      const grant = playbackGrants.get(token);
      if (!grant) return { ok: false as const, reason: "invalid" as const };
      if (now() >= grant.expiresAtMs) {
        return { ok: false as const, reason: "expired" as const };
      }
      const bytes = objects.get(grant.path);
      if (!bytes) return { ok: false as const, reason: "missing" as const };
      if (!range) {
        return {
          ok: true as const,
          status: 200 as const,
          bytes: new Uint8Array(bytes),
          totalBytes: bytes.byteLength,
        };
      }
      if (
        range.start < 0 ||
        range.endInclusive < range.start ||
        range.endInclusive >= bytes.byteLength
      ) {
        return { ok: false as const, reason: "range" as const };
      }
      return {
        ok: true as const,
        status: 206 as const,
        bytes: bytes.slice(range.start, range.endInclusive + 1),
        totalBytes: bytes.byteLength,
      };
    },
  };

  return adapter;
}

export function createSupabaseVideoStorageAdapter(
  {
    projectUrl,
    serviceKey,
    bucket = DEFAULT_MEDIA_BUCKET,
    timeoutMs = DEFAULT_VERIFY_TIMEOUT_MS,
    fetchImpl = fetch,
  }: {
    projectUrl: string;
    serviceKey: string;
    bucket?: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
  },
): VideoStorageAdapter {
  const normalizedBase = projectUrl.replace(/\/+$/, "");
  const client = createClient(normalizedBase, serviceKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
    global: {
      fetch: (input, init) =>
        fetchImpl(input, {
          ...init,
          signal: AbortSignal.any([
            AbortSignal.timeout(timeoutMs),
            ...(init?.signal ? [init.signal] : []),
          ]),
        }),
    },
  });
  const storage = client.storage.from(bucket);

  return {
    async createSignedTusUpload(objectPath: string, expiresAtIso: string) {
      const { data, error } = await storage.createSignedUploadUrl(objectPath, {
        upsert: false,
      });
      if (error || !data?.token) {
        throw new StorageUnavailableError(error?.message);
      }
      return {
        transport: "tus",
        upload_url: tusDestinationUrl(normalizedBase, bucket, objectPath),
        upload_token: data.token,
        expires_at: expiresAtIso,
      };
    },

    async inspectVideoObject(
      objectPath: string,
    ): Promise<InspectedVideoObject> {
      const { data, error } = await storage.createSignedUrl(objectPath, 60);
      if (error || !data?.signedUrl) {
        const msg = (error?.message ?? "").toLowerCase();
        if (msg.includes("not found") || msg.includes("404")) {
          return { exists: false };
        }
        throw new StorageUnavailableError(error?.message);
      }

      const signedUrl = data.signedUrl;
      let headRes: Response;
      try {
        headRes = await fetchImpl(signedUrl, {
          method: "HEAD",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new StorageUnavailableError("Failed to inspect video object.");
      }
      if (headRes.status === 404) return { exists: false };
      if (!headRes.ok) {
        throw new StorageUnavailableError(
          `Unexpected HEAD status ${headRes.status}.`,
        );
      }
      const contentLength = headRes.headers.get("Content-Length");
      if (!contentLength || !/^\d+$/.test(contentLength)) {
        throw new StorageUnavailableError("Missing Content-Length header.");
      }
      const sizeBytes = Number(contentLength);
      const etag = headRes.headers.get("ETag");
      if (
        !Number.isSafeInteger(sizeBytes) || !etag || !/^"[^"\r\n]+"$/.test(etag)
      ) {
        throw new StorageUnavailableError(
          "Missing strong object version or invalid size.",
        );
      }

      return {
        exists: true,
        sizeBytes,
        async readRange(start: number, endInclusive: number) {
          const expectedLen = endInclusive - start + 1;
          if (
            !Number.isSafeInteger(start) ||
            !Number.isSafeInteger(endInclusive) ||
            start < 0 || endInclusive >= sizeBytes || expectedLen < 1 ||
            expectedLen > MAX_VERIFICATION_READ_BYTES
          ) {
            throw new StorageUnavailableError("Invalid requested media range.");
          }
          let rangeRes: Response;
          try {
            rangeRes = await fetchImpl(signedUrl, {
              method: "GET",
              headers: {
                Range: `bytes=${start}-${endInclusive}`,
                "If-Match": etag,
                "Accept-Encoding": "identity",
              },
              signal: AbortSignal.timeout(timeoutMs),
            });
          } catch {
            throw new StorageUnavailableError("Range read network failure.");
          }
          const expectedRange = `bytes ${start}-${endInclusive}/${sizeBytes}`;
          const length = rangeRes.headers.get("Content-Length");
          if (
            rangeRes.status !== 206 ||
            rangeRes.headers.get("Content-Range") !== expectedRange ||
            rangeRes.headers.get("ETag") !== etag ||
            (length !== null && length !== String(expectedLen)) ||
            !rangeRes.body || expectedLen < 1 ||
            expectedLen > MAX_VERIFICATION_READ_BYTES
          ) {
            await rangeRes.body?.cancel().catch(() => {});
            throw new StorageUnavailableError(
              "Invalid or changed object Range response.",
            );
          }
          const reader = rangeRes.body.getReader();
          const buf = new Uint8Array(expectedLen);
          let received = 0;
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              if (received + value.byteLength > expectedLen) {
                throw new StorageUnavailableError(
                  "Range payload exceeds requested length.",
                );
              }
              buf.set(value, received);
              received += value.byteLength;
            }
            if (received !== expectedLen) {
              throw new StorageUnavailableError(
                "Range payload length mismatch.",
              );
            }
            return buf;
          } finally {
            await reader.cancel().catch(() => {});
            reader.releaseLock();
          }
        },
      };
    },

    async createSignedPlayback(
      objectPath: string,
      ttlSeconds = VIDEO_PLAYBACK_TTL_SECONDS,
    ) {
      const { data, error } = await storage.createSignedUrl(
        objectPath,
        ttlSeconds,
      );
      if (error || !data?.signedUrl) {
        throw new StorageUnavailableError(error?.message);
      }
      return {
        url: data.signedUrl,
        expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      };
    },
  };
}
