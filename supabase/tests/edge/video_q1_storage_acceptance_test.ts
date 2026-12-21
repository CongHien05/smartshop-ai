import { deepEqual, equal, ok } from "node:assert/strict";
import { createCatalogCursor } from "../../functions/_shared/catalog_cursor.ts";
import {
  createPrivateGateway,
  createPublicGateway,
} from "../../functions/_shared/gateway.ts";
import { createQuoteSigner } from "../../functions/_shared/quote_token.ts";
import {
  DEFAULT_MEDIA_BUCKET,
  StorageUnavailableError,
} from "../../functions/_shared/storage.ts";
import { createMemoryQuotaStore } from "../../functions/_shared/video_quota.ts";
import {
  createMemoryVideoStorageAdapter,
  createSupabaseVideoStorageAdapter,
  MAX_VERIFICATION_RANGE_READS,
  MAX_VERIFICATION_READ_BYTES,
  verifyMp4Video,
} from "../../functions/_shared/video_storage.ts";
import {
  ids as authIds,
  requireActor,
  signedHeaders,
} from "../fixtures/sprint1_auth.ts";
import { createMockVideoDb } from "./_video_test_helpers.ts";

// ---------------------------------------------------------------------------
// Realistic Multi-Chunk Interleaved H.264 (avc1) + AAC-LC (mp4a) MP4 Builder
// Supports exact target byte sizes up to 50,000,000 bytes and 60+ seconds.
// ---------------------------------------------------------------------------

function u16(v: number): Uint8Array {
  return new Uint8Array([(v >>> 8) & 0xff, v & 0xff]);
}

function u32(v: number): Uint8Array {
  return new Uint8Array([
    (v >>> 24) & 0xff,
    (v >>> 16) & 0xff,
    (v >>> 8) & 0xff,
    v & 0xff,
  ]);
}

function u64(v: bigint): Uint8Array {
  const hi = Number((v >> 32n) & 0xffffffffn);
  const lo = Number(v & 0xffffffffn);
  return concatBytes(u32(hi), u32(lo));
}

function fourcc(tag: string): Uint8Array {
  const out = new Uint8Array(4);
  for (let i = 0; i < 4; i++) out[i] = tag.charCodeAt(i);
  return out;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.byteLength;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.byteLength;
  }
  return out;
}

function mp4Box(type: string, ...payloads: Uint8Array[]): Uint8Array {
  const body = concatBytes(...payloads);
  return concatBytes(u32(8 + body.byteLength), fourcc(type), body);
}

function mp4FullBox(
  type: string,
  version: number,
  flags: number,
  ...payloads: Uint8Array[]
): Uint8Array {
  const vf = new Uint8Array([
    version & 0xff,
    (flags >>> 16) & 0xff,
    (flags >>> 8) & 0xff,
    flags & 0xff,
  ]);
  return mp4Box(type, vf, ...payloads);
}

const H264_SPS_720P = new Uint8Array([
  0x67,
  0x42,
  0xc0,
  0x1f,
  0xd9,
  0x00,
  0xb4,
  0x12,
  0x6c,
  0x80,
]);
const H264_PPS = new Uint8Array([0x68, 0xce, 0x3c, 0x80]);

const IDENTITY_MATRIX = concatBytes(
  u32(0x00010000),
  u32(0),
  u32(0),
  u32(0),
  u32(0x00010000),
  u32(0),
  u32(0),
  u32(0),
  u32(0x40000000),
);

type RealisticMp4Options = {
  targetTotalBytes: number;
  videoFrames: number; // at 30 fps (delta = 3000 ticks in 90kHz timescale)
  fastStart: boolean;
  useCo64?: boolean;
  videoCodec?: string;
  spoofHeaderDurationMs?: number;
  badStscDescrIndex?: number;
  badFirstVideoChunkOffset?: number;
  extraTrailingFreeBoxes?: number;
  overlapAudioWithVideo?: boolean;
  corruptVideoSampleIndices?: readonly number[];
};

