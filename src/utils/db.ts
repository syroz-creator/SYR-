import * as cloud from '../cloud';
import type {
  ListeningEvent,
  Playlist,
  Track,
  UserSettings,
} from '../types/music';
import { mergeBackup, type BackupMedium } from './libraryMerge';

const DB_NAME = 'syro_music_db';
const DB_VERSION = 1;

const STORE_TRACKS = 'tracks';
const STORE_AUDIO = 'audioFiles';
const STORE_PLAYLISTS = 'playlists';
const STORE_HISTORY = 'history';
const STORE_META = 'meta';

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'dark',
  accentColor: '#1ED760',
  audioQuality: 'lossless',
  crossfadeSeconds: 3,
  eqPreset: 'flat',
  eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  volume: 0.85,
  sidebarCollapsed: false,
  wallpaperDataUrl: null,
  wallpaperOpacity: 0.2,
  wallpaperBlur: 0,
  wallpaperDimming: 0.25,
  reduceMotion: false,
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PLAYLISTS)) {
        db.createObjectStore(STORE_PLAYLISTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        db.createObjectStore(STORE_HISTORY, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function clearStore(storeName: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getMeta<T>(key: string): Promise<T | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => resolve((req.result as { key: string; value: T } | undefined)?.value ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function setMeta<T>(key: string, value: T): Promise<void> {
  await putInStore(STORE_META, { key, value });
}

export async function saveAudioBlob(id: string, blob: Blob): Promise<void> {
  await putInStore(STORE_AUDIO, { id, blob });
}

export async function saveImportedTrack(track: Track, blob: Blob): Promise<void> {
  if(cloud.account) return cloud.upload(track,blob);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_TRACKS, STORE_AUDIO], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.objectStore(STORE_AUDIO).put({ id: track.audioBlobId, blob });
    tx.objectStore(STORE_TRACKS).put(track);
  });
}

export async function getAudioBlob(id: string): Promise<Blob | null> {
  if(cloud.account) return null;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO, 'readonly');
    const req = tx.objectStore(STORE_AUDIO).get(id);
    req.onsuccess = () => resolve((req.result as { id: string; blob: Blob } | undefined)?.blob ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllTracks(): Promise<Track[]> {
  if(cloud.account) return cloud.catalog();
  return getAllFromStore<Track>(STORE_TRACKS);
}

export async function saveTrack(track: Track): Promise<void> {
  if(cloud.account) return cloud.save('stats',track.id,cloud.personal(track));
  await putInStore(STORE_TRACKS, track);
}

export async function deleteTrackRecord(trackId: string, audioBlobId: string): Promise<void> {
  if(cloud.account) return cloud.media('delete',{id:trackId});
  await deleteFromStore(STORE_TRACKS, trackId);
  await deleteFromStore(STORE_AUDIO, audioBlobId);
  await deleteFromStore(STORE_META, VIDEO_THUMBNAIL_PREFIX + audioBlobId);
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  if(cloud.account) return cloud.rows<Playlist>('playlist');
  return getAllFromStore<Playlist>(STORE_PLAYLISTS);
}

export async function savePlaylist(playlist: Playlist): Promise<void> {
  if(cloud.account) return cloud.save('playlist',playlist.id,playlist);
  await putInStore(STORE_PLAYLISTS, playlist);
}

export async function deletePlaylistRecord(playlistId: string): Promise<void> {
  if(cloud.account) return cloud.remove('playlist',playlistId);
  await deleteFromStore(STORE_PLAYLISTS, playlistId);
}

export async function getAllHistory(): Promise<ListeningEvent[]> {
  if(cloud.account) return cloud.rows<ListeningEvent>('history');
  return getAllFromStore<ListeningEvent>(STORE_HISTORY);
}

export async function appendHistoryEvent(event: ListeningEvent): Promise<void> {
  if(cloud.account) return cloud.save('history',event.id,event);
  await putInStore(STORE_HISTORY, event);
}

export async function clearAllHistory(): Promise<void> {
  if(cloud.account) return cloud.remove('history');
  await clearStore(STORE_HISTORY);
}

const VIDEO_THUMBNAIL_PREFIX = 'video-thumbnail-v1:';
export interface VideoThumbnail {
  url: string | null;
  useAsCover: boolean;
  dominantColor?: string;
}

export async function loadVideoThumbnails(): Promise<Record<string, VideoThumbnail>> {
  if(cloud.account) return {};
  const entries = await getAllFromStore<{ key: string; value: unknown }>(STORE_META);
  return Object.fromEntries(entries.flatMap(({ key, value }) =>
    key.startsWith(VIDEO_THUMBNAIL_PREFIX) && value && typeof value === 'object' && 'useAsCover' in value
      ? [[key.slice(VIDEO_THUMBNAIL_PREFIX.length), value as VideoThumbnail]] : [],
  ));
}

export async function saveVideoThumbnail(blobId: string, value: VideoThumbnail): Promise<void> {
  if(cloud.account) return ;
  await putInStore(STORE_META, { key: VIDEO_THUMBNAIL_PREFIX + blobId, value });
}

function normalizeSettings(saved?: UserSettings | null): UserSettings {
  if (!saved) return DEFAULT_SETTINGS;
  const settings = { ...DEFAULT_SETTINGS, ...saved };
  if (!saved.accentCustomized && saved.accentColor?.toLowerCase() === '#a587ff') {
    settings.accentColor = DEFAULT_SETTINGS.accentColor;
  }
  return settings;
}

export async function loadSettings(): Promise<UserSettings> {
  if(cloud.account) return normalizeSettings(await cloud.preference<UserSettings>('settings'));
  return normalizeSettings(await getMeta<UserSettings>('settings'));
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  if(cloud.account) return cloud.save('preferences','settings',settings);
  await setMeta('settings', settings);
}

export async function loadRecentSearches(): Promise<string[]> {
  if(cloud.account) return (await cloud.preference<string[]>('searches'))??[];
  return (await getMeta<string[]>('recentSearches')) ?? [];
}

export async function saveRecentSearches(searches: string[]): Promise<void> {
  if(cloud.account) return cloud.save('preferences','searches',searches);
  await setMeta('recentSearches', searches.slice(0, 8));
}

export async function loadArtistPortraits(): Promise<Record<string, string>> {
  if(cloud.account) return {};
  return (await getMeta<Record<string, string>>('artistPortraits')) ?? {};
}

export async function saveArtistPortraits(map: Record<string, string>): Promise<void> {
  if(cloud.account) return ;
  await setMeta('artistPortraits', map);
}

export async function getStorageStats(): Promise<{
  audioBytes: number;
  trackCount: number;
  playlistCount: number;
  historyCount: number;
  browserQuotaBytes: number | null;
  browserUsedBytes: number | null;
}> {
  const [tracks, playlists, history] = await Promise.all([
    getAllTracks(),
    getAllPlaylists(),
    getAllHistory(),
  ]);
  const audioBytes = tracks.reduce((sum, t) => sum + (t.fileSize || 0), 0);

  let browserQuotaBytes: number | null = null;
  let browserUsedBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      browserQuotaBytes = est.quota ?? null;
      browserUsedBytes = est.usage ?? null;
    } catch {
      // ignore
    }
  }

  return {
    audioBytes,
    trackCount: tracks.length,
    playlistCount: playlists.length,
    historyCount: history.length,
    browserQuotaBytes,
    browserUsedBytes,
  };
}

// These IDs were reserved for the built-in demo library.
const STARTER_TRACK_IDS = new Set([
  'starter-1', 'starter-2', 'starter-3', 'starter-4',
  'starter-5', 'starter-6', 'starter-7', 'starter-8',
]);
const STARTER_PLAYLIST_IDS = new Set(['pl-late-night-focus', 'pl-warm-analog']);

export async function removeStarterLibrary(): Promise<void> {
  if(cloud.account) return ;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_TRACKS, STORE_AUDIO, STORE_PLAYLISTS, STORE_HISTORY], 'readwrite');
    const tracks = tx.objectStore(STORE_TRACKS);
    const audio = tx.objectStore(STORE_AUDIO);
    const playlists = tx.objectStore(STORE_PLAYLISTS);
    const history = tx.objectStore(STORE_HISTORY);

    for (const id of STARTER_TRACK_IDS) {
      tracks.delete(id);
      audio.delete(`audio-${id}`);
    }

    const playlistRequest = playlists.getAll();
    playlistRequest.onsuccess = () => {
      for (const playlist of playlistRequest.result as Playlist[]) {
        const trackIds = playlist.trackIds.filter((id) => !STARTER_TRACK_IDS.has(id));
        if (STARTER_PLAYLIST_IDS.has(playlist.id) && trackIds.length === 0) {
          playlists.delete(playlist.id);
        } else if (trackIds.length !== playlist.trackIds.length) {
          playlists.put({ ...playlist, trackIds });
        }
      }
    };

    const historyRequest = history.getAll();
    historyRequest.onsuccess = () => {
      for (const event of historyRequest.result as ListeningEvent[]) {
        if (STARTER_TRACK_IDS.has(event.trackId)) {
          history.delete(event.id);
        }
      }
    };

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export type LibrarySnapshot = Omit<LibraryBackupPayload, 'audioBlobs'>;

