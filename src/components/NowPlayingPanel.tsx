import * as cloud from '../cloud';
import { useMemo, useState } from 'react';
import { Film, Heart, Music2, Maximize2, MoreHorizontal, Play, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import type { Track } from '../types/music';
import { usePlayer } from '../context/PlayerContext';
import { findActiveLyricIndex, parseLrcLyrics } from '../utils/audioTags';
import { CoverArt } from './CoverArt';
import { getRelatedVideos } from '../utils/musicMath';
import { MusicVideo } from './MusicVideo';
import { usePanelWidth } from './PanelResize';

interface NowPlayingPanelProps {
  onOpenLyrics: () => void;
  onClose: () => void;
  onOpenArtist: (artist: string) => void;
  onEditTrack: (track: Track) => void;
}

export function NowPlayingPanel({ onOpenLyrics, onClose, onOpenArtist, onEditTrack }: NowPlayingPanelProps) {
  const detailsPanel = usePanelWidth({
    id: 'details', label: 'Resize Now Playing sidebar', side: 'right', initial: 400, min: 300, max: 580,
  });
  const { currentTrack, currentTime, isPlaying, isFullScreenOpen, setFullScreenOpen, playTrack, seek } = usePlayer();
  const { tracks, artistPortraits, toggleLikeTrack } = useLibrary();
  const [showVideo, setShowVideo] = useState(false);
  const [videoVisited, setVideoVisited] = useState(false);
  const lyricsText = currentTrack?.lyricsText ?? '';
  const lyrics = useMemo(() => parseLrcLyrics(lyricsText), [lyricsText]);
  const activeLine = findActiveLyricIndex(lyrics, currentTime);
  const firstLine = Math.max(0, activeLine - 1);
  const hasVideo = currentTrack?.format === 'MP4';
  const videoSelected = hasVideo && showVideo;
  const artist = currentTrack?.artist;
  const artistTracks = useMemo(
    () => artist ? tracks.filter((track) => track.artist === artist) : [],
    [artist, tracks],
  );
  const relatedTracks = artistTracks.filter((track) => track.id !== currentTrack?.id);
  const relatedVideos = currentTrack ? getRelatedVideos(currentTrack, tracks) : [];
  const related = (relatedVideos.length ? relatedVideos : relatedTracks).slice(0, 6);
  const artistImage = artist ? artistPortraits[artist] : undefined;
  const credits = currentTrack?.creditsText?.split(/\r?\n/).map((line) => line.trim()).filter(Boolean) ?? [];

  return (
    <aside
      aria-label="Now Playing"
      className="syro-details syro-panel-in absolute inset-0 z-20 lg:relative lg:z-auto lg:w-[var(--details-width)] lg:shrink-0"
      style={{ '--details-width': `min(${detailsPanel.width}px, 38vw)` } as React.CSSProperties}
    >
      {detailsPanel.handle}
      <div className="relative h-full overflow-y-auto overscroll-contain">
      <div className="syro-details-header sticky top-0 z-10 flex items-center justify-between gap-2 px-5 py-3">
        <h2 className="font-semibold">Now Playing</h2>
        <div className="flex items-center gap-1">
          {currentTrack && (
            <button
              type="button"
              onClick={() => setFullScreenOpen(true)}
              aria-label="Open full-screen player"
              className="rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <Maximize2 size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Now Playing panel"
            className="rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {currentTrack ? (
        <div className="relative isolate mx-auto space-y-6 px-5 pb-8">
          <div className="syro-cinema" data-video={!!videoSelected} style={{ '--art-color': currentTrack.dominantColor } as React.CSSProperties}>
            <div className="syro-cinema-poster" aria-hidden="true">
              <CoverArt src={videoSelected ? currentTrack.videoThumbnail ?? currentTrack.coverDataUrl : currentTrack.coverDataUrl}
                alt="" className="h-full w-full" rounded="" />
            </div>
            <div key={currentTrack.id} className="syro-cinema-media">
              {hasVideo && videoVisited && !isFullScreenOpen && (
                <div hidden={!videoSelected}>
                <MusicVideo audioBlobId={currentTrack.audioBlobId} title={currentTrack.title}
                  currentTime={currentTime} isPlaying={isPlaying && !!videoSelected} inlineBackdrop
                  poster={currentTrack.videoThumbnail ?? currentTrack.coverDataUrl ?? undefined} />
                </div>
              )}
              {(!videoSelected || isFullScreenOpen) && (
                <CoverArt src={currentTrack.coverDataUrl}
                  alt={currentTrack.title + ' artwork'} accentColor={currentTrack.dominantColor}
                  className="syro-cinema-art syro-track-enter" rounded="rounded-md" />
              )}
            </div>
            <div className="syro-cinema-caption">
              {hasVideo && (
                <button type="button" aria-pressed={!!videoSelected} onClick={() => { setVideoVisited(true); setShowVideo((value) => !value); }}
                  className="mb-3 flex items-center gap-2 rounded-full bg-black/75 px-3 py-2 text-xs font-semibold text-white hover:bg-black">
                  {videoSelected ? <Music2 size={15} /> : <Film size={15} />}
                  {videoSelected ? 'Switch to audio' : 'Switch to video'}
                </button>
              )}
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <h3 key={currentTrack.id} className="syro-track-enter line-clamp-2 text-[clamp(20px,2.8vh,27px)] font-semibold leading-tight tracking-tight" title={currentTrack.title}>
                    {currentTrack.title}
                  </h3>
                  <button type="button" onClick={() => onOpenArtist(currentTrack.artist)}
                    className="mt-1 text-left text-sm text-[var(--syro-secondary)] hover:underline">
                    {currentTrack.artist}
                  </button>
                </div>
                <button type="button" onClick={() => void toggleLikeTrack(currentTrack.id)}
                  aria-pressed={currentTrack.liked} aria-label={currentTrack.liked ? 'Remove from favorites' : 'Add to favorites'}
                  title="Favorites" className="rounded-full p-2 hover:bg-white/10 aria-pressed:text-[var(--accent)]">
                  <Heart size={19} fill={currentTrack.liked ? 'currentColor' : 'none'} />
                </button>
                {cloud.canEdit() && (<button type="button" onClick={() => onEditTrack(currentTrack)} aria-label="Edit track details"
                  title="Edit track details" className="rounded-full p-2 hover:bg-white/10">
                  <MoreHorizontal size={20} />
                </button>)}
              </div>
            </div>
          </div>
          <section className="syro-lyrics-preview space-y-3 rounded-lg p-4" style={{ '--art-color': currentTrack.dominantColor } as React.CSSProperties}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Lyrics</h3>
              <button type="button" onClick={onOpenLyrics} className="rounded-full px-2 py-1 text-xs hover:bg-black/10 dark:hover:bg-white/10">
                Full screen
              </button>
            </div>
            {lyrics.length ? (
              <div className="syro-lyrics-preview-lines space-y-2">
                {lyrics.slice(firstLine, firstLine + 3).map((line, index) => {
                  const active = firstLine + index === activeLine;
                  const classes = `block w-full text-left font-semibold transition-colors duration-200 ${active ? 'text-lg' : 'text-base opacity-65'}`;
                  return line.timeSec === null ? (
                    <p key={firstLine + index} className={classes}>{line.text}</p>
                  ) : (
                    <button key={firstLine + index} type="button" className={classes + ' hover:underline'}
                      aria-current={active ? 'true' : undefined} onClick={() => seek(line.timeSec!)}>
                      {line.text}
                    </button>
                  );
                })}
              </div>
            ) : <p className="text-sm opacity-75">No lyrics are attached to this track.</p>}
          </section>
          {related.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold">{relatedVideos.length ? 'Related music videos' : 'More from this artist'}</h3>
              <div className="syro-related-strip">
                {related.map((track) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => {
                      setVideoVisited(track.format === 'MP4');
                      setShowVideo(track.format === 'MP4');
                      void playTrack(track, related);
                    }}
                    className="group syro-related-item space-y-2 rounded-md text-left hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <div className="relative">
                    <CoverArt
                      src={track.videoThumbnail ?? track.coverDataUrl}
                      alt=""
                      accentColor={track.dominantColor}
                      className="aspect-video w-full"
                      rounded="rounded-lg"
                    />
                    <span className="absolute bottom-1 right-1 rounded-full bg-[var(--accent)] p-1.5 text-[var(--accent-contrast)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"><Play size={13} fill="currentColor" /></span>
                    </div>
                    <span className="block truncate text-sm font-medium">{track.title}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          <section className="flex items-center gap-3 border-t border-[var(--syro-line)] pt-4">
            {artistImage && (
              <CoverArt src={artistImage} alt="" accentColor={currentTrack.dominantColor}
                className="h-14 w-14" rounded="rounded-full" />
            )}
            <div className="min-w-0 space-y-1">
              <h3 className="text-xs font-semibold text-zinc-600 dark:text-[var(--syro-secondary)]">About the artist</h3>
              <button type="button" onClick={() => onOpenArtist(currentTrack.artist)}
                className="block text-left font-bold hover:underline">
                {currentTrack.artist}
              </button>
              <p className="text-sm text-zinc-600 dark:text-[var(--syro-secondary)]">
                {artistTracks.length} {artistTracks.length === 1 ? 'track' : 'tracks'} in your library
              </p>
            </div>
          </section>
          <section className="space-y-3 border-t border-[var(--syro-line)] pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Credits</h3>
              {cloud.canEdit() && (<button type="button" onClick={() => onEditTrack(currentTrack)}
                className="text-xs font-medium text-zinc-600 hover:underline dark:text-zinc-300">
                {credits.length ? 'Edit credits' : 'Add credits'}
              </button>)}
            </div>
            <div>
              <p className="text-sm font-semibold">{currentTrack.artist}</p>
              <p className="text-xs text-zinc-600 dark:text-[var(--syro-secondary)]">Main artist</p>
            </div>
            {credits.map((credit, index) => <p key={index} className="text-sm">{credit}</p>)}
          </section>
        </div>
      ) : (
        <p className="px-5 py-8 text-sm text-zinc-600 dark:text-[var(--syro-secondary)]">Play a song to see it here.</p>
      )}
      </div>
    </aside>
  );
}
