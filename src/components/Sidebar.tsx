import React, { useState } from 'react';
import {
  BarChart3,
  Clock,
  Flame,
  FolderPlus,
  Heart,
  Home,
  Library,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type { AppView, Playlist } from '../types/music';
import { SyroLogo } from './SyroLogo';
import { CoverArt } from './CoverArt';

interface SidebarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  playlists: Playlist[];
  likedCount: number;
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
  likedCount,
  onOpenImport,
  onCreatePlaylist,
  mobileMenuOpen,
  onCloseMobileMenu,
}) => {
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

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
    {
      id: 'wrapped',
      label: 'Listening Stats',
      icon: <BarChart3 size={19} />,
      view: { name: 'wrapped' },
      active: currentView.name === 'wrapped',
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings size={19} />,
      view: { name: 'settings' },
      active: currentView.name === 'settings',
    },
  ];

  const renderSidebarInner = (isMobileDrawer: boolean) => {
    const isCompact = !isMobileDrawer && collapsed;
    return (
      <div className="flex flex-col h-full bg-white dark:bg-[#0D0F14] border-r border-black/[0.07] dark:border-white/[0.07]">
        {/* Brand Header */}
        <div
          className={`flex items-center ${
            isCompact ? 'justify-center px-3' : 'justify-between px-5'
          } h-16 shrink-0 border-b border-black/[0.05] dark:border-white/[0.05]`}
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
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`${
                isCompact ? 'hidden' : 'flex'
              } w-8 h-8 rounded-lg items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors`}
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
              aria-label="Expand sidebar"
              className="w-10 h-10 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
            >
              <PanelLeftOpen size={18} />
            </button>
          </div>
        )}

        {/* Primary Import Action */}
        <div className={`${isCompact ? 'px-2.5' : 'px-4'} pt-4 pb-2`}>
          <button
            type="button"
            onClick={() => {
              onOpenImport();
              if (isMobileDrawer) onCloseMobileMenu();
            }}
            aria-label="Import Music"
            className={`w-full flex items-center ${
              isCompact ? 'justify-center px-0' : 'justify-center gap-2 px-4'
            } h-10 rounded-xl font-medium text-sm transition-transform active:scale-[0.98] whitespace-nowrap shrink-0`}
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            <FolderPlus size={17} className="shrink-0" />
            {!isCompact && <span>Import Music</span>}
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className={`${isCompact ? 'px-2.5' : 'px-3'} py-2 space-y-1`}>
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.view);
                if (isMobileDrawer) onCloseMobileMenu();
              }}
              aria-label={item.label}
              aria-current={item.active ? 'page' : undefined}
              className={`w-full flex items-center ${
                isCompact ? 'justify-center px-0' : 'gap-3 px-3'
              } h-10 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                item.active
                  ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-950 dark:text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <span className={item.active ? 'text-[var(--accent)]' : ''}>{item.icon}</span>
              {!isCompact && <span>{item.label}</span>}
            </button>
          ))}
        </nav>

        {/* Smart & Custom Playlists */}
        <div className="flex-1 overflow-y-auto border-t border-black/[0.06] dark:border-white/[0.06] mt-2 pt-3 px-3 pb-6">
          {!isCompact && (
            <div className="flex items-center justify-between px-2 mb-2">
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Playlists
              </span>
              <button
                type="button"
                onClick={() => setCreatingPlaylist((v) => !v)}
                aria-label="Create playlist"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
              >
                <Plus size={16} />
              </button>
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
              className={`w-full flex items-center ${
                isCompact ? 'justify-center px-0' : 'gap-3 px-2.5'
              } py-2 rounded-xl text-left transition-colors ${
                currentView.name === 'smart-playlist' && currentView.smartId === 'liked'
                  ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-950 dark:text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-gradient-to-br from-rose-500 to-amber-500 text-white">
                <Heart size={15} className="fill-current" />
              </div>
              {!isCompact && (
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">Liked Songs</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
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
              className={`w-full flex items-center ${
                isCompact ? 'justify-center px-0' : 'gap-3 px-2.5'
              } py-2 rounded-xl text-left transition-colors ${
                currentView.name === 'smart-playlist' && currentView.smartId === 'recent'
                  ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-950 dark:text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-zinc-200 dark:bg-white/10 text-zinc-700 dark:text-zinc-200">
                <Clock size={15} />
              </div>
              {!isCompact && (
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">Recently Played</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Smart mix</div>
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
              className={`w-full flex items-center ${
                isCompact ? 'justify-center px-0' : 'gap-3 px-2.5'
              } py-2 rounded-xl text-left transition-colors ${
                currentView.name === 'smart-playlist' && currentView.smartId === 'most-played'
                  ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-950 dark:text-white'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-zinc-200 dark:bg-white/10 text-zinc-700 dark:text-zinc-200">
                <Flame size={15} />
              </div>
              {!isCompact && (
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">Most Played</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Heavy rotation</div>
                </div>
              )}
            </button>

            {/* User Playlists */}
            {playlists.map((pl) => {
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
                  className={`w-full flex items-center ${
                    isCompact ? 'justify-center px-0' : 'gap-3 px-2.5'
                  } py-2 rounded-xl text-left transition-colors ${
                    active
                      ? 'bg-black/[0.07] dark:bg-white/[0.1] text-zinc-950 dark:text-white'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <CoverArt
                    src={pl.coverDataUrl}
                    alt={`${pl.name} cover`}
                    className="w-8 h-8"
                    rounded="rounded-lg"
                    iconSize={14}
                  />
                  {!isCompact && (
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{pl.name}</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {pl.trackIds.length} {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[76px]' : 'w-[256px]'
        }`}
      >
        {renderSidebarInner(false)}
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
