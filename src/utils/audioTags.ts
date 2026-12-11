import type { LyricLine, ParsedAudioMetadata } from '../types/music';

const textDecoderUtf8 = new TextDecoder('utf-8', { fatal: false });
const textDecoderLatin1 = new TextDecoder('iso-8859-1');
const textDecoderUtf16Le = new TextDecoder('utf-16le');
const textDecoderUtf16Be = new TextDecoder('utf-16be');

export function formatExtensionToCodec(fileName: string, mimeType = ''): string {
  const ext = fileName.split('.').pop()?.toUpperCase() ?? '';
  if (isMusicVideoFile(fileName, mimeType)) return 'MP4';
  if (['MP3', 'FLAC', 'WAV', 'M4A', 'AAC', 'OGG', 'OPUS', 'WEBM', 'AIFF'].includes(ext)) {
    return ext;
  }
  if (mimeType.includes('mpeg')) return 'MP3';
  if (mimeType.includes('flac')) return 'FLAC';
  if (mimeType.includes('wav')) return 'WAV';
  if (mimeType.includes('mp4') || mimeType.includes('aac')) return 'M4A';
  if (mimeType.includes('ogg')) return 'OGG';
  return 'AUDIO';
}

const OFFICIAL_VIDEO_LABEL = String.raw`(?:official\s+(?:music\s+)?video|official\s+(?:audio|lyric\s+video)|vevo)`;
const VIDEO_LABEL = String.raw`(?:${OFFICIAL_VIDEO_LABEL}|music\s+video|hq|4k)`;
const VIDEO_SUFFIX = new RegExp(
  String.raw`(?:\s*(?:\(\s*${VIDEO_LABEL}\s*\)|\[\s*${VIDEO_LABEL}\s*\])|\s*[-\u2013\u2014|\u2022]\s*${VIDEO_LABEL}|\s+${OFFICIAL_VIDEO_LABEL})$`,
  'iu',
);

export function cleanTrackTitle(title: string): string {
  let cleaned = title.trim().replace(/\.(?:mp3|wav|flac|m4a|aac|ogg|opus|webm|aiff|mp4)$/iu, '');
  for (let previous = ''; cleaned !== previous;) {
    previous = cleaned;
    cleaned = cleaned.replace(VIDEO_SUFFIX, '').trim();
  }
  return cleaned || title.trim();
}

export function cleanTrackArtist(artist: string): string {
  const cleaned = artist.trim().replace(/(?:\s*\(vevo\)|\s*\[vevo\]|\s+vevo)$/iu, '');
  return cleaned.replace(/(?<=[a-z0-9])VEVO$/u, '').trim() || artist;
}

export function cleanFileTitle(fileName: string): {
  title: string;
  artist: string;
  trackNumber: number | null;
} {
  const base = cleanTrackTitle(fileName.replace(/\.[^/.]+$/, '').replace(/\s+(?:HQ|4K)$/iu, ''));
  let trackNumber: number | null = null;
  let cleaned = base;

  const numPrefix = cleaned.match(/^(\d{1,3})[\s._-]+(.+)$/);
  if (numPrefix) {
    const parsedNum = Number.parseInt(numPrefix[1], 10);
    if (Number.isFinite(parsedNum) && parsedNum > 0 && parsedNum < 500) {
      trackNumber = parsedNum;
      cleaned = numPrefix[2].trim();
    }
  }

  const dashParts = cleaned.split(/\s+[-\u2013\u2014]\s+/u);
  if (dashParts.length >= 2) {
    return {
      artist: cleanTrackArtist(dashParts[0]) || 'Unknown Artist',
      title: dashParts.slice(1).join(' - ').trim() || cleaned,
      trackNumber,
    };
  }

  return {
    artist: 'Unknown Artist',
    title: cleaned || 'Untitled Track',
    trackNumber,
  };
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function decodeId3Text(bytes: Uint8Array, encodingByte: number): string {
  if (bytes.length === 0) return '';
  let decoded = '';
  if (encodingByte === 0) {
    decoded = textDecoderLatin1.decode(bytes);
  } else if (encodingByte === 1) {
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
      decoded = textDecoderUtf16Le.decode(bytes.subarray(2));
    } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      decoded = textDecoderUtf16Be.decode(bytes.subarray(2));
    } else {
      decoded = textDecoderUtf16Le.decode(bytes);
    }
  } else if (encodingByte === 2) {
    decoded = textDecoderUtf16Be.decode(bytes);
  } else {
    decoded = textDecoderUtf8.decode(bytes);
  }
  return decoded.replace(/\0+$/g, '').trim();
}

