import * as cloud from '../cloud';
import React, { useMemo, useState } from 'react';
import { FolderPlus, Heart, Play, Plus, Shuffle } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { deriveAlbums, deriveArtists, formatHoursMinutes, getLikedTracks } from '../utils/musicMath';
import type { AppView, LibraryTab, Track } from '../types/music';
import { CoverArt } from './CoverArt';
import { TrackListHeader, TrackRow } from './TrackRow';

interface LibraryViewProps {
  initialTab?: LibraryTab;
  onNavigate: (view: AppView) => void;
  onOpenImport: () => void;
  onEditTrack: (track: Track) => void;
}

const TABS: { id: LibraryTab; label: string }[] = [
  { id: 'songs', label: 'Songs' },
  { id: 'artists', label: 'Artists' },
  { id: 'albums', label: 'Albums' },
  { id: 'playlists', label: 'Playlists' },
  { id: 'liked', label: 'Liked Music' },
];

export const LibraryView: React.FC<LibraryViewProps> = ({
  initialTab = 'songs',
  onNavigate,
  onOpenImport,
  onEditTrack,
}) => {
  const {
    tracks,
    playlists,
    playlistCovers,
    artistPortraits,
    toggleLikeTrack,
    addTrackToPlaylist,
    deleteTrack,
    createPlaylist,
  } = useLibrary();
  const { currentTrack, isPlaying, playTrack, playCollection, addToQueue, playNextInQueue } =
    usePlayer();

  const [activeTab, setActiveTab] = useState<LibraryTab>(initialTab);
  const [sortBy, setSortBy] = useState<'recent' | 'title' | 'artist' | 'plays'>('recent');
  const [newPlName, setNewPlName] = useState('');
  const [showNewPlaylist, setShowNewPlaylist] = useState(false);

  const sortedTracks = useMemo(() => {
    const base = activeTab === 'liked' ? getLikedTracks(tracks) : [...tracks];
    if (sortBy === 'title') return base.sort((a, b) => a.title.localeCompare(b.title));
    if (sortBy === 'artist') return base.sort((a, b) => a.artist.localeCompare(b.artist));
    if (sortBy === 'plays') return base.sort((a, b) => b.playCount - a.playCount);
    return base.sort((a, b) => b.addedAt - a.addedAt);
  }, [tracks, activeTab, sortBy]);

  const artists = useMemo(() => deriveArtists(tracks), [tracks]);
  const albums = useMemo(() => deriveAlbums(tracks), [tracks]);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    const pl = await createPlaylist(newPlName.trim());
    setNewPlName('');
    setShowNewPlaylist(false);
    onNavigate({ name: 'playlist', playlistId: pl.id });
  };

  return (
    <div className="px-5 md:px-8 pt-6 pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-zinc-950 dark:text-white">
            Your Library
          </h1>
          <p className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] mt-1">
            {tracks.length} songs · {artists.length} artists · {albums.length} albums ·{' '}
            {playlists.length} playlists
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNewPlaylist((v) => !v)}
            className="px-3.5 py-2 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white hover:bg-black/10 dark:hover:bg-white/15 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus size={15} />
            <span>New Playlist</span>
          </button>
          {cloud.canEdit() && (<button
            type="button"
            onClick={onOpenImport}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
          >
            <FolderPlus size={15} />
            <span>{cloud.account?'Add songs':'Import Music'}</span>
          </button>)}
        </div>
      </div>

      {showNewPlaylist && (
        <form
          onSubmit={handleCreatePlaylist}
          className="p-4 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/10 dark:border-white/10 flex flex-wrap items-center gap-3 max-w-lg"
        >
          <input
            type="text"
            value={newPlName}
            onChange={(e) => setNewPlName(e.target.value)}
            placeholder="Enter playlist title..."
            autoFocus
            className="flex-1 min-w-[180px] h-10 px-3 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          <button
            type="submit"
            className="h-10 px-4 rounded-xl text-xs font-semibold"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
          >
            Create
          </button>
          <button
            type="button"
            onClick={() => setShowNewPlaylist(false)}
            className="h-10 px-3 rounded-xl text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Tabs + Sort */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] dark:border-white/[0.06] pb-3">
        <div role="tablist" aria-label="Library sections" className="flex items-center gap-1.5 overflow-x-auto">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? ''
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

        {(activeTab === 'songs' || activeTab === 'liked') && (
          <div className="flex items-center gap-2">
            <label htmlFor="library-sort" className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
              Sort
            </label>
            <select
              id="library-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="h-8 px-2.5 rounded-lg text-xs bg-white dark:bg-[var(--syro-panel)] border border-black/10 dark:border-white/10 text-zinc-800 dark:text-zinc-200"
            >
              <option value="recent">Recently Added</option>
              <option value="title">Title A–Z</option>
              <option value="artist">Artist A–Z</option>
              <option value="plays">Most Played</option>
            </select>
            {sortedTracks.length > 0 && (
              <button
                type="button"
                onClick={() => void playCollection(sortedTracks, 0, true)}
                aria-label="Shuffle list"
                className="h-8 px-3 rounded-lg text-xs font-medium bg-black/[0.05] dark:bg-white/[0.07] text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5"
              >
                <Shuffle size={13} />
                <span>Shuffle</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tab Content: Songs or Liked */}
      {(activeTab === 'songs' || activeTab === 'liked') && (
        <div>
          {sortedTracks.length === 0 ? (
            <div className="py-16 text-center text-sm text-zinc-500 dark:text-[var(--syro-secondary)]">
              {activeTab === 'liked' ? (
                <div className="space-y-2">
                  <Heart size={28} className="mx-auto text-zinc-400" />
                  <p>No liked songs yet. Tap the heart icon on any track to save it here.</p>
                </div>
              ) : (
                <p>No songs available yet.</p>
              )}
            </div>
          ) : (
            <div className="syro-track-list">
              <TrackListHeader />
              {sortedTracks.map((tr, idx) => (
                <TrackRow
                  key={tr.id}
                  track={tr}
                  index={idx}
                  isActive={currentTrack?.id === tr.id}
                  isPlaying={isPlaying}
                  playlists={playlists}
                  onPlay={() => void playTrack(tr, sortedTracks)}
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
          )}
        </div>
      )}

      {/* Tab Content: Artists */}
      {activeTab === 'artists' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {artists.map((art) => (
            <button
              key={art.name}
              type="button"
              onClick={() => onNavigate({ name: 'artist', artistName: art.name })}
              className="p-4 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] hover:bg-zinc-50 dark:hover:bg-[var(--syro-highlight)] text-left transition-colors"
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
              <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] mt-0.5 truncate">
                {art.albumCount} {art.albumCount === 1 ? 'album' : 'albums'} · {art.trackCount}{' '}
                {art.trackCount === 1 ? 'song' : 'songs'}
              </div>
              <div className="text-[11px] text-zinc-400 dark:text-[var(--syro-muted)] mt-0.5">
                {formatHoursMinutes(art.totalListeningMs)} listened
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Tab Content: Albums */}
      {activeTab === 'albums' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {albums.map((alb) => (
            <div
              key={`${alb.name}::${alb.artist}`}
              className="group p-3.5 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] hover:bg-zinc-50 dark:hover:bg-[var(--syro-highlight)] transition-colors"
            >
              <div className="relative mb-3">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ name: 'album', albumName: alb.name, artistName: alb.artist })
                  }
                  className="w-full block"
                >
                  <CoverArt
                    src={alb.coverDataUrl}
                    alt={alb.name}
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
                  aria-label={`Play ${alb.name}`}
                  className="absolute bottom-2 right-2 w-9 h-9 rounded-full flex items-center justify-center shadow-lg opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
                >
                  <Play size={16} className="fill-current translate-x-0.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  onNavigate({ name: 'album', albumName: alb.name, artistName: alb.artist })
                }
                className="block text-left text-sm font-semibold text-zinc-900 dark:text-white truncate max-w-full hover:underline"
              >
                {alb.name}
              </button>
              <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] truncate mt-0.5">
                {alb.artist}
                {alb.year ? ` · ${alb.year}` : ''}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab Content: Playlists */}
      {activeTab === 'playlists' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => onNavigate({ name: 'playlist', playlistId: pl.id })}
              className="p-4 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] hover:bg-zinc-50 dark:hover:bg-[var(--syro-highlight)] text-left transition-colors"
            >
              <CoverArt
                src={playlistCovers.get(pl.id)}
                alt={pl.name}
                className="w-full aspect-square mb-3"
                rounded="rounded-xl"
              />
              <div className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                {pl.name}
              </div>
              <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] mt-0.5">
                {pl.trackIds.length} {pl.trackIds.length === 1 ? 'song' : 'songs'}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
