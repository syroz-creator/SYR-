export type ThemeMode = 'dark' | 'light';

export type RepeatMode = 'off' | 'all' | 'one';

export type AudioQualityPreference = 'lossless' | 'high' | 'balanced';

export type EQPresetId =
  | 'flat'
  | 'bass_boost'
  | 'acoustic'
  | 'electronic'
  | 'late_night'
  | 'vocal'
  | 'custom';

export const EQ_FREQUENCIES = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export type EqualizerBands = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  year: number | null;
  trackNumber: number | null;
  duration: number; // seconds
  format: string; // e.g., 'MP3', 'FLAC', 'WAV', 'M4A', 'OGG'
  fileSize: number; // bytes
  fileName: string;
  fingerprint: string; // duplicate detection key
  audioBlobId: string; // key in audioFiles object store
  coverDataUrl: string | null; // base64 data URL or asset path
  dominantColor: string; // hex e.g. '#3B82F6'
  videoThumbnail?: string | null;
  customArtwork?: boolean;
  creditsText?: string;
  lyricsText: string; // raw LRC or plain text
  liked: boolean;
  playCount: number;
  totalListeningMs: number;
  addedAt: number; // epoch ms
  lastPlayedAt: number | null;
  isStarter?: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  coverDataUrl: string | null;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface ListeningEvent {
  id: string;
  trackId: string;
  artist: string;
  album: string;
  genre: string;
  playedAt: number; // epoch ms
  durationListenedMs: number;
}

export interface UserSettings {
  theme: ThemeMode;
  accentColor: string;
  accentCustomized?: boolean;
  audioQuality: AudioQualityPreference;
  crossfadeSeconds: number; // 0 - 12
  eqPreset: EQPresetId;
  eqBands: EqualizerBands; // -12 to +12 dB
  volume: number; // 0 - 1
  sidebarCollapsed: boolean;
  wallpaperDataUrl: string | null;
  wallpaperOpacity: number;
  wallpaperBlur: number;
  wallpaperDimming: number;
  reduceMotion: boolean;
}

export type AppView =
  | { name: 'home' }
  | { name: 'search'; query?: string }
  | { name: 'library'; tab?: LibraryTab }
  | { name: 'artist'; artistName: string }
  | { name: 'album'; albumName: string; artistName?: string }
  | { name: 'playlist'; playlistId: string }
  | { name: 'smart-playlist'; smartId: 'liked' | 'recent' | 'most-played' | `mix-${string}` }
  | { name: 'wrapped' }
  | { name: 'settings' };

export type LibraryTab = 'songs' | 'artists' | 'albums' | 'playlists' | 'liked';

export type SearchFilter = 'all' | 'songs' | 'videos' | 'artists' | 'albums' | 'playlists' | 'genres';

export interface LyricLine {
  timeSec: number | null;
  text: string;
}

export interface ParsedAudioMetadata {
  title: string;
  lyricsText: string;
  artist: string;
  album: string;
  genre: string;
  year: number | null;
  trackNumber: number | null;
  coverDataUrl: string | null;
  format: string;
}

export interface PersonalizedMix {
  id: string;
  title: string;
  subtitle: string;
  accent: string;
  coverDataUrl: string | null;
  trackIds: string[];
}

export interface ArtistSummary {
  name: string;
  trackCount: number;
  albumCount: number;
  totalListeningMs: number;
  totalDurationSec: number;
  playCount: number;
  coverDataUrl: string | null;
  dominantColor: string;
}

export interface AlbumSummary {
  name: string;
  artist: string;
  year: number | null;
  trackCount: number;
  totalDurationSec: number;
  playCount: number;
  coverDataUrl: string | null;
  dominantColor: string;
}
