import postgres from "postgres";
import type {
  SellerVideo,
  VideoUploadStatus,
} from "../../functions/_shared/seller_videos.ts";

// ---------------------------------------------------------------------------
// Standards-compliant ISO-BMFF MP4 + H.264 Baseline + AAC-LC binary builder
// ---------------------------------------------------------------------------

function u16(value: number): Uint8Array {
  return new Uint8Array([(value >>> 8) & 0xff, value & 0xff]);
}

function u32(value: number): Uint8Array {
  return new Uint8Array([
    (value >>> 24) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 8) & 0xff,
    value & 0xff,
  ]);
}

function u64(value: bigint): Uint8Array {
  const high = Number((value >> 32n) & 0xffffffffn);
  const low = Number(value & 0xffffffffn);
  return concat(u32(high), u32(low));
}

function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.byteLength;
  }
  return out;
}

function box(type: string, ...payloads: Uint8Array[]): Uint8Array {
  const body = concat(...payloads);
  return concat(u32(8 + body.byteLength), ascii(type), body);
}

function fullBox(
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
  return box(type, vf, ...payloads);
}

// Real ITU-T H.264 Baseline Profile Level 1.0 16x16 SPS, PPS, and IDR slice NAL units
const REAL_H264_SPS = new Uint8Array([
  0x67, // forbidden_zero_bit=0, nal_ref_idc=3, nal_unit_type=7 (SPS)
  0x42, // Baseline profile (66)
  0xc0, // constraint_set0_flag=1, constraint_set1_flag=1
  0x0a, // level_idc=10 (Level 1.0)
  0xd9,
  0x0f,
  0x04,
  0x4f,
  0xcb,
  0x80,
]);

const REAL_H264_PPS = new Uint8Array([
  0x68, // forbidden_zero_bit=0, nal_ref_idc=3, nal_unit_type=8 (PPS)
  0xce,
  0x3c,
  0x80,
]);

const REAL_H264_IDR_SLICE = new Uint8Array([
  0x65, // forbidden_zero_bit=0, nal_ref_idc=3, nal_unit_type=5 (IDR Coded Slice)
  0x88,
  0x84,
  0x00,
  0x10,
  0xff,
  0xfe,
  0xf6,
  0xf0,
  0xfe,
  0x05,
  0x36,
  0x56,
  0x04,
  0x50,
  0x96,
  0x7b,
  0x3f,
  0x53,
  0xe1,
]);

const REAL_H264_NON_IDR_SLICE = new Uint8Array([
  0x41, // forbidden_zero_bit=0, nal_ref_idc=2, nal_unit_type=1 (Non-IDR P-slice)
  0x9a,
  0x24,
  0x6c,
  0x40,
  0x80,
]);

// Real ISO/IEC 14496-3 AAC-LC silent SCE raw data block
const REAL_AAC_RAW_FRAME = new Uint8Array([
  0x21,
  0x10,
  0x04,
  0x60,
  0x8c,
  0x1c,
]);