function readSynchsafeInt(b0: number, b1: number, b2: number, b3: number): number {
  return ((b0 & 0x7f) << 21) | ((b1 & 0x7f) << 14) | ((b2 & 0x7f) << 7) | (b3 & 0x7f);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] +
    (bytes[offset + 1] << 8) +
    (bytes[offset + 2] << 16) +
    ((bytes[offset + 3] << 24) >>> 0)
  );
}

function parseId3v2(bytes: Uint8Array): Partial<ParsedAudioMetadata> {
  if (bytes.length < 10) return {};
  if (bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return {}; // "ID3"

  const versionMajor = bytes[3];
  const flags = bytes[5];
  const tagSize = readSynchsafeInt(bytes[6], bytes[7], bytes[8], bytes[9]);
  const tagEnd = Math.min(bytes.length, 10 + tagSize);

  let offset = 10;
  // Extended header
  if ((flags & 0x40) !== 0 && offset + 4 <= tagEnd) {
    const extSize =
      versionMajor === 4
        ? readSynchsafeInt(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3])
        : readUint32BE(bytes, offset);
    offset += versionMajor === 4 ? extSize : extSize + 4;
  }

  const out: Partial<ParsedAudioMetadata> = {};
  let frontCoverFound = false;

  while (offset + 10 <= tagEnd) {
    const frameId = textDecoderLatin1.decode(bytes.subarray(offset, offset + 4));
    if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

    const frameSize =
      versionMajor === 4
        ? readSynchsafeInt(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7])
        : readUint32BE(bytes, offset + 4);

    if (frameSize <= 0 || offset + 10 + frameSize > tagEnd) break;

    const payload = bytes.subarray(offset + 10, offset + 10 + frameSize);
    offset += 10 + frameSize;

    if (frameId === 'TIT2' && payload.length > 1) {
      out.title = decodeId3Text(payload.subarray(1), payload[0]);
    } else if (frameId === 'TPE1' && payload.length > 1) {
      out.artist = decodeId3Text(payload.subarray(1), payload[0]);
    } else if (frameId === 'TALB' && payload.length > 1) {
      out.album = decodeId3Text(payload.subarray(1), payload[0]);
    } else if (frameId === 'TCON' && payload.length > 1) {
      const rawGenre = decodeId3Text(payload.subarray(1), payload[0]);
      out.genre = rawGenre.replace(/^\(\d+\)/, '').trim() || rawGenre;
    } else if ((frameId === 'TYER' || frameId === 'TDRC') && payload.length > 1) {
      const rawYear = decodeId3Text(payload.subarray(1), payload[0]);
      const match = rawYear.match(/\d{4}/);
      if (match) out.year = Number.parseInt(match[0], 10);
    } else if (frameId === 'TRCK' && payload.length > 1) {
      const rawTrack = decodeId3Text(payload.subarray(1), payload[0]);
      const parsed = Number.parseInt(rawTrack.split('/')[0], 10);
      if (Number.isFinite(parsed) && parsed > 0) out.trackNumber = parsed;
    } else if (frameId === 'APIC' && payload.length > 4 && !frontCoverFound) {
      const enc = payload[0];
      let p = 1;
      while (p < payload.length && payload[p] !== 0) p++;
      const mime = textDecoderLatin1.decode(payload.subarray(1, p)) || 'image/jpeg';
      const isFrontCover = payload[p + 1] === 3;
      if (out.coverDataUrl && !isFrontCover) continue;
      p += 2; // skip null + picture type
      if (enc === 1 || enc === 2) {
        while (p + 1 < payload.length && !(payload[p] === 0 && payload[p + 1] === 0)) {
          p += 2;
        }
        p += 2;
      } else {
        while (p < payload.length && payload[p] !== 0) p++;
        p += 1;
      }
      if (p < payload.length) {
        const imgBytes = payload.subarray(p);
        if (imgBytes.length > 32) {
          const safeMime = mime.startsWith('image/') ? mime : 'image/jpeg';
          out.coverDataUrl = `data:${safeMime};base64,${uint8ToBase64(imgBytes)}`;
          frontCoverFound = isFrontCover;
        }
      }
    }
  }

  return out;
}

