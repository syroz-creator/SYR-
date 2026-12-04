import type {
  ListeningEvent,
  Playlist,
  Track,
  UserSettings,
} from '../types/music';
import { createMusicalWavBlob, type SynthTrackProfile } from './synthAudio';
import { computeTrackFingerprint } from './audioTags';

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

export async function getAudioBlob(id: string): Promise<Blob | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO, 'readonly');
    const req = tx.objectStore(STORE_AUDIO).get(id);
    req.onsuccess = () => resolve((req.result as { id: string; blob: Blob } | undefined)?.blob ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllTracks(): Promise<Track[]> {
  return getAllFromStore<Track>(STORE_TRACKS);
}

export async function saveTrack(track: Track): Promise<void> {
  await putInStore(STORE_TRACKS, track);
}

export async function deleteTrackRecord(trackId: string, audioBlobId: string): Promise<void> {
  await deleteFromStore(STORE_TRACKS, trackId);
  await deleteFromStore(STORE_AUDIO, audioBlobId);
}

export async function getAllPlaylists(): Promise<Playlist[]> {
  return getAllFromStore<Playlist>(STORE_PLAYLISTS);
}

export async function savePlaylist(playlist: Playlist): Promise<void> {
  await putInStore(STORE_PLAYLISTS, playlist);
}

export async function deletePlaylistRecord(playlistId: string): Promise<void> {
  await deleteFromStore(STORE_PLAYLISTS, playlistId);
}

export async function getAllHistory(): Promise<ListeningEvent[]> {
  return getAllFromStore<ListeningEvent>(STORE_HISTORY);
}

export async function appendHistoryEvent(event: ListeningEvent): Promise<void> {
  await putInStore(STORE_HISTORY, event);
}

export async function clearAllHistory(): Promise<void> {
  await clearStore(STORE_HISTORY);
}

export async function loadSettings(): Promise<UserSettings> {
  const saved = await getMeta<UserSettings>('settings');
  return saved ? { ...DEFAULT_SETTINGS, ...saved } : DEFAULT_SETTINGS;
}

export async function saveSettings(settings: UserSettings): Promise<void> {
  await setMeta('settings', settings);
}

export async function loadRecentSearches(): Promise<string[]> {
  return (await getMeta<string[]>('recentSearches')) ?? [];
}

export async function saveRecentSearches(searches: string[]): Promise<void> {
  await setMeta('recentSearches', searches.slice(0, 8));
}

export async function loadArtistPortraits(): Promise<Record<string, string>> {
  return (await getMeta<Record<string, string>>('artistPortraits')) ?? {};
}

export async function saveArtistPortraits(map: Record<string, string>): Promise<void> {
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

interface StarterSeedItem {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  year: number;
  trackNumber: number;
  coverDataUrl: string;
  dominantColor: string;
  liked: boolean;
  playCount: number;
  totalListeningMs: number;
  lyricsText: string;
  profile: SynthTrackProfile;
}

const STARTER_TRACKS: StarterSeedItem[] = [
  {
    id: 'starter-1',
    title: 'Shibuya Rainlight',
    artist: 'Kaito Vance',
    album: 'Nocturne Echoes',
    genre: 'Electronic',
    year: 2025,
    trackNumber: 1,
    coverDataUrl: '/src/assets/images/album_nocturne_echoes_1796387703117.jpg',
    dominantColor: '#D97706',
    liked: true,
    playCount: 9,
    totalListeningMs: 540_000,
    lyricsText: `[00:00.50]Warm glass holds the midnight street\n[00:05.00]Amber reflections trace the rain\n[00:10.00]Analog currents drift below\n[00:15.00]Quiet resonance until dawn`,
    profile: {
      chords: [
        [220.0, 261.63, 329.63, 392.0], // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [196.0, 246.94, 293.66, 349.23], // G6
        [164.81, 196.0, 246.94, 293.66], // Em7
      ],
      bpm: 84,
      durationSec: 22,
      warmth: 0.75,
      arpeggio: true,
    },
  },
  {
    id: 'starter-2',
    title: 'Subway Reflections',
    artist: 'Kaito Vance',
    album: 'Nocturne Echoes',
    genre: 'Electronic',
    year: 2025,
    trackNumber: 2,
    coverDataUrl: '/src/assets/images/album_nocturne_echoes_1796387703117.jpg',
    dominantColor: '#D97706',
    liked: false,
    playCount: 5,
    totalListeningMs: 310_000,
    lyricsText: `[00:01.00]Signals flicker down the line\n[00:06.50]Echoes folded in tape delay\n[00:12.00]City lights blur through smoked glass`,
    profile: {
      chords: [
        [196.0, 233.08, 293.66, 349.23], // Gm7
        [155.56, 196.0, 233.08, 293.66], // Ebmaj7
        [174.61, 207.65, 261.63, 311.13], // Fm7
        [146.83, 174.61, 220.0, 261.63], // Dm7
      ],
      bpm: 92,
      durationSec: 20,
      warmth: 0.6,
      arpeggio: true,
    },
  },
  {
    id: 'starter-3',
    title: 'Amber Meridian',
    artist: 'Soren Lind',
    album: 'Solstice Tape',
    genre: 'Ambient',
    year: 2024,
    trackNumber: 1,
    coverDataUrl: '/src/assets/images/album_solstice_tape_1796387703398.jpg',
    dominantColor: '#B45309',
    liked: true,
    playCount: 7,
    totalListeningMs: 490_000,
    lyricsText: `[00:01.50]Wind across the western ridge\n[00:07.50]Long shadows settle on warm stone\n[00:14.00]Horizon fades to ochre dust`,
    profile: {
      chords: [
        [146.83, 220.0, 277.18, 329.63], // Dmaj9
        [164.81, 246.94, 293.66, 369.99], // E6/9
        [138.59, 207.65, 246.94, 329.63], // C#m7
        [146.83, 220.0, 261.63, 329.63], // Dm9
      ],
      bpm: 72,
      durationSec: 24,
      warmth: 0.85,
      arpeggio: false,
    },
  },
  {
    id: 'starter-4',
    title: 'Dune Resonance',
    artist: 'Soren Lind',
    album: 'Solstice Tape',
    genre: 'Ambient',
    year: 2024,
    trackNumber: 2,
    coverDataUrl: '/src/assets/images/album_solstice_tape_1796387703398.jpg',
    dominantColor: '#B45309',
    liked: false,
    playCount: 3,
    totalListeningMs: 210_000,
    lyricsText: '',
    profile: {
      chords: [
        [164.81, 207.65, 246.94, 311.13], // Emaj7
        [138.59, 164.81, 207.65, 246.94], // C#m7
        [123.47, 164.81, 196.0, 246.94], // Bm/E
      ],
      bpm: 68,
      durationSec: 21,
      warmth: 0.9,
      arpeggio: false,
    },
  },
  {
    id: 'starter-5',
    title: 'Prism Velocity',
    artist: 'Kaito Vance',
    album: 'Kinetic Drift',
    genre: 'Electronic',
    year: 2026,
    trackNumber: 1,
    coverDataUrl: '/src/assets/images/album_kinetic_drift_1796387703586.jpg',
    dominantColor: '#2563EB',
    liked: true,
    playCount: 11,
    totalListeningMs: 680_000,
    lyricsText: `[00:01.00]Refracted silver on studio steel\n[00:06.00]Pulse locked to crystal precision\n[00:12.00]Cobalt frequencies cut the dark`,
    profile: {
      chords: [
        [174.61, 207.65, 261.63, 311.13], // Fm7
        [155.56, 196.0, 233.08, 293.66], // Ebmaj7
        [130.81, 155.56, 196.0, 233.08], // Cm7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
      ],
      bpm: 112,
      durationSec: 19,
      warmth: 0.45,
      arpeggio: true,
    },
  },
  {
    id: 'starter-6',
    title: 'Cobalt Refraction',
    artist: 'Kaito Vance',
    album: 'Kinetic Drift',
    genre: 'Electronic',
    year: 2026,
    trackNumber: 2,
    coverDataUrl: '/src/assets/images/album_kinetic_drift_1796387703586.jpg',
    dominantColor: '#2563EB',
    liked: false,
    playCount: 4,
    totalListeningMs: 240_000,
    lyricsText: '',
    profile: {
      chords: [
        [207.65, 246.94, 311.13, 369.99],
        [185.0, 220.0, 277.18, 329.63],
        [164.81, 196.0, 246.94, 293.66],
      ],
      bpm: 108,
      durationSec: 18,
      warmth: 0.4,
      arpeggio: true,
    },
  },
  {
    id: 'starter-7',
    title: 'Afternoon Brass',
    artist: 'Mira Solis',
    album: 'Velvet Horizon',
    genre: 'Indie Soul',
    year: 2025,
    trackNumber: 1,
    coverDataUrl: '/src/assets/images/album_velvet_horizon_1796387703828.jpg',
    dominantColor: '#C2410C',
    liked: true,
    playCount: 8,
    totalListeningMs: 520_000,
    lyricsText: `[00:01.00]Sunlight falls across the floorboards\n[00:06.00]Dust motes dance beside the horn\n[00:11.50]Keep the tape spinning slow and warm\n[00:16.50]Every chord feels like home`,
    profile: {
      chords: [
        [196.0, 246.94, 293.66, 369.99], // Gmaj7
        [164.81, 196.0, 246.94, 293.66], // Em7
        [220.0, 261.63, 329.63, 392.0], // Am7
        [146.83, 196.0, 246.94, 293.66], // D9sus4
      ],
      bpm: 88,
      durationSec: 21,
      warmth: 0.95,
      arpeggio: true,
    },
  },
  {
    id: 'starter-8',
    title: 'Oak Room Session',
    artist: 'Mira Solis',
    album: 'Velvet Horizon',
    genre: 'Indie Soul',
    year: 2025,
    trackNumber: 2,
    coverDataUrl: '/src/assets/images/album_velvet_horizon_1796387703828.jpg',
    dominantColor: '#C2410C',
    liked: false,
    playCount: 6,
    totalListeningMs: 390_000,
    lyricsText: `[00:01.50]Brick walls hold the evening air\n[00:07.00]Ribbon mic and cedar wood\n[00:13.00]One last take before twilight`,
    profile: {
      chords: [
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [146.83, 174.61, 220.0, 261.63], // Dm7
        [196.0, 233.08, 293.66, 349.23], // Gm7
        [130.81, 174.61, 220.0, 261.63], // C9sus4
      ],
      bpm: 80,
      durationSec: 20,
      warmth: 0.92,
      arpeggio: true,
    },
  },
];

export async function seedInitialLibraryIfNeeded(): Promise<void> {
  const alreadySeeded = await getMeta<boolean>('seededV1');
  if (alreadySeeded) return;

  const now = Date.now();
  const seededTracks: Track[] = [];
  const seededEvents: ListeningEvent[] = [];

  for (let i = 0; i < STARTER_TRACKS.length; i++) {
    const item = STARTER_TRACKS[i];
    const blob = createMusicalWavBlob(item.profile);
    const audioBlobId = `audio-${item.id}`;
    await saveAudioBlob(audioBlobId, blob);

    const track: Track = {
      id: item.id,
      title: item.title,
      artist: item.artist,
      album: item.album,
      genre: item.genre,
      year: item.year,
      trackNumber: item.trackNumber,
      duration: item.profile.durationSec,
      format: 'WAV',
      fileSize: blob.size,
      fileName: `${String(item.trackNumber).padStart(2, '0')} - ${item.title}.wav`,
      fingerprint: computeTrackFingerprint({
        title: item.title,
        artist: item.artist,
        album: item.album,
        duration: item.profile.durationSec,
        fileSize: blob.size,
      }),
      audioBlobId,
      coverDataUrl: item.coverDataUrl,
      dominantColor: item.dominantColor,
      lyricsText: item.lyricsText,
      liked: item.liked,
      playCount: item.playCount,
      totalListeningMs: item.totalListeningMs,
      addedAt: now - (STARTER_TRACKS.length - i) * 3600_000 * 6,
      lastPlayedAt: now - (i + 1) * 3600_000 * 4,
      isStarter: true,
    };

    seededTracks.push(track);
    await saveTrack(track);

    // Seed listening events distributed over the past 10 days for meaningful initial stats
    const sessions = Math.min(item.playCount, 4);
    for (let s = 0; s < sessions; s++) {
      const daysAgo = (i + s * 2) % 12;
      seededEvents.push({
        id: `seed-ev-${item.id}-${s}`,
        trackId: item.id,
        artist: item.artist,
        album: item.album,
        genre: item.genre,
        playedAt: now - daysAgo * 86_400_000 - s * 3600_000,
        durationListenedMs: Math.round(item.totalListeningMs / sessions),
      });
    }
  }

  for (const ev of seededEvents) {
    await appendHistoryEvent(ev);
  }

  const starterPlaylists: Playlist[] = [
    {
      id: 'pl-late-night-focus',
      name: 'Midnight Studio',
      description: 'Warm analog pads and nocturnal electronic textures for deep focus.',
      coverDataUrl: '/src/assets/images/album_nocturne_echoes_1796387703117.jpg',
      trackIds: ['starter-1', 'starter-3', 'starter-5', 'starter-7'],
      createdAt: now - 86_400_000 * 5,
      updatedAt: now - 86_400_000,
    },
    {
      id: 'pl-warm-analog',
      name: 'Analog Sunlight',
      description: 'Organic brass, Rhodes chords, and unhurried afternoon tape loops.',
      coverDataUrl: '/src/assets/images/album_velvet_horizon_1796387703828.jpg',
      trackIds: ['starter-7', 'starter-8', 'starter-3', 'starter-4'],
      createdAt: now - 86_400_000 * 3,
      updatedAt: now - 86_400_000,
    },
  ];

  for (const pl of starterPlaylists) {
    await savePlaylist(pl);
  }

  await saveArtistPortraits({
    'Kaito Vance': '/src/assets/images/artist_portrait_kaito_1796387705096.jpg',
    'Mira Solis': '/src/assets/images/artist_portrait_mira_1796387704531.jpg',
    'Soren Lind': '/src/assets/images/album_solstice_tape_1796387703398.jpg',
  });

  await setMeta('seededV1', true);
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

export interface LibraryBackupPayload {
  version: number;
  exportedAt: number;
  tracks: Track[];
  playlists: Playlist[];
  history: ListeningEvent[];
  settings: UserSettings;
  audioBlobs: Record<string, string>; // audioBlobId -> dataURL
}

export async function exportLibraryBackup(): Promise<LibraryBackupPayload> {
  const [tracks, playlists, history, settings] = await Promise.all([
    getAllTracks(),
    getAllPlaylists(),
    getAllHistory(),
    loadSettings(),
  ]);

  const audioBlobs: Record<string, string> = {};
  for (const t of tracks) {
    const blob = await getAudioBlob(t.audioBlobId);
    if (blob) {
      audioBlobs[t.audioBlobId] = await blobToBase64(blob);
    }
  }

  return {
    version: 1,
    exportedAt: Date.now(),
    tracks,
    playlists,
    history,
    settings,
    audioBlobs,
  };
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

  if (payload.settings) {
    await saveSettings({ ...DEFAULT_SETTINGS, ...payload.settings });
  }

  return {
    tracksRestored: payload.tracks.length,
    playlistsRestored: payload.playlists?.length ?? 0,
  };
}
