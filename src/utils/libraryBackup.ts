import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex } from '@noble/hashes/utils';
import { commitPortableLibrary, readPortableLibrary, type PortableLibrarySnapshot } from './db';
import type { BackupMedium } from './libraryMerge';
import { EQ_PRESETS } from './musicMath';

const manifestName = 'manifest.json';
const mediaPath = /^media\/(?:0|[1-9][0-9]*)\.[a-z0-9]{1,8}$/;
const chunkSize = 4 * 1024 * 1024;

interface MediaEntry {
  id: string;
  path: string;
  type: string;
  size: number;
  sha256: string;
}

interface LibraryManifest {
  format: 'syro-library';
  library: PortableLibrarySnapshot;
  media: MediaEntry[];
}

export interface LibraryBackupWriter {
  start: () => Promise<boolean>;
  write: (name: string, bytes: Uint8Array, firstChunk: boolean) => Promise<void>;
  finish: () => Promise<string>;
  cancel: () => Promise<void>;
}

declare global {
  interface Window {
    syroLibraryBackup?: LibraryBackupWriter;
  }
}

type Progress = (message: string) => void;

async function* chunks(blob: Blob) {
  for (let offset = 0; offset < blob.size; offset += chunkSize) {
    yield new Uint8Array(await blob.slice(offset, offset + chunkSize).arrayBuffer());
  }
}

export async function hashBlob(blob: Blob, write?: (bytes: Uint8Array, first: boolean) => Promise<void>) {
  const hash = sha256.create();
  let first = true;
  for await (const bytes of chunks(blob)) {
    hash.update(bytes);
    if (write) await write(bytes, first);
    first = false;
  }
  return bytesToHex(hash.digest());
}