export interface LibraryBackupPayload {
  version: number;
  exportedAt: number;
  tracks: Track[];
  playlists: Playlist[];
  history: ListeningEvent[];
  settings: UserSettings;
  artistPortraits?: Record<string, string>;
  recentSearches?: string[];
  audioBlobs: Record<string, string>; // audioBlobId -> dataURL
}

export async function exportLibrarySnapshot(): Promise<LibrarySnapshot> {
  const [tracks, playlists, history, settings, artistPortraits, recentSearches] = await Promise.all([
    getAllTracks(),
    getAllPlaylists(),
    getAllHistory(),
    loadSettings(),
    loadArtistPortraits(),
    loadRecentSearches(),
  ]);

  return {
    version: 1,
    exportedAt: Date.now(),
    tracks,
    playlists,
    history,
    settings,
    artistPortraits,
    recentSearches,
  };
}

export async function exportLibraryBackup(): Promise<LibraryBackupPayload> {
  const snapshot = await exportLibrarySnapshot();
  const audioBlobs: Record<string, string> = {};
  for (const t of snapshot.tracks) {
    const blob = await getAudioBlob(t.audioBlobId);
    if (blob) {
      audioBlobs[t.audioBlobId] = await blobToBase64(blob);
    }
  }

  return { ...snapshot, audioBlobs };
}