function parseFlacMetadata(bytes: Uint8Array): Partial<ParsedAudioMetadata> {
  if (bytes.length < 8) return {};
  if (bytes[0] !== 0x66 || bytes[1] !== 0x4c || bytes[2] !== 0x61 || bytes[3] !== 0x43) {
    return {}; // "fLaC"
  }

  const out: Partial<ParsedAudioMetadata> = {};
  let offset = 4;

  while (offset + 4 <= bytes.length) {
    const header = bytes[offset];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLength = (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
    offset += 4;

    if (offset + blockLength > bytes.length) break;
    const block = bytes.subarray(offset, offset + blockLength);
    offset += blockLength;

    if (blockType === 4 && block.length >= 8) {
      // VORBIS_COMMENT
      let p = 0;
      const vendorLen = readUint32LE(block, p);
      p += 4 + vendorLen;
      if (p + 4 <= block.length) {
        const count = readUint32LE(block, p);
        p += 4;
        for (let i = 0; i < count && p + 4 <= block.length; i++) {
          const entryLen = readUint32LE(block, p);
          p += 4;
          if (p + entryLen > block.length) break;
          const comment = textDecoderUtf8.decode(block.subarray(p, p + entryLen));
          p += entryLen;
          const eqIdx = comment.indexOf('=');
          if (eqIdx === -1) continue;
          const key = comment.slice(0, eqIdx).toUpperCase();
          const val = comment.slice(eqIdx + 1).trim();
          if (key === 'TITLE') out.title = val;
          else if (key === 'ARTIST') out.artist = val;
          else if (key === 'ALBUM') out.album = val;
          else if (key === 'LYRICS' || key === 'UNSYNCEDLYRICS') out.lyricsText = val;
          else if (key === 'GENRE') out.genre = val;
          else if (key === 'DATE' || key === 'YEAR') {
            const m = val.match(/\d{4}/);
            if (m) out.year = Number.parseInt(m[0], 10);
          } else if (key === 'TRACKNUMBER') {
            const n = Number.parseInt(val.split('/')[0], 10);
            if (Number.isFinite(n)) out.trackNumber = n;
          }
        }
      }
    } else if (blockType === 6 && block.length >= 32 && !out.coverDataUrl) {
      // PICTURE
      let p = 4; // skip picture type
      const mimeLen = readUint32BE(block, p);
      p += 4;
      if (p + mimeLen + 4 <= block.length) {
        const mime = textDecoderLatin1.decode(block.subarray(p, p + mimeLen)) || 'image/jpeg';
        p += mimeLen;
        const descLen = readUint32BE(block, p);
        p += 4 + descLen + 16; // skip width, height, depth, colors
        if (p + 4 <= block.length) {
          const dataLen = readUint32BE(block, p);
          p += 4;
          if (p + dataLen <= block.length && dataLen > 32) {
            const imgBytes = block.subarray(p, p + dataLen);
            const safeMime = mime.startsWith('image/') ? mime : 'image/jpeg';
            out.coverDataUrl = `data:${safeMime};base64,${uint8ToBase64(imgBytes)}`;
          }
        }
      }
    }

    if (isLast) break;
  }

  return out;
}

function parseMp4Metadata(bytes: Uint8Array): Partial<ParsedAudioMetadata> {
  if (bytes.length < 16) return {};
  const boxType = textDecoderLatin1.decode(bytes.subarray(4, 8));
  if (boxType !== 'ftyp' && boxType !== 'moov') return {};

  const out: Partial<ParsedAudioMetadata> = {};
  let albumArtist = '';

  const scanContainer = (start: number, end: number) => {
    let pos = start;
    while (pos + 8 <= end) {
      let size = readUint32BE(bytes, pos);
      const name = textDecoderLatin1.decode(bytes.subarray(pos + 4, pos + 8));
      const headerSize = size === 1 ? 16 : 8;
      if (size === 1 && pos + headerSize <= end) {
        size = readUint32BE(bytes, pos + 8) * 2 ** 32 + readUint32BE(bytes, pos + 12);
      }
      if (size === 0) size = end - pos;
      if (size < headerSize || pos + size > end) break;

      if (name === 'moov' || name === 'udta' || name === 'ilst') {
        scanContainer(pos + headerSize, pos + size);
      } else if (name === 'meta') {
        scanContainer(pos + headerSize + 4, pos + size);
      } else if (name === '\xa9nam' || name === '\xa9ART' || name === 'aART' || name === '\xa9lyr' || name === '\xa9alb' || name === '\xa9gen' || name === '\xa9day' || name === 'trkn' || name === 'covr') {
        // Look inside for 'data' sub-atom
        let inner = pos + headerSize;
        while (inner + 16 <= pos + size) {
          const subSize = readUint32BE(bytes, inner);
          const subName = textDecoderLatin1.decode(bytes.subarray(inner + 4, inner + 8));
          if (subSize < 16 || inner + subSize > pos + size) break;
          if (subName === 'data') {
            const typeFlag = readUint32BE(bytes, inner + 8);
            const payload = bytes.subarray(inner + 16, inner + subSize);
            if (name === '\xa9nam') out.title = textDecoderUtf8.decode(payload).trim();
            else if (name === '\xa9ART') out.artist = textDecoderUtf8.decode(payload).trim();
            else if (name === 'aART') albumArtist = textDecoderUtf8.decode(payload).trim();
            else if (name === '\xa9lyr') out.lyricsText = textDecoderUtf8.decode(payload).trim();
            else if (name === '\xa9alb') out.album = textDecoderUtf8.decode(payload).trim();
            else if (name === '\xa9gen') out.genre = textDecoderUtf8.decode(payload).trim();
            else if (name === '\xa9day') {
              const m = textDecoderUtf8.decode(payload).match(/\d{4}/);
              if (m) out.year = Number.parseInt(m[0], 10);
            } else if (name === 'trkn' && payload.length >= 4) {
              const trk = (payload[2] << 8) | payload[3];
              if (trk > 0) out.trackNumber = trk;
            } else if (name === 'covr' && payload.length > 32 && !out.coverDataUrl) {
              const mime = typeFlag === 14 ? 'image/png' : 'image/jpeg';
              out.coverDataUrl = `data:${mime};base64,${uint8ToBase64(payload)}`;
            }
          }
          inner += subSize;
        }
      }
      pos += size;
    }
  };

  scanContainer(0, bytes.length);
  out.artist ||= albumArtist;
  return out;
}

function parseWavInfoMetadata(bytes: Uint8Array): Partial<ParsedAudioMetadata> {
  if (bytes.length < 16) return {};
  const riff = textDecoderLatin1.decode(bytes.subarray(0, 4));
  const wave = textDecoderLatin1.decode(bytes.subarray(8, 12));
  if (riff !== 'RIFF' || wave !== 'WAVE') return {};

  const out: Partial<ParsedAudioMetadata> = {};
  let pos = 12;
  while (pos + 8 <= bytes.length) {
    const chunkId = textDecoderLatin1.decode(bytes.subarray(pos, pos + 4));
    const chunkSize = readUint32LE(bytes, pos + 4);
    if (pos + 8 + chunkSize > bytes.length) break;

    if (chunkId === 'LIST' && chunkSize >= 4) {
      const listType = textDecoderLatin1.decode(bytes.subarray(pos + 8, pos + 12));
      if (listType === 'INFO') {
        let p = pos + 12;
        const listEnd = pos + 8 + chunkSize;
        while (p + 8 <= listEnd) {
          const subId = textDecoderLatin1.decode(bytes.subarray(p, p + 4));
          const subSize = readUint32LE(bytes, p + 4);
          if (p + 8 + subSize > listEnd) break;
          const val = textDecoderUtf8
            .decode(bytes.subarray(p + 8, p + 8 + subSize))
            .replace(/\0+$/g, '')
            .trim();
          if (subId === 'INAM' && val) out.title = val;
          else if (subId === 'IART' && val) out.artist = val;
          else if (subId === 'IPRD' && val) out.album = val;
          else if (subId === 'IGNR' && val) out.genre = val;
          else if (subId === 'ICRD' && val) {
            const m = val.match(/\d{4}/);
            if (m) out.year = Number.parseInt(m[0], 10);
          }
          p += 8 + subSize + (subSize % 2);
        }
      }
    }
    pos += 8 + chunkSize + (chunkSize % 2);
  }
  return out;
}

function parseId3v1(bytes: Uint8Array): Partial<ParsedAudioMetadata> {
  if (bytes.length !== 128 || textDecoderLatin1.decode(bytes.subarray(0, 3)) !== 'TAG') return {};
  const field = (start: number, end: number) =>
    textDecoderLatin1.decode(bytes.subarray(start, end)).replace(/\0.*$/, '').trim();
  const year = field(93, 97);
  return {
    title: field(3, 33),
    artist: field(33, 63),
    album: field(63, 93),
    year: /^\d{4}$/.test(year) ? Number(year) : null,
    trackNumber: bytes[125] === 0 && bytes[126] !== 0 ? bytes[126] : null,
  };
}

export function parseAudioMetadataFromBytes(
  bytes: Uint8Array,
  fileName: string,
  mimeType = '',
  legacyTags: Partial<ParsedAudioMetadata> = {},
): ParsedAudioMetadata {
  const fallback = cleanFileTitle(fileName);
  const format = formatExtensionToCodec(fileName, mimeType);

  let parsed: Partial<ParsedAudioMetadata> = {};
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    parsed = parseId3v2(bytes);
  } else if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) {
    parsed = parseFlacMetadata(bytes);
  } else if (bytes.length >= 8 && ['ftyp', 'moov'].includes(textDecoderLatin1.decode(bytes.subarray(4, 8)))) {
    parsed = parseMp4Metadata(bytes);
  } else if (bytes.length >= 12 && textDecoderLatin1.decode(bytes.subarray(0, 4)) === 'RIFF') {
    parsed = parseWavInfoMetadata(bytes);
  }

  return {
    title: parsed.title || legacyTags.title || fallback.title,
    lyricsText: parsed.lyricsText || '',
    artist: parsed.artist || legacyTags.artist || fallback.artist,
    album: parsed.album || legacyTags.album || 'Imported Singles',
    genre: parsed.genre || 'Personal Collection',
    year: parsed.year ?? legacyTags.year ?? null,
    trackNumber: parsed.trackNumber ?? legacyTags.trackNumber ?? fallback.trackNumber,
    coverDataUrl: parsed.coverDataUrl ?? null,
    format,
  };
}

