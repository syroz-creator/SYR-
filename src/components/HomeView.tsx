import React, { useMemo } from 'react';
import { Play, Pause, Plus, Disc3, Sparkles } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import {
  buildPersonalizedMixes,
  deriveAlbums,
  formatDuration,
  getMostPlayedTracks,
  getRecentlyImportedTracks,
  getRecentlyPlayedTracks,
  getRecommendedTracks,
  getTimeGreeting,
} from '../utils/musicMath';
import type { AppView, Track } from '../types/music';
import { CoverArt } from './CoverArt';
import { TrackRow } from './TrackRow';

interface HomeViewProps {
  onNavigate: (view: AppView) => void;
  onOpenImport: () => void;
  onEditTrack: (track: Track) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigate,
  onOpenImport,
  onEditTrack,
}) => {
  const { tracks, playlists, toggleLikeTrack, addTrackToPlaylist, deleteTrack } = useLibrary();
  const {
    currentTrack,
    isPlaying,
    playTrack,
    playCollection,
    togglePlayPause,
    addToQueue,
    playNextInQueue,
  } = usePlayer();

  const greeting = getTimeGreeting();
  const recentlyPlayed = useMemo(() => getRecentlyPlayedTracks(tracks, 6), [tracks]);
  const favoriteAlbums = useMemo(() => deriveAlbums(tracks).slice(0, 6), [tracks]);
  const mostPlayed = useMemo(() => getMostPlayedTracks(tracks, 5), [tracks]);
  const personalizedMixes = useMemo(() => buildPersonalizedMixes(tracks), [tracks]);
  const recentlyImported = useMemo(() => getRecentlyImportedTracks(tracks, 6), [tracks]);
  const recommended = useMemo(() => getRecommendedTracks(tracks, 6), [tracks]);

  const heroAccent =
    currentTrack?.dominantColor ??
    recentlyPlayed[0]?.dominantColor ??
    tracks[0]?.dominantColor ??
    '#1ED760';

  const jumpBackIn = recentlyPlayed.length > 0 ? recentlyPlayed : tracks.slice(0, 6);

  if (tracks.length === 0) {
    return (
      <div className="px-6 py-16 max-w-2xl mx-auto text-center">
        <div className="w-16 h-16 rounded-2xl mx-auto mb-6 flex items-center justify-center bg-zinc-200 dark:bg-white/10">
          <Disc3 size={30} className="text-[var(--accent)]" />
        </div>
        <h1 className="text-3xl font-bold text-zinc-900 dark:text-white mb-3">
          Your personal audio library awaits
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-8 leading-relaxed">
          Import MP3, FLAC, WAV, M4A, or OGG files and folders. Everything stays on your device
          with full metadata extraction, equalizer, and offline playback.
        </p>
        <button
          type="button"
          onClick={onOpenImport}
          className="px-6 py-3 rounded-xl text-sm font-semibold transition-transform active:scale-95"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
          }}
        >
          Import Music Files
        </button>
      </div>
    );
  }

  return (
    <div className="relative pb-12">
      {/* Dynamic Ambient Header Gradient */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-30 dark:opacity-35 transition-colors duration-700"
        style={{
          background: `radial-gradient(ellipse 80% 70% at 25% 0%, ${heroAccent}, transparent 75%)`,
        }}
        aria-hidden="true"
      />

      <div className="relative px-5 md:px-8 pt-6 space-y-10">
        {/* Greeting + Quick Action */}
        <section aria-labelledby="home-greeting-heading">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
            <div>
              <h1
                id="home-greeting-heading"
                className="text-2xl md:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                {greeting}
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-1">
                {tracks.length} tracks in your local collection
                <span aria-hidden="true" className="mx-1.5">·</span>
                {favoriteAlbums.length} albums
              </p>
            </div>
            <button
              type="button"
              onClick={() => void playCollection(tracks, 0, true)}
              className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-transform active:scale-95 whitespace-nowrap shrink-0"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              <Play size={14} className="fill-current" />
              <span>Shuffle Collection</span>
            </button>
          </div>

          {/* Jump Back In compact grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {jumpBackIn.slice(0, 6).map((tr) => {
              const active = currentTrack?.id === tr.id;
              return (
                <div
                  key={tr.id}
                  className="group flex items-center gap-3.5 rounded-xl bg-white/80 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.09] border border-black/[0.06] dark:border-white/[0.06] overflow-hidden pr-3 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() =>
                      active ? void togglePlayPause() : void playTrack(tr, jumpBackIn)
                    }
                    className="flex items-center gap-3.5 flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <CoverArt
                      src={tr.coverDataUrl}
                      alt={`${tr.album} cover`}
                      accentColor={tr.dominantColor}
                      className="w-16 h-16"
                      rounded="rounded-none"
                      iconSize={20}
                    />
                    <div className="min-w-0 py-1">
                      <div
                        className={`text-sm font-semibold truncate ${
                          active ? 'text-[var(--accent)]' : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {tr.title}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {tr.artist}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      active ? void togglePlayPause() : void playTrack(tr, jumpBackIn)
                    }
                    aria-label={active && isPlaying ? `Pause ${tr.title}` : `Play ${tr.title}`}
                    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shadow-sm"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                      opacity: active ? 1 : undefined,
                    }}
                  >
                    {active && isPlaying ? (
                      <Pause size={15} className="fill-current" />
                    ) : (
                      <Play size={15} className="fill-current translate-x-0.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Personalized Mixes */}
        {personalizedMixes.length > 0 && (
          <section aria-labelledby="home-mixes-heading">
            <div className="flex items-center justify-between mb-4">
              <h2
                id="home-mixes-heading"
                className="text-lg md:text-xl font-bold text-zinc-900 dark:text-white"
              >
                Made for your listening
              </h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {personalizedMixes.map((mix) => (
                <div
                  key={mix.id}
                  className="group p-3.5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] hover:bg-zinc-50 dark:hover:bg-[#191D26] transition-colors flex flex-col"
                >
                  <div className="relative mb-3">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({
                          name: 'smart-playlist',
                          smartId: mix.id.startsWith('mix-')
                            ? (mix.id as `mix-${string}`)
                            : `mix-${mix.id}`,
                        })
                      }
                      className="w-full block text-left"
                    >
                      <CoverArt
                        src={mix.coverDataUrl}
                        alt={mix.title}
                        accentColor={mix.accent}
                        className="w-full aspect-square"
                        rounded="rounded-xl"
                        iconSize={28}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const mixTracks = tracks.filter((t) => mix.trackIds.includes(t.id));
                        void playCollection(mixTracks, 0);
                      }}
                      aria-label={`Play ${mix.title}`}
                      className="absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full flex items-center justify-center shadow-lg opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus:opacity-100 transition-all"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      <Play size={17} className="fill-current translate-x-0.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'smart-playlist',
                        smartId: mix.id as `mix-${string}`,
                      })
                    }
                    className="text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate hover:underline"
                  >
                    {mix.title}
                  </button>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                    {mix.subtitle}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Favorite Albums */}
        {favoriteAlbums.length > 0 && (
          <section aria-labelledby="home-albums-heading">
            <div className="flex items-center justify-between mb-4">
              <h2
                id="home-albums-heading"
                className="text-lg md:text-xl font-bold text-zinc-900 dark:text-white"
              >
                Favorite albums
              </h2>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'library', tab: 'albums' })}
                className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              >
                View all
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
              {favoriteAlbums.map((alb) => (
                <div
                  key={`${alb.name}::${alb.artist}`}
                  className="group p-3 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] hover:bg-zinc-50 dark:hover:bg-[#191D26] transition-colors"
                >
                  <div className="relative mb-3">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate({
                          name: 'album',
                          albumName: alb.name,
                          artistName: alb.artist,
                        })
                      }
                      className="w-full block"
                    >
                      <CoverArt
                        src={alb.coverDataUrl}
                        alt={`${alb.name} cover`}
                        accentColor={alb.dominantColor}
                        className="w-full aspect-square"
                        rounded="rounded-xl"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const albTracks = tracks.filter(
                          (t) => t.album === alb.name && t.artist === alb.artist,
                        );
                        void playCollection(albTracks, 0);
                      }}
                      aria-label={`Play album ${alb.name}`}
                      className="absolute bottom-2 right-2 w-9 h-9 rounded-full flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      <Play size={16} className="fill-current translate-x-0.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({
                        name: 'album',
                        albumName: alb.name,
                        artistName: alb.artist,
                      })
                    }
                    className="block text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate max-w-full hover:underline"
                  >
                    {alb.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'artist', artistName: alb.artist })}
                    className="block text-left text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-full hover:underline mt-0.5"
                  >
                    {alb.artist}
                    {alb.year ? ` · ${alb.year}` : ''}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Two-column Split: Most Played Songs + Recommended */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8">
          <section aria-labelledby="home-most-played-heading">
            <div className="flex items-center justify-between mb-3">
              <h2
                id="home-most-played-heading"
                className="text-lg md:text-xl font-bold text-zinc-900 dark:text-white"
              >
                Most played songs
              </h2>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'smart-playlist', smartId: 'most-played' })}
                className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              >
                Open playlist
              </button>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] p-2">
              {(mostPlayed.length > 0 ? mostPlayed : tracks.slice(0, 5)).map((tr, i, arr) => (
                <TrackRow
                  key={tr.id}
                  track={tr}
                  index={i}
                  isActive={currentTrack?.id === tr.id}
                  isPlaying={isPlaying}
                  playlists={playlists}
                  onPlay={() => void playTrack(tr, arr)}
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

          <section aria-labelledby="home-recommended-heading">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles size={17} className="text-[var(--accent)]" />
                <h2
                  id="home-recommended-heading"
                  className="text-lg md:text-xl font-bold text-zinc-900 dark:text-white"
                >
                  Recommended from your library
                </h2>
              </div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] p-2">
              {recommended.slice(0, 5).map((tr, i, arr) => (
                <TrackRow
                  key={tr.id}
                  track={tr}
                  index={i}
                  isActive={currentTrack?.id === tr.id}
                  isPlaying={isPlaying}
                  playlists={playlists}
                  onPlay={() => void playTrack(tr, arr)}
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
        </div>

        {/* Recently Imported & Custom Playlists */}
        <section aria-labelledby="home-imported-heading">
          <div className="flex items-center justify-between mb-4">
            <h2
              id="home-imported-heading"
              className="text-lg md:text-xl font-bold text-zinc-900 dark:text-white"
            >
              Recently imported
            </h2>
            <button
              type="button"
              onClick={onOpenImport}
              className="text-xs font-medium flex items-center gap-1 text-[var(--accent)] hover:underline"
            >
              <Plus size={14} />
              <span>Add files</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {recentlyImported.map((tr) => (
              <button
                key={tr.id}
                type="button"
                onClick={() => void playTrack(tr, recentlyImported)}
                className="group p-3 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] hover:bg-zinc-50 dark:hover:bg-[#191D26] text-left transition-colors"
              >
                <CoverArt
                  src={tr.coverDataUrl}
                  alt={`${tr.title} artwork`}
                  accentColor={tr.dominantColor}
                  className="w-full aspect-square mb-2.5"
                  rounded="rounded-xl"
                />
                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {tr.title}
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                  {tr.artist} · {formatDuration(tr.duration)}
                </div>
              </button>
            ))}
          </div>
        </section>

        {playlists.length > 0 && (
          <section aria-labelledby="home-playlists-heading">
            <div className="flex items-center justify-between mb-4">
              <h2
                id="home-playlists-heading"
                className="text-lg md:text-xl font-bold text-zinc-900 dark:text-white"
              >
                Your playlists
              </h2>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'library', tab: 'playlists' })}
                className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              >
                Manage playlists
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => onNavigate({ name: 'playlist', playlistId: pl.id })}
                  className="p-3.5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] hover:bg-zinc-50 dark:hover:bg-[#191D26] text-left flex items-center gap-3.5 transition-colors"
                >
                  <CoverArt
                    src={pl.coverDataUrl}
                    alt={`${pl.name} cover`}
                    className="w-16 h-16"
                    rounded="rounded-xl"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {pl.name}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {pl.trackIds.length} {pl.trackIds.length === 1 ? 'song' : 'songs'}
                    </div>
                    {pl.description && (
                      <p className="text-xs text-zinc-400 dark:text-zinc-500 truncate mt-0.5">
                        {pl.description}
                      </p>
                    )}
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
