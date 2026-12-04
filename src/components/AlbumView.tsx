import React, { useMemo } from 'react';
import { ArrowLeft, Play, Shuffle } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { formatDuration } from '../utils/musicMath';
import type { AppView, Track } from '../types/music';
import { CoverArt } from './CoverArt';
import { TrackRow } from './TrackRow';

interface AlbumViewProps {
  albumName: string;
  artistName?: string;
  onNavigate: (view: AppView) => void;
  onEditTrack: (track: Track) => void;
}

export const AlbumView: React.FC<AlbumViewProps> = ({
  albumName,
  artistName,
  onNavigate,
  onEditTrack,
}) => {
  const { tracks, playlists, toggleLikeTrack, addTrackToPlaylist, deleteTrack } = useLibrary();
  const { currentTrack, isPlaying, playTrack, playCollection, addToQueue, playNextInQueue } =
    usePlayer();

  const albumTracks = useMemo(() => {
    return tracks
      .filter((t) => {
        const albumMatch = t.album.toLowerCase() === albumName.toLowerCase();
        if (!artistName) return albumMatch;
        return albumMatch && t.artist.toLowerCase() === artistName.toLowerCase();
      })
      .sort((a, b) => (a.trackNumber ?? 999) - (b.trackNumber ?? 999) || a.title.localeCompare(b.title));
  }, [tracks, albumName, artistName]);

  const lead = albumTracks[0];
  const displayArtist = artistName ?? lead?.artist ?? 'Various Artists';
  const releaseYear = albumTracks.find((t) => t.year !== null)?.year ?? null;
  const totalSec = albumTracks.reduce((sum, t) => sum + t.duration, 0);
  const accentColor = lead?.dominantColor ?? '#3B82F6';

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
          onClick={() => onNavigate({ name: 'library', tab: 'albums' })}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
        >
          <ArrowLeft size={15} />
          <span>Back to Albums</span>
        </button>

        {/* Album Hero */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
          <CoverArt
            src={lead?.coverDataUrl ?? null}
            alt={`${albumName} cover`}
            accentColor={accentColor}
            className="w-40 h-40 md:w-48 md:h-48 shadow-2xl shrink-0"
            rounded="rounded-2xl"
          />

          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">Album</div>
            <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white">
              {albumName}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 mt-3">
              <button
                type="button"
                onClick={() => onNavigate({ name: 'artist', artistName: displayArtist })}
                className="font-semibold text-zinc-900 dark:text-zinc-100 hover:underline"
              >
                {displayArtist}
              </button>
              {releaseYear && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-nums">{releaseYear}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums">
                {albumTracks.length} {albumTracks.length === 1 ? 'track' : 'tracks'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums">{formatDuration(totalSec)}</span>
            </div>

            <div className="flex items-center gap-3 mt-5">
              <button
                type="button"
                onClick={() => void playCollection(albumTracks, 0, false)}
                disabled={albumTracks.length === 0}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
              >
                <Play size={15} className="fill-current" />
                <span>Play Album</span>
              </button>
              <button
                type="button"
                onClick={() => void playCollection(albumTracks, 0, true)}
                disabled={albumTracks.length === 0}
                className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-2 disabled:opacity-50"
              >
                <Shuffle size={15} />
                <span>Shuffle</span>
              </button>
            </div>
          </div>
        </div>

        {/* Tracklist */}
        <div className="rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] p-2">
          {albumTracks.map((tr, i) => (
            <TrackRow
              key={tr.id}
              track={tr}
              index={i}
              isActive={currentTrack?.id === tr.id}
              isPlaying={isPlaying}
              playlists={playlists}
              onPlay={() => void playTrack(tr, albumTracks)}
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
      </div>
    </div>
  );
};
