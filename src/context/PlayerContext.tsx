import * as cloud from '../cloud';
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

type PlaybackSource = { id: string; label: string };

interface PlayerContextValue {
  currentTrack: Track | null;
  hasPlaybackSession: boolean;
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
  playbackSource: PlaybackSource | null;
  playTrack: (track: Track, collection?: Track[], source?: PlaybackSource) => Promise<void>;
  playCollection: (collection: Track[], startIndex?: number, forceShuffle?: boolean, source?: PlaybackSource) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  nextTrack: (fromCrossfade?: boolean) => Promise<void>;
  prevTrack: () => Promise<void>;
  seek: (seconds: number) => void;
  outputDevice: string;
  setOutputDevice: (deviceId: string) => Promise<void>;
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

const PLAYBACK_SESSION_KEY = 'syro.playbackSession';

interface PlaybackSession {
  queueIds: string[];
  queueIndex: number;
  position: number;
  originalQueueIds?: string[];
  shuffle?: boolean;
  repeatMode?: RepeatMode;
}

function readPlaybackSession(): PlaybackSession | null {
  try {
    const session = JSON.parse(localStorage.getItem(PLAYBACK_SESSION_KEY+cloud.account) ?? 'null');
    if (
      session &&
      Array.isArray(session.queueIds) &&
      session.queueIds.every((id: unknown) => typeof id === 'string') &&
      Number.isInteger(session.queueIndex) &&
      session.queueIndex >= 0 &&
      session.queueIndex < session.queueIds.length &&
      Number.isFinite(session.position) &&
      session.position >= 0
    ) return session;
  } catch {
    // Playback works when local storage is unavailable.
  }
  return null;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    tracks,
    isLoading,
    settings,
    getTrackAudioBlob,
    recordPlaybackStart,
    recordListeningTime,
    toggleLikeTrack,
    updateSettings,
  } = useLibrary();

  const [hasPlaybackSession, setHasPlaybackSession] = useState(false);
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
  const loadedTrackId = useRef<string | null>(null);
  const loadRequest = useRef(0);
  const initialized = useRef(false);
  const nextTrackRef = useRef<(fromCrossfade?: boolean) => Promise<void>>(async () => {});
  const prevTrackRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (initialized.current || isLoading || tracks.length === 0) return;
    initialized.current = true;

    const saved = readPlaybackSession();
    if (saved) {
      const selectedId = saved.queueIds[saved.queueIndex];
      const selectedTrack = trackMap.get(selectedId);
      if (selectedTrack) {
        const ids = saved.queueIds.filter((id) => trackMap.has(id));
        const index = saved.queueIds.slice(0, saved.queueIndex).filter((id) => trackMap.has(id)).length;
        setQueueIds(ids);
        const originalIds = Array.isArray(saved.originalQueueIds)
          ? saved.originalQueueIds.filter((id) => trackMap.has(id))
          : ids;
        setOriginalQueueIds(originalIds.length ? originalIds : ids);
        setShuffle(saved.shuffle === true);
        if (saved.repeatMode === 'one' || saved.repeatMode === 'all') setRepeatMode(saved.repeatMode);
        setQueueIndex(index);
        setDuration(selectedTrack.duration);
        setCurrentTime(selectedTrack.duration > 0 ? Math.min(saved.position, selectedTrack.duration) : saved.position);
        setHasPlaybackSession(true);
        return;
      }
    }