export async function readAudioMetadata(file: File): Promise<ParsedAudioMetadata> {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const limit = 24 * 1024 * 1024;

  if (['ftyp', 'moov'].includes(textDecoderLatin1.decode(header.subarray(4, 8))) || /\.(mp4|m4a)$/i.test(file.name)) {
    // MP4 and M4A can put metadata after the media payload. Read box headers
    // to locate it without loading the whole audio or video file into memory.
    let offset = 0;
    while (offset + 8 <= file.size) {
      const box = new Uint8Array(await file.slice(offset, offset + 16).arrayBuffer());
      const sizeField = readUint32BE(box, 0);
      const headerSize = sizeField === 1 ? 16 : 8;
      const size = sizeField === 0 ? file.size - offset : sizeField === 1
        ? readUint32BE(box, 8) * 2 ** 32 + readUint32BE(box, 12)
        : sizeField;
      if (!Number.isSafeInteger(size) || size < headerSize || size > file.size - offset) break;
      if (textDecoderLatin1.decode(box.subarray(4, 8)) === 'moov') {
        if (size <= limit) {
          const metadata = await file.slice(offset, offset + size).arrayBuffer();
          return parseAudioMetadataFromBytes(new Uint8Array(metadata), file.name, file.type);
        }
        break;
      }
      offset += size;
    }
    return parseAudioMetadataFromBytes(header, file.name, file.type);
  }

  let bytesToRead = 2 * 1024 * 1024;
  const signature = textDecoderLatin1.decode(header.subarray(0, 4));
  if (signature === 'fLaC') bytesToRead = limit;
  if (signature.startsWith('ID3') && header.length >= 10) {
    bytesToRead = Math.min(limit, 10 + readSynchsafeInt(header[6], header[7], header[8], header[9]));
  }
  const bytes = new Uint8Array(await file.slice(0, bytesToRead).arrayBuffer());
  const legacyTags = /\.mp3$/i.test(file.name) && file.size >= 128
    ? parseId3v1(new Uint8Array(await file.slice(-128).arrayBuffer()))
    : undefined;
  return parseAudioMetadataFromBytes(bytes, file.name, file.type, legacyTags);
}

