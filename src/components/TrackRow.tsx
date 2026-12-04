import React, { useState } from 'react';
import {
  Heart,
  ListPlus,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
  ListStart,
} from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import { formatDuration } from '../utils/musicMath';
import { CoverArt } from './CoverArt';

interface TrackRowProps {
  track: Track;
  index: number;
  isActive: boolean;
  isPlaying: boolean;
  playlists: Playlist[];
  onPlay: () => void;
  onToggleLike: () => void;
  onArtistClick: (artist: string) => void;
  onAlbumClick: (album: string, artist: string) => void;
  onAddToQueue: () => void;
  onPlayNext: () => void;
  onAddToPlaylist: (playlistId: string) => void;
  onEditMetadata: () => void;
  onRemoveFromPlaylist?: () => void;
  onDeleteTrack?: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  isActive,
  isPlaying,
  playlists,
  onPlay,
  onToggleLike,
  onArtistClick,
  onAlbumClick,
  onAddToQueue,
  onPlayNext,
  onAddToPlaylist,
  onEditMetadata,
  onRemoveFromPlaylist,
  onDeleteTrack,
  draggable = false,
  onDragStart,
  onDragOver,
  onDrop,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`group relative grid grid-cols-[36px_minmax(0,1fr)_auto] md:grid-cols-[40px_minmax(0,1.6fr)_minmax(0,1fr)_88px_100px] items-center gap-3 px-3 py-2 rounded-xl transition-colors ${
        isActive
          ? 'bg-black/[0.06] dark:bg-white/[0.08]'
          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
      }`}
    >
      {/* Index / Play button */}
      <div className="flex items-center justify-center">
        <button
          type="button"
          onClick={onPlay}
          aria-label={isActive && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          {isActive && isPlaying ? (
            <Pause size={16} className="text-[var(--accent)] fill-current" />
          ) : (
            <>
              <span
                className={`font-mono-nums text-xs group-hover:hidden ${
                  isActive ? 'text-[var(--accent)] font-semibold' : ''
                }`}
              >
                {index + 1}
              </span>
              <Play size={16} className="hidden group-hover:block fill-current" />
            </>
          )}
        </button>
      </div>

      {/* Title + Cover + Artist */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onPlay}
          aria-label={`Play ${track.title}`}
          className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-lg"
        >
          <CoverArt
            src={track.coverDataUrl}
            alt={`${track.album} cover`}
            accentColor={track.dominantColor}
            className="w-10 h-10"
            rounded="rounded-lg"
            iconSize={16}
          />
        </button>
        <div className="min-w-0">
          <button
            type="button"
            onClick={onPlay}
            className={`block text-left text-sm font-medium truncate max-w-full hover:underline ${
              isActive ? 'text-[var(--accent)]' : 'text-zinc-900 dark:text-zinc-100'
            }`}
          >
            {track.title}
          </button>
          <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
            <button
              type="button"
              onClick={() => onArtistClick(track.artist)}
              className="hover:text-zinc-900 dark:hover:text-zinc-200 hover:underline truncate"
            >
              {track.artist}
            </button>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline text-zinc-400 dark:text-zinc-500">
              {track.format}
            </span>
          </div>
        </div>
      </div>

      {/* Album column (desktop) */}
      <div className="hidden md:block min-w-0">
        <button
          type="button"
          onClick={() => onAlbumClick(track.album, track.artist)}
          className="text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline truncate max-w-full block text-left"
        >
          {track.album}
        </button>
      </div>

      {/* Play count / duration */}
      <div className="hidden md:flex items-center justify-end gap-3 text-xs text-zinc-500 dark:text-zinc-400 font-mono-nums">
        <span>{formatDuration(track.duration)}</span>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-1 relative">
        <button
          type="button"
          onClick={onToggleLike}
          aria-label={track.liked ? `Remove ${track.title} from Liked Songs` : `Like ${track.title}`}
          className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
            track.liked
              ? 'text-[var(--accent)]'
              : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <Heart size={16} className={track.liked ? 'fill-current' : ''} />
        </button>

        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label={`More options for ${track.title}`}
          aria-expanded={menuOpen}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <MoreHorizontal size={16} />
        </button>

        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="absolute right-0 top-10 z-50 w-56 rounded-xl bg-white dark:bg-[#181B22] border border-black/10 dark:border-white/10 shadow-xl py-1.5 text-sm">
              <button
                type="button"
                onClick={() => {
                  onPlayNext();
                  setMenuOpen(false);
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-zinc-800 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <ListStart size={15} />
                <span>Play next</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onAddToQueue();
                  setMenuOpen(false);
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-zinc-800 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <ListPlus size={15} />
                <span>Add to queue</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onEditMetadata();
                  setMenuOpen(false);
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-zinc-800 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Pencil size={15} />
                <span>Edit song info & lyrics</span>
              </button>

              {playlists.length > 0 && (
                <div className="my-1 border-t border-black/10 dark:border-white/10 pt-1">
                  <div className="px-3.5 py-1 text-xs font-medium text-zinc-400">
                    Add to playlist
                  </div>
                  <div className="max-h-36 overflow-y-auto">
                    {playlists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => {
                          onAddToPlaylist(pl.id);
                          setMenuOpen(false);
                        }}
                        className="w-full px-3.5 py-1.5 text-left flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/5 truncate"
                      >
                        <Plus size={13} className="shrink-0" />
                        <span className="truncate">{pl.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {onRemoveFromPlaylist && (
                <button
                  type="button"
                  onClick={() => {
                    onRemoveFromPlaylist();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-amber-600 dark:text-amber-400 hover:bg-black/5 dark:hover:bg-white/5 border-t border-black/10 dark:border-white/10 mt-1"
                >
                  <Trash2 size={15} />
                  <span>Remove from playlist</span>
                </button>
              )}

              {onDeleteTrack && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTrack();
                    setMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-red-600 dark:text-red-400 hover:bg-black/5 dark:hover:bg-white/5 border-t border-black/10 dark:border-white/10 mt-1"
                >
                  <Trash2 size={15} />
                  <span>Delete from library</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
