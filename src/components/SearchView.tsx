import React, { useMemo, useState } from 'react';
import { Clock, Play, Search, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { searchLibrary } from '../utils/musicMath';
import type { AppView, SearchFilter, Track } from '../types/music';
import { CoverArt } from './CoverArt';
import { TrackListHeader, TrackRow } from './TrackRow';

interface SearchViewProps {
  initialQuery?: string;
  onNavigate: (view: AppView) => void;
  onEditTrack: (track: Track) => void;
}

const FILTER_TABS: { id: SearchFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'songs', label: 'Songs' },
  { id: 'videos', label: 'Music videos' },
  { id: 'artists', label: 'Artists' },
  { id: 'albums', label: 'Albums' },
  { id: 'playlists', label: 'Playlists' },
  { id: 'genres', label: 'Genres' },
];

export const SearchView: React.FC<SearchViewProps> = ({ initialQuery = '', onNavigate, onEditTrack }) => {
  const {
    tracks,
    playlists,
    playlistCovers,
    recentSearches,
    artistPortraits,
    addRecentSearch,
    clearRecentSearches,
    toggleLikeTrack,
    addTrackToPlaylist,
    deleteTrack,
  } = useLibrary();
  const { currentTrack, isPlaying, playTrack, playCollection, addToQueue, playNextInQueue } =
    usePlayer();

  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<SearchFilter>('all');

  const results = useMemo(() => searchLibrary(query, tracks, playlists), [query, tracks, playlists]);

  // Instant suggestions based on titles, artists, albums, genres
  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const pool = new Set<string>();
    for (const t of tracks) {
      if (t.title.toLowerCase().includes(q)) pool.add(t.title);
      if (t.artist.toLowerCase().includes(q)) pool.add(t.artist);
      if (t.album.toLowerCase().includes(q)) pool.add(t.album);
      if (t.genre.toLowerCase().includes(q)) pool.add(t.genre);
    }
    return [...pool].slice(0, 5);
  }, [query, tracks]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      void addRecentSearch(query.trim());
    }
  };

  const hasQuery = query.trim().length > 0;
  const videos = results.songs.filter((track) => track.format === 'MP4');
  const songs = results.songs.filter((track) => track.format !== 'MP4');
  const resultCounts = { ...results, songs, videos };
  const totalMatches = filter === 'all'
    ? results.songs.length + results.artists.length + results.albums.length + results.playlists.length + results.genres.length
    : resultCounts[filter].length;

  return (
    <div className="px-5 md:px-8 pt-6 pb-12 space-y-6">
      {/* Search Bar */}
      <div className="max-w-3xl">
        <h1 className="text-2xl md:text-3xl font-bold text-zinc-950 dark:text-white mb-4">
          Search Library
        </h1>
        <form onSubmit={handleSubmit} className="relative">
          <Search
            size={18}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs, artists, albums, playlists, or genres..."
            aria-label="Search library"
            className="w-full h-12 pl-11 pr-11 rounded-2xl bg-white dark:bg-[#14171F] border border-black/10 dark:border-white/10 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
            >
              <X size={16} />
            </button>
          )}
        </form>

        {/* Instant suggestions */}
        {hasQuery && suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">Suggestions:</span>
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setQuery(s);
                  void addRecentSearch(s);
                }}
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-[var(--accent)] px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.06]"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Search result filters"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'text-black'
                  : 'bg-black/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
              }`}
              style={
                active
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                  : undefined
              }
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Empty Query: Recent Searches + Genre Browser */}
      {!hasQuery && filter === 'all' && (
        <div className="space-y-8">
          {recentSearches.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                  <Clock size={16} className="text-zinc-400" />
                  <span>Recent searches</span>
                </h2>
                <button
                  type="button"
                  onClick={() => void clearRecentSearches()}
                  className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                >
                  Clear recent
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setQuery(item)}
                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.07] dark:border-white/[0.07] text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:border-[var(--accent)] transition-colors"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-white mb-3">
              Browse by genre
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {results.genres.map((g) => (
                <button
                  key={g.name}
                  type="button"
                  onClick={() => {
                    setQuery(g.name);
                    setFilter('songs');
                    void addRecentSearch(g.name);
                  }}
                  className="p-4 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] hover:border-[var(--accent)] text-left transition-colors"
                >
                  <div className="text-base font-bold text-zinc-900 dark:text-white truncate">
                    {g.name}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] mt-1">
                    {g.count} {g.count === 1 ? 'track' : 'tracks'}
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Results */}
      {(hasQuery || filter !== 'all') && (
        <div className="space-y-8">
          {totalMatches === 0 && (
            <div className="py-12 text-center text-sm text-zinc-500 dark:text-[var(--syro-secondary)]">
              No matches found for &ldquo;{query}&rdquo; in your imported library.
            </div>
          )}

          {([{ type: 'songs', label: 'Songs', items: songs }, { type: 'videos', label: 'Music videos', items: videos }] as const)
            .filter(({ type, items }) => items.length && (filter === 'all' || filter === type))
            .map(({ type, label, items }) => (
            <section key={type}>
              <h2 className="mb-3 text-lg font-semibold">{label} ({items.length})</h2>
              <div className="syro-track-list">
                <TrackListHeader />
                {items.map((tr, i, arr) => (
                  <TrackRow
                    key={tr.id}
                    track={tr}
                    index={i}
                    isActive={currentTrack?.id === tr.id}
                    isPlaying={isPlaying}
                    playlists={playlists}
                    onPlay={() => {
                      if (query.trim()) void addRecentSearch(query.trim());
                      void playTrack(tr, arr);
                    }}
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
          ))}

          {(filter === 'all' || filter === 'artists') && results.artists.length > 0 && (
            <section>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-white mb-3">
                Artists ({results.artists.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {results.artists.map((art) => (
                  <button
                    key={art.name}
                    type="button"
                    onClick={() => onNavigate({ name: 'artist', artistName: art.name })}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] hover:bg-zinc-50 dark:hover:bg-[var(--syro-highlight)] text-left transition-colors"
                  >
                    <CoverArt
                      src={artistPortraits[art.name]}
                      alt={art.name}
                      accentColor={art.dominantColor}
                      className="w-full aspect-square mb-3"
                      rounded="rounded-full"
                    />
                    <div className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                      {art.name}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] mt-0.5">
                      {art.trackCount} {art.trackCount === 1 ? 'track' : 'tracks'}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {(filter === 'all' || filter === 'albums') && results.albums.length > 0 && (
            <section>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-white mb-3">
                Albums ({results.albums.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {results.albums.map((alb) => (
                  <button
                    key={`${alb.name}::${alb.artist}`}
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
                    <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] truncate mt-0.5">
                      {alb.artist}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {(filter === 'all' || filter === 'playlists') && results.playlists.length > 0 && (
            <section>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-white mb-3">
                Playlists ({results.playlists.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {results.playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => onNavigate({ name: 'playlist', playlistId: pl.id })}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] hover:bg-zinc-50 dark:hover:bg-[var(--syro-highlight)] text-left flex items-center gap-3"
                  >
                    <CoverArt src={playlistCovers.get(pl.id)} alt={pl.name} className="w-14 h-14" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                        {pl.name}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
                        {pl.trackIds.length} songs
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {(filter === 'all' || filter === 'genres') && results.genres.length > 0 && (
            <section>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-white mb-3">
                Genres ({results.genres.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {results.genres.map((g) => (
                  <button
                    key={g.name}
                    type="button"
                    onClick={() => void playCollection(g.tracks, 0)}
                    className="p-4 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] hover:border-[var(--accent)] text-left flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                        {g.name}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
                        {g.count} {g.count === 1 ? 'track' : 'tracks'}
                      </div>
                    </div>
                    <Play size={16} className="text-[var(--accent)] shrink-0 fill-current" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