export function computeTrackFingerprint(input: {
  title: string;
  artist: string;
  album: string;
  duration: number;
  fileSize: number;
}): string {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const durBucket = Math.round(input.duration);
  return `${norm(input.title)}::${norm(input.artist)}::${durBucket}::${input.fileSize}`;
}

export function parseLrcLyrics(raw: string): LyricLine[] {
  if (!raw.trim()) return [];
  const lines = raw.split(/\r?\n/);
  const parsed: LyricLine[] = [];
  const timestampRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const line of lines) {
    const matches = [...line.matchAll(timestampRegex)];
    if (matches.length === 0) {
      const stripped = line.trim();
      if (stripped && !/^\[(ar|ti|al|by|offset):/i.test(stripped)) {
        parsed.push({ timeSec: null, text: stripped });
      }
      continue;
    }

    const lyricText = line.replace(timestampRegex, '').trim();
    if (!lyricText) continue;

    for (const m of matches) {
      const min = Number.parseInt(m[1], 10);
      const sec = Number.parseInt(m[2], 10);
      const frac = m[3] ? Number.parseInt(m[3].padEnd(3, '0').slice(0, 3), 10) / 1000 : 0;
      parsed.push({ timeSec: min * 60 + sec + frac, text: lyricText });
    }
  }

  const hasTimestamps = parsed.some((l) => l.timeSec !== null);
  if (hasTimestamps) {
    return parsed.sort((a, b) => (a.timeSec ?? 0) - (b.timeSec ?? 0));
  }
  return parsed;
}

export function findActiveLyricIndex(lines: LyricLine[], currentTimeSec: number): number {
  let activeIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].timeSec;
    if (t !== null && t <= currentTimeSec + 0.15) {
      activeIdx = i;
    }
  }
  return activeIdx;
}

export function isMusicVideoFile(fileName: string, mimeType = ''): boolean {
  return /\.mp4$/i.test(fileName) || mimeType === 'video/mp4';
}

export function isSupportedAudioFile(fileName: string, mimeType = ''): boolean {
  if (mimeType.startsWith('audio/') || isMusicVideoFile(fileName, mimeType)) return true;
  return /\.(mp3|wav|flac|m4a|aac|ogg|opus|webm|aiff)$/i.test(fileName);
}
