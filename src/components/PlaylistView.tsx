import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Download,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import {
  buildPersonalizedMixes,
  exportPlaylistM3U,
  formatDuration,
  getLikedTracks,
  getMostPlayedTracks,
  getRecentlyPlayedTracks,
} from '../utils/musicMath';
import type { AppView, Track } from '../types/music';
import { CoverArt } from './CoverArt';
import { TrackRow } from './TrackRow';

interface PlaylistViewProps {
  mode: 'custom' | 'smart';
  playlistId?: string;
  smartId?: 'liked' | 'recent' | 'most-played' | `mix-${string}`;
  onNavigate: (view: AppView) => void;
  onEditTrack: (track: Track) => void;
}

export const PlaylistView: React.FC<PlaylistViewProps> = ({
  mode,
  playlistId,
  smartId,
  onNavigate,
  onEditTrack,
}) => {
  const {
    tracks,
    playlists,
    toggleLikeTrack,
    updatePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    reorderPlaylistTracks,
    deleteTrack,
  } = useLibrary();
  const { currentTrack, isPlaying, playTrack, playCollection, addToQueue, playNextInQueue } =
    usePlayer();

  const [searchFilter, setSearchFilter] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [showAddSongs, setShowAddSongs] = useState(false);
  const [addSongQuery, setAddSongQuery] = useState('');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const trackMap = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const customPlaylist = useMemo(
    () => (mode === 'custom' ? playlists.find((p) => p.id === playlistId) ?? null : null),
    [mode, playlists, playlistId],
  );

  const smartMeta = useMemo(() => {
    if (mode !== 'smart' || !smartId) return null;
    if (smartId === 'liked') {
      const list = getLikedTracks(tracks);
      return {
        title: 'Liked Songs',
        description: 'Every track you have favorited across your personal library.',
        coverDataUrl: list[0]?.coverDataUrl ?? null,
        accent: '#F43F5E',
        tracks: list,
      };
    }
    if (smartId === 'recent') {
      const list = getRecentlyPlayedTracks(tracks, 30);
      return {
        title: 'Recently Played',
        description: 'Your latest listening sessions in chronological order.',
        coverDataUrl: list[0]?.coverDataUrl ?? null,
        accent: '#3B82F6',
        tracks: list,
      };
    }
    if (smartId === 'most-played') {
      const list = getMostPlayedTracks(tracks, 30);
      return {
        title: 'Most Played',
        description: 'Your all-time highest rotation tracks.',
        coverDataUrl: list[0]?.coverDataUrl ?? null,
        accent: '#F59E0B',
        tracks: list,
      };
    }
    const mixes = buildPersonalizedMixes(tracks);
    const mix = mixes.find((m) => m.id === smartId) ?? mixes[0];
    if (!mix) return null;
    const list = mix.trackIds.map((id) => trackMap.get(id)).filter((t): t is Track => Boolean(t));
    return {
      title: mix.title,
      description: mix.subtitle,
      coverDataUrl: mix.coverDataUrl,
      accent: mix.accent,
      tracks: list,
    };
  }, [mode, smartId, tracks, trackMap]);

  if (mode === 'custom' && !customPlaylist) {
    return (
      <div className="p-8 text-center text-sm text-zinc-500">
        Playlist not found.{' '}
        <button
          type="button"
          onClick={() => onNavigate({ name: 'library', tab: 'playlists' })}
          className="text-[var(--accent)] underline"
        >
          Return to playlists
        </button>
      </div>
    );
  }

  const playlistTracks: Track[] =
    mode === 'custom' && customPlaylist
      ? customPlaylist.trackIds
          .map((id) => trackMap.get(id))
          .filter((t): t is Track => Boolean(t))
      : smartMeta?.tracks ?? [];

  const filteredTracks = searchFilter.trim()
    ? playlistTracks.filter(
        (t) =>
          t.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
          t.artist.toLowerCase().includes(searchFilter.toLowerCase()) ||
          t.album.toLowerCase().includes(searchFilter.toLowerCase()),
      )
    : playlistTracks;

  const totalDuration = playlistTracks.reduce((sum, t) => sum + t.duration, 0);
  const title = mode === 'custom' ? customPlaylist!.name : smartMeta?.title ?? 'Smart Playlist';
  const description = mode === 'custom' ? customPlaylist!.description : smartMeta?.description ?? '';
  const coverUrl =
    mode === 'custom'
      ? customPlaylist!.coverDataUrl ?? playlistTracks[0]?.coverDataUrl ?? null
      : smartMeta?.coverDataUrl ?? null;
  const accentColor =
    mode === 'custom'
      ? playlistTracks[0]?.dominantColor ?? '#1ED760'
      : smartMeta?.accent ?? '#1ED760';

  const handleStartEdit = () => {
    if (!customPlaylist) return;
    setEditName(customPlaylist.name);
    setEditDesc(customPlaylist.description);
    setIsEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPlaylist || !editName.trim()) return;
    await updatePlaylist(customPlaylist.id, {
      name: editName.trim(),
      description: editDesc.trim(),
    });
    setIsEditing(false);
  };

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !customPlaylist) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        void updatePlaylist(customPlaylist.id, { coverDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportM3U = () => {
    if (!customPlaylist) return;
    const m3u = exportPlaylistM3U(customPlaylist, tracks);
    const blob = new Blob([m3u], { type: 'audio/x-mpegurl' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${customPlaylist.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.m3u8`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const candidateTracksToAdd = tracks.filter((t) => {
    if (!addSongQuery.trim()) return true;
    const q = addSongQuery.toLowerCase();
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q)
    );
  });

  return (
    <div className="relative pb-12">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-30"
        style={{
          background: `radial-gradient(ellipse 80% 70% at 25% 0%, ${accentColor}, transparent 75%)`,
        }}
        aria-hidden="true"
      />

      <div className="relative px-5 md:px-8 pt-6 space-y-6">
        {/* Playlist Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
          <div className="relative group shrink-0">
            <CoverArt
              src={coverUrl}
              alt={`${title} cover`}
              accentColor={accentColor}
              className="w-40 h-40 md:w-48 md:h-48 shadow-2xl"
              rounded="rounded-2xl"
            />
            {mode === 'custom' && (
              <>
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  aria-label="Upload custom playlist cover"
                  className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-black/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                >
                  <Camera size={16} />
                </button>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
              </>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              {mode === 'custom' ? 'Playlist' : 'Smart Playlist'}
            </div>

            {!isEditing ? (
              <>
                <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-zinc-950 dark:text-white">
                  {title}
                </h1>
                {description && (
                  <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-2 max-w-2xl">
                    {description}
                  </p>
                )}
              </>
            ) : (
              <form onSubmit={handleSaveEdit} className="space-y-2.5 max-w-lg mt-1">
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  aria-label="Playlist name"
                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#13161D] border border-black/15 dark:border-white/15 text-sm font-semibold text-zinc-900 dark:text-white"
                />
                <input
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Add a description..."
                  aria-label="Playlist description"
                  className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#13161D] border border-black/15 dark:border-white/15 text-xs text-zinc-900 dark:text-white"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-3 py-1.5 rounded-lg text-xs text-zinc-500"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 mt-3 font-mono-nums">
              <span>
                {playlistTracks.length} {playlistTracks.length === 1 ? 'song' : 'songs'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatDuration(totalDuration)} total</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => void playCollection(playlistTracks, 0, false)}
                disabled={playlistTracks.length === 0}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
              >
                <Play size={15} className="fill-current" />
                <span>Play</span>
              </button>
              <button
                type="button"
                onClick={() => void playCollection(playlistTracks, 0, true)}
                disabled={playlistTracks.length === 0}
                className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-2 disabled:opacity-50"
              >
                <Shuffle size={15} />
                <span>Shuffle</span>
              </button>

              {mode === 'custom' && customPlaylist && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowAddSongs((v) => !v)}
                    className="px-3.5 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-1.5"
                  >
                    <Plus size={15} />
                    <span>Add Songs</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    aria-label="Edit playlist details"
                    className="px-3.5 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-1.5"
                  >
                    <Pencil size={14} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportM3U}
                    aria-label="Export playlist as M3U8"
                    className="px-3.5 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-1.5"
                  >
                    <Download size={14} />
                    <span>Export M3U</span>
                  </button>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      aria-label={`Delete playlist ${customPlaylist.name}`}
                      className="px-3 py-2.5 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center gap-1.5"
                    >
                      <Trash2 size={14} />
                      <span>Delete</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5 bg-red-500/10 px-2.5 py-1.5 rounded-xl">
                      <button
                        type="button"
                        onClick={async () => {
                          await deletePlaylist(customPlaylist.id);
                          onNavigate({ name: 'library', tab: 'playlists' });
                        }}
                        className="text-xs font-semibold text-red-600 dark:text-red-400"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="text-xs text-zinc-500 px-1"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Search inside playlist */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
            />
            <input
              type="search"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter in playlist..."
              aria-label="Search within playlist"
              className="w-full h-9 pl-9 pr-8 rounded-xl bg-white dark:bg-[#13161D] border border-black/10 dark:border-white/10 text-xs text-zinc-900 dark:text-white"
            />
            {searchFilter && (
              <button
                type="button"
                onClick={() => setSearchFilter('')}
                aria-label="Clear playlist filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400"
              >
                <X size={14} />
              </button>
            )}
          </div>
          {mode === 'custom' && !searchFilter && playlistTracks.length > 1 && (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Drag rows or use arrows to reorder tracks
            </span>
          )}
        </div>

        {/* Add Songs Drawer */}
        {showAddSongs && mode === 'custom' && customPlaylist && (
          <div className="rounded-2xl bg-white dark:bg-[#13161D] border border-black/10 dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Add songs from your library
              </h3>
              <button
                type="button"
                onClick={() => setShowAddSongs(false)}
                aria-label="Close add songs panel"
                className="text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
            <input
              type="search"
              value={addSongQuery}
              onChange={(e) => setAddSongQuery(e.target.value)}
              placeholder="Find songs to add..."
              className="w-full h-9 px-3 rounded-xl bg-zinc-100 dark:bg-white/[0.06] text-xs text-zinc-900 dark:text-white"
            />
            <div className="max-h-56 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.05]">
              {candidateTracksToAdd.map((tr) => (
                <div key={tr.id} className="flex items-center justify-between py-2 gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CoverArt src={tr.coverDataUrl} alt={tr.title} className="w-9 h-9" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-zinc-900 dark:text-white truncate">
                        {tr.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate">{tr.artist}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void addTrackToPlaylist(customPlaylist.id, tr.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] hover:bg-[var(--accent)] hover:text-black transition-colors shrink-0"
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tracklist */}
        {filteredTracks.length === 0 ? (
          <div className="py-14 text-center text-sm text-zinc-500 dark:text-zinc-400 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
            {playlistTracks.length === 0
              ? 'This playlist has no songs yet.'
              : 'No songs match your filter.'}
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] p-2 space-y-0.5">
            {filteredTracks.map((tr, i) => {
              const canReorder = mode === 'custom' && customPlaylist && !searchFilter;
              return (
                <div key={`${tr.id}-${i}`} className="flex items-center gap-1">
                  <div className="flex-1 min-w-0">
                    <TrackRow
                      track={tr}
                      index={i}
                      isActive={currentTrack?.id === tr.id}
                      isPlaying={isPlaying}
                      playlists={playlists}
                      draggable={Boolean(canReorder)}
                      onDragStart={() => setDragIdx(i)}
                      onDragOver={(e) => {
                        if (canReorder) e.preventDefault();
                      }}
                      onDrop={() => {
                        if (canReorder && dragIdx !== null && dragIdx !== i && customPlaylist) {
                          void reorderPlaylistTracks(customPlaylist.id, dragIdx, i);
                        }
                        setDragIdx(null);
                      }}
                      onPlay={() => void playTrack(tr, filteredTracks)}
                      onToggleLike={() => void toggleLikeTrack(tr.id)}
                      onArtistClick={(artist) =>
                        onNavigate({ name: 'artist', artistName: artist })
                      }
                      onAlbumClick={(album, artist) =>
                        onNavigate({ name: 'album', albumName: album, artistName: artist })
                      }
                      onAddToQueue={() => addToQueue(tr)}
                      onPlayNext={() => playNextInQueue(tr)}
                      onAddToPlaylist={(plId) => void addTrackToPlaylist(plId, tr.id)}
                      onEditMetadata={() => onEditTrack(tr)}
                      onRemoveFromPlaylist={
                        mode === 'custom' && customPlaylist && !searchFilter
                          ? () => void removeTrackFromPlaylist(customPlaylist.id, i)
                          : undefined
                      }
                      onDeleteTrack={() => void deleteTrack(tr.id)}
                    />
                  </div>
                  {canReorder && customPlaylist && (
                    <div className="hidden sm:flex items-center gap-0.5 pr-1">
                      <button
                        type="button"
                        disabled={i === 0}
                        onClick={() => void reorderPlaylistTracks(customPlaylist.id, i, i - 1)}
                        aria-label={`Move ${tr.title} up`}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={i === filteredTracks.length - 1}
                        onClick={() => void reorderPlaylistTracks(customPlaylist.id, i, i + 1)}
                        aria-label={`Move ${tr.title} down`}
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25"
                      >
                        <ArrowDown size={13} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