export async function exportPortableLibrary(writer: LibraryBackupWriter, progress: Progress) {
  if (!await writer.start()) return null;
  try {
    progress('Reading your library…');
    const { library, media } = await readPortableLibrary();
    const sources = new Map(library.tracks.map((track) => [track.audioBlobId, track]));
    const files: MediaEntry[] = [];
    for (const [id, track] of sources) {
      const blob = media.get(id);
      if (!blob?.size) throw new Error(`SYRØ could not find the media for “${track.title}”.`);
      const format = track.format.toLowerCase();
      const extension = /^[a-z0-9]{1,8}$/.test(format) ? format : 'bin';
      const path = `media/${files.length}.${extension}`;
      progress(`Exporting file ${files.length + 1} of ${sources.size}…`);
      const digest = await hashBlob(blob, (bytes, first) => writer.write(path, bytes, first));
      files.push({ id, path, type: blob.type, size: blob.size, sha256: digest });
    }

    const manifest: LibraryManifest = { format: 'syro-library', library, media: files };
    const metadata = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    let first = true;
    for await (const bytes of chunks(metadata)) {
      await writer.write(manifestName, bytes, first);
      first = false;
    }
    const folder = await writer.finish();
    return { folder, tracks: library.tracks.length, playlists: library.playlists.length };
  } catch (error) {
    await writer.cancel().catch(() => {});
    throw error;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasStrings(value: Record<string, unknown>, keys: string[]) {
  return keys.every((key) => typeof value[key] === 'string');
}

function isNullableNumber(value: unknown) {
  return value === null || Number.isFinite(value);
}

function isTrack(value: unknown) {
  return isRecord(value) && hasStrings(value, ['id', 'audioBlobId', 'title', 'artist', 'album', 'genre',
    'format', 'fileName', 'fingerprint', 'lyricsText', 'dominantColor']) && value.id !== '' && value.audioBlobId !== '' &&
    ['duration', 'fileSize', 'playCount', 'totalListeningMs', 'addedAt'].every((key) => Number.isFinite(value[key])) &&
    ['trackNumber', 'year', 'lastPlayedAt'].every((key) => isNullableNumber(value[key])) &&
    (typeof value.coverDataUrl === 'string' || value.coverDataUrl === null) && typeof value.liked === 'boolean';
}

function isPlaylist(value: unknown) {
  return isRecord(value) && hasStrings(value, ['id', 'name', 'description']) &&
    Number.isFinite(value.createdAt) && Number.isFinite(value.updatedAt) &&
    (typeof value.coverDataUrl === 'string' || value.coverDataUrl === null) &&
    Array.isArray(value.trackIds) && value.trackIds.every((id) => typeof id === 'string');
}

function isHistoryEvent(value: unknown) {
  return isRecord(value) && hasStrings(value, ['id', 'trackId', 'artist', 'album', 'genre']) &&
    Number.isFinite(value.playedAt) && Number.isFinite(value.durationListenedMs);
}

function isLibrarySettings(value: unknown) {
  return isRecord(value) && (value.theme === 'dark' || value.theme === 'light') &&
    typeof value.accentColor === 'string' && /^#[a-f0-9]{6}$/i.test(value.accentColor) &&
    ['lossless', 'high', 'balanced'].some((quality) => quality === value.audioQuality) &&
    typeof value.eqPreset === 'string' && Object.hasOwn(EQ_PRESETS, value.eqPreset) &&
    Array.isArray(value.eqBands) && value.eqBands.length === 10 && value.eqBands.every(Number.isFinite) &&
    ['crossfadeSeconds', 'volume', 'wallpaperOpacity', 'wallpaperBlur', 'wallpaperDimming'].every((key) => Number.isFinite(value[key])) &&
    (typeof value.wallpaperDataUrl === 'string' || value.wallpaperDataUrl === null) &&
    typeof value.sidebarCollapsed === 'boolean' && typeof value.reduceMotion === 'boolean';
}

function isMediaEntry(value: unknown): value is MediaEntry {
  return isRecord(value) && typeof value.id === 'string' && value.id !== '' &&
    typeof value.path === 'string' && mediaPath.test(value.path) &&
    typeof value.type === 'string' && typeof value.size === 'number' && Number.isSafeInteger(value.size) && value.size > 0 &&
    typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.sha256);
}

function parseManifest(value: unknown): LibraryManifest {
  const error = new Error('This folder does not contain a supported SYRØ library backup.');
  if (!isRecord(value) || value.format !== 'syro-library' || !isRecord(value.library) ||
      !Array.isArray(value.media) || !value.media.every(isMediaEntry)) throw error;

  const library = value.library;
  if (library.version !== 1 || !Number.isFinite(library.exportedAt) ||
      !Array.isArray(library.tracks) || !library.tracks.every(isTrack) ||
      !Array.isArray(library.playlists) || !library.playlists.every(isPlaylist) ||
      !Array.isArray(library.history) || !library.history.every(isHistoryEvent) ||
      !isLibrarySettings(library.settings) ||
      !isRecord(library.artistPortraits) || !Object.values(library.artistPortraits).every((url) => typeof url === 'string') ||
      !Array.isArray(library.recentSearches) || !library.recentSearches.every((search) => typeof search === 'string') ||
      !isRecord(library.videoThumbnails) || !Object.values(library.videoThumbnails).every((item) =>
        isRecord(item) && typeof item.useAsCover === 'boolean' && (typeof item.url === 'string' || item.url === null))) throw error;

  const ids = new Set(value.media.map((entry) => entry.id));
  const paths = new Set(value.media.map((entry) => entry.path));
  const referencedIds = new Set(library.tracks.map((track) => track.audioBlobId));
  if (ids.size !== value.media.length || paths.size !== value.media.length ||
      ids.size !== referencedIds.size || [...referencedIds].some((id) => !ids.has(id)) ||
      new Set(library.tracks.map((track) => track.id)).size !== library.tracks.length ||
      new Set(library.playlists.map((playlist) => playlist.id)).size !== library.playlists.length) throw error;

  return value as unknown as LibraryManifest;
}

export async function readPortableBackup(files: File[], progress: Progress) {
  const byPath = new Map(files.map((file) => [file.webkitRelativePath.replaceAll('\\', '/'), file]));
  const manifestPath = [...byPath.keys()].find((path) => path.split('/').length === 2 && path.endsWith('/' + manifestName));
  if (!manifestPath) throw new Error('Select the SYRØ backup folder containing manifest.json.');
  const directory = manifestPath.slice(0, -manifestName.length);
  let document: unknown;
  try {
    document = JSON.parse(await byPath.get(manifestPath)!.text());
  } catch {
    throw new Error('Could not read the backup manifest.');
  }
  const { library, media } = parseManifest(document);
  const verified = new Map<string, BackupMedium>();
  for (const entry of media) {
    const file = byPath.get(directory + entry.path);
    if (!file || file.size !== entry.size) throw new Error(`Backup file is missing or incomplete: ${entry.path}`);
    progress(`Checking backup file ${verified.size + 1} of ${media.length}…`);
    if (await hashBlob(file) !== entry.sha256) throw new Error(`Backup file is damaged: ${entry.path}`);
    verified.set(entry.id, { blob: file.slice(0, file.size, entry.type), hash: entry.sha256 });
  }
  for (const track of library.tracks) {
    track.fileName = track.fileName.split(/[\\/]/).pop() || track.title;
  }
  return { library, media: verified };
}

export async function importPortableLibrary(files: File[], progress: Progress) {
  const backup = await readPortableBackup(files, progress);
  const current = await readPortableLibrary();
  const sizes = new Set([...backup.media.values()].map(({ blob }) => blob.size));
  const trackedMedia = new Set(current.library.tracks.map((track) => track.audioBlobId));
  const matches = [...current.media].filter(([id, blob]) => trackedMedia.has(id) && sizes.has(blob.size));
  const hashes = new Map<string, string>();
  for (const [id, blob] of matches) {
    progress(`Checking existing file ${hashes.size + 1} of ${matches.length} for duplicates…`);
    hashes.set(id, await hashBlob(blob));
  }
  progress('Saving your library…');
  const expectedTracks = new Map(current.library.tracks.map((track) => [track.id, track.audioBlobId]));
  return commitPortableLibrary(backup.library, backup.media, expectedTracks, hashes);
}
