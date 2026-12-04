import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  EQPresetId,
  EqualizerBands,
  ListeningEvent,
  Playlist,
  Track,
  UserSettings,
} from '../types/music';
import {
  DEFAULT_SETTINGS,
  appendHistoryEvent,
  clearAllHistory,
  deletePlaylistRecord,
  deleteTrackRecord,
  exportLibraryBackup,
  getAllHistory,
  getAllPlaylists,
  getAllTracks,
  getAudioBlob,
  getStorageStats,
  importLibraryBackup,
  loadArtistPortraits,
  loadRecentSearches,
  loadSettings,
  saveArtistPortraits,
  saveAudioBlob,
  savePlaylist,
  saveRecentSearches,
  saveSettings,
  saveTrack,
  seedInitialLibraryIfNeeded,
  type LibraryBackupPayload,
} from '../utils/db';
import {
  computeTrackFingerprint,
  isSupportedAudioFile,
  parseAudioMetadataFromBytes,
} from '../utils/audioTags';
import { EQ_PRESETS } from '../utils/musicMath';
import { extractDominantColor, getContrastTextForHex, hexToRgbString } from '../utils/synthAudio';

export interface ImportSummary {
  imported: Track[];
  skippedDuplicates: string[];
  failedFiles: string[];
}

interface LibraryContextValue {
  isLoading: boolean;
  tracks: Track[];
  playlists: Playlist[];
  history: ListeningEvent[];
  settings: UserSettings;
  recentSearches: string[];
  artistPortraits: Record<string, string>;
  refreshLibrary: () => Promise<void>;
  importAudioFiles: (files: File[], allowDuplicates?: boolean) => Promise<ImportSummary>;
  updateTrackMetadata: (trackId: string, patch: Partial<Track>) => Promise<void>;
  toggleLikeTrack: (trackId: string) => Promise<void>;
  deleteTrack: (trackId: string) => Promise<void>;
  recordPlaybackStart: (trackId: string) => Promise<void>;
  recordListeningTime: (trackId: string, deltaMs: number) => Promise<void>;
  createPlaylist: (name: string, description?: string, initialTrackIds?: string[]) => Promise<Playlist>;
  updatePlaylist: (playlistId: string, patch: Partial<Playlist>) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackIndex: number) => Promise<void>;
  reorderPlaylistTracks: (playlistId: string, fromIndex: number, toIndex: number) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  setEqPreset: (preset: EQPresetId) => Promise<void>;
  setEqBand: (bandIndex: number, gainDb: number) => Promise<void>;
  addRecentSearch: (query: string) => Promise<void>;
  clearRecentSearches: () => Promise<void>;
  clearListeningHistory: () => Promise<void>;
  setArtistPortrait: (artistName: string, dataUrl: string) => Promise<void>;
  getTrackAudioBlob: (audioBlobId: string) => Promise<Blob | null>;
  exportBackup: () => Promise<LibraryBackupPayload>;
  restoreBackup: (payload: LibraryBackupPayload) => Promise<{ tracksRestored: number; playlistsRestored: number }>;
  fetchStorageStats: typeof getStorageStats;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