function buildRealisticScaledMp4(opts: RealisticMp4Options): Uint8Array {
  const {
    targetTotalBytes,
    videoFrames,
    fastStart,
    useCo64 = false,
    videoCodec = "avc1",
    spoofHeaderDurationMs,
    badStscDescrIndex,
    badFirstVideoChunkOffset,
    extraTrailingFreeBoxes = 0,
    overlapAudioWithVideo = false,
    corruptVideoSampleIndices = [],
  } = opts;

  const videoTimescale = 90_000;
  const videoSampleDelta = 3_000; // 30 fps -> 33.333 ms/frame
  const videoTotalTicks = videoFrames * videoSampleDelta;
  const actualDurationMs = Math.ceil(
    (videoTotalTicks * 1000) / videoTimescale,
  );
  const headerDurationMs = spoofHeaderDurationMs ?? actualDurationMs;

  const audioTimescale = 44_100;
  const audioSampleDelta = 1_024;
  const audioFrames = Math.max(
    1,
    Math.floor((actualDurationMs * audioTimescale) / (1000 * audioSampleDelta)),
  );
  const audioTotalTicks = audioFrames * audioSampleDelta;

  const gopSize = 30;
  const numChunks = Math.ceil(videoFrames / gopSize);
  const audioPerChunkBase = Math.floor(audioFrames / numChunks);
  const audioRemainder = audioFrames % numChunks;

  // Build ftyp (32 bytes)
  const ftyp = mp4Box(
    "ftyp",
    fourcc("isom"),
    u32(0x200),
    fourcc("isom"),
    fourcc("iso2"),
    fourcc("avc1"),
    fourcc("mp41"),
  );

  // Estimate moov size first with placeholder chunk offsets, then compute exact offsets!
  const audioSampleSize = 180; // ~62 kbps AAC-LC
  const videoSampleSizes = new Uint32Array(videoFrames);
  const audioSampleSizes = new Uint32Array(audioFrames);
  audioSampleSizes.fill(audioSampleSize);

  function buildMoov(
    vChunkOffsets: readonly number[],
    aChunkOffsets: readonly number[],
  ): Uint8Array {
    // mvhd (timescale = 1000 -> duration in ms)
    const mvhd = mp4FullBox(
      "mvhd",
      0,
      0,
      u32(0),
      u32(0),
      u32(1000),
      u32(headerDurationMs),
      u32(0x00010000),
      new Uint8Array([0x01, 0x00, 0x00, 0x00]),
      new Uint8Array(8),
      IDENTITY_MATRIX,
      new Uint8Array(24),
      u32(3),
    );

    // Video stsd (avc1 + avcC)
    const avcC = mp4Box(
      "avcC",
      new Uint8Array([
        0x01,
        H264_SPS_720P[1],
        H264_SPS_720P[2],
        H264_SPS_720P[3],
        0xff, // 4-byte NAL lengths
        0xe1, // 1 SPS
      ]),
      u16(H264_SPS_720P.byteLength),
      H264_SPS_720P,
      new Uint8Array([0x01]), // 1 PPS
      u16(H264_PPS.byteLength),
      H264_PPS,
    );
    const compressor = new Uint8Array(32);
    const visualEntry = mp4Box(
      videoCodec,
      new Uint8Array(6),
      u16(1),
      new Uint8Array(16),
      u16(1280),
      u16(720),
      u32(0x00480000),
      u32(0x00480000),
      u32(0),
      u16(1),
      compressor,
      u16(0x0018),
      u16(0xffff),
      avcC,
    );
    const vStsd = mp4FullBox("stsd", 0, 0, u32(1), visualEntry);
    const vStts = mp4FullBox(
      "stts",
      0,
      0,
      u32(1),
      u32(videoFrames),
      u32(videoSampleDelta),
    );

    // Video stss (sync keyframes every gopSize)
    const syncIndices: number[] = [];
    for (let i = 0; i < videoFrames; i += gopSize) syncIndices.push(i + 1);
    const stssPayloads = [u32(syncIndices.length)];
    for (const s of syncIndices) stssPayloads.push(u32(s));
    const vStss = mp4FullBox("stss", 0, 0, ...stssPayloads);

    // Video stsc
    const lastChunkSamples = videoFrames - (numChunks - 1) * gopSize;
    const descrIdx = badStscDescrIndex ?? 1;
    const vStscEntries: Uint8Array[] = [];
    if (numChunks === 1) {
      vStscEntries.push(u32(1), u32(videoFrames), u32(descrIdx));
    } else if (lastChunkSamples === gopSize) {
      vStscEntries.push(u32(1), u32(gopSize), u32(descrIdx));
    } else {
      vStscEntries.push(
        u32(1),
        u32(gopSize),
        u32(descrIdx),
        u32(numChunks),
        u32(lastChunkSamples),
        u32(descrIdx),
      );
    }
    const vStsc = mp4FullBox(
      "stsc",
      0,
      0,
      u32(vStscEntries.length / 3),
      ...vStscEntries,
    );

    // Video stsz
    const vStszBuf = new Uint8Array(8 + videoFrames * 4);
    const vStszView = new DataView(vStszBuf.buffer);
    vStszView.setUint32(0, 0); // variable sample sizes
    vStszView.setUint32(4, videoFrames);
    for (let i = 0; i < videoFrames; i++) {
      vStszView.setUint32(8 + i * 4, videoSampleSizes[i]);
    }
    const vStsz = mp4FullBox("stsz", 0, 0, vStszBuf);

    // Video stco / co64
    const vChunkBox = useCo64
      ? mp4FullBox(
        "co64",
        0,
        0,
        u32(vChunkOffsets.length),
        ...vChunkOffsets.map((o) => u64(BigInt(o))),
      )
      : mp4FullBox(
        "stco",
        0,
        0,
        u32(vChunkOffsets.length),
        ...vChunkOffsets.map((o) => u32(o)),
      );

    const vStbl = mp4Box(
      "stbl",
      vStsd,
      vStts,
      vStss,
      vStsc,
      vStsz,
      vChunkBox,
    );
    const vmhd = mp4FullBox("vmhd", 0, 1, new Uint8Array(8));
    const dref = mp4FullBox(
      "dref",
      0,
      0,
      u32(1),
      mp4FullBox("url ", 0, 1),
    );
    const dinf = mp4Box("dinf", dref);
    const vMinf = mp4Box("minf", vmhd, dinf, vStbl);
    const vMdhd = mp4FullBox(
      "mdhd",
      0,
      0,
      u32(0),
      u32(0),
      u32(videoTimescale),
      u32(
        spoofHeaderDurationMs
          ? Math.floor((spoofHeaderDurationMs * videoTimescale) / 1000)
          : videoTotalTicks,
      ),
      u16(0x55c4),
      u16(0),
    );
    const vHdlr = mp4FullBox(
      "hdlr",
      0,
      0,
      u32(0),
      fourcc("vide"),
      new Uint8Array(12),
      new Uint8Array([0x56, 0x69, 0x64, 0x65, 0x6f, 0x00]),
    );
    const vMdia = mp4Box("mdia", vMdhd, vHdlr, vMinf);
    const vTkhd = mp4FullBox(
      "tkhd",
      0,
      3,
      u32(0),
      u32(0),
      u32(1),
      u32(0),
      u32(headerDurationMs),
      new Uint8Array(8),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      IDENTITY_MATRIX,
      u32(1280 << 16),
      u32(720 << 16),
    );
    const vTrak = mp4Box("trak", vTkhd, vMdia);

    // Audio stsd (mp4a + esds AAC-LC)
    const esdsPayload = new Uint8Array([
      0x03,
      0x19,
      0x00,
      0x02,
      0x00,
      0x04,
      0x11,
      0x40, // AAC MPEG-4 audio
      0x15, // streamType = 0x05 (AudioStream) << 2 | 1
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0xfa,
      0x00,
      0x00,
      0x00,
      0xfa,
      0x00,
      0x05,
      0x02,
      0x12,
      0x10,
      0x06,
      0x01,
      0x02,
    ]);
    const esds = mp4FullBox("esds", 0, 0, esdsPayload);
    const audioEntry = mp4Box(
      "mp4a",
      new Uint8Array(6),
      u16(1),
      new Uint8Array(8),
      u16(2),
      u16(16),
      u16(0),
      u16(0),
      u32(audioTimescale << 16),
      esds,
    );
    const aStsd = mp4FullBox("stsd", 0, 0, u32(1), audioEntry);
    const aStts = mp4FullBox(
      "stts",
      0,
      0,
      u32(1),
      u32(audioFrames),
      u32(audioSampleDelta),
    );

    // Audio stsc: first `audioRemainder` chunks have `audioPerChunkBase + 1`, remaining have `audioPerChunkBase`
    const aStscParts: Uint8Array[] = [];
    if (audioRemainder === 0) {
      aStscParts.push(u32(1), u32(audioPerChunkBase), u32(1));
    } else if (audioRemainder === numChunks) {
      aStscParts.push(u32(1), u32(audioPerChunkBase + 1), u32(1));
    } else {
      aStscParts.push(
        u32(1),
        u32(audioPerChunkBase + 1),
        u32(1),
        u32(audioRemainder + 1),
        u32(audioPerChunkBase),
        u32(1),
      );
    }
    const aStsc = mp4FullBox(
      "stsc",
      0,
      0,
      u32(aStscParts.length / 3),
      ...aStscParts,
    );
    const aStsz = mp4FullBox(
      "stsz",
      0,
      0,
      u32(audioSampleSize),
      u32(audioFrames),
    );
    const aChunkBox = useCo64
      ? mp4FullBox(
        "co64",
        0,
        0,
        u32(aChunkOffsets.length),
        ...aChunkOffsets.map((o) => u64(BigInt(o))),
      )
      : mp4FullBox(
        "stco",
        0,
        0,
        u32(aChunkOffsets.length),
        ...aChunkOffsets.map((o) => u32(o)),
      );
    const aStbl = mp4Box("stbl", aStsd, aStts, aStsc, aStsz, aChunkBox);
    const smhd = mp4FullBox("smhd", 0, 0, new Uint8Array(4));
    const aMinf = mp4Box("minf", smhd, dinf, aStbl);
    const aMdhd = mp4FullBox(
      "mdhd",
      0,
      0,
      u32(0),
      u32(0),
      u32(audioTimescale),
      u32(
        spoofHeaderDurationMs
          ? Math.floor((spoofHeaderDurationMs * audioTimescale) / 1000)
          : audioTotalTicks,
      ),
      u16(0x55c4),
      u16(0),
    );
    const aHdlr = mp4FullBox(
      "hdlr",
      0,
      0,
      u32(0),
      fourcc("soun"),
      new Uint8Array(12),
      new Uint8Array([0x53, 0x6f, 0x75, 0x6e, 0x64, 0x00]),
    );
    const aMdia = mp4Box("mdia", aMdhd, aHdlr, aMinf);
    const aTkhd = mp4FullBox(
      "tkhd",
      0,
      3,
      u32(0),
      u32(0),
      u32(2),
      u32(0),
      u32(headerDurationMs),
      new Uint8Array(8),
      u16(0),
      u16(0),
      u16(0x0100),
      u16(0),
      IDENTITY_MATRIX,
      u32(0),
      u32(0),
    );
    const aTrak = mp4Box("trak", aTkhd, aMdia);

    return mp4Box("moov", mvhd, vTrak, aTrak);
  }

  // Dummy pass to measure exact `moov` byteLength
  const dummyOffsets = new Array<number>(numChunks).fill(0);
  videoSampleSizes.fill(256);
  const moovSize = buildMoov(dummyOffsets, dummyOffsets).byteLength;

  // Reserve 16 bytes for `free` box + optional trailing 16-byte `free` boxes + 16 bytes for 64-bit `mdat` box header
  const mdatHeaderSize = 16;
  const trailingFreeBytes = extraTrailingFreeBoxes * 16;
  const minFreeBoxSize = 16;
  const audioTotalBytes = audioFrames * audioSampleSize;
  const availableForVideo = targetTotalBytes - ftyp.byteLength - moovSize -
    minFreeBoxSize - trailingFreeBytes - mdatHeaderSize - audioTotalBytes;
  if (availableForVideo < videoFrames * 32) {
    throw new Error("targetTotalBytes too small for requested frame count");
  }

  // Distribute `availableForVideo` across keyframes (weight 3x) and P-frames (weight 1x)
  const numKeyframes = Math.ceil(videoFrames / gopSize);
  const numPFrames = videoFrames - numKeyframes;
  const unitWeight = Math.floor(
    availableForVideo / (numKeyframes * 3 + Math.max(1, numPFrames)),
  );
  const pFrameSize = Math.max(32, unitWeight);
  const idrFrameSize = Math.max(64, unitWeight * 3);

  let actualVideoBytes = 0;
  for (let i = 0; i < videoFrames; i++) {
    const sz = i % gopSize === 0 ? idrFrameSize : pFrameSize;
    videoSampleSizes[i] = sz;
    actualVideoBytes += sz;
  }

  const mdatPayloadSize = actualVideoBytes + audioTotalBytes;
  const mdatTotalSize = mdatHeaderSize + mdatPayloadSize;
  const freeBoxSize = targetTotalBytes - ftyp.byteLength - moovSize -
    trailingFreeBytes - mdatTotalSize;
  if (freeBoxSize < 8) {
    throw new Error(`Invalid freeBoxSize ${freeBoxSize}`);
  }

  const mdatBoxStart = fastStart
    ? ftyp.byteLength + moovSize + freeBoxSize
    : ftyp.byteLength + freeBoxSize;
  const mdatPayloadStart = mdatBoxStart + mdatHeaderSize;

  // Compute interleaved chunk offsets inside `mdat`
  const vChunkOffsets = new Array<number>(numChunks);
  const aChunkOffsets = new Array<number>(numChunks);
  let cursor = mdatPayloadStart;
  let vIdx = 0;
  for (let c = 0; c < numChunks; c++) {
    vChunkOffsets[c] = cursor;
    const vCount = Math.min(gopSize, videoFrames - vIdx);
    let vChunkBytes = 0;
    for (let j = 0; j < vCount; j++) {
      vChunkBytes += videoSampleSizes[vIdx + j];
    }
    cursor += vChunkBytes;
    vIdx += vCount;

    const aCount = c < audioRemainder
      ? audioPerChunkBase + 1
      : audioPerChunkBase;
    aChunkOffsets[c] = overlapAudioWithVideo && c === 0
      ? vChunkOffsets[0] + 8 // H01-R2: intentionally overlap audio chunk 0 with video chunk 0!
      : cursor;
    cursor += aCount * audioSampleSize;
  }

  const moovVChunkOffsets = [...vChunkOffsets];
  if (badFirstVideoChunkOffset !== undefined) {
    moovVChunkOffsets[0] = badFirstVideoChunkOffset;
  }
  const finalMoov = buildMoov(moovVChunkOffsets, aChunkOffsets);
  equal(finalMoov.byteLength, moovSize);

  // Allocate single exact target buffer and stamp boxes + NAL framing headers
  const file = new Uint8Array(targetTotalBytes);
  const view = new DataView(file.buffer);
  const corruptSet = new Set(corruptVideoSampleIndices);

  let writePos = 0;
  file.set(ftyp, writePos);
  writePos += ftyp.byteLength;

  if (fastStart) {
    file.set(finalMoov, writePos);
    writePos += finalMoov.byteLength;
  }

  // `free` box
  view.setUint32(writePos, freeBoxSize);
  file.set(fourcc("free"), writePos + 4);
  writePos += freeBoxSize;

  // 64-bit `mdat` header (`size = 1`, followed by 64-bit `mdatTotalSize`)
  equal(writePos, mdatBoxStart);
  view.setUint32(writePos, 1);
  file.set(fourcc("mdat"), writePos + 4);
  view.setBigUint64(writePos + 8, BigInt(mdatTotalSize));

  // Stamp every video sample's length-prefixed H.264 NAL headers & every AAC frame header
  vIdx = 0;
  for (let c = 0; c < numChunks; c++) {
    let samplePos = vChunkOffsets[c];
    const vCount = Math.min(gopSize, videoFrames - vIdx);
    for (let j = 0; j < vCount; j++) {
      const globalSampleIdx = vIdx + j;
      const sz = videoSampleSizes[globalSampleIdx];
      if (corruptSet.has(globalSampleIdx)) {
        // Corrupt H.264 NAL length & forbidden_zero_bit=1 (0xff) at this specific sample!
        view.setUint32(samplePos, sz + 999);
        file[samplePos + 4] = 0xff;
      } else if (globalSampleIdx % gopSize === 0) {
        // Keyframe: 12-byte SEI NAL (type 6) + IDR Coded Slice NAL (type 5 = 0x65)
        const seiNalLen = 8;
        view.setUint32(samplePos, seiNalLen);
        file[samplePos + 4] = 0x06; // SEI
        file[samplePos + 5] = 0x05;
        const idrNalLen = sz - 4 - seiNalLen - 4;
        view.setUint32(samplePos + 4 + seiNalLen, idrNalLen);
        file[samplePos + 4 + seiNalLen + 4] = 0x65; // IDR slice
        file[samplePos + 4 + seiNalLen + 5] = 0x88;
      } else {
        // Non-IDR P-frame: 1 Coded Slice NAL (type 1 = 0x41)
        view.setUint32(samplePos, sz - 4);
        file[samplePos + 4] = 0x41; // Non-IDR slice
        file[samplePos + 5] = 0x9a;
      }
      samplePos += sz;
    }
    vIdx += vCount;

    const aCount = c < audioRemainder
      ? audioPerChunkBase + 1
      : audioPerChunkBase;
    let aPos = aChunkOffsets[c];
    for (let a = 0; a < aCount; a++) {
      if (aPos + 6 <= targetTotalBytes && !(overlapAudioWithVideo && c === 0)) {
        file[aPos] = 0x21;
        file[aPos + 1] = 0x10;
        file[aPos + 2] = 0x04;
      }
      aPos += audioSampleSize;
    }
  }

  writePos += mdatTotalSize;
  for (let f = 0; f < extraTrailingFreeBoxes; f++) {
    view.setUint32(writePos, 16);
    file.set(fourcc("free"), writePos + 4);
    writePos += 16;
  }
  if (!fastStart) {
    file.set(finalMoov, writePos);
    writePos += finalMoov.byteLength;
  }
  equal(writePos, targetTotalBytes);
  return file;
}

