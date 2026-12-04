import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  FileText,
  Heart,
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
import { findActiveLyricIndex, parseLrcLyrics } from '../utils/audioTags';
import { EQ_PRESETS, formatDuration } from '../utils/musicMath';
import type { EQPresetId } from '../types/music';
import { CoverArt } from './CoverArt';

interface FullScreenPlayerProps {
  onOpenLyricsEditor: () => void;
}

export const FullScreenPlayer: React.FC<FullScreenPlayerProps> = ({ onOpenLyricsEditor }) => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    isFullScreenOpen,
    setFullScreenOpen,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    getSpectrumBars,
  } = usePlayer();
  const { settings, setEqPreset, updateSettings, toggleLikeTrack } = useLibrary();

  const [panel, setPanel] = useState<'artwork' | 'lyrics' | 'eq'>('artwork');
  const [bars, setBars] = useState<number[]>(() => new Array(24).fill(0.08));

  const lyricLines = useMemo(
    () => (currentTrack ? parseLrcLyrics(currentTrack.lyricsText) : []),
    [currentTrack],
  );
  const activeLyricIdx = useMemo(
    () => findActiveLyricIndex(lyricLines, currentTime),
    [lyricLines, currentTime],
  );

  useEffect(() => {
    if (!isFullScreenOpen || !isPlaying) return;
    let rafId = 0;
    const tick = () => {
      const next = getSpectrumBars(24);
      setBars(next.map((v) => Math.max(0.08, v)));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isFullScreenOpen, isPlaying, getSpectrumBars]);

  if (!isFullScreenOpen || !currentTrack) return null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-screen Now Playing"
      className="fixed inset-0 z-50 flex flex-col text-white overflow-hidden"
      style={{
        background: `radial-gradient(circle at 25% 20%, ${currentTrack.dominantColor}88, transparent 55%), radial-gradient(circle at 80% 80%, ${currentTrack.dominantColor}44, transparent 50%), #090A0D`,
      }}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-6 py-4 shrink-0">
        <button
          type="button"
          onClick={() => setFullScreenOpen(false)}
          aria-label="Minimize full-screen player"
          className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
        >
          <ChevronDown size={20} />
        </button>

        <div className="text-center min-w-0 px-4">
          <div className="text-xs text-white/60">Playing from library</div>
          <div className="text-sm font-semibold truncate">{currentTrack.album}</div>
        </div>

        <div className="flex items-center gap-1.5 bg-white/10 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setPanel('artwork')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              panel === 'artwork' ? 'bg-white text-black' : 'text-white/80 hover:text-white'
            }`}
          >
            Artwork
          </button>
          <button
            type="button"
            onClick={() => setPanel('lyrics')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
              panel === 'lyrics' ? 'bg-white text-black' : 'text-white/80 hover:text-white'
            }`}
          >
            <FileText size={13} />
            <span>Lyrics</span>
          </button>
          <button
            type="button"
            onClick={() => setPanel('eq')}
            aria-label="Equalizer & crossfade"
            className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
              panel === 'eq' ? 'bg-white text-black' : 'text-white/80 hover:text-white'
            }`}
          >
            <SlidersHorizontal size={13} />
            <span>Sound</span>
          </button>
        </div>
      </div>

      {/* Center Content */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-6 py-4 max-w-5xl mx-auto w-full">
        {panel === 'artwork' && (
          <div className="flex flex-col items-center gap-6 w-full max-w-md">
            <CoverArt
              src={currentTrack.coverDataUrl}
              alt={`${currentTrack.album} artwork`}
              accentColor={currentTrack.dominantColor}
              className="w-64 h-64 sm:w-80 sm:h-80 md:w-96 md:h-96 shadow-2xl"
              rounded="rounded-3xl"
            />
            {/* Live Audio Spectrum */}
            <div
              className="flex items-end justify-center gap-1.5 h-10 w-64"
              aria-hidden="true"
            >
              {bars.map((val, idx) => (
                <div
                  key={idx}
                  className="w-1.5 rounded-full transition-[height] duration-75"
                  style={{
                    height: `${Math.round(val * 100)}%`,
                    backgroundColor: 'var(--accent)',
                    opacity: 0.4 + val * 0.6,
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {panel === 'lyrics' && (
          <div className="w-full max-w-2xl h-full max-h-[55vh] overflow-y-auto px-4 py-6 rounded-3xl bg-black/25 backdrop-blur-md border border-white/10">
            {lyricLines.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
                <p className="text-sm text-white/75">No lyrics attached to this track yet.</p>
                <button
                  type="button"
                  onClick={onOpenLyricsEditor}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-white text-black"
                >
                  Add or Import .LRC Lyrics
                </button>
              </div>
            ) : (
              <div className="space-y-4 text-center">
                {lyricLines.map((line, idx) => {
                  const active = idx === activeLyricIdx;
                  return (
                    <button
                      key={`${idx}-${line.text}`}
                      type="button"
                      disabled={line.timeSec === null}
                      onClick={() => {
                        if (line.timeSec !== null) seek(line.timeSec);
                      }}
                      className={`block w-full text-lg sm:text-2xl font-semibold transition-all ${
                        active
                          ? 'text-white scale-[1.02]'
                          : 'text-white/45 hover:text-white/80'
                      }`}
                    >
                      {line.text}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {panel === 'eq' && (
          <div className="w-full max-w-xl p-6 rounded-3xl bg-black/35 backdrop-blur-md border border-white/10 space-y-6">
            <div>
              <h3 className="text-base font-bold mb-1">Equalizer Preset</h3>
              <p className="text-xs text-white/60 mb-3">
                Active curve applied immediately to live audio output
              </p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(EQ_PRESETS) as EQPresetId[]).map((presetId) => {
                  const active = settings.eqPreset === presetId;
                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => void setEqPreset(presetId)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                        active
                          ? 'text-black'
                          : 'bg-white/10 text-white/80 hover:bg-white/20'
                      }`}
                      style={
                        active
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                          : undefined
                      }
                    >
                      {EQ_PRESETS[presetId].label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-white/10 pt-4">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium">Crossfade</span>
                <span className="font-mono-nums text-[var(--accent)]">
                  {settings.crossfadeSeconds === 0 ? 'Off' : `${settings.crossfadeSeconds}s`}
                </span>
              </div>
              <input
                type="range"
                aria-label="Now Playing crossfade duration"
                min={0}
                max={12}
                step={1}
                value={settings.crossfadeSeconds}
                onChange={(e) =>
                  void updateSettings({ crossfadeSeconds: Number.parseInt(e.target.value, 10) })
                }
                className="syro-range w-full h-2 bg-white/15 rounded-full"
              />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Transport Controls */}
      <div className="px-6 pb-8 pt-2 max-w-2xl mx-auto w-full space-y-4 shrink-0">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold truncate">{currentTrack.title}</h2>
            <p className="text-sm text-white/70 truncate">
              {currentTrack.artist} · {currentTrack.format}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void toggleLikeTrack(currentTrack.id)}
            aria-label={currentTrack.liked ? 'Unlike track' : 'Like track'}
            className={`w-11 h-11 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 shrink-0 ${
              currentTrack.liked ? 'text-[var(--accent)]' : 'text-white'
            }`}
          >
            <Heart size={20} className={currentTrack.liked ? 'fill-current' : ''} />
          </button>
        </div>

        {/* Seek */}
        <div className="space-y-1.5">
          <div className="relative h-5 flex items-center group">
            <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${progressPct}%`, backgroundColor: 'var(--accent)' }}
              />
            </div>
            <input
              type="range"
              aria-label="Seek full-screen playback"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.25}
              value={currentTime}
              onChange={(e) => seek(Number.parseFloat(e.target.value))}
              className="syro-range absolute inset-0 w-full opacity-0 group-hover:opacity-100 focus:opacity-100"
            />
          </div>
          <div className="flex items-center justify-between text-xs font-mono-nums text-white/60">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(duration)}</span>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={toggleShuffle}
            aria-label="Toggle shuffle"
            className={`w-10 h-10 rounded-full flex items-center justify-center ${
              shuffle ? 'text-[var(--accent)]' : 'text-white/70 hover:text-white'
            }`}
          >
            <Shuffle size={19} />
          </button>

          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => void prevTrack()}
              aria-label="Previous track"
              className="w-11 h-11 rounded-full flex items-center justify-center text-white hover:bg-white/10"
            >
              <SkipBack size={24} className="fill-current" />
            </button>

            <button
              type="button"
              onClick={() => void togglePlayPause()}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-14 h-14 rounded-full flex items-center justify-center shadow-xl transition-transform active:scale-95"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
            >
              {isPlaying ? (
                <Pause size={24} className="fill-current" />
              ) : (
                <Play size={24} className="fill-current translate-x-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void nextTrack(false)}
              aria-label="Next track"
              className="w-11 h-11 rounded-full flex items-center justify-center text-white hover:bg-white/10"
            >
              <SkipForward size={24} className="fill-current" />
            </button>
          </div>

          <button
            type="button"
            onClick={cycleRepeatMode}
            aria-label={`Repeat mode: ${repeatMode}`}
            className={`w-10 h-10 rounded-full flex items-center justify-center ${
              repeatMode !== 'off' ? 'text-[var(--accent)]' : 'text-white/70 hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 size={19} /> : <Repeat size={19} />}
          </button>
        </div>

        {/* Volume */}
        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Unmute' : 'Mute'}
            className="text-white/70 hover:text-white"
          >
            {isMuted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <input
            type="range"
            aria-label="Full-screen volume"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={(e) => setVolume(Number.parseFloat(e.target.value))}
            className="syro-range w-36 h-1.5 bg-white/20 rounded-full"
          />
        </div>
      </div>
    </div>
  );
};