async function probeAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    const cleanup = () => URL.revokeObjectURL(url);
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(0);
    };
    audio.src = url;
  });
}

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [history, setHistory] = useState<ListeningEvent[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [artistPortraits, setArtistPortraits] = useState<Record<string, string>>({});

  const applyThemeAndAccent = useCallback((nextSettings: UserSettings) => {
    const root = document.documentElement;
    if (nextSettings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.setProperty('--accent', nextSettings.accentColor);
    root.style.setProperty('--accent-rgb', hexToRgbString(nextSettings.accentColor));
    root.style.setProperty('--accent-contrast', getContrastTextForHex(nextSettings.accentColor));
  }, []);

  const refreshLibrary = useCallback(async () => {
    setIsLoading(true);
    try {
      await seedInitialLibraryIfNeeded();
      const [loadedTracks, loadedPlaylists, loadedHistory, loadedSettings, loadedSearches, loadedPortraits] =
        await Promise.all([
          getAllTracks(),
          getAllPlaylists(),
          getAllHistory(),
          loadSettings(),
          loadRecentSearches(),
          loadArtistPortraits(),
        ]);

      setTracks(loadedTracks.sort((a, b) => b.addedAt - a.addedAt));
      setPlaylists(loadedPlaylists.sort((a, b) => b.updatedAt - a.updatedAt));
      setHistory(loadedHistory.sort((a, b) => b.playedAt - a.playedAt));
      setSettings(loadedSettings);
      setRecentSearches(loadedSearches);
      setArtistPortraits(loadedPortraits);
      applyThemeAndAccent(loadedSettings);
    } finally {
      setIsLoading(false);
    }
  }, [applyThemeAndAccent]);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  const importAudioFiles = useCallback(
    async (files: File[], allowDuplicates = false): Promise<ImportSummary> => {
      const imported: Track[] = [];
      const skippedDuplicates: string[] = [];
      const failedFiles: string[] = [];

      const existingFingerprints = new Set(tracks.map((t) => t.fingerprint));

      for (const file of files) {
        if (!isSupportedAudioFile(file.name, file.type)) {
          failedFiles.push(file.name);
          continue;
        }

        try {
          // Read header up to 2MB for metadata + embedded album cover
          const sliceSize = Math.min(file.size, 2 * 1024 * 1024);
          const buffer = await file.slice(0, sliceSize).arrayBuffer();
          const meta = parseAudioMetadataFromBytes(new Uint8Array(buffer), file.name, file.type);
          const duration = await probeAudioDuration(file);

          const fingerprint = computeTrackFingerprint({
            title: meta.title,
            artist: meta.artist,
            album: meta.album,
            duration,
            fileSize: file.size,
          });

          if (!allowDuplicates && existingFingerprints.has(fingerprint)) {
            skippedDuplicates.push(`${meta.title} — ${meta.artist}`);
            continue;
          }

          const id = `trk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const audioBlobId = `aud-${id}`;
          await saveAudioBlob(audioBlobId, file);

          const dominantColor = await extractDominantColor(meta.coverDataUrl, settings.accentColor);

          const newTrack: Track = {
            id,
            title: meta.title,
            artist: meta.artist,
            album: meta.album,
            genre: meta.genre,
            year: meta.year,
            trackNumber: meta.trackNumber,
            duration,
            format: meta.format,
            fileSize: file.size,
            fileName: file.name,
            fingerprint,
            audioBlobId,
            coverDataUrl: meta.coverDataUrl,
            dominantColor,
            lyricsText: '',
            liked: false,
            playCount: 0,
            totalListeningMs: 0,
            addedAt: Date.now(),
            lastPlayedAt: null,
          };

          await saveTrack(newTrack);
          existingFingerprints.add(fingerprint);
          imported.push(newTrack);
        } catch {
          failedFiles.push(file.name);
        }
      }

      if (imported.length > 0) {
        setTracks((prev) => [...imported, ...prev]);
      }

      return { imported, skippedDuplicates, failedFiles };
    },
    [tracks, settings.accentColor],
  );

  const updateTrackMetadata = useCallback(async (trackId: string, patch: Partial<Track>) => {
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, ...patch };
        void saveTrack(updated);
        return updated;
      }),
    );
  }, []);

  const toggleLikeTrack = useCallback(async (trackId: string) => {
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, liked: !t.liked };
        void saveTrack(updated);
        return updated;
      }),
    );
  }, []);

  const deleteTrack = useCallback(async (trackId: string) => {
    const target = tracks.find((t) => t.id === trackId);
    if (!target) return;
    await deleteTrackRecord(trackId, target.audioBlobId);
    setTracks((prev) => prev.filter((t) => t.id !== trackId));
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (!pl.trackIds.includes(trackId)) return pl;
        const updated = {
          ...pl,
          trackIds: pl.trackIds.filter((id) => id !== trackId),
          updatedAt: Date.now(),
        };
        void savePlaylist(updated);
        return updated;
      }),
    );
  }, [tracks]);

  const recordPlaybackStart = useCallback(
    async (trackId: string) => {
      const now = Date.now();
      let matchedTrack: Track | undefined;
      setTracks((prev) =>
        prev.map((t) => {
          if (t.id !== trackId) return t;
          const updated: Track = {
            ...t,
            playCount: t.playCount + 1,
            lastPlayedAt: now,
          };
          matchedTrack = updated;
          void saveTrack(updated);
          return updated;
        }),
      );

      const target = matchedTrack ?? tracks.find((t) => t.id === trackId);
      if (target) {
        const event: ListeningEvent = {
          id: `ev-${now}-${Math.random().toString(36).slice(2, 7)}`,
          trackId: target.id,
          artist: target.artist,
          album: target.album,
          genre: target.genre,
          playedAt: now,
          durationListenedMs: 5000,
        };
        await appendHistoryEvent(event);
        setHistory((prev) => [event, ...prev]);
      }
    },
    [tracks],
  );

  const recordListeningTime = useCallback(async (trackId: string, deltaMs: number) => {
    if (deltaMs <= 0) return;
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, totalListeningMs: t.totalListeningMs + deltaMs };
        void saveTrack(updated);
        return updated;
      }),
    );
    setHistory((prev) => {
      const idx = prev.findIndex((ev) => ev.trackId === trackId);
      if (idx === -1) return prev;
      const updatedEv = {
        ...prev[idx],
        durationListenedMs: prev[idx].durationListenedMs + deltaMs,
      };
      void appendHistoryEvent(updatedEv);
      const copy = [...prev];
      copy[idx] = updatedEv;
      return copy;
    });
  }, []);

  const createPlaylist = useCallback(
    async (name: string, description = '', initialTrackIds: string[] = []): Promise<Playlist> => {
      const now = Date.now();
      const firstTrack = tracks.find((t) => initialTrackIds.includes(t.id));
      const newPlaylist: Playlist = {
        id: `pl-${now}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim() || 'Untitled Playlist',
        description: description.trim(),
        coverDataUrl: firstTrack?.coverDataUrl ?? null,
        trackIds: [...initialTrackIds],
        createdAt: now,
        updatedAt: now,
      };
      await savePlaylist(newPlaylist);
      setPlaylists((prev) => [newPlaylist, ...prev]);
      return newPlaylist;
    },
    [tracks],
  );

  const updatePlaylist = useCallback(async (playlistId: string, patch: Partial<Playlist>) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const updated = { ...pl, ...patch, updatedAt: Date.now() };
        void savePlaylist(updated);
        return updated;
      }),
    );
  }, []);

  const deletePlaylist = useCallback(async (playlistId: string) => {
    await deletePlaylistRecord(playlistId);
    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
  }, []);

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const track = tracks.find((t) => t.id === trackId);
          const updated: Playlist = {
            ...pl,
            trackIds: [...pl.trackIds, trackId],
            coverDataUrl: pl.coverDataUrl ?? track?.coverDataUrl ?? null,
            updatedAt: Date.now(),
          };
          void savePlaylist(updated);
          return updated;
        }),
      );
    },
    [tracks],
  );

  const removeTrackFromPlaylist = useCallback(async (playlistId: string, trackIndex: number) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const nextIds = [...pl.trackIds];
        nextIds.splice(trackIndex, 1);
        const updated = { ...pl, trackIds: nextIds, updatedAt: Date.now() };
        void savePlaylist(updated);
        return updated;
      }),
    );
  }, []);

  const reorderPlaylistTracks = useCallback(
    async (playlistId: string, fromIndex: number, toIndex: number) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= pl.trackIds.length ||
            toIndex >= pl.trackIds.length
          ) {
            return pl;
          }
          const nextIds = [...pl.trackIds];
          const [moved] = nextIds.splice(fromIndex, 1);
          nextIds.splice(toIndex, 0, moved);
          const updated = { ...pl, trackIds: nextIds, updatedAt: Date.now() };
          void savePlaylist(updated);
          return updated;
        }),
      );
    },
    [],
  );

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        applyThemeAndAccent(next);
        void saveSettings(next);
        return next;
      });
    },
    [applyThemeAndAccent],
  );

  const setEqPreset = useCallback(
    async (preset: EQPresetId) => {
      const bands: EqualizerBands =
        preset === 'custom' ? settings.eqBands : [...EQ_PRESETS[preset].bands];
      await updateSettings({ eqPreset: preset, eqBands: bands });
    },
    [settings.eqBands, updateSettings],
  );

  const setEqBand = useCallback(
    async (bandIndex: number, gainDb: number) => {
      const nextBands = [...settings.eqBands] as EqualizerBands;
      nextBands[bandIndex] = Math.max(-12, Math.min(12, gainDb));
      await updateSettings({ eqPreset: 'custom', eqBands: nextBands });
    },
    [settings.eqBands, updateSettings],
  );

  const addRecentSearch = useCallback(async (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((q) => q.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        8,
      );
      void saveRecentSearches(next);
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(async () => {
    setRecentSearches([]);
    await saveRecentSearches([]);
  }, []);

  const clearListeningHistory = useCallback(async () => {
    await clearAllHistory();
    setHistory([]);
    setTracks((prev) =>
      prev.map((t) => {
        const updated = { ...t, lastPlayedAt: null };
        void saveTrack(updated);
        return updated;
      }),
    );
  }, []);

  const setArtistPortrait = useCallback(async (artistName: string, dataUrl: string) => {
    setArtistPortraits((prev) => {
      const next = { ...prev, [artistName]: dataUrl };
      void saveArtistPortraits(next);
      return next;
    });
  }, []);

  const restoreBackup = useCallback(
    async (payload: LibraryBackupPayload) => {
      const result = await importLibraryBackup(payload);
      await refreshLibrary();
      return result;
    },
    [refreshLibrary],
  );

  return (
    <LibraryContext.Provider
      value={{
        isLoading,
        tracks,
        playlists,
        history,
        settings,
        recentSearches,
        artistPortraits,
        refreshLibrary,
        importAudioFiles,
        updateTrackMetadata,
        toggleLikeTrack,
        deleteTrack,
        recordPlaybackStart,
        recordListeningTime,
        createPlaylist,
        updatePlaylist,
        deletePlaylist,
        addTrackToPlaylist,
        removeTrackFromPlaylist,
        reorderPlaylistTracks,
        updateSettings,
        setEqPreset,
        setEqBand,
        addRecentSearch,
        clearRecentSearches,
        clearListeningHistory,
        setArtistPortrait,
        getTrackAudioBlob: getAudioBlob,
        exportBackup: exportLibraryBackup,
        restoreBackup,
        fetchStorageStats: getStorageStats,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
};

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}