type Q1MeasurementRow = {
  caseId: string;
  sizeBytes: number;
  layout: "fast-start" | "tail-moov";
  rangeRequests: number;
  bytesFetched: number;
  elapsedMs: number;
  heapDeltaKiB: number;
  outcome:
    | "PASS_200_READY"
    | "REJECT_422_MEDIA_INVALID"
    | "FAIL_CLOSED_503_BUDGET";
  detail: string;
};

async function measureMp4Verification(
  caseId: string,
  layout: "fast-start" | "tail-moov",
  bytes: Uint8Array,
  declaredSizeBytes = bytes.byteLength,
  extraOpts?: { maxReadBytes?: number; timeoutMs?: number },
): Promise<Q1MeasurementRow> {
  let rangeRequests = 0;
  let bytesFetched = 0;
  const memBefore = Deno.memoryUsage().heapUsed;
  const t0 = performance.now();

  try {
    const res = await verifyMp4Video(
      {
        exists: true,
        sizeBytes: bytes.byteLength,
        readRange(start, endInclusive) {
          rangeRequests++;
          bytesFetched += endInclusive - start + 1;
          return Promise.resolve(bytes.slice(start, endInclusive + 1));
        },
      },
      { declaredSizeBytes, ...extraOpts },
    );
    const elapsedMs = Number((performance.now() - t0).toFixed(2));
    const heapDeltaKiB = Math.round(
      (Deno.memoryUsage().heapUsed - memBefore) / 1024,
    );

    ok(
      rangeRequests <= MAX_VERIFICATION_RANGE_READS,
      `${caseId}: exceeded 8 Range requests (${rangeRequests})`,
    );
    ok(
      bytesFetched <= MAX_VERIFICATION_READ_BYTES,
      `${caseId}: exceeded 2 MB fetched (${bytesFetched})`,
    );
    ok(elapsedMs < 5_000, `${caseId}: exceeded 5s budget (${elapsedMs}ms)`);

    if (res.valid) {
      return {
        caseId,
        sizeBytes: bytes.byteLength,
        layout,
        rangeRequests,
        bytesFetched,
        elapsedMs,
        heapDeltaKiB,
        outcome: "PASS_200_READY",
        detail: `${res.videoCodec}/${
          res.audioCodec ?? "silent"
        } ${res.durationMs}ms`,
      };
    }
    return {
      caseId,
      sizeBytes: bytes.byteLength,
      layout,
      rangeRequests,
      bytesFetched,
      elapsedMs,
      heapDeltaKiB,
      outcome: "REJECT_422_MEDIA_INVALID",
      detail: res.reason,
    };
  } catch (err) {
    const elapsedMs = Number((performance.now() - t0).toFixed(2));
    const heapDeltaKiB = Math.round(
      (Deno.memoryUsage().heapUsed - memBefore) / 1024,
    );
    ok(err instanceof StorageUnavailableError);
    ok(
      rangeRequests <= MAX_VERIFICATION_RANGE_READS,
      `${caseId}: exceeded 8 Range requests (${rangeRequests})`,
    );
    ok(
      bytesFetched <= MAX_VERIFICATION_READ_BYTES,
      `${caseId}: exceeded 2 MB fetched (${bytesFetched})`,
    );
    ok(elapsedMs < 5_000, `${caseId}: exceeded 5s budget (${elapsedMs}ms)`);
    return {
      caseId,
      sizeBytes: bytes.byteLength,
      layout,
      rangeRequests,
      bytesFetched,
      elapsedMs,
      heapDeltaKiB,
      outcome: "FAIL_CLOSED_503_BUDGET",
      detail: err.message,
    };
  }
}