function makeMvhd(timescale: number, duration: number): Uint8Array {
  const rate = u32(0x00010000); // 1.0
  const volume = new Uint8Array([0x01, 0x00, 0x00, 0x00]); // 1.0 + reserved(2)
  const reserved = new Uint8Array(8);
  const matrix = concat(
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
  const preDefined = new Uint8Array(24);
  const nextTrackId = u32(3);
  return fullBox(
    "mvhd",
    0,
    0,
    u32(0),
    u32(0),
    u32(timescale),
    u32(duration),
    rate,
    volume,
    reserved,
    matrix,
    preDefined,
    nextTrackId,
  );
}

function makeTkhd(
  trackId: number,
  durationInMovieScale: number,
  isVideo: boolean,
  width: number,
  height: number,
): Uint8Array {
  const matrix = concat(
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
  return fullBox(
    "tkhd",
    0,
    0x000003, // track_enabled | track_in_movie
    u32(0), // creation_time
    u32(0), // modification_time
    u32(trackId),
    u32(0), // reserved
    u32(durationInMovieScale),
    new Uint8Array(8), // reserved
    u16(0), // layer
    u16(0), // alternate_group
    u16(isVideo ? 0 : 0x0100), // volume
    u16(0), // reserved
    matrix,
    u32(isVideo ? (width << 16) >>> 0 : 0),
    u32(isVideo ? (height << 16) >>> 0 : 0),
  );
}

function makeMdhd(timescale: number, duration: number): Uint8Array {
  return fullBox(
    "mdhd",
    0,
    0,
    u32(0),
    u32(0),
    u32(timescale),
    u32(duration),
    u16(0x55c4), // 'und' language
    u16(0),
  );
}

function makeHdlr(handlerType: string, name: string): Uint8Array {
  return fullBox(
    "hdlr",
    0,
    0,
    u32(0),
    ascii(handlerType),
    new Uint8Array(12),
    ascii(name),
    new Uint8Array([0]),
  );
}

function makeVmhd(): Uint8Array {
  return fullBox("vmhd", 0, 1, new Uint8Array(8));
}

function makeSmhd(): Uint8Array {
  return fullBox("smhd", 0, 0, new Uint8Array(4));
}

function makeDinf(): Uint8Array {
  const url = fullBox("url ", 0, 1);
  const dref = fullBox("dref", 0, 0, u32(1), url);
  return box("dinf", dref);
}

function makeVideoStsd(
  codec: string,
  width: number,
  height: number,
  includeAvcC: boolean,
  corruptAvcCSpsType = false,
): Uint8Array {
  const sps = corruptAvcCSpsType
    ? concat(new Uint8Array([0x65]), REAL_H264_SPS.slice(1)) // wrong NAL type 5 instead of 7
    : REAL_H264_SPS;
  const avcCPayload = concat(
    new Uint8Array([
      0x01, // configurationVersion = 1
      sps[1], // AVCProfileIndication
      sps[2], // profile_compatibility
      sps[3], // AVCLevelIndication
      0xff, // 6 bits reserved (111111) + lengthSizeMinusOne = 3 (4-byte NAL length)
      0xe1, // 3 bits reserved (111) + numOfSequenceParameterSets = 1
    ]),
    u16(sps.byteLength),
    sps,
    new Uint8Array([0x01]), // numOfPictureParameterSets = 1
    u16(REAL_H264_PPS.byteLength),
    REAL_H264_PPS,
  );
  const avcC = includeAvcC ? box("avcC", avcCPayload) : new Uint8Array(0);

  // VisualSampleEntry 78-byte fixed header:
  // 6 reserved + 2 data_ref_idx + 16 pre_defined/reserved + 2 width + 2 height
  // + 4 horizres + 4 vertres + 4 reserved + 2 frame_count + 32 compressorname + 2 depth + 2 pre_defined
  const fixed78 = concat(
    new Uint8Array(6),
    u16(1),
    new Uint8Array(16),
    u16(width),
    u16(height),
    u32(0x00480000),
    u32(0x00480000),
    u32(0),
    u16(1),
    new Uint8Array(32),
    u16(0x0018),
    u16(0xffff),
  );
  const sampleEntry = box(codec, fixed78, avcC);
  return fullBox("stsd", 0, 0, u32(1), sampleEntry);
}

function makeAudioStsd(
  codec: string,
  objectTypeIndication: number,
  streamTypeByte = 0x15, // (0x05 << 2) | 0x01 = AudioStream
): Uint8Array {
  // AudioSpecificConfig (tag 0x05): AAC-LC 44100 Hz Stereo = 0x12 0x10
  const decSpecific = new Uint8Array([0x05, 0x02, 0x12, 0x10]);
  const decConfigBody = concat(
    new Uint8Array([
      objectTypeIndication,
      streamTypeByte,
      0x00,
      0x01,
      0x80, // bufferSizeDB
    ]),
    u32(64_000), // maxBitrate
    u32(64_000), // avgBitrate
    decSpecific,
  );
  const decConfig = concat(
    new Uint8Array([0x04, decConfigBody.byteLength]),
    decConfigBody,
  );
  const slConfig = new Uint8Array([0x06, 0x01, 0x02]);
  const esBody = concat(
    u16(2), // ES_ID
    new Uint8Array([0x00]), // flags
    decConfig,
    slConfig,
  );
  const esDescr = concat(
    new Uint8Array([0x03, esBody.byteLength]),
    esBody,
  );
  const esds = fullBox("esds", 0, 0, esDescr);

  // AudioSampleEntry 28-byte fixed header:
  // 6 reserved + 2 data_ref_idx + 8 reserved + 2 channelcount + 2 samplesize + 2 pre_defined + 2 reserved + 4 samplerate
  const fixed28 = concat(
    new Uint8Array(6),
    u16(1),
    new Uint8Array(8),
    u16(2), // stereo
    u16(16), // 16-bit
    u16(0),
    u16(0),
    u32((44100 << 16) >>> 0),
  );
  const sampleEntry = box(codec, fixed28, esds);
  return fullBox("stsd", 0, 0, u32(1), sampleEntry);
}

function makeStts(sampleCount: number, sampleDelta: number): Uint8Array {
  return fullBox("stts", 0, 0, u32(1), u32(sampleCount), u32(sampleDelta));
}

function makeStsc(samplesPerChunk: number): Uint8Array {
  return fullBox(
    "stsc",
    0,
    0,
    u32(1),
    u32(1), // first_chunk = 1
    u32(samplesPerChunk),
    u32(1), // sample_description_index = 1
  );
}

function makeStsz(sampleSizes: readonly number[]): Uint8Array {
  return fullBox(
    "stsz",
    0,
    0,
    u32(0), // variable sample size table
    u32(sampleSizes.length),
    ...sampleSizes.map(u32),
  );
}

function makeStco(offsets: readonly number[], useCo64 = false): Uint8Array {
  if (useCo64) {
    return fullBox(
      "co64",
      0,
      0,
      u32(offsets.length),
      ...offsets.map((o) => u64(BigInt(o))),
    );
  }
  return fullBox("stco", 0, 0, u32(offsets.length), ...offsets.map(u32));
}

export type SyntheticMp4Options = {
  majorBrand?: string;
  compatBrands?: string[];
  movieDurationMs?: number;
  videoDurationMs?: number;
  audioDurationMs?: number;
  timescale?: number;
  videoCodec?: string;
  width?: number;
  height?: number;
  includeAvcC?: boolean;
  corruptAvcCSpsType?: boolean;
  includeVideoTrack?: boolean;
  includeAudioTrack?: boolean;
  audioCodec?: string;
  audioObjectType?: number;
  audioStreamTypeByte?: number;
  moovAfterMdat?: boolean;
  mdatSize?: number; // set to 0 to force empty mdat box
  truncateByBytes?: number;
  useCo64?: boolean;
  // Targeted Phase B corruption hooks:
  corruptStcoOffset?: number;
  corruptStszEntrySize?: number;
  corruptSttsTotalTicks?: number;
  corruptTkhdDurationTicks?: number;
  corruptVideoNalForbiddenBit?: boolean;
  corruptVideoNalLengthDelta?: number;
  corruptVideoNalNonSliceType?: boolean;
  corruptOverlapAudioVideoChunks?: boolean;
};

export function buildSyntheticMp4(
  options: SyntheticMp4Options = {},
): Uint8Array {
  const {
    majorBrand = "isom",
    compatBrands = ["isom", "iso2", "avc1", "mp41"],
    movieDurationMs = 15_000,
    videoDurationMs = movieDurationMs,
    audioDurationMs = movieDurationMs,
    timescale = 1000,
    videoCodec = "avc1",
    width = 16,
    height = 16,
    includeAvcC = true,
    corruptAvcCSpsType = false,
    includeVideoTrack = true,
    includeAudioTrack = true,
    audioCodec = "mp4a",
    audioObjectType = 0x40,
    audioStreamTypeByte = 0x15,
    moovAfterMdat = false,
    mdatSize,
    truncateByBytes = 0,
    useCo64 = false,
    corruptStcoOffset,
    corruptStszEntrySize,
    corruptSttsTotalTicks,
    corruptTkhdDurationTicks,
    corruptVideoNalForbiddenBit = false,
    corruptVideoNalLengthDelta = 0,
    corruptVideoNalNonSliceType = false,
    corruptOverlapAudioVideoChunks = false,
  } = options;

  const ftyp = box(
    "ftyp",
    ascii(majorBrand),
    u32(512),
    ...compatBrands.map(ascii),
  );

  const movieTicks = Math.round((movieDurationMs * timescale) / 1000);
  const videoTicks = Math.round((videoDurationMs * timescale) / 1000);
  const audioTicks = Math.round((audioDurationMs * timescale) / 1000);

  // Build real length-prefixed H.264 samples: sample 0 = IDR, sample 1 = P-slice
  const idrNal = new Uint8Array(REAL_H264_IDR_SLICE);
  if (corruptVideoNalForbiddenBit) {
    idrNal[0] |= 0x80; // set forbidden_zero_bit = 1
  }
  if (corruptVideoNalNonSliceType) {
    idrNal[0] = 0x09; // Access Unit Delimiter only, no coded slice NAL type 1 or 5
  }
  const declaredIdrNalLen = Math.max(
    1,
    idrNal.byteLength + corruptVideoNalLengthDelta,
  );
  const videoSample0 = concat(u32(declaredIdrNalLen), idrNal);
  const videoSample1 = concat(
    u32(REAL_H264_NON_IDR_SLICE.byteLength),
    REAL_H264_NON_IDR_SLICE,
  );
  const videoChunkPayload = concat(videoSample0, videoSample1);
  const videoSampleSizes = [
    corruptStszEntrySize ?? videoSample0.byteLength,
    videoSample1.byteLength,
  ];

  const audioSample0 = REAL_AAC_RAW_FRAME;
  const audioSample1 = REAL_AAC_RAW_FRAME;
  const audioChunkPayload = concat(audioSample0, audioSample1);
  const audioSampleSizes = [audioSample0.byteLength, audioSample1.byteLength];

  // Assemble mdat payload
  let mdatPayload: Uint8Array;
  let relVideoOffset = 0;
  let relAudioOffset = 0;
  if (mdatSize === 0) {
    mdatPayload = new Uint8Array(0);
  } else {
    const parts: Uint8Array[] = [];
    let cur = 0;
    if (includeVideoTrack) {
      relVideoOffset = cur;
      parts.push(videoChunkPayload);
      cur += videoChunkPayload.byteLength;
    }
    if (includeAudioTrack) {
      relAudioOffset = corruptOverlapAudioVideoChunks ? 0 : cur;
      parts.push(audioChunkPayload);
      cur += audioChunkPayload.byteLength;
    }
    if (mdatSize !== undefined && mdatSize > cur) {
      parts.push(new Uint8Array(mdatSize - cur));
    }
    if (parts.length === 0) {
      parts.push(new Uint8Array(32));
    }
    mdatPayload = concat(...parts);
  }
  const mdat = box("mdat", mdatPayload);

  function buildMoovWithMdatPayloadStart(
    mdatPayloadFileOffset: number,
  ): Uint8Array {
    const moovChildren: Uint8Array[] = [makeMvhd(timescale, movieTicks)];

    if (includeVideoTrack) {
      const vChunkOff = corruptStcoOffset ??
        (mdatPayloadFileOffset + relVideoOffset);
      const sttsTicks = corruptSttsTotalTicks ?? Math.max(2, videoTicks);
      const halfDelta = Math.max(1, Math.floor(sttsTicks / 2));
      // Use 2 samples whose sum equals sttsTicks (via 1 or 2 stts entries; keep even ticks exact).
      const sttsBox = sttsTicks % 2 === 0
        ? makeStts(2, sttsTicks / 2)
        : fullBox(
          "stts",
          0,
          0,
          u32(2),
          u32(1),
          u32(halfDelta),
          u32(1),
          u32(Math.max(1, sttsTicks - halfDelta)),
        );

      const stbl = box(
        "stbl",
        makeVideoStsd(
          videoCodec,
          width,
          height,
          includeAvcC,
          corruptAvcCSpsType,
        ),
        sttsBox,
        makeStsc(2),
        makeStsz(videoSampleSizes),
        makeStco([vChunkOff], useCo64),
      );
      const minf = box("minf", makeVmhd(), makeDinf(), stbl);
      const mdia = box(
        "mdia",
        makeMdhd(timescale, videoTicks),
        makeHdlr("vide", "VideoHandler"),
        minf,
      );
      const tkhdTicks = corruptTkhdDurationTicks ?? Math.max(1, movieTicks);
      moovChildren.push(
        box("trak", makeTkhd(1, tkhdTicks, true, width, height), mdia),
      );
    }

    if (includeAudioTrack) {
      const aChunkOff = mdatPayloadFileOffset + relAudioOffset;
      const aTicks = Math.max(2, audioTicks);
      const aHalf = Math.max(1, Math.floor(aTicks / 2));
      const aStts = aTicks % 2 === 0 ? makeStts(2, aTicks / 2) : fullBox(
        "stts",
        0,
        0,
        u32(2),
        u32(1),
        u32(aHalf),
        u32(1),
        u32(Math.max(1, aTicks - aHalf)),
      );
      const stbl = box(
        "stbl",
        makeAudioStsd(audioCodec, audioObjectType, audioStreamTypeByte),
        aStts,
        makeStsc(2),
        makeStsz(audioSampleSizes),
        makeStco([aChunkOff], useCo64),
      );
      const minf = box("minf", makeSmhd(), makeDinf(), stbl);
      const mdia = box(
        "mdia",
        makeMdhd(timescale, audioTicks),
        makeHdlr("soun", "SoundHandler"),
        minf,
      );
      moovChildren.push(
        box("trak", makeTkhd(2, Math.max(1, movieTicks), false, 0, 0), mdia),
      );
    }

    return box("moov", ...moovChildren);
  }

  let full: Uint8Array;
  if (moovAfterMdat) {
    // ftyp -> mdat -> moov: mdat payload starts right after ftyp + 8-byte mdat header
    const mdatPayloadStart = ftyp.byteLength + 8;
    const moov = buildMoovWithMdatPayloadStart(mdatPayloadStart);
    full = concat(ftyp, mdat, moov);
  } else {
    // Fast-start (ftyp -> moov -> mdat): two-pass exact offset calculation (moov size is invariant wrt u32 values)
    const provisionalMoov = buildMoovWithMdatPayloadStart(0);
    const mdatPayloadStart = ftyp.byteLength + provisionalMoov.byteLength + 8;
    const finalMoov = buildMoovWithMdatPayloadStart(mdatPayloadStart);
    full = concat(ftyp, finalMoov, mdat);
  }

  if (truncateByBytes > 0) {
    return full.slice(0, Math.max(0, full.byteLength - truncateByBytes));
  }
  return full;
}

// ---------------------------------------------------------------------------
// Contract-compliant in-memory mock DB pool for contracts/video-db.md (S1-S7, G1-G3 + A1 catalog)
// ---------------------------------------------------------------------------

export type MockShop = {
  id: string;
  sellerId: string;
  sellerActive: boolean;
};

export type MockProduct = {
  id: string;
  shopId: string;
  categoryId: string;
  categoryName?: string;
  categoryActive: boolean;
  name: string;
  description?: string | null;
  attributes?: Record<string, unknown>;
  priceAmount: string;
  status: "draft" | "active" | "hidden";
  moderationHidden: boolean;
  inStock: boolean;
  images: { id: string; position: number }[];
  createdAt: string;
};

export type MockVideoRecord = {
  id: string;
  shopId: string;
  storagePath: string;
  uploadStatus: VideoUploadStatus;
  uploadExpiresAt: string;
  sizeBytes: number | null;
  durationMs: number | null;
  contentType: string | null;
  caption: string | null;
  isPublic: boolean;
  publishedAt: string | null;
  moderationHiddenAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  productIds: string[];
};

function pgError(code: string, message = `Mock SQL error ${code}`) {
  const err = Object.create(postgres.PostgresError.prototype);
  err.name = "PostgresError";
  err.code = code;
  err.message = message;
  return err;
}

function compareDescTuple(
  aAt: string,
  aId: string,
  bAt: string,
  bId: string,
): number {
  const diff = Date.parse(bAt) - Date.parse(aAt);
  if (diff !== 0) return diff;
  if (aAt !== bAt) return bAt.localeCompare(aAt);
  return bId.localeCompare(aId);
}

function isBeforeTuple(
  at: string,
  id: string,
  afterAt: string,
  afterId: string,
): boolean {
  const diff = Date.parse(at) - Date.parse(afterAt);
  if (diff !== 0) return diff < 0;
  if (at !== afterAt) return at.localeCompare(afterAt) < 0;
  return id.localeCompare(afterId) < 0;
}

export function createMockVideoDb(
  {
    now = () => Date.now(),
    shops = [],
    products = [],
    videos = [],
    admins = [],
    buyers = [],
  }: {
    now?: () => number;
    shops?: MockShop[];
    products?: MockProduct[];
    videos?: MockVideoRecord[];
    admins?: string[];
    buyers?: string[];
  } = {},
) {
  const shopMap = new Map<string, MockShop>(
    shops.map((s) => [
      s.id.toLowerCase(),
      { ...s, id: s.id.toLowerCase(), sellerId: s.sellerId.toLowerCase() },
    ]),
  );
  const productMap = new Map<string, MockProduct>(
    products.map((p) => [
      p.id.toLowerCase(),
      {
        ...p,
        id: p.id.toLowerCase(),
        shopId: p.shopId.toLowerCase(),
        categoryId: p.categoryId.toLowerCase(),
        images: p.images.map((img) => ({ ...img })),
      },
    ]),
  );
  const videoMap = new Map<string, MockVideoRecord>(
    videos.map((v) => [
      v.id.toLowerCase(),
      {
        ...v,
        id: v.id.toLowerCase(),
        shopId: v.shopId.toLowerCase(),
        productIds: [...v.productIds.map((id) => id.toLowerCase())].sort(),
      },
    ]),
  );
  const adminSet = new Set(admins.map((a) => a.toLowerCase()));
  const buyerSet = new Set(buyers.map((b) => b.toLowerCase()));

  let injectedSqlError: string | null = null;
  let onResolvePlaybackPathHook:
    | ((videoId: string, callCount: number) => void)
    | null = null;
  let resolvePlaybackCalls = 0;
  let openUploadCalls = 0;
  let catalogReadCalls = 0;

  function findShopBySeller(actorId: string): MockShop | undefined {
    for (const s of shopMap.values()) {
      if (s.sellerId === actorId.toLowerCase() && s.sellerActive) return s;
    }
    return undefined;
  }

  function isProductPublicEligible(p: MockProduct): boolean {
    const shop = shopMap.get(p.shopId);
    return (
      shop?.sellerActive === true &&
      p.status === "active" &&
      !p.moderationHidden &&
      p.categoryActive &&
      p.images.length > 0
    );
  }

  function isVideoPublicEligible(v: MockVideoRecord): boolean {
    const shop = shopMap.get(v.shopId);
    return (
      shop?.sellerActive === true &&
      v.uploadStatus === "ready" &&
      v.isPublic &&
      v.publishedAt !== null &&
      v.deletedAt === null &&
      v.moderationHiddenAt === null
    );
  }

  function toSellerVideo(v: MockVideoRecord): SellerVideo {
    return {
      id: v.id,
      caption: v.caption,
      upload_status: v.uploadStatus,
      is_public: v.isPublic,
      moderation_hidden: v.moderationHiddenAt !== null,
      product_ids: [...v.productIds].sort(),
      duration_ms: v.durationMs,
    };
  }

  const pool = {
    async begin<T>(fn: (sql: unknown) => Promise<T>): Promise<T> {
      let actorId = "";
      let actorKind = "";

      const sql = (
        strings: TemplateStringsArray,
        ...params: unknown[]
      ): Promise<unknown[]> => {
        const text = strings.join("?").replace(/\s+/g, " ").trim()
          .toLowerCase();

        if (text.includes("from pg_catalog.pg_roles")) {
          return Promise.resolve([{ safe: true }]);
        }
        if (text.includes("pg_catalog.set_config")) {
          actorId = String(params[0] ?? "").toLowerCase();
          actorKind = String(params[1] ?? "");
          return Promise.resolve([]);
        }
        if (injectedSqlError) {
          return Promise.reject(pgError(injectedSqlError));
        }

        if (text.includes("app.session_account_active()")) {
          return Promise.resolve([{ active: true }]);
        }

        // Gateway authorization helpers
        if (text.includes("app.seller_has_shop_access()")) {
          const allowed = actorKind === "authenticated" &&
            findShopBySeller(actorId) !== undefined;
          return Promise.resolve([{ allowed }]);
        }
        if (text.includes("app.cart_has_buyer_access()")) {
          const allowed = actorKind === "authenticated" &&
            (buyerSet.has(actorId) || findShopBySeller(actorId) !== undefined);
          return Promise.resolve([{ allowed }]);
        }
        if (text.includes("app.admin_has_access()")) {
          const allowed = actorKind === "authenticated" &&
            adminSet.has(actorId);
          return Promise.resolve([{ allowed }]);
        }

        // Seller product owner check
        if (text.includes("app.assert_seller_product_owner")) {
          const productId = String(params[0]).toLowerCase();
          const shop = findShopBySeller(actorId);
          if (!shop) return Promise.reject(pgError("P0C02"));
          const product = productMap.get(productId);
          if (!product || product.shopId !== shop.id) {
            return Promise.reject(pgError("P0A01"));
          }
          return Promise.resolve([{
            owner: { shop_id: shop.id, product_id: product.id },
          }]);
        }

        // Existing guest-only image path resolver used by public and AI responses.
        if (text.includes("app.resolve_public_product_image_path")) {
          if (actorKind !== "guest" || actorId !== "") {
            return Promise.reject(pgError("42501"));
          }
          const p = productMap.get(String(params[0]).toLowerCase());
          const imageId = String(params[1]).toLowerCase();
          const path = p && isProductPublicEligible(p) &&
              p.images.some((image) => image.id === imageId)
            ? `shops/${p.shopId}/products/${p.id}/${imageId}.jpg`
            : null;
          return Promise.resolve([{ path }]);
        }

        // Public Catalog: GET /products/{id} detail read
        if (
          text.includes("from app.public_catalog_products p") &&
          !text.includes("join app.categories c") &&
          text.includes("where p.id =")
        ) {
          if (actorKind !== "guest" || actorId !== "") {
            return Promise.reject(pgError("42501"));
          }
          const productId = String(params[0]).toLowerCase();
          const p = productMap.get(productId);
          if (!p || !isProductPublicEligible(p)) {
            return Promise.resolve([]);
          }
          return Promise.resolve([{
            id: p.id,
            shop_id: p.shopId,
            category_id: p.categoryId,
            name: p.name,
            price_amount: p.priceAmount,
            in_stock: p.inStock,
            description: p.description ?? null,
            attributes: p.attributes ?? {},
            images: p.images,
          }]);
        }

        // A1: Guest parameterized public catalog read for AI chat (retrieval & re-read)
        if (
          text.includes("from app.public_catalog_products p") &&
          text.includes("join app.categories c")
        ) {
          if (actorKind !== "guest" || actorId !== "") {
            return Promise.reject(pgError("42501"));
          }
          catalogReadCalls++;
          const eligible = Array.from(productMap.values()).filter(
            isProductPublicEligible,
          );

          // Re-read by IDs: `where p.id = any(...)`
          if (text.includes("where p.id = any(")) {
            const rawParam = params[0];
            const parsedIds: string[] = Array.isArray(rawParam)
              ? (rawParam as string[])
              : typeof rawParam === "string"
              ? (JSON.parse(rawParam) as string[])
              : [];
            const idSet = new Set(parsedIds.map((x) => x.toLowerCase()));
            return Promise.resolve(
              eligible
                .filter((p) => idSet.has(p.id))
                .map((p) => ({
                  id: p.id,
                  name: p.name,
                  description: p.description ?? null,
                  category_name: p.categoryName ?? "Thời trang",
                  attributes: p.attributes ?? {},
                  price_amount: p.priceAmount,
                  in_stock: p.inStock,
                  image_id: p.images[0]?.id ?? null,
                })),
            );
          }

          // Initial parameterized retrieval (11 placeholders: 0..4 min, 5..9 max, 10 requireInStock)
          const minStr = params[0] as string | null;
          const minInc = Boolean(params[1]);
          const maxStr = params[5] as string | null;
          const maxInc = Boolean(params[6]);
          const reqStock = Boolean(params[10]);

          const filtered = eligible
            .filter((p) => {
              const price = BigInt(p.priceAmount);
              if (minStr !== null) {
                const min = BigInt(minStr);
                if (minInc ? price < min : price <= min) return false;
              }
              if (maxStr !== null) {
                const max = BigInt(maxStr);
                if (maxInc ? price > max : price >= max) return false;
              }
              if (reqStock && !p.inStock) return false;
              return true;
            })
            .sort((a, b) => {
              if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
              return compareDescTuple(a.createdAt, a.id, b.createdAt, b.id);
            })
            .slice(
              Number(params[12] ?? 0),
              Number(params[12] ?? 0) + Number(params[11] ?? 100),
            )
            .map((p) => ({
              id: p.id,
              name: p.name,
              description: p.description ?? null,
              category_name: p.categoryName ?? "Thời trang",
              attributes: p.attributes ?? {},
              price_amount: p.priceAmount,
              in_stock: p.inStock,
            }));
          return Promise.resolve(filtered);
        }

        // V1: app.open_seller_video_upload
        if (text.includes("app.open_seller_video_upload")) {
          openUploadCalls++;
          const shop = findShopBySeller(actorId);
          if (actorKind !== "authenticated" || !shop) {
            return Promise.reject(pgError("P0V01"));
          }
          const contentType = String(params[0]);
          const sizeBytes = Number(params[1]);
          const hasEligibleProduct = Array.from(productMap.values()).some(
            (p) => p.shopId === shop.id && isProductPublicEligible(p),
          );
          if (!hasEligibleProduct) {
            return Promise.reject(pgError("P0V03"));
          }
          if (
            contentType !== "video/mp4" ||
            !Number.isSafeInteger(sizeBytes) ||
            sizeBytes < 1 ||
            sizeBytes > 50_000_000
          ) {
            return Promise.reject(pgError("P0V06"));
          }
          const videoId = crypto.randomUUID();
          const nowIso = new Date(now()).toISOString();
          const expiresAt = new Date(now() + 1800 * 1000).toISOString();
          const storagePath = `videos/${shop.id}/${videoId}/${sizeBytes}.mp4`;
          const rec: MockVideoRecord = {
            id: videoId,
            shopId: shop.id,
            storagePath,
            uploadStatus: "pending",
            uploadExpiresAt: expiresAt,
            sizeBytes: null,
            durationMs: null,
            contentType: null,
            caption: null,
            isPublic: false,
            publishedAt: null,
            moderationHiddenAt: null,
            deletedAt: null,
            createdAt: nowIso,
            productIds: [],
          };
          videoMap.set(videoId, rec);
          return Promise.resolve([{
            result: {
              video_id: videoId,
              storage_path: storagePath,
              expires_at: expiresAt,
            },
          }]);
        }

        // V2 read
        if (text.includes("app.read_seller_video_upload")) {
          const shop = findShopBySeller(actorId);
          if (actorKind !== "authenticated" || !shop) {
            return Promise.reject(pgError("P0V01"));
          }
          const videoId = String(params[0]).toLowerCase();
          const v = videoMap.get(videoId);
          if (!v || v.shopId !== shop.id || v.deletedAt !== null) {
            return Promise.reject(pgError("P0V02"));
          }
          if (v.uploadStatus === "rejected") {
            return Promise.reject(pgError("P0V06"));
          }
          if (
            v.uploadStatus === "pending" &&
            now() >= Date.parse(v.uploadExpiresAt)
          ) {
            return Promise.reject(pgError("P0V05"));
          }
          return Promise.resolve([{
            result: {
              video: toSellerVideo(v),
              storage_path: v.storagePath,
              expires_at: v.uploadExpiresAt,
            },
          }]);
        }

        // V2 finalize
        if (text.includes("app.finalize_seller_video_upload")) {
          const shop = findShopBySeller(actorId);
          if (actorKind !== "authenticated" || !shop) {
            return Promise.reject(pgError("P0V01"));
          }
          const videoId = String(params[0]).toLowerCase();
          const expectedPath = String(params[1]);
          const sizeBytes = Number(params[2]);
          const durationMs = Number(params[3]);
          const contentType = String(params[4]);
          const v = videoMap.get(videoId);
          if (
            !v || v.shopId !== shop.id || v.deletedAt !== null ||
            v.storagePath !== expectedPath
          ) {
            return Promise.reject(pgError("P0V02"));
          }
          if (v.uploadStatus === "ready") {
            return Promise.resolve([{ result: toSellerVideo(v) }]);
          }
          if (v.uploadStatus === "rejected") {
            return Promise.reject(pgError("P0V06"));
          }
          if (now() >= Date.parse(v.uploadExpiresAt)) {
            return Promise.reject(pgError("P0V05"));
          }
          if (
            contentType !== "video/mp4" ||
            sizeBytes < 1 || sizeBytes > 50_000_000 ||
            durationMs < 1 || durationMs > 60_000
          ) {
            return Promise.reject(pgError("P0V06"));
          }
          v.uploadStatus = "ready";
          v.sizeBytes = sizeBytes;
          v.durationMs = durationMs;
          v.contentType = contentType;
          return Promise.resolve([{ result: toSellerVideo(v) }]);
        }

        // V2 reject
        if (text.includes("app.reject_seller_video_upload")) {
          const shop = findShopBySeller(actorId);
          if (actorKind !== "authenticated" || !shop) {
            return Promise.reject(pgError("P0V01"));
          }
          const videoId = String(params[0]).toLowerCase();
          const expectedPath = String(params[1]);
          const v = videoMap.get(videoId);
          if (
            !v || v.shopId !== shop.id || v.deletedAt !== null ||
            v.storagePath !== expectedPath
          ) {
            return Promise.reject(pgError("P0V02"));
          }
          if (v.uploadStatus === "ready") {
            return Promise.resolve([{ result: toSellerVideo(v) }]);
          }
          v.uploadStatus = "rejected";
          return Promise.resolve([{ result: toSellerVideo(v) }]);
        }

        // V3
        if (text.includes("app.list_seller_videos")) {
          const shop = findShopBySeller(actorId);
          if (actorKind !== "authenticated" || !shop) {
            return Promise.reject(pgError("P0V01"));
          }
          const limitPlusOne = Number(params[0]);
          const afterAt = params[1] as string | null;
          const afterId = params[2] as string | null;
          const list = Array.from(videoMap.values())
            .filter((v) => v.shopId === shop.id && v.deletedAt === null)
            .filter((v) =>
              afterAt && afterId
                ? isBeforeTuple(v.createdAt, v.id, afterAt, afterId)
                : true
            )
            .sort((a, b) =>
              compareDescTuple(a.createdAt, a.id, b.createdAt, b.id)
            )
            .slice(0, limitPlusOne)
            .map((v) => ({ item: toSellerVideo(v), at: v.createdAt }));
          return Promise.resolve([{ result: list }]);
        }

        // V4
        if (text.includes("app.update_seller_video")) {
          const shop = findShopBySeller(actorId);
          if (actorKind !== "authenticated" || !shop) {
            return Promise.reject(pgError("P0V01"));
          }
          const videoId = String(params[0]).toLowerCase();
          const patch = JSON.parse(String(params[1])) as Record<
            string,
            unknown
          >;
          const v = videoMap.get(videoId);
          if (!v || v.shopId !== shop.id || v.deletedAt !== null) {
            return Promise.reject(pgError("P0V02"));
          }

          let nextProductIds = [...v.productIds];
          if (Object.hasOwn(patch, "product_ids")) {
            if (v.uploadStatus !== "ready") {
              return Promise.reject(pgError("P0V04"));
            }
            const rawIds = patch.product_ids as string[];
            const normalized = rawIds.map((x) => x.toLowerCase());
            if (new Set(normalized).size !== normalized.length) {
              return Promise.reject(pgError("P0V03"));
            }
            for (const pid of normalized) {
              const p = productMap.get(pid);
              if (!p || p.shopId !== shop.id || !isProductPublicEligible(p)) {
                return Promise.reject(pgError("P0V03"));
              }
            }
            nextProductIds = normalized.sort();
          }

          const nextIsPublic = Object.hasOwn(patch, "is_public")
            ? Boolean(patch.is_public)
            : v.isPublic;

          if (nextIsPublic) {
            if (v.uploadStatus !== "ready" || v.moderationHiddenAt !== null) {
              return Promise.reject(pgError("P0V04"));
            }
            if (nextProductIds.length === 0) {
              return Promise.reject(pgError("P0V04"));
            }
            for (const pid of nextProductIds) {
              const p = productMap.get(pid);
              if (!p || p.shopId !== shop.id || !isProductPublicEligible(p)) {
                return Promise.reject(pgError("P0V03"));
              }
            }
          }

          if (Object.hasOwn(patch, "caption")) {
            v.caption = patch.caption as string | null;
          }
          v.productIds = nextProductIds;
          v.isPublic = nextIsPublic;
          if (nextIsPublic && v.publishedAt === null) {
            v.publishedAt = new Date(now()).toISOString();
          }
          return Promise.resolve([{ result: toSellerVideo(v) }]);
        }

        // V5
        if (text.includes("app.soft_delete_seller_video")) {
          const shop = findShopBySeller(actorId);
          if (actorKind !== "authenticated" || !shop) {
            return Promise.reject(pgError("P0V01"));
          }
          const videoId = String(params[0]).toLowerCase();
          const v = videoMap.get(videoId);
          if (!v || v.shopId !== shop.id) {
            return Promise.reject(pgError("P0V02"));
          }
          if (v.deletedAt === null) {
            v.deletedAt = new Date(now()).toISOString();
          }
          v.isPublic = false;
          return Promise.resolve([]);
        }

        // V6
        if (text.includes("app.list_public_videos")) {
          if (actorKind !== "guest" || actorId !== "") {
            return Promise.reject(pgError("P0V01"));
          }
          const limitPlusOne = Number(params[0]);
          const afterAt = params[1] as string | null;
          const afterId = params[2] as string | null;
          const list = Array.from(videoMap.values())
            .filter(isVideoPublicEligible)
            .filter((v) =>
              afterAt && afterId
                ? isBeforeTuple(v.publishedAt!, v.id, afterAt, afterId)
                : true
            )
            .sort((a, b) =>
              compareDescTuple(a.publishedAt!, a.id, b.publishedAt!, b.id)
            )
            .slice(0, limitPlusOne)
            .map((v) => ({
              item: {
                id: v.id,
                caption: v.caption,
                duration_ms: v.durationMs!,
                published_at: v.publishedAt!,
                shop_id: v.shopId,
              },
              at: v.publishedAt!,
            }));
          return Promise.resolve([{ result: list }]);
        }

        // V7
        if (text.includes("app.resolve_public_video_path")) {
          if (actorKind !== "guest" || actorId !== "") {
            return Promise.reject(pgError("P0V01"));
          }
          const videoId = String(params[0]).toLowerCase();
          resolvePlaybackCalls++;
          onResolvePlaybackPathHook?.(videoId, resolvePlaybackCalls);
          const v = videoMap.get(videoId);
          if (!v || !isVideoPublicEligible(v)) {
            return Promise.reject(pgError("P0V02"));
          }
          return Promise.resolve([{ result: v.storagePath }]);
        }

        // V8
        if (text.includes("app.list_public_video_products")) {
          if (actorKind !== "guest" || actorId !== "") {
            return Promise.reject(pgError("P0V01"));
          }
          const videoId = String(params[0]).toLowerCase();
          const limitPlusOne = Number(params[1]);
          const afterAt = params[2] as string | null;
          const afterId = params[3] as string | null;
          const v = videoMap.get(videoId);
          if (!v || !isVideoPublicEligible(v)) {
            return Promise.reject(pgError("P0V02"));
          }
          const linked = v.productIds
            .map((pid) => productMap.get(pid))
            .filter((p): p is MockProduct =>
              p !== undefined && p.shopId === v.shopId &&
              isProductPublicEligible(p)
            )
            .filter((p) =>
              afterAt && afterId
                ? isBeforeTuple(p.createdAt, p.id, afterAt, afterId)
                : true
            )
            .sort((a, b) =>
              compareDescTuple(a.createdAt, a.id, b.createdAt, b.id)
            )
            .slice(0, limitPlusOne)
            .map((p) => ({
              item: {
                id: p.id,
                shop_id: p.shopId,
                category_id: p.categoryId,
                name: p.name,
                price_amount: p.priceAmount,
                in_stock: p.inStock,
                images: p.images,
              },
              at: p.createdAt,
            }));
          return Promise.resolve([{ result: linked }]);
        }

        return Promise.reject(
          new Error(`Unhandled mock SQL query: ${text}`),
        );
      };

      return await fn(sql);
    },
  } as unknown as postgres.Sql;

  return {
    pool,
    shops: shopMap,
    products: productMap,
    videos: videoMap,
    setInjectedSqlError(code: string | null) {
      injectedSqlError = code;
    },
    setOnResolvePlaybackPathHook(
      hook: ((videoId: string, callCount: number) => void) | null,
    ) {
      onResolvePlaybackPathHook = hook;
      resolvePlaybackCalls = 0;
    },
    getOpenUploadCalls() {
      return openUploadCalls;
    },
    resetOpenUploadCalls() {
      openUploadCalls = 0;
    },
    getCatalogReadCalls() {
      return catalogReadCalls;
    },
  };
}
