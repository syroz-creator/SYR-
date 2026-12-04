import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AudioEngine } from '../audio/AudioEngine';
import type { RepeatMode, Track } from '../types/music';
import { buildShuffledOrder } from '../utils/musicMath';
import { useLibrary } from './LibraryContext';

interface PlayerContextValue {
  currentTrack: Track | null;
  queue: Track[];
  queueIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isFullScreenOpen: boolean;
  isQueueOpen: boolean;
  audioError: string | null;
  playTrack: (track: Track, collection?: Track[]) => Promise<void>;
  playCollection: (collection: Track[], startIndex?: number, forceShuffle?: boolean) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  nextTrack: (fromCrossfade?: boolean) => Promise<void>;
  prevTrack: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  addToQueue: (track: Track) => void;
  playNextInQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearUpcomingQueue: () => void;
  setFullScreenOpen: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  getSpectrumBars: (count?: number) => number[];
  clearAudioError: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    tracks,
    settings,
    getTrackAudioBlob,
    recordPlaybackStart,
    recordListeningTime,
    toggleLikeTrack,
    updateSettings,
  } = useLibrary();

  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [originalQueueIds, setOriginalQueueIds] = useState<string[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isFullScreenOpen, setFullScreenOpen] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const trackMap = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const queue = useMemo(
    () => queueIds.map((id) => trackMap.get(id)).filter((t): t is Track => Boolean(t)),
    [queueIds, trackMap],
  );
  const currentTrack = queueIndex >= 0 && queueIndex < queue.length ? queue[queueIndex] : null;

  // Keep refs for event callbacks inside AudioEngine
  const stateRef = useRef({
    queueIds,
    queueIndex,
    repeatMode,
    currentTrack,
    isPlaying,
  });
  stateRef.current = { queueIds, queueIndex, repeatMode, currentTrack, isPlaying };

  const engineRef = useRef<AudioEngine | null>(null);
  const nextTrackRef = useRef<(fromCrossfade?: boolean) => Promise<void>>(async () => {});
  const prevTrackRef = useRef<() => Promise<void>>(async () => {});

  // Initialize queue with first available track on boot (paused) if empty
  useEffect(() => {
    if (queueIds.length === 0 && tracks.length > 0) {
      const ids = tracks.map((t) => t.id);
      setQueueIds(ids);
      setOriginalQueueIds(ids);
      setQueueIndex(0);
      setDuration(tracks[0].duration);
    }
  }, [tracks, queueIds.length]);

  const startIndexInEngine = useCallback(
    async (targetId: string, useCrossfade = false) => {
      const tr = trackMap.get(targetId);
      if (!tr || !engineRef.current) return;
      setAudioError(null);

      try {
        const blob = await getTrackAudioBlob(tr.audioBlobId);
        if (!blob) {
          setAudioError(`Audio file missing from local storage for "${tr.title}".`);
          return;
        }
        setDuration(tr.duration);
        setCurrentTime(0);
        await engineRef.current.loadAndPlayBlob(blob, useCrossfade);
        void recordPlaybackStart(tr.id);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Playback blocked by browser.';
        setAudioError(message);
      }
    },
    [trackMap, getTrackAudioBlob, recordPlaybackStart],
  );

  const nextTrack = useCallback(
    async (fromCrossfade = false) => {
      const { queueIds: ids, queueIndex: idx, repeatMode: rep } = stateRef.current;
      if (ids.length === 0) return;

      if (rep === 'one' && !fromCrossfade) {
        await startIndexInEngine(ids[idx], false);
        return;
      }

      if (rep === 'one' && fromCrossfade) {
        await startIndexInEngine(ids[idx], true);
        return;
      }

      const nextIdx = idx + 1;
      if (nextIdx < ids.length) {
        setQueueIndex(nextIdx);
        await startIndexInEngine(ids[nextIdx], fromCrossfade);
      } else if (rep === 'all') {
        setQueueIndex(0);
        await startIndexInEngine(ids[0], fromCrossfade);
      } else {
        engineRef.current?.pause();
        setIsPlaying(false);
        setCurrentTime(0);
      }
    },
    [startIndexInEngine],
  );

  const prevTrack = useCallback(async () => {
    const { queueIds: ids, queueIndex: idx } = stateRef.current;
    if (ids.length === 0) return;

    if (currentTime > 3 && engineRef.current) {
      engineRef.current.seek(0);
      setCurrentTime(0);
      return;
    }

    const prevIdx = idx - 1;
    if (prevIdx >= 0) {
      setQueueIndex(prevIdx);
      await startIndexInEngine(ids[prevIdx], false);
    } else if (stateRef.current.repeatMode === 'all') {
      const last = ids.length - 1;
      setQueueIndex(last);
      await startIndexInEngine(ids[last], false);
    } else {
      engineRef.current?.seek(0);
      setCurrentTime(0);
    }
  }, [currentTime, startIndexInEngine]);

  nextTrackRef.current = nextTrack;
  prevTrackRef.current = prevTrack;

  useEffect(() => {
    const engine = new AudioEngine({
      onTimeUpdate: (cur, dur) => {
        setCurrentTime(cur);
        if (dur > 0) setDuration(dur);
      },
      onTrackEnded: () => {
        void nextTrackRef.current(false);
      },
      onCrossfadeTrigger: () => {
        void nextTrackRef.current(true);
      },
      onPlayStateChange: (playing) => {
        setIsPlaying(playing);
      },
      onError: (msg) => {
        setAudioError(msg);
        setIsPlaying(false);
      },
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Sync settings to AudioEngine
  useEffect(() => {
    if (!engineRef.current) return;
    engineRef.current.setVolume(settings.volume, isMuted);
    engineRef.current.setCrossfadeSeconds(settings.crossfadeSeconds);
    engineRef.current.setEqualizerBands(settings.eqBands);
  }, [settings.volume, settings.crossfadeSeconds, settings.eqBands, isMuted]);

  // Listening time accumulator while playing
  useEffect(() => {
    if (!isPlaying || !currentTrack) return;
    const interval = window.setInterval(() => {
      void recordListeningTime(currentTrack.id, 5000);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [isPlaying, currentTrack, recordListeningTime]);

  // Media Session API (hardware media keys & OS lock screen metadata)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !currentTrack) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album,
        artwork: currentTrack.coverDataUrl
          ? [{ src: currentTrack.coverDataUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => void togglePlayPause());
      navigator.mediaSession.setActionHandler('pause', () => void togglePlayPause());
      navigator.mediaSession.setActionHandler('nexttrack', () => void nextTrackRef.current(false));
      navigator.mediaSession.setActionHandler('previoustrack', () => void prevTrackRef.current());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          engineRef.current?.seek(details.seekTime);
          setCurrentTime(details.seekTime);
        }
      });
    } catch {
      // ignore if unsupported
    }
  });

  const playTrack = useCallback(
    async (track: Track, collection?: Track[]) => {
      const sourceList = collection && collection.length > 0 ? collection : tracks;
      const baseIds = sourceList.some((t) => t.id === track.id)
        ? sourceList.map((t) => t.id)
        : [track.id, ...sourceList.map((t) => t.id)];

      setOriginalQueueIds(baseIds);
      const effectiveIds = shuffle ? buildShuffledOrder(baseIds, track.id) : baseIds;
      setQueueIds(effectiveIds);
      const nextIdx = Math.max(0, effectiveIds.indexOf(track.id));
      setQueueIndex(nextIdx);
      await startIndexInEngine(track.id, false);
    },
    [tracks, shuffle, startIndexInEngine],
  );

  const playCollection = useCallback(
    async (collection: Track[], startIndex = 0, forceShuffle?: boolean) => {
      if (collection.length === 0) return;
      const baseIds = collection.map((t) => t.id);
      setOriginalQueueIds(baseIds);

      const useShuffle = typeof forceShuffle === 'boolean' ? forceShuffle : shuffle;
      if (typeof forceShuffle === 'boolean') setShuffle(forceShuffle);

      if (useShuffle) {
        const anchor = baseIds[Math.max(0, Math.min(startIndex, baseIds.length - 1))];
        const shuffled = buildShuffledOrder(baseIds, anchor);
        setQueueIds(shuffled);
        setQueueIndex(0);
        await startIndexInEngine(shuffled[0], false);
      } else {
        const idx = Math.max(0, Math.min(startIndex, baseIds.length - 1));
        setQueueIds(baseIds);
        setQueueIndex(idx);
        await startIndexInEngine(baseIds[idx], false);
      }
    },
    [shuffle, startIndexInEngine],
  );

  const togglePlayPause = useCallback(async () => {
    if (!currentTrack) {
      if (tracks.length > 0) await playTrack(tracks[0], tracks);
      return;
    }

    if (isPlaying) {
      engineRef.current?.pause();
      setIsPlaying(false);
    } else {
      // If active deck has no src yet (first load from boot), load blob
      if (currentTime === 0 && engineRef.current) {
        const blob = await getTrackAudioBlob(currentTrack.audioBlobId);
        if (blob) {
          await engineRef.current.loadAndPlayBlob(blob, false);
          void recordPlaybackStart(currentTrack.id);
          return;
        }
      }
      await engineRef.current?.play();
      setIsPlaying(true);
    }
  }, [currentTrack, tracks, isPlaying, currentTime, getTrackAudioBlob, playTrack, recordPlaybackStart]);

  const seek = useCallback((seconds: number) => {
    engineRef.current?.seek(seconds);
    setCurrentTime(seconds);
  }, []);

  const setVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1, vol));
      if (clamped > 0 && isMuted) setIsMuted(false);
      void updateSettings({ volume: clamped });
    },
    [isMuted, updateSettings],
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => {
      const next = !prev;
      const curId = stateRef.current.queueIds[stateRef.current.queueIndex];
      if (next) {
        const shuffled = buildShuffledOrder(originalQueueIds, curId);
        setQueueIds(shuffled);
        setQueueIndex(curId ? Math.max(0, shuffled.indexOf(curId)) : 0);
      } else {
        setQueueIds(originalQueueIds);
        setQueueIndex(curId ? Math.max(0, originalQueueIds.indexOf(curId)) : 0);
      }
      return next;
    });
  }, [originalQueueIds]);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const addToQueue = useCallback((track: Track) => {
    setQueueIds((prev) => [...prev, track.id]);
    setOriginalQueueIds((prev) => [...prev, track.id]);
  }, []);

  const playNextInQueue = useCallback((track: Track) => {
    setQueueIds((prev) => {
      const next = [...prev];
      const insertAt = Math.max(0, stateRef.current.queueIndex + 1);
      next.splice(insertAt, 0, track.id);
      return next;
    });
  }, []);

  const removeFromQueue = useCallback((index: number) => {
    if (index === stateRef.current.queueIndex) return;
    setQueueIds((prev) => prev.filter((_, idx) => idx !== index));
    if (index < stateRef.current.queueIndex) {
      setQueueIndex((idx) => Math.max(0, idx - 1));
    }
  }, []);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    setQueueIds((prev) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const clearUpcomingQueue = useCallback(() => {
    const curId = stateRef.current.queueIds[stateRef.current.queueIndex];
    if (!curId) return;
    setQueueIds([curId]);
    setQueueIndex(0);
  }, []);

  // Global keyboard shortcuts (Space, Left/Right seek, N/P next/prev, M mute, S shuffle, R repeat, L like, F fullscreen)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlayPause();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        seek(Math.min(duration, currentTime + 5));
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        seek(Math.max(0, currentTime - 5));
      } else if (e.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (e.key.toLowerCase() === 's') {
        toggleShuffle();
      } else if (e.key.toLowerCase() === 'r') {
        cycleRepeatMode();
      } else if (e.key.toLowerCase() === 'n') {
        void nextTrack(false);
      } else if (e.key.toLowerCase() === 'p') {
        void prevTrack();
      } else if (e.key.toLowerCase() === 'l' && currentTrack) {
        void toggleLikeTrack(currentTrack.id);
      } else if (e.key.toLowerCase() === 'f') {
        setFullScreenOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setFullScreenOpen(false);
        setIsQueueOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    togglePlayPause,
    seek,
    duration,
    currentTime,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    nextTrack,
    prevTrack,
    currentTrack,
    toggleLikeTrack,
  ]);

  const getSpectrumBars = useCallback((count = 24) => {
    return engineRef.current?.getSpectrumBars(count) ?? new Array(count).fill(0);
  }, []);

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        queue,
        queueIndex,
        isPlaying,
        currentTime,
        duration,
        volume: settings.volume,
        isMuted,
        shuffle,
        repeatMode,
        isFullScreenOpen,
        isQueueOpen,
        audioError,
        playTrack,
        playCollection,
        togglePlayPause,
        nextTrack,
        prevTrack,
        seek,
        setVolume,
        toggleMute,
        toggleShuffle,
        cycleRepeatMode,
        addToQueue,
        playNextInQueue,
        removeFromQueue,
        reorderQueue,
        clearUpcomingQueue,
        setFullScreenOpen,
        setQueueOpen: setIsQueueOpen,
        getSpectrumBars,
        clearAudioError: () => setAudioError(null),
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}
