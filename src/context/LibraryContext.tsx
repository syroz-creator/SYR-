import * as cloud from '../cloud';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
  loadVideoThumbnails,
  removeStarterLibrary,
  saveArtistPortraits,
  saveImportedTrack,
  savePlaylist,
  saveRecentSearches,
  saveSettings,
  saveTrack,
  saveVideoThumbnail,
  type LibraryBackupPayload,
  type VideoThumbnail,
} from '../utils/db';
import {
  cleanTrackTitle,
  computeTrackFingerprint,
  isMusicVideoFile,
  isSupportedAudioFile,
  readAudioMetadata,
} from '../utils/audioTags';
import { hasVisibleArtwork, probeMedia } from '../utils/mediaArtwork';
import { EQ_PRESETS } from '../utils/musicMath';
import { extractDominantColor, getContrastTextForHex, hexToRgbString } from '../utils/synthAudio';

export interface ImportSummary {
  imported: Track[];
  skippedDuplicates: string[];
  failedFiles: File[];
  unsupportedCount: number;
}

interface LibraryContextValue {
  isLoading: boolean;
  tracks: Track[];
  playlists: Playlist[];
  playlistCovers: ReadonlyMap<string, string | string[]>;
  history: ListeningEvent[];
  settings: UserSettings;
  recentSearches: string[];
  artistPortraits: Record<string, string>;
  refreshLibrary: (options?: { showLoading?: boolean }) => Promise<void>;
  importAudioFiles: (files: File[], allowDuplicates?: boolean, onProgress?: (processed: number) => void) => Promise<ImportSummary>;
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

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [videoThumbnails, setVideoThumbnails] = useState<Record<string, VideoThumbnail>>({});
  const [legacyVideos, setLegacyVideos] = useState<Track[]>([]);
  const artworkTracks = useMemo(() => tracks.map((track) => {
    const cached = videoThumbnails[track.audioBlobId];
    if (!cached) return track;
    return {
      ...track,
      videoThumbnail: cached.url,
      dominantColor: !track.customArtwork && cached.useAsCover ? cached.dominantColor ?? track.dominantColor : track.dominantColor,
      coverDataUrl: !track.customArtwork && cached.useAsCover ? cached.url : track.coverDataUrl,
    };
  }), [tracks, videoThumbnails]);

