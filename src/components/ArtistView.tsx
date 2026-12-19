import * as cloud from '../cloud';
import React, { useMemo, useRef } from 'react';
import { ArrowLeft, Camera, Play, Shuffle } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { deriveAlbums, formatHoursMinutes } from '../utils/musicMath';
import type { AppView, Track } from '../types/music';
import { CoverArt } from './CoverArt';
import { TrackRow } from './TrackRow';

interface ArtistViewProps {
  artistName: string;
  onNavigate: (view: AppView) => void;
  onEditTrack: (track: Track) => void;
}

export const ArtistView: React.FC<ArtistViewProps> = ({
  artistName,
  onNavigate,
  onEditTrack,
}) => {
  const {
    tracks,
    playlists,
    artistPortraits,
    setArtistPortrait,
    toggleLikeTrack,
    addTrackToPlaylist,
    deleteTrack,
  } = useLibrary();
  const { currentTrack, isPlaying, playTrack, playCollection, addToQueue, playNextInQueue } =
    usePlayer();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const artistTracks = useMemo(
    () =>
      tracks
        .filter((t) => t.artist.toLowerCase() === artistName.toLowerCase())
        .sort((a, b) => b.playCount - a.playCount || a.title.localeCompare(b.title)),
    [tracks, artistName],
  );

  const artistAlbums = useMemo(() => deriveAlbums(artistTracks), [artistTracks]);

  const totalListeningMs = useMemo(
    () => artistTracks.reduce((sum, t) => sum + t.totalListeningMs, 0),
    [artistTracks],
  );
  const totalPlays = useMemo(
    () => artistTracks.reduce((sum, t) => sum + t.playCount, 0),
    [artistTracks],
  );

  const heroImage =
    artistPortraits[artistName] ?? null;
  const accentColor = artistTracks[0]?.dominantColor ?? '#3B82F6';

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        void setArtistPortrait(artistName, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="relative pb-12">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-30"
        style={{
          background: `radial-gradient(ellipse 80% 70% at 25% 0%, ${accentColor}, transparent 75%)`,
        }}
        aria-hidden="true"
      />

      <div className="relative px-5 md:px-8 pt-6 space-y-8">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'library', tab: 'artists' })}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-[var(--syro-secondary)] hover:text-zinc-900 dark:hover:text-white"
        >
          <ArrowLeft size={15} />
          <span>Back to Artists</span>
        </button>

        {/* Artist Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
          <div className="relative group shrink-0">
            <CoverArt
              src={heroImage}
              alt={artistName}
              accentColor={accentColor}
              className="w-36 h-36 md:w-44 md:h-44 shadow-xl"
              rounded="rounded-full"
            />
            {!cloud.account && (<button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={`Change photo for ${artistName}`}
              className="absolute bottom-1 right-1 w-9 h-9 rounded-full bg-black/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Camera size={16} />
            </button>)}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-zinc-500 dark:text-[var(--syro-secondary)] mb-1">
              Artist Profile
            </div>
            <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white">
              {artistName}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-[var(--syro-secondary)] mt-3 font-mono-nums">
              <span>{artistTracks.length} imported tracks</span>
              <span aria-hidden="true">·</span>
              <span>{artistAlbums.length} albums</span>
              <span aria-hidden="true">·</span>
              <span>{totalPlays} plays</span>
              <span aria-hidden="true">·</span>
              <span>{formatHoursMinutes(totalListeningMs)} total listening time</span>
            </div>

            <div className="flex items-center gap-3 mt-5">
              <button
                type="button"
                onClick={() => void playCollection(artistTracks, 0, false)}
                disabled={artistTracks.length === 0}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
              >
                <Play size={15} className="fill-current" />
                <span>Play All</span>
              </button>
              <button
                type="button"
                onClick={() => void playCollection(artistTracks, 0, true)}
                disabled={artistTracks.length === 0}
                className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-2 disabled:opacity-50"
              >
                <Shuffle size={15} />
                <span>Shuffle</span>
              </button>
            </div>
          </div>
        </div>

        {/* Popular Tracks */}
        <section>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-3">
            Popular tracks
          </h2>
          <div className="rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] p-2">
            {artistTracks.map((tr, i) => (
              <TrackRow
                key={tr.id}
                track={tr}
                index={i}
                isActive={currentTrack?.id === tr.id}
                isPlaying={isPlaying}
                playlists={playlists}
                onPlay={() => void playTrack(tr, artistTracks)}
                onToggleLike={() => void toggleLikeTrack(tr.id)}
                onArtistClick={(artist) => onNavigate({ name: 'artist', artistName: artist })}
                onAlbumClick={(album, artist) =>
                  onNavigate({ name: 'album', albumName: album, artistName: artist })
                }
                onAddToQueue={() => addToQueue(tr)}
                onPlayNext={() => playNextInQueue(tr)}
                onAddToPlaylist={(plId) => void addTrackToPlaylist(plId, tr.id)}
                onEditMetadata={() => onEditTrack(tr)}
                onDeleteTrack={() => void deleteTrack(tr.id)}
              />
            ))}
          </div>
        </section>

        {/* Albums */}
        {artistAlbums.length > 0 && (
          <section>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-3">
              Imported albums
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {artistAlbums.map((alb) => (
                <button
                  key={alb.name}
                  type="button"
                  onClick={() =>
                    onNavigate({ name: 'album', albumName: alb.name, artistName: alb.artist })
                  }
                  className="p-3.5 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] hover:bg-zinc-50 dark:hover:bg-[var(--syro-highlight)] text-left transition-colors"
                >
                  <CoverArt
                    src={alb.coverDataUrl}
                    alt={alb.name}
                    accentColor={alb.dominantColor}
                    className="w-full aspect-square mb-3"
                    rounded="rounded-xl"
                  />
                  <div className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                    {alb.name}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] mt-0.5">
                    {alb.year ?? 'Release'} · {alb.trackCount}{' '}
                    {alb.trackCount === 1 ? 'track' : 'tracks'}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