// ---------------------------------------------------------------------------
// Task 1 — Q1 Media Verification & H01 Acceptance Matrix
// ---------------------------------------------------------------------------

Deno.test("12A Task 1 — Q1 MP4 H.264/AAC scale & H01 matrix (Small <=2MB ~60s, Medium 12.5MB 30s, Near-50MB ~60s, fast-start/tail-moov, malformed, 3x H01 & deep non-first corruption) within 8 Range / 2 MB / 5s budget", async () => {
  const measurements: Q1MeasurementRow[] = [];

  // 1. Small disk fixtures (1,331 B, 3.0s)
  const diskFast = await Deno.readFile(
    new URL("../fixtures/real_h264_aac_faststart.mp4", import.meta.url),
  );
  const diskTail = await Deno.readFile(
    new URL("../fixtures/real_h264_aac_tailmoov.mp4", import.meta.url),
  );
  const mDiskFast = await measureMp4Verification(
    "Q1-S01-disk-faststart",
    "fast-start",
    diskFast,
  );
  equal(mDiskFast.outcome, "PASS_200_READY");
  equal(mDiskFast.rangeRequests, 2);
  equal(mDiskFast.bytesFetched, diskFast.byteLength);
  measurements.push(mDiskFast);

  const mDiskTail = await measureMp4Verification(
    "Q1-S02-disk-tailmoov",
    "tail-moov",
    diskTail,
  );
  equal(mDiskTail.outcome, "PASS_200_READY");
  equal(mDiskTail.rangeRequests, 2);
  measurements.push(mDiskTail);

  // 2. Small Near-60s (1,920,000 B <= 2 MB, 59,900 ms, 1,797 H.264 + 2,579 AAC frames): fast-start & tail-moov
  {
    const small60Fast = buildRealisticScaledMp4({
      targetTotalBytes: 1_920_000,
      videoFrames: 1_797,
      fastStart: true,
    });
    const m = await measureMp4Verification(
      "Q1-S03-1.92MB-59.9s-faststart",
      "fast-start",
      small60Fast,
    );
    equal(m.outcome, "PASS_200_READY");
    equal(m.rangeRequests, 2);
    equal(m.bytesFetched, 1_920_000);
    measurements.push(m);
  }
  {
    const small60Tail = buildRealisticScaledMp4({
      targetTotalBytes: 1_920_000,
      videoFrames: 1_797,
      fastStart: false,
      useCo64: true,
    });
    const m = await measureMp4Verification(
      "Q1-S04-1.92MB-59.9s-tailmoov-co64",
      "tail-moov",
      small60Tail,
    );
    equal(m.outcome, "PASS_200_READY");
    equal(m.rangeRequests, 2);
    measurements.push(m);
  }

  // 3. Small Near-60s: 3x H01 reproductions & non-first sample corruption (sample #1, #900, #1796)
  for (
    const [label, corruptedIdx] of [
      ["H01-R3-small-sample2", 1],
      ["H01-R3-small-mid-sample900", 900],
      ["H01-R3-small-last-sample1796", 1_796],
    ] as const
  ) {
    const corrupted = buildRealisticScaledMp4({
      targetTotalBytes: 1_920_000,
      videoFrames: 1_797,
      fastStart: true,
      corruptVideoSampleIndices: [corruptedIdx],
    });
    const m = await measureMp4Verification(label, "fast-start", corrupted);
    equal(m.outcome, "REJECT_422_MEDIA_INVALID");
    measurements.push(m);
  }

  // 4. Medium Realistic Multi-Chunk (12,500,000 B / 12.5 MB, 30,000 ms, 900 H.264 + 1,292 AAC frames)
  // Under Q1 PA-1: full structural validation + sample-table multi-point payload sampling reaches READY within budget!
  for (const fastStart of [true, false]) {
    const med = buildRealisticScaledMp4({
      targetTotalBytes: 12_500_000,
      videoFrames: 900,
      fastStart,
    });
    const m = await measureMp4Verification(
      fastStart ? "Q1-M01-12.5MB-30s-faststart" : "Q1-M02-12.5MB-30s-tailmoov",
      fastStart ? "fast-start" : "tail-moov",
      med,
    );
    equal(m.outcome, "PASS_200_READY");
    ok(m.rangeRequests <= MAX_VERIFICATION_RANGE_READS);
    ok(m.bytesFetched <= MAX_VERIFICATION_READ_BYTES);
    measurements.push(m);
  }

  // 5. Near-50,000,000 Bytes & Near-60s Realistic Multi-Chunk (49,950,000 B, 59,900 ms, 1,797 H.264 + 2,579 AAC frames)
  // Under Q1 PA-1: both fast-start & tail-moov/co64 reach 200 READY within 8 Range / 2 MB / 5s!
  {
    const near50Fast = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_797,
      fastStart: true,
    });
    const mFast = await measureMp4Verification(
      "Q1-L01-49.95MB-59.9s-faststart",
      "fast-start",
      near50Fast,
    );
    equal(mFast.outcome, "PASS_200_READY");
    ok(mFast.rangeRequests <= MAX_VERIFICATION_RANGE_READS);
    ok(mFast.bytesFetched <= MAX_VERIFICATION_READ_BYTES);
    measurements.push(mFast);

    // Confirm V2 handler transitions 49.95 MB / 59.9s video to 200 ready!
    const shopAId = "20000000-0000-4000-8000-000000000001";
    const prodA1 = "40000000-0000-4000-8000-000000000001";
    const catId = "30000000-0000-4000-8000-000000000001";
    const sellerHeaders = await signedHeaders({ sub: authIds.buyerA });
    const cursor = await createCatalogCursor(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const quoteSigner = await createQuoteSigner(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const memStorage = createMemoryVideoStorageAdapter();
    const db = createMockVideoDb({
      shops: [{ id: shopAId, sellerId: authIds.buyerA, sellerActive: true }],
      products: [{
        id: prodA1,
        shopId: shopAId,
        categoryId: catId,
        categoryActive: true,
        name: "Áo thun",
        priceAmount: "200000",
        status: "active",
        moderationHidden: false,
        inStock: true,
        images: [{ id: "50000000-0000-4000-8000-000000000001", position: 0 }],
        createdAt: "2026-12-19T00:00:00.000000Z",
      }],
    });
    const gw = createPrivateGateway({
      pool: db.pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      videoStorage: memStorage,
      quota: createMemoryQuotaStore(),
      allowedOrigins: ["https://app.smartshop.test"],
    });
    const h = new Headers(sellerHeaders);
    h.set("Content-Type", "application/json");
    const v1Res = await gw(
      new Request("https://api.smartshop.test/seller/videos/upload-session", {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          content_type: "video/mp4",
          size_bytes: near50Fast.byteLength,
        }),
      }),
    );
    equal(v1Res.status, 201);
    const v1Json = await v1Res.json();
    const vid = v1Json.data.video_id as string;
    memStorage.uploadWithTusGrant(v1Json.data.upload.upload_token, near50Fast);

    const v2Res = await gw(
      new Request("https://api.smartshop.test/seller/videos", {
        method: "POST",
        headers: h,
        body: JSON.stringify({ video_id: vid }),
      }),
    );
    equal(v2Res.status, 200);
    const v2Json = await v2Res.json();
    equal(v2Json.data.upload_status, "ready");
    equal(v2Json.data.duration_ms, 59_900);
  }
  {
    const near50Tail = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_797,
      fastStart: false,
      useCo64: true,
    });
    const mTail = await measureMp4Verification(
      "Q1-L02-49.95MB-59.9s-tailmoov-co64",
      "tail-moov",
      near50Tail,
    );
    equal(mTail.outcome, "PASS_200_READY");
    ok(mTail.rangeRequests <= MAX_VERIFICATION_RANGE_READS);
    ok(mTail.bytesFetched <= MAX_VERIFICATION_READ_BYTES);
    measurements.push(mTail);
  }

  // 6. Negative Structural & Sampled-Region Cases at Near-50MB Scale
  {
    // Oversize > 50,000,000 bytes (50,000,001 B) rejected immediately with 0 Range reads!
    let rangeReqs = 0;
    const oversizeRes = await verifyMp4Video(
      {
        exists: true,
        sizeBytes: 50_000_001,
        readRange() {
          rangeReqs++;
          return Promise.resolve(new Uint8Array(0));
        },
      },
      { declaredSizeBytes: 50_000_001 },
    );
    equal(oversizeRes.valid, false);
    if (!oversizeRes.valid) equal(oversizeRes.reason, "size_out_of_range");
    equal(rangeReqs, 0);
  }
  {
    // Over 60s duration (1,801 frames = 60,034 ms > 60,000 ms) at 49.95 MB tail-moov
    const over60s = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_801,
      fastStart: false,
    });
    const m = await measureMp4Verification(
      "Q1-MAL01-49.95MB-60.034s-overduration",
      "tail-moov",
      over60s,
    );
    equal(m.outcome, "REJECT_422_MEDIA_INVALID");
    ok(m.rangeRequests <= 3);
    measurements.push(m);
  }
  {
    // Disallowed HEVC (hvc1) codec at 49.95 MB fast-start
    const hevc50 = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_797,
      fastStart: true,
      videoCodec: "hvc1",
    });
    const m = await measureMp4Verification(
      "Q1-MAL02-49.95MB-hevc-codec",
      "fast-start",
      hevc50,
    );
    equal(m.outcome, "REJECT_422_MEDIA_INVALID");
    ok(m.rangeRequests <= 3);
    measurements.push(m);
  }
  {
    // Spoofed mvhd/tkhd/mdhd (15s) vs actual stts (60.034s) at 49.95 MB
    const spoofed50 = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_801,
      fastStart: true,
      spoofHeaderDurationMs: 15_000,
    });
    const m = await measureMp4Verification(
      "Q1-MAL03-49.95MB-spoofed-stts",
      "fast-start",
      spoofed50,
    );
    equal(m.outcome, "REJECT_422_MEDIA_INVALID");
    ok(m.rangeRequests <= 3);
    measurements.push(m);
  }
  {
    // Invalid chunk offset pointing inside ftyp/moov instead of mdat at 49.95 MB
    const badOffset50 = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_797,
      fastStart: true,
      badFirstVideoChunkOffset: 16,
    });
    const m = await measureMp4Verification(
      "Q1-MAL04-49.95MB-invalid-stco-offset",
      "fast-start",
      badOffset50,
    );
    equal(m.outcome, "REJECT_422_MEDIA_INVALID");
    equal(m.detail, "sample_offset_outside_mdat");
    measurements.push(m);
  }
  {
    // H01-R1 at 49.95 MB: stsc sample_description_index = 999
    const h01Descr50 = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_797,
      fastStart: false,
      badStscDescrIndex: 999,
    });
    const m = await measureMp4Verification(
      "H01-R1-49.95MB-bad-stsc-descr-999",
      "tail-moov",
      h01Descr50,
    );
    equal(m.outcome, "REJECT_422_MEDIA_INVALID");
    equal(m.detail, "stsc_invalid_entry");
    ok(m.rangeRequests <= 3);
    measurements.push(m);
  }
  {
    // H01-R2 at 49.95 MB: cross-track audio/video chunk overlap
    const h01Overlap50 = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_797,
      fastStart: true,
      overlapAudioWithVideo: true,
    });
    const m = await measureMp4Verification(
      "H01-R2-49.95MB-cross-track-overlap",
      "fast-start",
      h01Overlap50,
    );
    equal(m.outcome, "REJECT_422_MEDIA_INVALID");
    equal(m.detail, "cross_track_chunk_overlap");
    ok(m.rangeRequests <= 3);
    measurements.push(m);
  }
  // H01-R3 & Multi-Point Sampled Region Corruption at 49.95 MB (Head sample #2, Middle sample #898/#900, Tail sample #1796)
  for (
    const [caseId, fastStart, badIdx] of [
      ["H01-R3-49.95MB-head-sample2", true, 1],
      ["H01-R3-49.95MB-tailmoov-head-sample2", false, 1],
      ["H01-R3-49.95MB-mid-sample898", true, 898],
      ["H01-R3-49.95MB-mid-sample900", false, 900],
      ["H01-R3-49.95MB-tail-sample1796", true, 1_796],
    ] as const
  ) {
    const corrupted50 = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_797,
      fastStart,
      corruptVideoSampleIndices: [badIdx],
    });
    const m = await measureMp4Verification(
      caseId,
      fastStart ? "fast-start" : "tail-moov",
      corrupted50,
    );
    equal(m.outcome, "REJECT_422_MEDIA_INVALID");
    measurements.push(m);
  }

  // 7. Resource Budget Exhaustion -> ALWAYS Fail-Closed 503 (never returns ready on exhausted budget!)
  {
    // 7a. Range-request budget exhaustion: 8 uncached trailing `free` boxes before tail `moov` (> 8 Range reads needed)
    const manyBoxes50 = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_797,
      fastStart: false,
      extraTrailingFreeBoxes: 8,
    });
    const mReqExhausted = await measureMp4Verification(
      "Q1-BUDGET01-49.95MB-range-count-exhausted",
      "tail-moov",
      manyBoxes50,
    );
    equal(mReqExhausted.outcome, "FAIL_CLOSED_503_BUDGET");
    equal(mReqExhausted.rangeRequests, 8);
    measurements.push(mReqExhausted);

    // 7b. Byte budget exhaustion: 65,540 B cap allows 64 KiB prefix (ftyp+moov) leaving only 4 B (< 5 B needed for Mid/Tail NAL probe) -> fail-closed 503!
    const valid50 = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_797,
      fastStart: true,
    });
    const mByteExhausted = await measureMp4Verification(
      "Q1-BUDGET02-49.95MB-byte-cap-exhausted",
      "fast-start",
      valid50,
      valid50.byteLength,
      { maxReadBytes: 65_540 },
    );
    equal(mByteExhausted.outcome, "FAIL_CLOSED_503_BUDGET");
    measurements.push(mByteExhausted);
  }

  // 8. Honest Residual Limitation Check (PA-1):
  // Corruption strictly inside an unsampled intermediate frame (sample #450 @ ~15s / ~12.5 MB)
  // while container/sample tables and Head [0..3], Middle [897..900], and Tail [1793..1796] are valid
  // is outside Q1's 2 MB bounded sampling coverage (never misrepresented as full bitstream decode).
  {
    const unsampledCorrupt50 = buildRealisticScaledMp4({
      targetTotalBytes: 49_950_000,
      videoFrames: 1_797,
      fastStart: true,
      corruptVideoSampleIndices: [450],
    });
    const mResidual = await measureMp4Verification(
      "Q1-RESIDUAL-49.95MB-unsampled-sample450",
      "fast-start",
      unsampledCorrupt50,
    );
    equal(mResidual.outcome, "PASS_200_READY");
    measurements.push(mResidual);
  }

  console.log(
    `[12A1_Q1_MEASUREMENTS] ${JSON.stringify(measurements)}`,
  );
});

