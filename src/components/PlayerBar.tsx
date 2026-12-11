import React, { useState } from 'react';
import {
  Heart,
  Captions,
  Film,
  ListMusic,
  Maximize2,
  PanelRight,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Speaker,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioEngine } from '../audio/AudioEngine';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { formatDuration } from '../utils/musicMath';
import type { AppView } from '../types/music';
import { CoverArt } from './CoverArt';
import { PlayingIndicator } from './PlayingIndicator';

interface PlayerBarProps {
  immersive?: boolean;
  opensFullScreen?: boolean;
  lyricsOpen?: boolean;
  onNavigate?: (view: AppView) => void;
  nowPlayingOpen: boolean;
  onOpenLyrics: () => void;
  onOpenVideo?: () => void;
  onToggleNowPlaying: () => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  onNavigate, nowPlayingOpen, onToggleNowPlaying, onOpenLyrics, onOpenVideo,
  immersive = false, lyricsOpen = false, opensFullScreen = false,
}) => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    isQueueOpen,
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
    setFullScreenOpen,
    setQueueOpen,
  } = usePlayer();
  const { toggleLikeTrack } = useLibrary();

  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);
  const [outputError, setOutputError] = useState('');
  const [changingOutput, setChangingOutput] = useState(false);
  const canSelectOutput = AudioEngine.supportsOutputSelection();
  const refreshOutputs = async () => {
    setOutputError('');
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setOutputs(devices.filter((device) => device.kind === 'audiooutput' && device.deviceId && device.deviceId !== 'default'));
    } catch {
      setOutputError('Could not list audio outputs.');
    }
  };
  const changeOutput = async (deviceId: string) => {
    setChangingOutput(true);
    setOutputError('');
    try {
      await setOutputDevice(deviceId);
    } catch {
      setOutputError('Could not switch audio output.');
    } finally {
      setChangingOutput(false);
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <footer
      aria-label="Music player controls"
      className={`syro-player relative z-30 shrink-0 ${immersive ? 'syro-player-immersive dark' : ''}`}
    >
      {/* Mobile top playback progress hairline */}
      <div className="syro-player-hairline md:hidden absolute top-0 left-0 right-0 h-[2px] bg-black/5 dark:bg-white/10 pointer-events-none">
        <div
          className="syro-meter-fill h-full transition-[width] duration-100"
          style={{ width: `${progressPct}%` }}
        />
      </div>
      {/* Left: Track artwork & info */}
      <div className="syro-player-track flex min-w-0 items-center gap-2 md:gap-3">
        {currentTrack ? (
          <>
            <button
              type="button"
              onClick={onToggleNowPlaying}
              aria-label={opensFullScreen ? 'Open Now Playing' : immersive ? 'Show artwork or video' : 'Toggle Now Playing panel'}
              aria-expanded={opensFullScreen ? undefined : nowPlayingOpen}
              className="group relative shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <CoverArt
                src={currentTrack.coverDataUrl}
                alt={`${currentTrack.album} artwork`}
                accentColor={currentTrack.dominantColor}
                className="syro-player-cover h-9 w-9 md:h-[60px] md:w-[60px]"
                rounded="rounded-lg"
                iconSize={18}
              />
            </button>
            <div className="syro-player-track-info min-w-0 flex-1">
              <button
                type="button"
                onClick={onToggleNowPlaying}
                title={currentTrack.title}
                className="flex max-w-full items-center gap-2 text-left text-sm font-semibold text-zinc-900 hover:underline dark:text-zinc-100"
              >
                {isPlaying && <PlayingIndicator />}
                <span className="truncate">{currentTrack.title}</span>
              </button>
              {onNavigate ? (
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'artist', artistName: currentTrack.artist })}
                  className="block text-left text-xs text-zinc-500 dark:text-[var(--syro-secondary)] truncate max-w-full hover:text-zinc-900 dark:hover:text-zinc-200 hover:underline"
                >
                  {currentTrack.artist}
                </button>
              ) : (
                <p className="truncate text-xs text-zinc-400">{currentTrack.artist} &middot; {currentTrack.format}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void toggleLikeTrack(currentTrack.id)}
              aria-label={currentTrack.liked ? 'Unlike current track' : 'Like current track'}
              className={`syro-player-favorite hidden sm:flex w-9 h-9 rounded-lg items-center justify-center shrink-0 transition-colors ${
                currentTrack.liked
                  ? 'text-[var(--accent)]'
                  : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Heart size={16} className={currentTrack.liked ? 'syro-liked-icon fill-current' : ''} />
            </button>
          </>
        ) : (
          <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] truncate">
            Select or import a track to begin listening
          </div>
        )}
      </div>

      {/* Center: Transport + Progress bar */}
      <div className="syro-player-transport flex min-w-0 flex-col items-center justify-center gap-1">
        <div className="flex items-center md:gap-2">
          <button
            type="button"
            onClick={toggleShuffle}
            aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
            aria-pressed={shuffle}
            className={`syro-player-mode hidden sm:flex w-8 h-8 rounded-lg items-center justify-center transition-colors ${
              shuffle
                ? 'text-[var(--accent)]'
                : 'text-zinc-500 dark:text-[var(--syro-secondary)] hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Shuffle key={String(shuffle)} size={16} className="syro-shuffle-icon" />
          </button>

          <button
            type="button"
            onClick={() => void prevTrack()}
            aria-label="Previous track"
          title="Previous track"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white transition-colors"
          >
            <SkipBack size={18} className="syro-skip-back fill-current" />
          </button>

          <button
            type="button"
            onClick={() => void togglePlayPause()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title={isPlaying ? 'Pause' : 'Play'}
            data-playing={isPlaying}
            className="syro-transport-play flex h-10 w-10 items-center justify-center rounded-full active:scale-95 md:h-11 md:w-11"
          >
            {isPlaying ? (
              <Pause size={18} className="syro-play-icon fill-current" />
            ) : (
              <Play size={18} className="syro-play-icon fill-current translate-x-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void nextTrack(false)}
            aria-label="Next track"
          title="Next track"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white transition-colors"
          >
            <SkipForward size={18} className="syro-skip-forward fill-current" />
          </button>

          <button
            type="button"
            onClick={cycleRepeatMode}
            aria-label={`Repeat mode: ${repeatMode}`}
            className={`syro-player-mode hidden sm:flex w-8 h-8 rounded-lg items-center justify-center transition-colors ${
              repeatMode !== 'off'
                ? 'text-[var(--accent)]'
                : 'text-zinc-500 dark:text-[var(--syro-secondary)] hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 key="one" size={16} className="syro-repeat-icon" /> : <Repeat key={repeatMode} size={16} className="syro-repeat-icon" />}
          </button>
        </div>

        {/* Seek bar */}
        <div className="syro-player-progress hidden md:flex items-center gap-2.5 w-full">
          <span className="text-[11px] font-mono-nums text-zinc-500 dark:text-[var(--syro-secondary)] w-9 text-right">
            {formatDuration(currentTime)}
          </span>
          <div className="syro-meter relative flex-1 h-6 flex items-center group">
            <div className="w-full h-1 rounded-full bg-zinc-200 dark:bg-white/15 overflow-hidden">
              <div
                className="syro-meter-fill h-full rounded-full transition-[width] duration-75"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              aria-label="Seek track progress"
              title="Seek track progress"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.25}
              value={currentTime}
              onChange={(e) => seek(Number.parseFloat(e.target.value))}
              className="syro-range syro-range-overlay absolute inset-0 w-full opacity-0 group-hover:opacity-100 focus:opacity-100"
            />
          </div>
          <span className="text-[11px] font-mono-nums text-zinc-500 dark:text-[var(--syro-secondary)] w-9">
            <span title={`${formatDuration(duration)} total`}>&minus;{formatDuration(Math.max(0, duration - currentTime))}</span>
          </span>
        </div>
      </div>

      {/* Additional playback controls */}
      <div className="syro-player-actions flex min-w-0 items-center justify-end md:gap-1">
        {currentTrack && (
          <button type="button" onClick={onOpenLyrics} aria-label="Open lyrics" aria-pressed={immersive ? lyricsOpen : undefined} title="Lyrics" className="syro-player-extra">
            <Captions size={17} />
          </button>
        )}
        {currentTrack?.format === 'MP4' && onOpenVideo && (
          <button type="button" onClick={onOpenVideo} aria-label="Open music video" title="Music video" className="syro-player-extra">
            <Film size={16} />
          </button>
        )}
        {!immersive && <button
          type="button"
          onClick={() => onNavigate?.({ name: 'settings' })}
          aria-label="Audio Equalizer & Settings"
          title="Audio Equalizer & Settings"
          className="syro-player-sound hidden md:flex w-9 h-9 rounded-lg items-center justify-center text-zinc-500 dark:text-[var(--syro-secondary)] hover:text-zinc-900 dark:hover:text-white transition-colors"
        >
          <SlidersHorizontal size={16} />
        </button>}

        <button
          type="button"
          onClick={() => setQueueOpen(!isQueueOpen)}
          aria-label="Toggle playback queue"
          title="Toggle playback queue"
          aria-pressed={isQueueOpen}
          className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
            isQueueOpen
              ? 'text-[var(--accent)] bg-black/5 dark:bg-white/10'
              : 'text-zinc-500 dark:text-[var(--syro-secondary)] hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          <ListMusic size={17} />
        </button>

        {canSelectOutput && (
          <details className="syro-playback-menu syro-output hidden lg:block"
            onToggle={(event) => { if (event.currentTarget.open) void refreshOutputs(); }}
            onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}>
            <summary className="syro-player-extra" aria-label="Audio output" title="Audio output"><Speaker size={16} /></summary>
            <div className="syro-playback-menu-items">
              <button type="button" aria-pressed={!outputDevice} disabled={changingOutput}
                onClick={() => void changeOutput('')}>System default</button>
              {outputs.map((device, index) => (
                <button type="button" key={device.deviceId} aria-pressed={device.deviceId === outputDevice}
                  disabled={changingOutput} onClick={() => void changeOutput(device.deviceId)}>
                  {device.label || `Audio output ${index + 1}`}
                </button>
              ))}
              {outputError && <p role="status" className="px-3 py-2 text-xs text-red-300">{outputError}</p>}
            </div>
          </details>
        )}
        <div className="syro-player-volume hidden min-w-0 max-w-28 flex-1 items-center gap-1.5 lg:flex">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 dark:text-[var(--syro-secondary)] hover:text-zinc-900 dark:hover:text-white"
          >
            {isMuted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <div className="syro-meter relative flex-1 h-6 flex items-center">
            <div className="w-full h-1 rounded-full bg-zinc-200 dark:bg-white/15 overflow-hidden">
              <div
                className="syro-meter-fill h-full rounded-full"
                style={{
                  width: `${(isMuted ? 0 : volume) * 100}%`,
                }}
              />
            </div>
            <input
              type="range"
              aria-label="Volume"
              title={`Volume ${Math.round((isMuted ? 0 : volume) * 100)}%`}
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number.parseFloat(e.target.value))}
              className="syro-range syro-range-overlay absolute inset-0 w-full opacity-0 hover:opacity-100 focus:opacity-100"
            />
          </div>
        </div>

        {currentTrack && !immersive && (
          <button
            type="button"
            onClick={onToggleNowPlaying}
            aria-label="Toggle Now Playing panel"
            aria-expanded={nowPlayingOpen}
            title="Now Playing"
            className={`hidden md:flex w-9 h-9 rounded-lg items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 ${
              nowPlayingOpen ? 'text-[var(--accent)]' : 'text-zinc-500 dark:text-[var(--syro-secondary)]'
            }`}
          >
            <PanelRight size={16} />
          </button>
        )}

        {!immersive && <button
          type="button"
          onClick={() => setFullScreenOpen(true)}
          aria-label="Expand full-screen player"
          title="Expand full-screen player"
          className="syro-player-expand w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 dark:text-[var(--syro-secondary)] hover:text-zinc-900 dark:hover:text-white transition-colors"
        >
          <Maximize2 size={16} />
        </button>}
      </div>
    </footer>
  );
};
