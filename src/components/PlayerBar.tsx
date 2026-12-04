import React from 'react';
import {
  Heart,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { formatDuration } from '../utils/musicMath';
import type { AppView } from '../types/music';
import { CoverArt } from './CoverArt';

interface PlayerBarProps {
  onNavigate: (view: AppView) => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({ onNavigate }) => {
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
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    setFullScreenOpen,
    setQueueOpen,
  } = usePlayer();
  const { toggleLikeTrack } = useLibrary();

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <footer
      aria-label="Music player controls"
      className="relative shrink-0 h-[60px] md:h-[84px] bg-white/95 dark:bg-[#0D0F14]/95 backdrop-blur-md border-t border-black/[0.08] dark:border-white/[0.08] px-3 md:px-5 flex items-center justify-between gap-3 md:gap-6 z-30"
    >
      {/* Mobile top playback progress hairline */}
      <div className="md:hidden absolute top-0 left-0 right-0 h-[2px] bg-black/5 dark:bg-white/10 pointer-events-none">
        <div
          className="h-full transition-[width] duration-100"
          style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }}
        />
      </div>
      {/* Left: Track artwork & info */}
      <div className="flex items-center gap-3 min-w-0 w-[44%] md:w-[28%]">
        {currentTrack ? (
          <>
            <button
              type="button"
              onClick={() => setFullScreenOpen(true)}
              aria-label="Open full-screen Now Playing"
              className="group relative shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <CoverArt
                src={currentTrack.coverDataUrl}
                alt={`${currentTrack.album} artwork`}
                accentColor={currentTrack.dominantColor}
                className="w-11 h-11 md:w-12 md:h-12"
                rounded="rounded-lg"
                iconSize={18}
              />
            </button>
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setFullScreenOpen(true)}
                className="block text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate max-w-full hover:underline"
              >
                {currentTrack.title}
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'artist', artistName: currentTrack.artist })}
                className="block text-left text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-full hover:text-zinc-900 dark:hover:text-zinc-200 hover:underline"
              >
                {currentTrack.artist}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void toggleLikeTrack(currentTrack.id)}
              aria-label={currentTrack.liked ? 'Unlike current track' : 'Like current track'}
              className={`hidden sm:flex w-9 h-9 rounded-lg items-center justify-center shrink-0 transition-colors ${
                currentTrack.liked
                  ? 'text-[var(--accent)]'
                  : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Heart size={16} className={currentTrack.liked ? 'fill-current' : ''} />
            </button>
          </>
        ) : (
          <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
            Select or import a track to begin listening
          </div>
        )}
      </div>

      {/* Center: Transport + Progress bar */}
      <div className="flex flex-col items-center justify-center flex-1 max-w-xl gap-1">
        <div className="flex items-center gap-1.5 md:gap-3">
          <button
            type="button"
            onClick={toggleShuffle}
            aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
            aria-pressed={shuffle}
            className={`hidden sm:flex w-8 h-8 rounded-lg items-center justify-center transition-colors ${
              shuffle
                ? 'text-[var(--accent)]'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Shuffle size={16} />
          </button>

          <button
            type="button"
            onClick={() => void prevTrack()}
            aria-label="Previous track"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white transition-colors"
          >
            <SkipBack size={18} className="fill-current" />
          </button>

          <button
            type="button"
            onClick={() => void togglePlayPause()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-95 shadow-sm"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            {isPlaying ? (
              <Pause size={18} className="fill-current" />
            ) : (
              <Play size={18} className="fill-current translate-x-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void nextTrack(false)}
            aria-label="Next track"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-700 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white transition-colors"
          >
            <SkipForward size={18} className="fill-current" />
          </button>

          <button
            type="button"
            onClick={cycleRepeatMode}
            aria-label={`Repeat mode: ${repeatMode}`}
            className={`hidden sm:flex w-8 h-8 rounded-lg items-center justify-center transition-colors ${
              repeatMode !== 'off'
                ? 'text-[var(--accent)]'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
          </button>
        </div>

        {/* Seek bar */}
        <div className="hidden md:flex items-center gap-2.5 w-full">
          <span className="text-[11px] font-mono-nums text-zinc-500 dark:text-zinc-400 w-9 text-right">
            {formatDuration(currentTime)}
          </span>
          <div className="relative flex-1 h-4 flex items-center group">
            <div className="w-full h-1 rounded-full bg-zinc-200 dark:bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-75"
                style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }}
              />
            </div>
            <input
              type="range"
              aria-label="Seek track progress"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.25}
              value={currentTime}
              onChange={(e) => seek(Number.parseFloat(e.target.value))}
              className="syro-range syro-range-overlay absolute inset-0 w-full opacity-0 group-hover:opacity-100 focus:opacity-100"
            />
          </div>
          <span className="text-[11px] font-mono-nums text-zinc-500 dark:text-zinc-400 w-9">
            {formatDuration(duration)}
          </span>
        </div>
      </div>

      {/* Right: EQ, Queue, Volume, Fullscreen */}
      <div className="flex items-center justify-end gap-1 md:gap-2 w-auto md:w-[28%]">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'settings' })}
          aria-label="Audio Equalizer & Settings"
          className="hidden md:flex w-9 h-9 rounded-lg items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
        >
          <SlidersHorizontal size={16} />
        </button>

        <button
          type="button"
          onClick={() => setQueueOpen(!isQueueOpen)}
          aria-label="Toggle playback queue"
          aria-pressed={isQueueOpen}
          className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
            isQueueOpen
              ? 'text-[var(--accent)] bg-black/5 dark:bg-white/10'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
          }`}
        >
          <ListMusic size={17} />
        </button>

        <div className="hidden lg:flex items-center gap-1.5 w-28">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
          >
            {isMuted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <div className="relative flex-1 h-4 flex items-center">
            <div className="w-full h-1 rounded-full bg-zinc-200 dark:bg-white/15 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${(isMuted ? 0 : volume) * 100}%`,
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number.parseFloat(e.target.value))}
              className="syro-range syro-range-overlay absolute inset-0 w-full opacity-0 hover:opacity-100 focus:opacity-100"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setFullScreenOpen(true)}
          aria-label="Expand full-screen player"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
        >
          <Maximize2 size={16} />
        </button>
      </div>
    </footer>
  );
};