// ---------------------------------------------------------------------------
// Task 2 — HTTP Loopback Storage Acceptance (All 9 Required Checks)
// (Real Local Supabase Storage Docker stack is BLOCKED on host: NO_DOCKER / NO_SUPABASE_CLI)
// ---------------------------------------------------------------------------

const canBindLoopback =
  Deno.permissions.querySync({ name: "net", host: "127.0.0.1" }).state ===
    "granted";

Deno.test({
  name:
    "12A Task 2 — HTTP Loopback Storage 9-point acceptance: 1.92MB ~60s chunked TUS upload, HEAD resume, wrong bucket/path, overwrite 409, token scope, 30m business expiry vs 2h Storage token, private bucket, signed playback & HTTP 206 Range",
  ignore: !canBindLoopback,
  async fn() {
    let clock = Date.UTC(2026, 11, 19, 5, 0, 0);
    const serviceKey = "service-role-12a-loopback-key";
    const storageTokenTtlMs = 2 * 60 * 60 * 1000; // Supabase Storage default 2h signed upload token

    type UploadGrant = {
      bucket: string;
      objectPath: string;
      upsert: boolean;
      expiresAtMs: number;
      used: boolean;
    };
    type TusSession = {
      bucket: string;
      objectPath: string;
      uploadLength: number;
      buffer: Uint8Array;
      offset: number;
      expiresAtMs: number;
    };
    type DownloadGrant = {
      bucket: string;
      objectPath: string;
      expiresAtMs: number;
    };

    const privateObjects = new Map<string, Uint8Array>();
    const uploadGrants = new Map<string, UploadGrant>();
    const tusSessions = new Map<string, TusSession>();
    const downloadGrants = new Map<string, DownloadGrant>();

    const storageAc = new AbortController();
    const storageServer = Deno.serve(
      {
        hostname: "127.0.0.1",
        port: 0,
        signal: storageAc.signal,
        onListen: () => {},
      },
      async (req) => {
        const url = new URL(req.url);
        const path = url.pathname;

        // Private bucket: block public & unsigned object reads
        if (
          path.startsWith("/storage/v1/object/public/") ||
          path.startsWith("/storage/v1/object/authenticated/")
        ) {
          return new Response(
            JSON.stringify({ error: "Bucket not public" }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          );
        }

        const uploadSignPrefix = "/storage/v1/object/upload/sign/";
        if (req.method === "POST" && path.startsWith(uploadSignPrefix)) {
          if (req.headers.get("Authorization") !== `Bearer ${serviceKey}`) {
            return new Response("Unauthorized", { status: 401 });
          }
          const rest = path.slice(uploadSignPrefix.length);
          const slash = rest.indexOf("/");
          const bucket = decodeURIComponent(rest.slice(0, slash));
          const objectPath = rest
            .slice(slash + 1)
            .split("/")
            .map(decodeURIComponent)
            .join("/");
          const upsert = req.headers.get("x-upsert") === "true";
          if (!upsert && privateObjects.has(`${bucket}/${objectPath}`)) {
            return new Response(
              JSON.stringify({ statusCode: "409", error: "Duplicate" }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }
          const token = `tus12a_${crypto.randomUUID()}`;
          uploadGrants.set(token, {
            bucket,
            objectPath,
            upsert,
            expiresAtMs: clock + storageTokenTtlMs,
            used: false,
          });
          return new Response(
            JSON.stringify({
              url: `/object/upload/sign/${bucket}/${objectPath}?token=${token}`,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        const signPrefix = "/storage/v1/object/sign/";
        if (req.method === "POST" && path.startsWith(signPrefix)) {
          if (req.headers.get("Authorization") !== `Bearer ${serviceKey}`) {
            return new Response("Unauthorized", { status: 401 });
          }
          const rest = path.slice(signPrefix.length);
          const slash = rest.indexOf("/");
          const bucket = decodeURIComponent(rest.slice(0, slash));
          const objectPath = rest
            .slice(slash + 1)
            .split("/")
            .map(decodeURIComponent)
            .join("/");
          if (!privateObjects.has(`${bucket}/${objectPath}`)) {
            return new Response(
              JSON.stringify({
                statusCode: "404",
                message: "Object not found",
              }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }
          const body = (await req.json()) as { expiresIn?: number };
          const dlToken = `dl12a_${crypto.randomUUID()}`;
          downloadGrants.set(dlToken, {
            bucket,
            objectPath,
            expiresAtMs: clock + Number(body.expiresIn ?? 60) * 1000,
          });
          return new Response(
            JSON.stringify({
              signedURL:
                `/object/sign/${bucket}/${objectPath}?token=${dlToken}`,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }

        if (req.method === "POST" && path === "/storage/v1/upload/resumable") {
          const sig = req.headers.get("x-signature") ?? "";
          const grant = uploadGrants.get(sig);
          if (!grant || clock >= grant.expiresAtMs) {
            return new Response("Unauthorized", { status: 401 });
          }
          const meta: Record<string, string> = {};
          for (
            const part of (req.headers.get("Upload-Metadata") ?? "").split(",")
          ) {
            const [k, v] = part.trim().split(/\s+/, 2);
            if (k) meta[k] = v ? atob(v) : "";
          }
          if (
            meta.bucketName !== grant.bucket ||
            meta.objectName !== grant.objectPath
          ) {
            return new Response("Forbidden scope", { status: 403 });
          }
          if (
            grant.used ||
            (!grant.upsert &&
              privateObjects.has(`${grant.bucket}/${grant.objectPath}`))
          ) {
            return new Response("Conflict", { status: 409 });
          }
          const len = Number(req.headers.get("Upload-Length") ?? "-1");
          grant.used = true;
          const id = crypto.randomUUID();
          tusSessions.set(id, {
            bucket: grant.bucket,
            objectPath: grant.objectPath,
            uploadLength: len,
            buffer: new Uint8Array(len),
            offset: 0,
            expiresAtMs: grant.expiresAtMs,
          });
          return new Response(null, {
            status: 201,
            headers: {
              "Tus-Resumable": "1.0.0",
              Location: `${url.origin}/storage/v1/upload/resumable/${id}`,
            },
          });
        }

        const tusPrefix = "/storage/v1/upload/resumable/";
        if (path.startsWith(tusPrefix)) {
          const id = path.slice(tusPrefix.length);
          const s = tusSessions.get(id);
          if (!s || clock >= s.expiresAtMs) {
            return new Response("Not Found", { status: 404 });
          }
          if (req.method === "HEAD") {
            return new Response(null, {
              status: 200,
              headers: {
                "Tus-Resumable": "1.0.0",
                "Upload-Offset": String(s.offset),
                "Upload-Length": String(s.uploadLength),
              },
            });
          }
          if (req.method === "PATCH") {
            const off = Number(req.headers.get("Upload-Offset") ?? "-1");
            if (off !== s.offset) {
              return new Response("Conflict", { status: 409 });
            }
            const chunk = new Uint8Array(await req.arrayBuffer());
            s.buffer.set(chunk, s.offset);
            s.offset += chunk.byteLength;
            if (s.offset === s.uploadLength) {
              privateObjects.set(`${s.bucket}/${s.objectPath}`, s.buffer);
              tusSessions.delete(id);
            }
            return new Response(null, {
              status: 204,
              headers: {
                "Tus-Resumable": "1.0.0",
                "Upload-Offset": String(s.offset),
              },
            });
          }
        }

        if (
          (req.method === "HEAD" || req.method === "GET") &&
          path.startsWith(signPrefix)
        ) {
          const token = url.searchParams.get("token") ?? "";
          const g = downloadGrants.get(token);
          if (!g || clock >= g.expiresAtMs) {
            return new Response("Forbidden", { status: 403 });
          }
          const rest = path.slice(signPrefix.length);
          const slash = rest.indexOf("/");
          const bucket = decodeURIComponent(rest.slice(0, slash));
          const objectPath = rest
            .slice(slash + 1)
            .split("/")
            .map(decodeURIComponent)
            .join("/");
          if (bucket !== g.bucket || objectPath !== g.objectPath) {
            return new Response("Scope mismatch", { status: 403 });
          }
          const bytes = privateObjects.get(`${bucket}/${objectPath}`);
          if (!bytes) return new Response("Not Found", { status: 404 });

          const etag = `"sha256-${bytes.byteLength}-${bytes[0]}-${
            bytes[bytes.byteLength - 1]
          }"`;
          if (
            req.headers.has("If-Match") && req.headers.get("If-Match") !== etag
          ) {
            return new Response(null, { status: 412 });
          }
          if (req.method === "HEAD") {
            return new Response(null, {
              status: 200,
              headers: {
                ETag: etag,
                "Accept-Ranges": "bytes",
                "Content-Type": "video/mp4",
                "Content-Length": String(bytes.byteLength),
              },
            });
          }
          const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get("Range") ?? "");
          if (!r) {
            return new Response(bytes.slice().buffer, {
              status: 200,
              headers: {
                ETag: etag,
                "Content-Type": "video/mp4",
                "Content-Length": String(bytes.byteLength),
              },
            });
          }
          const start = Number(r[1]);
          const end = r[2] ? Number(r[2]) : bytes.byteLength - 1;
          const slice = bytes.slice(start, end + 1);
          return new Response(slice.buffer, {
            status: 206,
            headers: {
              ETag: etag,
              "Accept-Ranges": "bytes",
              "Content-Type": "video/mp4",
              "Content-Range": `bytes ${start}-${end}/${bytes.byteLength}`,
              "Content-Length": String(slice.byteLength),
            },
          });
        }

        return new Response("Not Found", { status: 404 });
      },
    );

    const storageBase = `http://127.0.0.1:${storageServer.addr.port}`;
    const httpsOrigin = "https://storage-12a.smartshop.test";
    const loopbackFetch: typeof fetch = (input, init) => {
      if (input instanceof Request) {
        return fetch(
          new Request(input.url.replace(httpsOrigin, storageBase), input),
          init,
        );
      }
      return fetch(String(input).replace(httpsOrigin, storageBase), init);
    };

    const adapter = createSupabaseVideoStorageAdapter({
      projectUrl: httpsOrigin,
      serviceKey,
      bucket: DEFAULT_MEDIA_BUCKET,
      fetchImpl: loopbackFetch,
    });

    const shopAId = "20000000-0000-4000-8000-000000000001";
    const prodAId = "40000000-0000-4000-8000-000000000001";
    const catId = "30000000-0000-4000-8000-000000000001";
    const sellerHeaders = await signedHeaders({ sub: authIds.buyerA });
    const cursor = await createCatalogCursor(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const quoteSigner = await createQuoteSigner(
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const db = createMockVideoDb({
      now: () => clock,
      shops: [{ id: shopAId, sellerId: authIds.buyerA, sellerActive: true }],
      products: [{
        id: prodAId,
        shopId: shopAId,
        categoryId: catId,
        categoryActive: true,
        name: "Áo khoác",
        priceAmount: "450000",
        status: "active",
        moderationHidden: false,
        inStock: true,
        images: [{ id: "50000000-0000-4000-8000-000000000001", position: 0 }],
        createdAt: "2026-12-19T00:00:00.000000Z",
      }],
    });

    const priv = createPrivateGateway({
      pool: db.pool,
      authenticate: requireActor,
      cursor,
      quoteSigner,
      videoStorage: adapter,
      quota: createMemoryQuotaStore({ now: () => clock }),
      allowedOrigins: ["https://app.smartshop.test"],
      basePath: "/api-v1-private",
      now: () => clock,
    });
    const pub = createPublicGateway({
      pool: db.pool,
      cursor,
      videoStorage: adapter,
      signImage: (p, i) =>
        Promise.resolve(`https://storage.smartshop.test/img/${p}/${i}`),
      allowedOrigins: ["https://app.smartshop.test"],
      basePath: "/api-v1-public",
    });

    const gwAc = new AbortController();
    const gwServer = Deno.serve(
      {
        hostname: "127.0.0.1",
        port: 0,
        signal: gwAc.signal,
        onListen: () => {},
      },
      (req) =>
        new URL(req.url).pathname.startsWith("/api-v1-public")
          ? pub(req)
          : priv(req),
    );
    const gwBase = `http://127.0.0.1:${gwServer.addr.port}`;

    try {
      const mp4Bytes = buildRealisticScaledMp4({
        targetTotalBytes: 1_920_000,
        videoFrames: 1_797,
        fastStart: true,
      });

      // A. Open V1 upload session for 1.92 MB ~60s realistic H.264+AAC MP4
      const v1 = await (
        await fetch(`${gwBase}/api-v1-private/seller/videos/upload-session`, {
          method: "POST",
          headers: {
            Authorization: sellerHeaders.get("Authorization")!,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            content_type: "video/mp4",
            size_bytes: mp4Bytes.byteLength,
          }),
        })
      ).json();
      const vid = v1.data.video_id as string;
      const destUrl = new URL(v1.data.upload.upload_url);
      const bucketName = destUrl.searchParams.get("bucketName")!;
      const objectName = destUrl.searchParams.get("objectName")!;
      destUrl.searchParams.delete("bucketName");
      destUrl.searchParams.delete("objectName");

      // Check 3: Wrong bucket & wrong object path rejected (403)
      for (
        const [b, o] of [
          ["other-bucket", objectName],
          [
            bucketName,
            `videos/${shopAId}/60000000-0000-4000-8000-000000009999/1920000.mp4`,
          ],
        ] as const
      ) {
        const badRes = await loopbackFetch(destUrl.href, {
          method: "POST",
          headers: {
            "Tus-Resumable": "1.0.0",
            "Upload-Length": String(mp4Bytes.byteLength),
            "Upload-Metadata": `bucketName ${btoa(b)},objectName ${
              btoa(o)
            },contentType ${btoa("video/mp4")}`,
            "x-signature": v1.data.upload.upload_token,
            "x-upsert": "false",
          },
        });
        equal(badRes.status, 403);
      }

      // Check 1 & 2: Chunked TUS upload (512 KB chunks) + mid-upload disconnect & HEAD resume
      const createTus = await loopbackFetch(destUrl.href, {
        method: "POST",
        headers: {
          "Tus-Resumable": "1.0.0",
          "Upload-Length": String(mp4Bytes.byteLength),
          "Upload-Metadata": `bucketName ${btoa(bucketName)},objectName ${
            btoa(objectName)
          },contentType ${btoa("video/mp4")}`,
          "x-signature": v1.data.upload.upload_token,
          "x-upsert": "false",
        },
      });
      equal(createTus.status, 201);
      const tusLoc = createTus.headers.get("Location")!;

      const chunkSize = 512 * 1024;
      let offset = 0;
      let chunkNo = 0;
      while (offset < mp4Bytes.byteLength) {
        const end = Math.min(offset + chunkSize, mp4Bytes.byteLength);
        const patch = await loopbackFetch(tusLoc, {
          method: "PATCH",
          headers: {
            "Tus-Resumable": "1.0.0",
            "Content-Type": "application/offset+octet-stream",
            "Upload-Offset": String(offset),
          },
          body: mp4Bytes.slice(offset, end),
        });
        equal(patch.status, 204);
        chunkNo++;
        if (chunkNo === 2) {
          // Simulate client drop after 1 MiB -> resume via TUS HEAD
          const head = await loopbackFetch(tusLoc, {
            method: "HEAD",
            headers: { "Tus-Resumable": "1.0.0" },
          });
          equal(head.status, 200);
          offset = Number(head.headers.get("Upload-Offset"));
          equal(offset, end);
        } else {
          offset = Number(patch.headers.get("Upload-Offset"));
        }
      }
      equal(offset, mp4Bytes.byteLength);

      // Check 4: Overwrite protection (409)
      const overwrite = await loopbackFetch(destUrl.href, {
        method: "POST",
        headers: {
          "Tus-Resumable": "1.0.0",
          "Upload-Length": String(mp4Bytes.byteLength),
          "Upload-Metadata": `bucketName ${btoa(bucketName)},objectName ${
            btoa(objectName)
          },contentType ${btoa("video/mp4")}`,
          "x-signature": v1.data.upload.upload_token,
          "x-upsert": "false",
        },
      });
      equal(overwrite.status, 409);

      // Check 7: Private bucket blocks direct public/authenticated reads
      const pubDirect = await loopbackFetch(
        `${httpsOrigin}/storage/v1/object/public/${bucketName}/${objectName}`,
      );
      equal(pubDirect.status, 400);

      // Finalize V2 & Publish V4
      const v2Res = await fetch(`${gwBase}/api-v1-private/seller/videos`, {
        method: "POST",
        headers: {
          Authorization: sellerHeaders.get("Authorization")!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ video_id: vid }),
      });
      equal(v2Res.status, 200);
      const v2Json = await v2Res.json();
      equal(v2Json.data.duration_ms, 59_900);

      const v4Res = await fetch(
        `${gwBase}/api-v1-private/seller/videos/${vid}`,
        {
          method: "PATCH",
          headers: {
            Authorization: sellerHeaders.get("Authorization")!,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            caption: "12A 59.9s TUS + Range test",
            product_ids: [prodAId],
            is_public: true,
          }),
        },
      );
      equal(v4Res.status, 200);

      // Check 5, 8, 9: Signed playback URL, cross-path token scope denial (403), HTTP 206 mid-video seek & 300s expiry
      const v7Json = await (
        await fetch(`${gwBase}/api-v1-public/videos/${vid}/playback`)
      ).json();
      const playUrl = v7Json.data.url as string;

      // Tampering object path on a valid signed download token is rejected (403)
      const tamperedPlayUrl = playUrl.replace(vid, crypto.randomUUID());
      const tamperedPlayRes = await loopbackFetch(tamperedPlayUrl, {
        headers: { Range: "bytes=0-127" },
      });
      equal(tamperedPlayRes.status, 403);

      // Mid-file HTTP 206 Byte-Range seek (~30s mark at byte 950,000)
      const seekRes = await loopbackFetch(playUrl, {
        headers: { Range: "bytes=950000-954095" },
      });
      equal(seekRes.status, 206);
      equal(
        seekRes.headers.get("Content-Range"),
        `bytes 950000-954095/${mp4Bytes.byteLength}`,
      );
      deepEqual(
        new Uint8Array(await seekRes.arrayBuffer()),
        mp4Bytes.slice(950_000, 954_096),
      );

      // Check 6: Business session expiry (30m -> 410 UPLOAD_EXPIRED) even when Storage 2h upload token is still valid!
      const lateV1 = await (
        await fetch(`${gwBase}/api-v1-private/seller/videos/upload-session`, {
          method: "POST",
          headers: {
            Authorization: sellerHeaders.get("Authorization")!,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            content_type: "video/mp4",
            size_bytes: diskBytesForLateTest().byteLength,
          }),
        })
      ).json();
      const lateVid = lateV1.data.video_id as string;
      const lateDest = new URL(lateV1.data.upload.upload_url);
      const lateBucket = lateDest.searchParams.get("bucketName")!;
      const lateObj = lateDest.searchParams.get("objectName")!;
      lateDest.searchParams.delete("bucketName");
      lateDest.searchParams.delete("objectName");

      // Advance clock by 31 minutes: business session (30m) is expired, Storage token (2h) is still active!
      clock += 31 * 60 * 1000;

      // First verify old 300s playback URL also expired (403)
      equal(
        (await loopbackFetch(playUrl, { headers: { Range: "bytes=0-63" } }))
          .status,
        403,
      );

      // Late client finishes TUS upload into private Storage using still-valid 2h Storage token
      const lateBytes = diskBytesForLateTest();
      const lateTusCreate = await loopbackFetch(lateDest.href, {
        method: "POST",
        headers: {
          "Tus-Resumable": "1.0.0",
          "Upload-Length": String(lateBytes.byteLength),
          "Upload-Metadata": `bucketName ${btoa(lateBucket)},objectName ${
            btoa(lateObj)
          },contentType ${btoa("video/mp4")}`,
          "x-signature": lateV1.data.upload.upload_token,
          "x-upsert": "false",
        },
      });
      equal(lateTusCreate.status, 201);
      const latePatch = await loopbackFetch(
        lateTusCreate.headers.get("Location")!,
        {
          method: "PATCH",
          headers: {
            "Tus-Resumable": "1.0.0",
            "Content-Type": "application/offset+octet-stream",
            "Upload-Offset": "0",
          },
          body: new Uint8Array(lateBytes),
        },
      );
      equal(latePatch.status, 204);
      equal(privateObjects.has(`${lateBucket}/${lateObj}`), true);

      // V2 rejects late finalize with 410 UPLOAD_EXPIRED; late file stays strictly private (V7 -> 404)!
      const lateV2 = await fetch(`${gwBase}/api-v1-private/seller/videos`, {
        method: "POST",
        headers: {
          Authorization: sellerHeaders.get("Authorization")!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ video_id: lateVid }),
      });
      equal(lateV2.status, 410);
      equal((await lateV2.json()).error.code, "UPLOAD_EXPIRED");

      const lateV7 = await fetch(
        `${gwBase}/api-v1-public/videos/${lateVid}/playback`,
      );
      equal(lateV7.status, 404);

      // Check 10 (12A.1 PA-1): Near-limit 49.95 MB / 59.9s tail-moov co64 MP4 over live HTTP TUS (6 MB chunks) -> V2 200 READY!
      // Plus mid-verification object mutation (ETag / If-Match mismatch) -> fail-closed 503 MEDIA_UNAVAILABLE!
      const near50Tail = buildRealisticScaledMp4({
        targetTotalBytes: 49_950_000,
        videoFrames: 1_797,
        fastStart: false,
        useCo64: true,
      });
      const bigV1 = await (
        await fetch(`${gwBase}/api-v1-private/seller/videos/upload-session`, {
          method: "POST",
          headers: {
            Authorization: sellerHeaders.get("Authorization")!,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            content_type: "video/mp4",
            size_bytes: near50Tail.byteLength,
          }),
        })
      ).json();
      const bigVid = bigV1.data.video_id as string;
      const bigDest = new URL(bigV1.data.upload.upload_url);
      const bigBucket = bigDest.searchParams.get("bucketName")!;
      const bigObj = bigDest.searchParams.get("objectName")!;
      bigDest.searchParams.delete("bucketName");
      bigDest.searchParams.delete("objectName");

      const bigTusCreate = await loopbackFetch(bigDest.href, {
        method: "POST",
        headers: {
          "Tus-Resumable": "1.0.0",
          "Upload-Length": String(near50Tail.byteLength),
          "Upload-Metadata": `bucketName ${btoa(bigBucket)},objectName ${
            btoa(bigObj)
          },contentType ${btoa("video/mp4")}`,
          "x-signature": bigV1.data.upload.upload_token,
          "x-upsert": "false",
        },
      });
      equal(bigTusCreate.status, 201);
      const bigLoc = bigTusCreate.headers.get("Location")!;
      const tusChunk6Mb = 6 * 1024 * 1024;
      for (let off = 0; off < near50Tail.byteLength; off += tusChunk6Mb) {
        const end = Math.min(off + tusChunk6Mb, near50Tail.byteLength);
        const p = await loopbackFetch(bigLoc, {
          method: "PATCH",
          headers: {
            "Tus-Resumable": "1.0.0",
            "Content-Type": "application/offset+octet-stream",
            "Upload-Offset": String(off),
          },
          body: near50Tail.slice(off, end),
        });
        equal(p.status, 204);
      }

      // Simulate mid-verification object mutation between Range requests -> 412 If-Match mismatch -> 503 MEDIA_UNAVAILABLE (pending!)
      let rangeCallIdx = 0;
      const savedLastByte = near50Tail[near50Tail.byteLength - 1];
      const origStored = privateObjects.get(`${bigBucket}/${bigObj}`)!;
      const mutatingAdapter = createSupabaseVideoStorageAdapter({
        projectUrl: httpsOrigin,
        serviceKey,
        bucket: DEFAULT_MEDIA_BUCKET,
        fetchImpl: async (input, init) => {
          const reqObj = input instanceof Request
            ? input
            : new Request(String(input), init);
          if (reqObj.headers.has("Range")) {
            rangeCallIdx++;
            if (rangeCallIdx === 2) {
              origStored[origStored.byteLength - 1] ^= 0xff; // Mutate ETag mid-flight!
            }
          }
          return await loopbackFetch(input, init);
        },
      });
      const mutInspected = await mutatingAdapter.inspectVideoObject(bigObj);
      ok(mutInspected.exists);
      let mutThrew503 = false;
      try {
        await verifyMp4Video(mutInspected, {
          declaredSizeBytes: near50Tail.byteLength,
        });
      } catch (e) {
        mutThrew503 = e instanceof StorageUnavailableError;
      }
      equal(mutThrew503, true);
      origStored[origStored.byteLength - 1] = savedLastByte; // Restore immutable bytes

      // Clean V2 finalize over real HTTP Range 206 -> 200 READY (duration_ms = 59,900)!
      const bigV2 = await fetch(`${gwBase}/api-v1-private/seller/videos`, {
        method: "POST",
        headers: {
          Authorization: sellerHeaders.get("Authorization")!,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ video_id: bigVid }),
      });
      equal(bigV2.status, 200);
      const bigV2Json = await bigV2.json();
      equal(bigV2Json.data.upload_status, "ready");
      equal(bigV2Json.data.duration_ms, 59_900);
    } finally {
      gwAc.abort();
      storageAc.abort();
      await gwServer.finished;
      await storageServer.finished;
    }
  },
});

function diskBytesForLateTest(): Uint8Array {
  return buildRealisticScaledMp4({
    targetTotalBytes: 32_768,
    videoFrames: 30,
    fastStart: true,
  });
}
