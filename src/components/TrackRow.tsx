import * as cloud from '../cloud';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Film,
  Clock,
  ArrowUp,
  ArrowDown,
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
import { PlayingIndicator } from './PlayingIndicator';

interface TrackRowProps {
  track: Track;
  showDate?: boolean;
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
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDragEnd?: () => void;
  onRemoveFromPlaylist?: () => void;
  onDeleteTrack?: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  showDate = false,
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
  onMoveUp,
  onMoveDown,
  onDragEnd,
  onRemoveFromPlaylist,
  onDeleteTrack,
  draggable = false,
  onDragStart,
  onDragOver,
  onDrop,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    const content = trigger?.closest('main');
    if (!menuOpen || !trigger || !menu) return;

    const positionMenu = () => {
      const anchor = trigger.getBoundingClientRect();
      const bounds = content?.getBoundingClientRect();
      const top = (bounds?.top ?? 0) + 8;
      const bottom = (bounds?.bottom ?? window.innerHeight) - 8;
      if (anchor.bottom < top || anchor.top > bottom) {
        setMenuOpen(false);
        return;
      }

      const below = Math.max(0, bottom - anchor.bottom - 6);
      const above = Math.max(0, anchor.top - top - 6);
      const opensUp = menu.scrollHeight > below && above > below;
      const height = opensUp ? above : below;
      menu.style.maxHeight = `${height}px`;
      menu.style.left = `${Math.max(8, Math.min(anchor.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8))}px`;
      menu.style.top = opensUp ? 'auto' : `${anchor.bottom + 6}px`;
      menu.style.bottom = opensUp ? `${window.innerHeight - anchor.top + 6}px` : 'auto';
      menu.dataset.side = opensUp ? 'above' : 'below';
    };

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setMenuOpen(false);
        trigger.focus();
      }
    };
    positionMenu();
    menu.focus({ preventScroll: true });
    const resizeObserver = new ResizeObserver(positionMenu);
    if (content) resizeObserver.observe(content);
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, true);
    window.addEventListener('keydown', onEscape, true);
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', positionMenu);
      window.removeEventListener('scroll', positionMenu, true);
      window.removeEventListener('keydown', onEscape, true);
    };
  }, [menuOpen]);

  return (
    <div
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`syro-track-grid syro-track-row ${showDate ? 'syro-track-grid-dated' : ''} group relative rounded-lg transition-colors ${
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
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 dark:text-[var(--syro-secondary)] hover:text-zinc-900 dark:hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
            alt={`${track.album === 'Imported Singles' ? track.title : track.album} cover`}
            accentColor={track.dominantColor}
            className="syro-track-cover"
            rounded="rounded-lg"
            iconSize={16}
          />
        </button>
        <div className="min-w-0">
          <button
            type="button"
            onClick={onPlay}
            title={track.title}
            className={`flex max-w-full items-center gap-2 text-left text-sm font-medium hover:underline ${
              isActive ? 'text-[var(--accent)]' : 'text-zinc-900 dark:text-zinc-100'
            }`}
          >
            {isActive && isPlaying && <PlayingIndicator />}
            <span className="truncate">{track.title}</span>
          </button>
          <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-[var(--syro-secondary)] truncate">
            <button
              type="button"
              onClick={() => onArtistClick(track.artist)}
              className="hover:text-zinc-900 dark:hover:text-zinc-200 hover:underline truncate"
            >
              {track.artist}
            </button>
            {track.format === 'MP4' && (
              <span className="shrink-0" title="Music video">
                <Film size={13} role="img" aria-label="Music video" />
              </span>
            )}
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline text-zinc-400 dark:text-[var(--syro-muted)]">
              {track.format}
            </span>
          </div>
        </div>
      </div>

      {/* Album column (desktop) */}
      <div className="hidden min-w-0 @min-[540px]/tracks:block">
        <button
          type="button"
          onClick={() => onAlbumClick(track.album, track.artist)}
          className="text-xs text-zinc-600 dark:text-[var(--syro-secondary)] hover:text-zinc-900 dark:hover:text-zinc-100 hover:underline truncate max-w-full block text-left"
        >
          {track.album}
        </button>
      </div>

      {showDate && <span className="syro-track-date text-xs text-[var(--syro-secondary)]">
        {track.addedAt ? dateFormat.format(track.addedAt) : '—'}
      </span>}

      {/* Duration */}
      <div className="syro-track-time items-center justify-end text-xs text-zinc-500 dark:text-[var(--syro-secondary)] font-mono-nums">
        <span>{formatDuration(track.duration)}</span>
      </div>

      {/* Actions */}
      <div className="syro-track-actions flex items-center justify-end gap-1 relative">
        <button
          type="button"
          onClick={onToggleLike}
          aria-pressed={track.liked}
          aria-label={track.liked ? `Remove ${track.title} from Liked Songs` : `Like ${track.title}`}
          className={`syro-row-action w-8 h-9 rounded-lg flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
            track.liked
              ? 'text-[var(--accent)]'
              : 'text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <Heart size={16} className={track.liked ? 'syro-liked-icon fill-current' : ''} />
        </button>

        <button
          type="button"
          ref={triggerRef}
          onClick={() => setMenuOpen((o) => !o)}
          aria-label={`More options for ${track.title}`}
          aria-expanded={menuOpen}
          title="Track options"
          className="syro-row-action w-8 h-9 rounded-lg flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <MoreHorizontal size={16} />
        </button>

        {menuOpen && createPortal(
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={menuRef}
              tabIndex={-1}
              role="group"
              aria-label={`Options for ${track.title}`}
              className="syro-track-menu fixed z-50 w-56 max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-xl border border-black/10 bg-white py-1.5 text-sm shadow-xl outline-none dark:border-white/10 dark:bg-[var(--syro-highlight)]"
            >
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
              {cloud.canEdit() && (<button
                type="button"
                onClick={() => {
                  onEditMetadata();
                  setMenuOpen(false);
                }}
                className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-zinc-800 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Pencil size={15} />
                <span>Edit song info & lyrics</span>
              </button>)}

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

              {(onMoveUp || onMoveDown) && (
                <div className="my-1 border-t border-black/10 pt-1 dark:border-white/10">
                  {[{ action: onMoveUp, icon: ArrowUp, label: 'Move up' }, { action: onMoveDown, icon: ArrowDown, label: 'Move down' }].map(({ action, icon: Icon, label }) => (
                    <button key={label} type="button" disabled={!action}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left hover:bg-black/5 disabled:opacity-40 dark:hover:bg-white/5"
                      onClick={() => { action?.(); setMenuOpen(false); triggerRef.current?.focus(); }}>
                      <Icon size={15} />{label}
                    </button>
                  ))}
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

              {cloud.canEdit() && onDeleteTrack && (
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
          </>,
          document.body,
        )}
      </div>
    </div>
  );
};

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function TrackListHeader({ showDate = false }: { showDate?: boolean }) {
  return (
    <div className={`syro-track-grid syro-track-header sticky top-0 z-10 text-xs font-semibold text-zinc-600 dark:text-[var(--syro-secondary)] ${showDate ? 'syro-track-grid-dated' : ''}`}>
      <span className="text-center" aria-label="Track number">#</span>
      <span>Title</span>
      <span className="hidden @min-[540px]/tracks:block">Album</span>
      {showDate && <span className="syro-track-date">Date added</span>}
      <span className="syro-track-time justify-end" title="Duration"><Clock size={15} aria-label="Duration" /></span>
      <span />
    </div>
  );
}