  const tracksWithArtwork = useMemo(() => {
    const albumKey = (track: Track) => JSON.stringify([track.artist.toLowerCase(), track.album.toLowerCase()]);
    const covers = new Map<string, Track>();
    for (const track of artworkTracks) {
      if (track.coverDataUrl && track.album && !['unknown album', 'imported singles'].includes(track.album.toLowerCase())) covers.set(albumKey(track), track);
    }
    return artworkTracks.map((track) => {
      if (track.coverDataUrl) return track;
      const albumTrack = covers.get(albumKey(track));
      return albumTrack
        ? { ...track, coverDataUrl: albumTrack.coverDataUrl, dominantColor: albumTrack.dominantColor }
        : track;
    });
  }, [artworkTracks]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const playlistCovers = useMemo(() => {
    const covers = new Map(tracksWithArtwork.map((track) => [track.id, track.coverDataUrl]));
    return new Map(playlists.map((playlist) => {
      const artwork = new Set<string>();
      for (const id of playlist.trackIds) {
        const cover = covers.get(id);
        if (cover) artwork.add(cover);
        if (artwork.size === 4) break;
      }
      return [playlist.id, playlist.coverDataUrl ?? [...artwork]];
    }));
  }, [playlists, tracksWithArtwork]);
  const [history, setHistory] = useState<ListeningEvent[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [artistPortraits, setArtistPortraits] = useState<Record<string, string>>({});

  const applyThemeAndAccent = useCallback((nextSettings: UserSettings) => {
    const root = document.documentElement;
    root.classList.toggle('syro-reduced-motion', nextSettings.reduceMotion);
    if (nextSettings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.setProperty('--accent', nextSettings.accentColor);
    root.style.setProperty('--accent-hover', nextSettings.accentColor.toLowerCase() === '#1ed760'
      ? '#3BE477' : 'color-mix(in srgb, var(--accent) 84%, white)');
    root.style.setProperty('--accent-rgb', hexToRgbString(nextSettings.accentColor));
    root.style.setProperty('--accent-contrast', getContrastTextForHex(nextSettings.accentColor));
  }, []);

  const refreshLibrary = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) setIsLoading(true);
    try {
      await removeStarterLibrary();
      const [loadedTracks, loadedPlaylists, loadedHistory, loadedSettings, loadedSearches, loadedPortraits, cachedThumbnails] =
        await Promise.all([
          getAllTracks(),
          getAllPlaylists(),
          getAllHistory(),
          loadSettings(),
          loadRecentSearches(),
          loadArtistPortraits(),
          loadVideoThumbnails(),
        ]);

      setTracks(loadedTracks.sort((a, b) => b.addedAt - a.addedAt));
      setVideoThumbnails(cachedThumbnails);
      setLegacyVideos(cloud.account?[]:loadedTracks.filter((track) => track.format === 'MP4'
        && track.videoThumbnail === undefined && !cachedThumbnails[track.audioBlobId]));
      setPlaylists(loadedPlaylists.sort((a, b) => b.updatedAt - a.updatedAt));
      setHistory(loadedHistory.sort((a, b) => b.playedAt - a.playedAt));
      setSettings(loadedSettings);
      setRecentSearches(loadedSearches);
      setArtistPortraits(loadedPortraits);
      applyThemeAndAccent(loadedSettings);
    } finally {
      if (showLoading) setIsLoading(false);
    }
  }, [applyThemeAndAccent]);

  useEffect(() => {
    void refreshLibrary().catch(cloud.report);
    if(cloud.account){const reload=()=>void refreshLibrary({showLoading:false}).catch(cloud.report);window.addEventListener("focus",reload);return ()=>window.removeEventListener("focus",reload)}
  }, [refreshLibrary]);

  useEffect(() => {
    let active = true;
    async function backfillVideoThumbnails() {
      for (const track of legacyVideos) {
        if (!active) break;
        try {
          const blob = await getAudioBlob(track.audioBlobId);
          if (!active || !blob) continue;
          const { duration, coverDataUrl } = await probeMedia(blob, true, true);
          if (!active || duration <= 0) continue;
          const useAsCover = !track.coverDataUrl || !(await hasVisibleArtwork(track.coverDataUrl));
          if (!active) continue;
          const dominantColor = useAsCover && coverDataUrl
            ? await extractDominantColor(coverDataUrl, track.dominantColor) : undefined;
          if (!active) continue;
          const thumbnail = { url: coverDataUrl, useAsCover, dominantColor };
          await saveVideoThumbnail(track.audioBlobId, thumbnail);
          if (active) setVideoThumbnails((previous) => ({ ...previous, [track.audioBlobId]: thumbnail }));
        } catch {
          // A failed thumbnail leaves the track playable with fallback art.
        }
      }
    }
    void backfillVideoThumbnails();
    return () => { active = false; };
  }, [legacyVideos]);

