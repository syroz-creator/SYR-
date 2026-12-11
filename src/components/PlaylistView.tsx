import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Ellipsis,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,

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
import { artworkPalette, CoverArt, MixArtwork } from './CoverArt';
import { PlaylistCoverEditor } from './PlaylistCoverEditor';
import { extractDominantColor } from '../utils/synthAudio';
import { PlaybackMenu } from './PlaybackMenu';
import { TrackListHeader, TrackRow } from './TrackRow';

const playlistCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

interface PlaylistViewProps {
  mode: 'custom' | 'smart';
  playlistId?: string;
  owner?: string;
  onShowNowPlaying?: () => void;
  smartId?: 'liked' | 'recent' | 'most-played' | `mix-${string}`;
  onNavigate: (view: AppView) => void;
  onEditTrack: (track: Track) => void;
}

export const PlaylistView: React.FC<PlaylistViewProps> = ({
  mode,
  playlistId,
  owner,
  onShowNowPlaying,
  smartId,
  onNavigate,
  onEditTrack,
}) => {
  const {
    tracks,
    playlists,
    playlistCovers,
    toggleLikeTrack,
    updatePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    reorderPlaylistTracks,
    deleteTrack,
  } = useLibrary();
  const { currentTrack, isPlaying, playTrack, playCollection, addToQueue, playNextInQueue, shuffle, toggleShuffle, togglePlayPause, playbackSource } =
    usePlayer();

  const [searchOpen, setSearchOpen] = useState(false);
  const [sort, setSort] = useState('custom');
  const [searchFilter, setSearchFilter] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editError, setEditError] = useState(false);
  const [showAddSongs, setShowAddSongs] = useState(false);
  const [addSongQuery, setAddSongQuery] = useState('');
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingCover, setEditingCover] = useState(false);
  const [coverColor, setCoverColor] = useState<{ url: string; color: string }>();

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
    const mixes = buildPersonalizedMixes(tracks, playlists);
    const mix = mixes.find((m) => m.id === smartId);
    if (!mix) return null;
    const list = mix.trackIds.map((id) => trackMap.get(id)).filter((t): t is Track => Boolean(t));
    return {
      title: mix.title,
      description: mix.subtitle,
      coverDataUrl: mix.coverDataUrl,
      accent: mix.accent,
      mixId: mix.id,
      tracks: list,
    };
  }, [mode, smartId, tracks, trackMap, playlists]);

  const playlistEntries = (customPlaylist?.trackIds ?? []).flatMap((id, index) => {
    const track = trackMap.get(id);
    return track ? [{ track, index }] : [];
  });
  const playlistTracks = customPlaylist
    ? playlistEntries.map(({ track }) => track)
    : smartMeta?.tracks ?? [];

  const matchingTracks = searchFilter.trim()
    ? playlistTracks.filter(
        (t) =>
          t.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
          t.artist.toLowerCase().includes(searchFilter.toLowerCase()) ||
          t.album.toLowerCase().includes(searchFilter.toLowerCase()),
      )
    : playlistTracks;

  const filteredTracks = sort === 'custom' ? matchingTracks : [...matchingTracks].sort((a, b) => {
    if (sort === 'date') return b.addedAt - a.addedAt;
    if (sort === 'duration') return a.duration - b.duration;
    const field = sort === 'artist' ? 'artist' : sort === 'album' ? 'album' : 'title';
    return playlistCollator.compare(a[field], b[field]);
  });

  const playlistTrackIds = new Set(playlistTracks.map((track) => track.id));
  const playlistArtists = new Set(playlistTracks.map((track) => track.artist));
  const playlistGenres = new Set(playlistTracks.map((track) => track.genre));
  const recommendations = customPlaylist && playlistTracks.length > 0
    ? tracks.filter((track) => !playlistTrackIds.has(track.id) && (
        (track.artist !== 'Unknown Artist' && playlistArtists.has(track.artist)) ||
        (track.genre !== 'Personal Collection' && playlistGenres.has(track.genre))
      )).sort((a, b) => Number(playlistArtists.has(b.artist)) - Number(playlistArtists.has(a.artist))
        || Number(b.liked) - Number(a.liked) || b.playCount - a.playCount).slice(0, 5)
    : [];

  const totalDuration = playlistTracks.reduce((sum, t) => sum + t.duration, 0);
  const title = customPlaylist?.name ?? smartMeta?.title ?? 'Smart Playlist';
  const sourceId = 'playlist:' + (playlistId ?? smartId);
  const playingHere = playbackSource?.id === sourceId && !!currentTrack;
  const description = customPlaylist?.description ?? smartMeta?.description ?? '';
  const coverTrack = playlistTracks.find((track) => track.coverDataUrl);
  const coverUrl = customPlaylist?.coverDataUrl ?? smartMeta?.coverDataUrl ?? coverTrack?.coverDataUrl ?? null;
  const [generatedColor] = artworkPalette(title + ' cover');
  const fallbackColor = coverTrack?.dominantColor ?? generatedColor;
  const accentColor = coverColor && coverColor.url === coverUrl ? coverColor.color : fallbackColor;

  useEffect(() => {
    if (!coverUrl) return;
    let active = true;
    void extractDominantColor(coverUrl, fallbackColor).then((color) => {
      if (active) setCoverColor({ url: coverUrl, color });
    });
    return () => { active = false; };
  }, [coverUrl, fallbackColor]);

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

  const handleStartEdit = () => {
    if (!customPlaylist) return;
    setEditName(customPlaylist.name);
    setEditDesc(customPlaylist.description);
    setEditError(false);
    setIsEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPlaylist || !editName.trim()) return;
    try {
      await updatePlaylist(customPlaylist.id, {
        name: editName.trim(),
        description: editDesc.trim(),
      });
      setIsEditing(false);
    } catch {
      setEditError(true);
    }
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
    <div className="syro-playlist relative pb-12">
      {editingCover && customPlaylist && (
        <PlaylistCoverEditor
          customCover={customPlaylist.coverDataUrl}
          onSave={(coverDataUrl) => updatePlaylist(customPlaylist.id, { coverDataUrl })}
          onClose={() => setEditingCover(false)}
        />
      )}
      <div
        className="syro-collection-backdrop"
        style={{
          '--art-color': accentColor,
        } as React.CSSProperties}
        aria-hidden="true"
      />

      <div className="relative px-5 md:px-8 pt-7 space-y-5">
        {/* Playlist Header */}
        <div className="syro-collection-hero syro-playlist-hero">
          <div className="relative group shrink-0">
            {smartMeta && 'mixId' in smartMeta && smartMeta.mixId ? (
              <MixArtwork id={smartMeta.mixId} title={title} color={smartMeta.accent}
                covers={[...new Set(playlistTracks.flatMap((track) => track.coverDataUrl ?? []))].slice(0, 3)}
                className="syro-collection-cover" />
            ) : (
            <CoverArt
              src={customPlaylist ? playlistCovers.get(customPlaylist.id) : coverUrl}
              alt={`${title} cover`}
              accentColor={accentColor}
              className="syro-collection-cover shadow-xl"
              rounded="rounded-lg"
            />
            )}
            {customPlaylist && (
              <button
                type="button"
                onClick={() => setEditingCover(true)}
                aria-label="Edit playlist cover"
                className="absolute bottom-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black"
              >
                <Camera size={16} />
              </button>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-zinc-500 dark:text-[var(--syro-secondary)] mb-1">
              {mode === 'custom' ? 'Playlist' : 'Smart Playlist'}
            </div>

            {editError && isEditing && <p role="alert" className="text-sm text-red-600 dark:text-red-400">Could not save playlist details. Try again.</p>}
            {!isEditing ? (
              <>
                <h1 className="syro-collection-title font-bold text-zinc-950 dark:text-white">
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
                  className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[var(--syro-panel)] border border-black/15 dark:border-white/15 text-sm font-semibold text-zinc-900 dark:text-white"
                />
                <input
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Add a description..."
                  aria-label="Playlist description"
                  className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[var(--syro-panel)] border border-black/15 dark:border-white/15 text-xs text-zinc-900 dark:text-white"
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

            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-[var(--syro-secondary)] mt-3 font-mono-nums">
              {customPlaylist && owner && <><strong>{owner}</strong><span aria-hidden="true">·</span></>}
              <span>
                {playlistTracks.length} {playlistTracks.length === 1 ? 'song' : 'songs'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatDuration(totalDuration)} total</span>
            </div>

          </div>
        </div>

        <div className="syro-playlist-tools" role="group" aria-label="Playlist actions">
          <button type="button" className="syro-playlist-play" disabled={!playlistTracks.length}
            aria-label={playingHere && isPlaying ? 'Pause playlist' : 'Play playlist'}
            title={playingHere && isPlaying ? 'Pause playlist' : 'Play playlist'}
            onClick={() => void (playingHere ? togglePlayPause() : playCollection(playlistTracks, 0, undefined, { id: sourceId, label: title }))}>
            {playingHere && isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
          </button>
          <button type="button" className="syro-playback-icon" aria-label="Shuffle playback" title="Shuffle playback"
            aria-pressed={shuffle} onClick={toggleShuffle}><Shuffle size={20} /></button>
          {playingHere && currentTrack && onShowNowPlaying && (
            <button type="button" title="Show Now Playing" aria-label="Show Now Playing" onClick={onShowNowPlaying}>
              <CoverArt src={currentTrack.coverDataUrl} alt="" accentColor={currentTrack.dominantColor}
                className="h-9 w-9" rounded="rounded-md" />
            </button>
          )}
          {playlistTracks.length > 0 && <span className="syro-playback-icon" title="Imported into this library"
            aria-label="Imported into this library" role="img"><Check size={18} /></span>}
          {customPlaylist && <>
            <PlaybackMenu label="Playlist options" icon={<Ellipsis size={22} />} items={[
              { label: 'Export M3U', onSelect: handleExportM3U },
              { label: 'Change cover', onSelect: () => setEditingCover(true) },
              { label: 'Delete playlist', onSelect: () => setConfirmDelete(true) },
            ]} />
            <button type="button" className="syro-playlist-text-action" onClick={() => setShowAddSongs((v) => !v)}
              aria-expanded={showAddSongs}><Plus size={17} /> Add songs</button>
            <button type="button" className="syro-playlist-text-action" onClick={handleStartEdit}>
              <Pencil size={15} /> Name &amp; details
            </button>
          </>}
          <div className="syro-playlist-filter">
            {searchOpen && <input autoFocus type="search" value={searchFilter} aria-label="Search within playlist"
              placeholder="Find in playlist" onChange={(event) => setSearchFilter(event.target.value)} />}
            <button type="button" className="syro-playback-icon" aria-label="Search playlist" title="Search playlist"
              aria-expanded={searchOpen} onClick={() => { setSearchOpen(!searchOpen); setSearchFilter(''); }}>
              <Search size={19} />
            </button>
            <select aria-label="Playlist sort order" value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="custom">{customPlaylist ? 'Custom order' : 'Default order'}</option>
              <option value="title">Title</option>
              <option value="artist">Artist</option>
              <option value="album">Album</option>
              <option value="date">Date added</option>
              <option value="duration">Duration</option>
            </select>
          </div>
        </div>
        {confirmDelete && customPlaylist && (
          <div role="group" aria-label="Confirm playlist deletion" className="flex flex-wrap items-center gap-4 text-sm">
            <span>Delete {customPlaylist.name}?</span>
            <button type="button" className="font-semibold text-red-500" onClick={async () => {
              try {
                await deletePlaylist(customPlaylist.id);
                onNavigate({ name: 'library', tab: 'playlists' });
              } catch {
                setDeleteError(true);
              }
            }}>Delete playlist</button>
            <button type="button" onClick={() => { setConfirmDelete(false); setDeleteError(false); }}>Cancel</button>
            {deleteError && <p role="alert">Could not delete the playlist. Try again.</p>}
          </div>
        )}

        {/* Add Songs Drawer */}
        {showAddSongs && mode === 'custom' && customPlaylist && (
          <div className="rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/10 dark:border-white/10 p-4 space-y-3">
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
                    disabled={playlistTrackIds.has(tr.id)}
                    aria-label={`${playlistTrackIds.has(tr.id) ? 'Added' : 'Add'} ${tr.title}`}
                    onClick={() => void addTrackToPlaylist(customPlaylist.id, tr.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] hover:bg-[var(--accent)] hover:text-black transition-colors shrink-0"
                  >
                    {playlistTrackIds.has(tr.id) ? 'Added' : 'Add'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tracklist */}
        {filteredTracks.length === 0 ? (
          <div className="py-14 text-center text-sm text-zinc-500 dark:text-[var(--syro-secondary)] syro-track-list">
            <p>{playlistTracks.length === 0 ? 'This playlist has no songs yet.' : 'No songs match your filter.'}</p>
            {playlistTracks.length === 0 && customPlaylist && !showAddSongs && (
              <button type="button" onClick={() => setShowAddSongs(true)}
                className="mt-3 rounded-full border border-current px-4 py-2 font-semibold hover:text-[var(--accent)]">
                Add songs from your library
              </button>
            )}
          </div>
        ) : (
          <div className="syro-track-list">
            <TrackListHeader showDate />
            {filteredTracks.map((tr, i) => {
              const canReorder = customPlaylist && !searchFilter.trim() && sort === 'custom';
              const position = playlistEntries[i]?.index ?? i;
              return (
                <TrackRow
                  key={`${tr.id}-${i}`}
                  track={tr}
                  showDate
                  index={i}
                  isActive={currentTrack?.id === tr.id}
                  isPlaying={isPlaying}
                  playlists={playlists}
                  draggable={Boolean(canReorder)}
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', tr.id);
                    event.dataTransfer.effectAllowed = 'move';
                    setDragIdx(position);
                  }}
                  onDragEnd={() => setDragIdx(null)}
                  onMoveUp={canReorder && i > 0 ? () => void reorderPlaylistTracks(customPlaylist.id, position, playlistEntries[i - 1].index) : undefined}
                  onMoveDown={canReorder && i < filteredTracks.length - 1 ? () => void reorderPlaylistTracks(customPlaylist.id, position, playlistEntries[i + 1].index) : undefined}
                  onDragOver={(e) => {
                    if (canReorder && dragIdx !== null) e.preventDefault();
                  }}
                  onDrop={() => {
                    if (canReorder && dragIdx !== null && dragIdx !== position && customPlaylist) {
                      void reorderPlaylistTracks(customPlaylist.id, dragIdx, position);
                    }
                    setDragIdx(null);
                  }}
                  onPlay={() => void (playingHere && currentTrack.id === tr.id
                    ? togglePlayPause() : playTrack(tr, filteredTracks, { id: sourceId, label: title }))}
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
                    mode === 'custom' && customPlaylist && !searchFilter.trim() && sort === 'custom'
                      ? () => void removeTrackFromPlaylist(customPlaylist.id, position)
                      : undefined
                  }
                  onDeleteTrack={() => void deleteTrack(tr.id)}
                />
              );
            })}
          </div>
        )}
        {customPlaylist && recommendations.length > 0 && !searchFilter.trim() && sort === 'custom' && (
          <section className="border-t border-black/10 pt-6 dark:border-white/10">
            <h2 className="text-2xl font-bold tracking-tight">Recommended for this playlist</h2>
            <p className="mb-3 text-sm text-zinc-600 dark:text-[var(--syro-secondary)]">From your library, based on the artists and genres in this playlist.</p>
            {recommendations.map((track) => (
              <div key={track.id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-black/5 dark:hover:bg-white/5">
                <button type="button" title="Play" aria-label={`Play ${track.title}`} onClick={() => void playTrack(track, recommendations)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <CoverArt src={track.coverDataUrl} alt="" className="h-10 w-10" rounded="rounded-md" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{track.title}</span>
                    <span className="block truncate text-xs text-zinc-600 dark:text-[var(--syro-secondary)]">{track.artist}</span>
                  </span>
                </button>
                <button type="button" aria-label={`Add ${track.title} to playlist`}
                  onClick={() => void addTrackToPlaylist(customPlaylist.id, track.id)}
                  className="rounded-full border border-current px-3 py-1 text-xs font-semibold hover:text-[var(--accent)]">Add</button>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
};