    const ids = tracks.map((track) => track.id);
    setQueueIds(ids);
    setOriginalQueueIds(ids);
    setQueueIndex(0);
    setDuration(tracks[0].duration);
  }, [isLoading, tracks, trackMap]);

  const playbackSession = useRef<PlaybackSession | null>(null);
  playbackSession.current = hasPlaybackSession && currentTrack
    ? { queueIds, queueIndex, position: currentTime, originalQueueIds, shuffle, repeatMode }
    : null;

  const savePlaybackSession = useCallback(() => {
    if (!playbackSession.current) return;
    try {
      if(cloud.account) void cloud.save("preferences","queue",playbackSession.current).catch(cloud.report);
      localStorage.setItem(PLAYBACK_SESSION_KEY+cloud.account, JSON.stringify(playbackSession.current));
    } catch {
      // Keep the current session usable if storage is full or unavailable.
    }
  }, []);

  const positionInterval = Math.floor(currentTime / 5);
  useEffect(() => {
    savePlaybackSession();
  }, [hasPlaybackSession, queueIds, queueIndex, positionInterval, isPlaying, originalQueueIds, shuffle, repeatMode, savePlaybackSession]);

  useEffect(() => {
    window.addEventListener('pagehide', savePlaybackSession);
    return () => window.removeEventListener('pagehide', savePlaybackSession);
  }, [savePlaybackSession]);

  const startIndexInEngine = useCallback(
    async (targetId: string, useCrossfade = false, position = 0) => {
      const tr = trackMap.get(targetId);
      const engine = engineRef.current;
      if (!tr || !engine) return;
      const request = ++loadRequest.current;
      loadedTrackId.current = null;
      setAudioError(null);
      setDuration(tr.duration);
      setCurrentTime(position);
      engine.preparePlayback();

      try {
        const blob = cloud.account ? await cloud.stream(tr.id) : await getTrackAudioBlob(tr.audioBlobId);
        if (request !== loadRequest.current || engineRef.current !== engine) return;
        if (!blob) {
          setAudioError(`Audio file missing from local storage for "${tr.title}".`);
          return;
        }
        await engine.loadAndPlayBlob(blob, useCrossfade, position);
        if (request !== loadRequest.current || engineRef.current !== engine) return;
        loadedTrackId.current = tr.id;
        setHasPlaybackSession(true);
        if (!cloud.account || position === 0) void recordPlaybackStart(tr.id);
      } catch (err) {
        if (request !== loadRequest.current) return;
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
        engineRef.current?.seek(0);
        setIsPlaying(false);
        setCurrentTime(0);
      }
    },
    [startIndexInEngine],
  );

  const prevTrack = useCallback(async () => {
    const { queueIds: ids, queueIndex: idx } = stateRef.current;
    if (ids.length === 0) return;

    if (currentTime > 3) {
      engineRef.current?.seek(0);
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
  const resume = useRef(startIndexInEngine);
  resume.current = startIndexInEngine;
  const lastRetry = useRef(0);
  const resumePosition = useRef(0);

  useEffect(() => {
    const engine = new AudioEngine({
      onTimeUpdate: (cur, dur) => {
        resumePosition.current = cur;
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
        const id = loadedTrackId.current;
        if (cloud.account && id && Date.now()-lastRetry.current > 30000) {
          lastRetry.current = Date.now();
          void resume.current(id, false, resumePosition.current);
          return;
        }
        if (cloud.account) loadedTrackId.current = null;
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

  const [playbackSource, setPlaybackSource] = useState<PlaybackSource | null>(null);

  const playTrack = useCallback(
    async (track: Track, collection?: Track[], source?: PlaybackSource) => {
      setPlaybackSource(source ?? null);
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
    async (collection: Track[], startIndex = 0, forceShuffle?: boolean, source?: PlaybackSource) => {
      if (collection.length === 0) return;
      setPlaybackSource(source ?? null);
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
    } else if (loadedTrackId.current !== currentTrack.id) {
      await startIndexInEngine(currentTrack.id, false, currentTime);
    } else {
      try {
        await engineRef.current?.play();
      } catch (error) {
        setAudioError(error instanceof Error ? error.message : 'Playback blocked by browser.');
      }
    }
  }, [currentTrack, tracks, isPlaying, currentTime, playTrack, startIndexInEngine]);

  const seek = useCallback((seconds: number) => {
    engineRef.current?.seek(seconds);
    setCurrentTime(seconds);
  }, []);

  const [outputDevice, setSelectedOutput] = useState('');
  const setOutputDevice = useCallback(async (deviceId: string) => {
    if (!engineRef.current) throw new Error('Playback is still loading.');
    await engineRef.current.setOutputDevice(deviceId);
    setSelectedOutput(deviceId);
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
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest('[data-player-shortcuts=off]')) return;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' && !target?.closest('button, a, [role=button]')) {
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
      } else if (e.key === 'Escape' && !document.fullscreenElement) {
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
        hasPlaybackSession,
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
        playbackSource,
        playTrack,
        playCollection,
        togglePlayPause,
        nextTrack,
        prevTrack,
        seek,
        setVolume,
        outputDevice,
        setOutputDevice,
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