  const importAudioFiles = useCallback(
    async (files: File[], allowDuplicates = false, onProgress?: (processed: number) => void): Promise<ImportSummary> => {
      const imported: Track[] = [];
      const skippedDuplicates: string[] = [];
      const failedFiles: File[] = [];
      let unsupportedCount = 0;
      let processed = 0;

      const existingFingerprints = new Set(tracks.flatMap((track) => [track.fingerprint, computeTrackFingerprint(track)]));

      for (const file of files) {
        try {
          if (!isSupportedAudioFile(file.name, file.type)) {
            unsupportedCount++;
            continue;
          }
          const meta = await readAudioMetadata(file);
          const title = cleanTrackTitle(meta.title);
          const isVideo = isMusicVideoFile(file.name, file.type);
          const media = await probeMedia(file, isVideo, isVideo);
          const { duration } = media;
          if (duration <= 0) {
            failedFiles.push(file);
            continue;
          }

          const fingerprint = computeTrackFingerprint({
            title,
            artist: meta.artist,
            album: meta.album,
            duration,
            fileSize: file.size,
          });

          if (!allowDuplicates && existingFingerprints.has(fingerprint)) {
            skippedDuplicates.push(`${title} — ${meta.artist}`);
            continue;
          }

          const id = `trk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const audioBlobId = `aud-${id}`;

          const embeddedCover = meta.coverDataUrl && await hasVisibleArtwork(meta.coverDataUrl)
            ? meta.coverDataUrl : null;
          const coverDataUrl = embeddedCover ?? media.coverDataUrl;
          const dominantColor = await extractDominantColor(coverDataUrl, settings.accentColor);

          const newTrack: Track = {
            id,
            title,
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
            coverDataUrl,
            videoThumbnail: isVideo ? media.coverDataUrl : undefined,
            dominantColor,
            lyricsText: meta.lyricsText,
            liked: false,
            playCount: 0,
            totalListeningMs: 0,
            addedAt: Date.now(),
            lastPlayedAt: null,
          };

          await saveImportedTrack(newTrack, file);
          existingFingerprints.add(fingerprint);
          imported.push(newTrack);
        } catch (error) {
          if(cloud.account)cloud.report(error);
          failedFiles.push(file);
        } finally {
          onProgress?.(++processed);
        }
      }

      if (imported.length > 0) {
        setTracks((prev) => [...imported, ...prev]);
      }

      return { imported, skippedDuplicates, failedFiles, unsupportedCount };
    },
    [tracks, settings.accentColor],
  );

  const updateTrackMetadata = useCallback(async (trackId: string, patch: Partial<Track>) => {
    if(cloud.account){if(!cloud.owner)throw Error("Forbidden");const track=tracks.find(t=>t.id===trackId)??(await cloud.media("list")).find((e:{id:string})=>e.id===trackId)?.metadata;if(!track)throw Error("Missing track");await cloud.media("edit",{id:trackId,tags:await cloud.tags({...track,...patch})})}
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, ...patch };
        void saveTrack(updated);
        return updated;
      }),
    );
  }, [tracks]);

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
      const newPlaylist: Playlist = {
        id: `pl-${now}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim() || 'Untitled Playlist',
        description: description.trim(),
        coverDataUrl: null,
        trackIds: [...initialTrackIds],
        createdAt: now,
        updatedAt: now,
      };
      await savePlaylist(newPlaylist);
      setPlaylists((prev) => [newPlaylist, ...prev]);
      return newPlaylist;
    },
    [],
  );

  const updatePlaylist = useCallback(async (playlistId: string, patch: Partial<Playlist>) => {
    const playlist = playlists.find((item) => item.id === playlistId);
    if (!playlist) throw new Error('Playlist was removed.');
    const updated = { ...playlist, ...patch, updatedAt: Date.now() };
    await savePlaylist(updated);
    setPlaylists((previous) => previous.map((item) => item.id === playlistId ? updated : item));
  }, [playlists]);

  const deletePlaylist = useCallback(async (playlistId: string) => {
    await deletePlaylistRecord(playlistId);
    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
  }, []);

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const updated: Playlist = {
            ...pl,
            trackIds: [...pl.trackIds, trackId],
            updatedAt: Date.now(),
          };
          void savePlaylist(updated);
          return updated;
        }),
      );
    },
    [],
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
        const next = { ...prev, ...patch, accentCustomized: patch.accentColor !== undefined || prev.accentCustomized };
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
        tracks: tracksWithArtwork,
        playlists,
        playlistCovers,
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
