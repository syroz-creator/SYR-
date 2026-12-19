import * as cloud from '../cloud';
import React, { useMemo, useState } from 'react';
import {
  Clock,
  Flame,
  Heart,
  Home,
  Library,
  Ellipsis,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { AppView, Playlist, Track } from '../types/music';
import { SyroLogo } from './SyroLogo';
import { CoverArt } from './CoverArt';
import { deriveAlbums, deriveArtists } from '../utils/musicMath';
import { useLibrary } from '../context/LibraryContext';
import { PlaybackMenu } from './PlaybackMenu';
import { usePanelWidth } from './PanelResize';

interface SidebarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  playlists: Playlist[];
  playlistCovers: ReadonlyMap<string, string | string[]>;
  likedCount: number;
  tracks: Track[];
  onOpenImport: () => void;
  onCreatePlaylist: (name: string) => Promise<void>;
  mobileMenuOpen: boolean;
  onCloseMobileMenu: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onNavigate,
  collapsed,
  onToggleCollapse,
  playlists,
  playlistCovers,
  likedCount,
  tracks,
  onOpenImport,
  onCreatePlaylist,
  mobileMenuOpen,
  onCloseMobileMenu,
}) => {
  const navigationPanel = usePanelWidth({
    id: 'navigation', label: 'Resize navigation sidebar', side: 'left', initial: 256, min: 192, max: 448,
  });
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [playlistSort, setPlaylistSort] = useState<'recent' | 'name'>('recent');
  const sortedPlaylists = useMemo(() => [...playlists].sort((a, b) => (playlistSort === 'name'
    ? a.name.localeCompare(b.name) : b.updatedAt - a.updatedAt)), [playlists, playlistSort]);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const { artistPortraits } = useLibrary();
  const albums = useMemo(() => deriveAlbums(tracks).filter((album) => album.name !== 'Imported Singles').slice(0, 12), [tracks]);
  const artists = useMemo(() => deriveArtists(tracks).filter((artist) => artist.name !== 'Unknown Artist').slice(0, 12), [tracks]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    await onCreatePlaylist(newPlaylistName.trim());
    setNewPlaylistName('');
    setCreatingPlaylist(false);
  };

  const navItems: {
    id: string;
    label: string;
    icon: React.ReactNode;
    view: AppView;
    active: boolean;
  }[] = [
    {
      id: 'home',
      label: 'Home',
      icon: <Home size={19} />,
      view: { name: 'home' },
      active: currentView.name === 'home',
    },
    {
      id: 'search',
      label: 'Search',
      icon: <Search size={19} />,
      view: { name: 'search' },
      active: currentView.name === 'search',
    },
    {
      id: 'library',
      label: 'Your Library',
      icon: <Library size={19} />,
      view: { name: 'library', tab: 'songs' },
      active: currentView.name === 'library',
    },
  ];

  const renderSidebarInner = (isMobileDrawer: boolean) => {
    const isCompact = !isMobileDrawer && collapsed;
    return (
      <div className="syro-sidebar flex h-full flex-col">
        {/* Brand Header */}
        <div
          className={`flex items-center ${
            isCompact ? 'justify-center px-3' : 'justify-between px-5'
          } h-14 shrink-0`}
        >
          <button
            type="button"
            onClick={() => {
              onNavigate({ name: 'home' });
              if (isMobileDrawer) onCloseMobileMenu();
            }}
            aria-label="SYRØ Home"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-lg"
          >
            <SyroLogo collapsed={isCompact} size="md" />
          </button>

          {!isMobileDrawer ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand library sidebar' : 'Collapse library sidebar'}
              className={`${
                isCompact ? 'hidden' : 'flex'
              } w-10 h-10 rounded-lg items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors`}
            >
              <PanelLeftClose size={17} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onCloseMobileMenu}
              aria-label="Close navigation menu"
              className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              <X size={20} />
            </button>
          )}
        </div>

        {isCompact && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand library sidebar"
              title="Expand library sidebar"
              className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
            >
              <PanelLeftOpen size={18} />
            </button>
          </div>
        )}

        <div className={`flex items-center gap-1 px-3 pb-2 ${isCompact ? 'flex-col' : 'justify-between'}`}>
          <button type="button" className="syro-playback-icon" title="Create playlist" aria-label="Create playlist"
            aria-expanded={creatingPlaylist} onClick={() => { if (isCompact) onToggleCollapse(); setCreatingPlaylist((value) => !value); }}>
            <Plus size={20} />
          </button>
          <PlaybackMenu className="syro-library-menu" label="Library actions" icon={<Ellipsis size={20} />} items={[
            ...(cloud.canEdit() ? [{ label: cloud.account ? 'Add songs' : 'Import music', onSelect: () => { onOpenImport(); if (isMobileDrawer) onCloseMobileMenu(); } }] : []),
            { label: 'Listening stats', onSelect: () => { onNavigate({ name: 'wrapped' }); if (isMobileDrawer) onCloseMobileMenu(); } },
            { label: 'Settings', onSelect: () => { onNavigate({ name: 'settings' }); if (isMobileDrawer) onCloseMobileMenu(); } },
          ]} />
        </div>

        {/* Mobile navigation */}
        {isMobileDrawer && <nav aria-label="Main navigation" className={`${isCompact ? 'px-2.5' : 'px-3'} py-2 space-y-1`}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.view);
                if (isMobileDrawer) onCloseMobileMenu();
              }}
              aria-label={item.label}
              title={isCompact ? item.label : undefined}
              aria-current={item.active ? 'page' : undefined}
              className={`w-full flex items-center ${
                isCompact ? 'justify-center px-0' : 'gap-3 px-3'
              } h-10 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                item.active
                  ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-950 dark:text-white'
                  : 'text-zinc-600 dark:text-[var(--syro-secondary)] hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <span className={item.active ? 'text-[var(--accent)]' : ''}>{item.icon}</span>
              {!isCompact && <span>{item.label}</span>}
            </button>
          ))}
        </nav>}

        {/* Smart & Custom Playlists */}
        <div className="flex-1 overflow-y-auto border-t border-black/[0.06] dark:border-white/[0.06] mt-2 pt-3 px-3 pb-6">
          {!isCompact && (
            <div className="flex items-center justify-between px-2 mb-2">
              <span className="text-xs font-semibold text-zinc-500 dark:text-[var(--syro-secondary)]">
                Playlists
              </span>
              <select aria-label="Sort playlists" value={playlistSort}
                onChange={(event) => setPlaylistSort(event.target.value as 'recent' | 'name')}
                className="ml-auto max-w-20 rounded bg-transparent text-xs text-zinc-600 dark:text-[var(--syro-secondary)]">
                <option value="recent">Recent</option>
                <option value="name">Name</option>
              </select>
            </div>
          )}

          {creatingPlaylist && !isCompact && (
            <form onSubmit={handleCreateSubmit} className="mb-3 px-1 space-y-2">
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Playlist name..."
                autoFocus
                className="w-full h-9 px-3 rounded-lg text-xs bg-zinc-100 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-zinc-900 dark:text-white placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="submit"
                  className="flex-1 h-8 rounded-lg text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingPlaylist(false)}
                  className="h-8 px-2.5 rounded-lg text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="space-y-1">
            {/* Smart: Liked Songs */}
            <button
              type="button"
              onClick={() => {
                onNavigate({ name: 'smart-playlist', smartId: 'liked' });
                if (isMobileDrawer) onCloseMobileMenu();
              }}
              aria-label="Liked Songs"
              title="Liked Songs"
              className={`w-full flex items-center ${
                isCompact ? 'justify-center px-0' : 'gap-3 px-2.5'
              } py-2 rounded-xl text-left transition-colors ${
                currentView.name === 'smart-playlist' && currentView.smartId === 'liked'
                  ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-950 dark:text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-[var(--accent)] text-[var(--accent-contrast)]">
                <Heart size={15} className="fill-current" />
              </div>
              {!isCompact && (
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">Liked Songs</div>
                  <div className="text-[11px] text-zinc-500 dark:text-[var(--syro-secondary)]">
                    {likedCount} {likedCount === 1 ? 'song' : 'songs'}
                  </div>
                </div>
              )}
            </button>

            {/* Smart: Recently Played */}
            <button
              type="button"
              onClick={() => {
                onNavigate({ name: 'smart-playlist', smartId: 'recent' });
                if (isMobileDrawer) onCloseMobileMenu();
              }}
              aria-label="Recently Played"
              title="Recently Played"
              className={`w-full flex items-center ${
                isCompact ? 'justify-center px-0' : 'gap-3 px-2.5'
              } py-2 rounded-xl text-left transition-colors ${
                currentView.name === 'smart-playlist' && currentView.smartId === 'recent'
                  ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-950 dark:text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-zinc-200 dark:bg-white/10 text-zinc-700 dark:text-zinc-200">
                <Clock size={15} />
              </div>
              {!isCompact && (
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">Recently Played</div>
                  <div className="text-[11px] text-zinc-500 dark:text-[var(--syro-secondary)]">Smart mix</div>
                </div>
              )}
            </button>

            {/* Smart: Most Played */}
            <button
              type="button"
              onClick={() => {
                onNavigate({ name: 'smart-playlist', smartId: 'most-played' });
                if (isMobileDrawer) onCloseMobileMenu();
              }}
              aria-label="Most Played"
              title="Most Played"
              className={`w-full flex items-center ${
                isCompact ? 'justify-center px-0' : 'gap-3 px-2.5'
              } py-2 rounded-xl text-left transition-colors ${
                currentView.name === 'smart-playlist' && currentView.smartId === 'most-played'
                  ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-950 dark:text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-zinc-200 dark:bg-white/10 text-zinc-700 dark:text-zinc-200">
                <Flame size={15} />
              </div>
              {!isCompact && (
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">Most Played</div>
                  <div className="text-[11px] text-zinc-500 dark:text-[var(--syro-secondary)]">Heavy rotation</div>
                </div>
              )}
            </button>

            {/* User Playlists */}
            {sortedPlaylists.map((pl) => {
              const active = currentView.name === 'playlist' && currentView.playlistId === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    onNavigate({ name: 'playlist', playlistId: pl.id });
                    if (isMobileDrawer) onCloseMobileMenu();
                  }}
                  aria-label={pl.name}
                  title={pl.name}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center ${
                    isCompact ? 'justify-center px-0' : 'gap-3 px-2.5'
                  } py-2 rounded-xl text-left transition-colors ${
                    active
                      ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-950 dark:text-white'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <CoverArt
                    src={playlistCovers.get(pl.id)}
                    alt={`${pl.name} cover`}
                    className="w-10 h-10"
                    rounded="rounded-lg"
                    iconSize={14}
                  />
                  {!isCompact && (
                    <div className="min-w-0">
                      <div className="text-xs font-medium [overflow-wrap:anywhere]">{pl.name}</div>
                      <div className="text-[11px] text-zinc-500 dark:text-[var(--syro-secondary)] truncate">
                        {pl.trackIds.length} {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          {albums.length > 0 && (
            <div className="mt-4 space-y-1 border-t border-black/5 pt-3 dark:border-white/[.07]">
              {!isCompact && <h2 className="px-2 pb-1 text-xs font-semibold text-zinc-500 dark:text-[var(--syro-secondary)]">Albums</h2>}
              {albums.map((album) => (
                <button key={JSON.stringify([album.artist, album.name])} type="button" title={album.name} aria-label={album.name}
                  aria-current={currentView.name === 'album' && currentView.albumName === album.name && currentView.artistName === album.artist ? 'page' : undefined}
                  className={`syro-sidebar-entry flex w-full items-center gap-3 rounded-lg py-1.5 text-left ${isCompact ? 'justify-center' : 'px-2'}`}
                  onClick={() => {
                    onNavigate({ name: 'album', albumName: album.name, artistName: album.artist });
                    if (isMobileDrawer) onCloseMobileMenu();
                  }}>
                  <CoverArt src={album.coverDataUrl} alt="" className="h-10 w-10" rounded="rounded-md" />
                  {!isCompact && <span className="truncate text-sm">{album.name}</span>}
                </button>
              ))}
            </div>
          )}
          {artists.length > 0 && (
            <div className="mt-4 space-y-1 border-t border-[var(--syro-line)] pt-3">
              {!isCompact && <h2 className="px-2 pb-1 text-xs font-semibold text-[var(--syro-secondary)]">Artists</h2>}
              {artists.map((artist) => (
                <button key={artist.name} type="button" title={artist.name} aria-label={artist.name}
                  aria-current={currentView.name === 'artist' && currentView.artistName === artist.name ? 'page' : undefined}
                  className={`syro-sidebar-entry flex w-full items-center gap-3 rounded-lg py-1.5 text-left ${isCompact ? 'justify-center' : 'px-2'}`}
                  onClick={() => {
                    onNavigate({ name: 'artist', artistName: artist.name });
                    if (isMobileDrawer) onCloseMobileMenu();
                  }}>
                  <CoverArt src={artistPortraits[artist.name] ?? artist.coverDataUrl} accentColor={artist.dominantColor}
                    alt="" className="h-10 w-10" rounded="rounded-full" />
                  {!isCompact && <span className="truncate text-sm">{artist.name}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className="relative hidden shrink-0 lg:block"
        style={{ width: collapsed ? 76 : `min(${navigationPanel.width}px, 32vw)` }}
      >
        {renderSidebarInner(false)}
        {!collapsed && navigationPanel.handle}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onCloseMobileMenu}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full">
            {renderSidebarInner(true)}
          </aside>
        </div>
      )}
    </>
  );
};
