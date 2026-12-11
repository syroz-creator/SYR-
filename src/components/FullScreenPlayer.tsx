import React, { useEffect, useRef, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { EQ_PRESETS, getRelatedVideos } from '../utils/musicMath';
import type { EQPresetId } from '../types/music';
import { CoverArt } from './CoverArt';
import { MusicVideo } from './MusicVideo';
import { LyricsView } from './LyricsView';
import { PlayerBar } from './PlayerBar';
import { QueueDrawer } from './QueueDrawer';
import { PlaybackToolbar, type PlaybackView } from './PlaybackToolbar';

interface FullScreenPlayerProps {
  lyricsRequest: number;
  videoRequest: number;
  navigation: React.ReactNode;
  onOpenArtist: (artist: string) => void;
  onOpenLyricsEditor: () => void;
}

export const FullScreenPlayer: React.FC<FullScreenPlayerProps> = ({ onOpenLyricsEditor, lyricsRequest, videoRequest, navigation, onOpenArtist }) => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    isFullScreenOpen,
    setFullScreenOpen,
    getSpectrumBars,
    playbackSource,
    playTrack,
  } = usePlayer();
  const { tracks, settings, setEqPreset, updateSettings } = useLibrary();

  const [selectedPanel, setPanel] = useState<PlaybackView>('artwork');
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [videoVisited, setVideoVisited] = useState(false);
  const inactivity = useRef<number>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [fullscreenError, setFullscreenError] = useState(false);
  useEffect(() => {
    if (lyricsRequest) setPanel('lyrics');
  }, [lyricsRequest]);
  useEffect(() => {
    if (videoRequest) setPanel('video');
  }, [videoRequest]);
  const [bars, setBars] = useState<number[]>(() => new Array(24).fill(0.08));
  const hasMusicVideo = currentTrack?.format === 'MP4';
  const panel = selectedPanel === 'video' && !hasMusicVideo ? 'artwork' : selectedPanel;
  const playerVisible = isFullScreenOpen && Boolean(currentTrack);

  useEffect(() => {
    if (panel === 'video') setVideoVisited(true);
    if (!playerVisible) setVideoVisited(false);
  }, [panel, playerVisible]);

  useEffect(() => {
    if (!fullscreen || !playerVisible) return;
    scrollRef.current?.scrollTo({ top: 0 });
  }, [fullscreen, playerVisible]);

  useEffect(() => {
    setControlsVisible(true);
    if (fullscreen && isPlaying && panel === 'video') {
      inactivity.current = window.setTimeout(() => setControlsVisible(false), 2600);
    }
    return () => window.clearTimeout(inactivity.current);
  }, [fullscreen, isPlaying, panel]);

  const revealControls = () => {
    if (!fullscreen || panel !== 'video') return;
    window.clearTimeout(inactivity.current);
    setControlsVisible(true);
    if (isPlaying) inactivity.current = window.setTimeout(() => setControlsVisible(false), 2600);
  };

  useEffect(() => {
    if (!playerVisible) return;
    const updateFullscreen = () => {
      setFullscreen(document.documentElement.matches(':fullscreen'));
    };
    updateFullscreen();
    document.addEventListener('fullscreenchange', updateFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', updateFullscreen);
      if (document.fullscreenElement === document.documentElement) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, [playerVisible]);

  const enterFullscreen = () => {
    setFullscreenError(false);
    if (!document.fullscreenEnabled) return;
    void document.documentElement.requestFullscreen().catch(() => setFullscreenError(true));
  };

  const exitExpandedView = () => {
    setFullscreenError(false);
    if (document.fullscreenElement === document.documentElement) {
      void document.exitFullscreen().catch(() => setFullscreenError(true));
    } else {
      setFullScreenOpen(false);
    }
  };

  useEffect(() => {
    if (!isFullScreenOpen || !isPlaying || panel !== 'artwork') return;
    let rafId = 0;
    const tick = () => {
      const next = getSpectrumBars(24);
      setBars(next.map((v) => Math.max(0.08, v)));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isFullScreenOpen, isPlaying, panel, getSpectrumBars]);

  if (!isFullScreenOpen || !currentTrack) return null;

  const videoOpen = panel === 'video';
  const related = videoOpen ? getRelatedVideos(currentTrack, tracks) : [];
  const lyricsOpen = panel === 'lyrics';
  const artworkColor = currentTrack.coverDataUrl ? currentTrack.dominantColor : settings.accentColor;
  const lyricsBackground = /^#[\da-f]{6}$/i.test(artworkColor)
    ? `color-mix(in srgb, ${artworkColor} 34%, #1a1e2c)`
    : '#262d40';

  return (
    <div
      role="region"
      aria-label="Full-screen Now Playing"
      className="syro-expanded-player fixed inset-0 z-50 flex flex-col text-white overflow-hidden"
      data-lyrics-open={lyricsOpen}
      data-video-open={videoOpen}
      data-cinematic-fullscreen={fullscreen && videoOpen}
      data-controls-hidden={fullscreen && videoOpen && !controlsVisible}
      onPointerMove={revealControls}
      onPointerDown={revealControls}
      onKeyDown={revealControls}
      style={{
        background: videoOpen ? '#000' : lyricsOpen ? undefined : `radial-gradient(circle at 25% 20%, ${currentTrack.dominantColor}88, transparent 55%), radial-gradient(circle at 80% 80%, ${currentTrack.dominantColor}44, transparent 50%), #0c0c0d`,
      }}
    >
      {lyricsOpen && <div className="syro-lyrics-backdrop" style={{ backgroundColor: lyricsBackground }} />}
      {!videoOpen && navigation}
      <PlaybackToolbar
        panel={panel}
        source={playbackSource?.label ?? 'Local library'}
        onSelect={setPanel}
        hasVideo={hasMusicVideo}
        artist={currentTrack.artist}
        onOpenArtist={() => onOpenArtist(currentTrack.artist)}
        onEditLyrics={onOpenLyricsEditor}
        fullscreen={fullscreen}
        fullscreenAvailable={document.fullscreenEnabled}
        onEnterFullscreen={enterFullscreen}
        onExit={exitExpandedView}
      />
      {fullscreenError && <p className="syro-fullscreen-error" role="status">Could not change fullscreen mode.</p>}

      <div className="syro-now-playing-content relative flex flex-1 min-h-0">
        {hasMusicVideo && (videoOpen || videoVisited) && (
          <div ref={scrollRef} hidden={!videoOpen} className="syro-video-scroll">
            <div className="syro-video-stage" onDoubleClick={fullscreen ? exitExpandedView : enterFullscreen}>
              <MusicVideo audioBlobId={currentTrack.audioBlobId} title={currentTrack.title}
                poster={currentTrack.videoThumbnail ?? undefined} currentTime={currentTime} isPlaying={isPlaying && videoOpen} />
            </div>
            {related.length > 0 && <section className="syro-video-recommendations" aria-label="Related music videos">
              <h2>Related music videos</h2>
              <div className="syro-related-strip">
                {related.map((track) => (
                  <button type="button" key={track.id} className="syro-related-item text-left"
                    onClick={() => {
                      void playTrack(track, related, { id: 'related-videos', label: 'Related music videos' });
                      scrollRef.current?.scrollTo({ top: 0 });
                    }}>
                    <CoverArt src={track.videoThumbnail ?? track.coverDataUrl} alt="" accentColor={track.dominantColor}
                      className="aspect-video w-full" rounded="rounded-md" />
                    <strong className="mt-2 block truncate text-sm">{track.title}</strong>
                    <span className="block truncate text-sm text-zinc-400">{track.artist}</span>
                  </button>
                ))}
              </div>
            </section>}
          </div>
        )}
        {lyricsOpen ? (
          <LyricsView
            key={currentTrack.id}
            lyricsText={currentTrack.lyricsText}
            onOpenLyricsEditor={onOpenLyricsEditor}
          />
        ) : !videoOpen && (
          <div className="flex-1 min-w-0 min-h-0 flex flex-col items-center justify-center px-3 py-2 sm:px-6 sm:py-4 max-w-5xl mx-auto w-full [container-type:size]">
            {panel === 'artwork' && (
              <div className="flex flex-col items-center gap-3 w-full">
                <CoverArt
                  src={currentTrack.coverDataUrl}
                  alt={`${currentTrack.album} artwork`}
                  accentColor={currentTrack.dominantColor}
                  className="aspect-square w-[min(100%,24rem,max(0px,calc(100cqh-3.25rem)))] shadow-2xl"
                  rounded="rounded-3xl"
                />
                {/* Live Audio Spectrum */}
                <div
                  className="flex items-end justify-center gap-1.5 h-10 w-full max-w-64"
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

            {panel === 'eq' && (
              <div className="w-full max-w-xl max-h-full overflow-y-auto p-4 sm:p-6 rounded-3xl bg-black/35 backdrop-blur-md border border-white/10 space-y-6">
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
        )}
        <QueueDrawer embedded />
      </div>

      <PlayerBar
        immersive
        onOpenVideo={hasMusicVideo && !videoOpen ? () => setPanel('video') : undefined}
        nowPlayingOpen={panel === 'artwork'}
        lyricsOpen={lyricsOpen}
        onOpenLyrics={() => setPanel(panel === 'lyrics' ? 'artwork' : 'lyrics')}
        onToggleNowPlaying={() => setPanel('artwork')}
      />
    </div>
  );
};