export async function replaceLibrarySnapshot(snapshot: LibrarySnapshot): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_TRACKS, STORE_PLAYLISTS, STORE_HISTORY, STORE_META, STORE_AUDIO], 'readwrite');
    const tracks = tx.objectStore(STORE_TRACKS);
    const playlists = tx.objectStore(STORE_PLAYLISTS);
    const history = tx.objectStore(STORE_HISTORY);
    const meta = tx.objectStore(STORE_META);
    const audio = tx.objectStore(STORE_AUDIO);
    const retainedAudio = new Set(snapshot.tracks.map((track) => track.audioBlobId));

    tracks.clear();
    playlists.clear();
    history.clear();
    for (const track of snapshot.tracks) tracks.put(track);
    for (const playlist of snapshot.playlists) playlists.put(playlist);
    for (const event of snapshot.history) history.put(event);

    meta.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, ...snapshot.settings } });
    meta.put({ key: 'artistPortraits', value: snapshot.artistPortraits ?? {} });
    meta.put({ key: 'recentSearches', value: snapshot.recentSearches ?? [] });

    const audioKeys = audio.getAllKeys();
    audioKeys.onsuccess = () => {
      for (const id of audioKeys.result) {
        if (!retainedAudio.has(String(id))) audio.delete(id);
      }
    };
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function importLibraryBackup(payload: LibraryBackupPayload): Promise<{
  tracksRestored: number;
  playlistsRestored: number;
}> {
  if (!payload || !Array.isArray(payload.tracks)) {
    throw new Error('Invalid SYRØ backup archive.');
  }

  for (const t of payload.tracks) {
    const dataUrl = payload.audioBlobs?.[t.audioBlobId];
    if (dataUrl) {
      const blob = await dataUrlToBlob(dataUrl);
      await saveAudioBlob(t.audioBlobId, blob);
    }
    await saveTrack(t);
  }

  if (Array.isArray(payload.playlists)) {
    for (const pl of payload.playlists) {
      await savePlaylist(pl);
    }
  }

  if (Array.isArray(payload.history)) {
    for (const ev of payload.history) {
      await appendHistoryEvent(ev);
    }
  }

  if (payload.artistPortraits && typeof payload.artistPortraits === 'object') {
    await saveArtistPortraits({ ...await loadArtistPortraits(), ...payload.artistPortraits });
  }
  if (Array.isArray(payload.recentSearches)) {
    await saveRecentSearches(payload.recentSearches.filter((query) => typeof query === 'string'));
  }

  if (payload.settings) {
    await saveSettings({ ...DEFAULT_SETTINGS, ...payload.settings });
  }

  return {
    tracksRestored: payload.tracks.length,
    playlistsRestored: payload.playlists?.length ?? 0,
  };
}

export interface PortableLibrarySnapshot extends LibrarySnapshot {
  videoThumbnails: Record<string, VideoThumbnail>;
}

function readRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function libraryTransaction<T>(mode: IDBTransactionMode, run: (tx: IDBTransaction) => Promise<T>): Promise<T> {
  const db = await openDatabase();
  try {
    const tx = db.transaction([STORE_TRACKS, STORE_AUDIO, STORE_PLAYLISTS, STORE_HISTORY, STORE_META], mode);
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('The library operation was interrupted.'));
    });
    try {
      const [result] = await Promise.all([run(tx), done]);
      return result;
    } catch (error) {
      try { tx.abort(); } catch { /* The transaction already ended. */ }
      await done.catch(() => {});
      throw error;
    }
  } finally {
    db.close();
  }
}

export async function readPortableLibrary() {
  return libraryTransaction('readonly', async (tx) => {
    const [tracks, playlists, history, meta, audio] = await Promise.all([
      readRequest<Track[]>(tx.objectStore(STORE_TRACKS).getAll()),
      readRequest<Playlist[]>(tx.objectStore(STORE_PLAYLISTS).getAll()),
      readRequest<ListeningEvent[]>(tx.objectStore(STORE_HISTORY).getAll()),
      readRequest<{ key: string; value: unknown }[]>(tx.objectStore(STORE_META).getAll()),
      readRequest<{ id: string; blob: Blob }[]>(tx.objectStore(STORE_AUDIO).getAll()),
    ]);
    const settings = new Map(meta.map(({ key, value }) => [key, value]));
    const videoThumbnails = Object.fromEntries(tracks.flatMap(({ audioBlobId }) => {
      const thumbnail = settings.get(VIDEO_THUMBNAIL_PREFIX + audioBlobId) as VideoThumbnail | undefined;
      return thumbnail ? [[audioBlobId, thumbnail]] : [];
    }));
    const library: PortableLibrarySnapshot = {
      version: 1,
      exportedAt: Date.now(),
      tracks,
      playlists,
      history,
      settings: normalizeSettings(settings.get('settings') as UserSettings | undefined),
      artistPortraits: (settings.get('artistPortraits') as Record<string, string> | undefined) ?? {},
      recentSearches: (settings.get('recentSearches') as string[] | undefined) ?? [],
      videoThumbnails,
    };
    return { library, media: new Map(audio.map(({ id, blob }) => [id, blob])) };
  });
}

export async function commitPortableLibrary(
  backup: PortableLibrarySnapshot,
  incomingMedia: ReadonlyMap<string, BackupMedium>,
  expectedTracks: ReadonlyMap<string, string>,
  destinationHashes: ReadonlyMap<string, string>,
) {
  return libraryTransaction('readwrite', async (tx) => {
    const tracks = tx.objectStore(STORE_TRACKS);
    const audio = tx.objectStore(STORE_AUDIO);
    const playlists = tx.objectStore(STORE_PLAYLISTS);
    const history = tx.objectStore(STORE_HISTORY);
    const meta = tx.objectStore(STORE_META);
    const [currentTracks, currentPlaylists, audioKeys, artistPortraits] = await Promise.all([
      readRequest<Track[]>(tracks.getAll()),
      readRequest<Playlist[]>(playlists.getAll()),
      readRequest(audio.getAllKeys()),
      readRequest<{ value: Record<string, string> } | undefined>(meta.get('artistPortraits')),
    ]);
    if (expectedTracks.size !== currentTracks.length || currentTracks.some((track) => expectedTracks.get(track.id) !== track.audioBlobId)) {
      throw new Error('Your library changed during import. Please select the backup folder again.');
    }

    const merged = mergeBackup(
      { tracks: currentTracks, playlists: currentPlaylists, audioIds: new Set(audioKeys.map(String)) },
      backup,
      incomingMedia,
      destinationHashes,
    );
    for (const track of merged.tracks.values()) tracks.put(track);
    for (const [id, blob] of merged.audio) audio.put({ id, blob });
    for (const playlist of merged.playlists) playlists.put(playlist);
    for (const event of merged.history) history.put(event);
    for (const [id, value] of merged.thumbnails) meta.put({ key: VIDEO_THUMBNAIL_PREFIX + id, value });
    meta.put({ key: 'artistPortraits', value: { ...artistPortraits?.value, ...backup.artistPortraits } });
    meta.put({ key: 'recentSearches', value: backup.recentSearches ?? [] });
    meta.put({ key: 'settings', value: normalizeSettings(backup.settings) });

    return { added: merged.audio.size, matched: merged.duplicates, playlists: merged.playlists.length };
  });
}
