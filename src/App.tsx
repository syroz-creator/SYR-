import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  FolderPlus,
  Home,
  Library,
  Menu,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import type { AppView, Track } from './types/music';
import { Sidebar } from './components/Sidebar';
import { PlayerBar } from './components/PlayerBar';
import { HomeView } from './components/HomeView';
import { SearchView } from './components/SearchView';
import { LibraryView } from './components/LibraryView';
import { ArtistView } from './components/ArtistView';
import { AlbumView } from './components/AlbumView';
import { PlaylistView } from './components/PlaylistView';
import { WrappedView } from './components/WrappedView';
import { SettingsView } from './components/SettingsView';
import { ImportModal } from './components/ImportModal';
import { TrackEditModal } from './components/TrackEditModal';
import { QueueDrawer } from './components/QueueDrawer';
import { FullScreenPlayer } from './components/FullScreenPlayer';
import { SyroLogo } from './components/SyroLogo';

const AppShell: React.FC = () => {
  const {
    isLoading,
    tracks,
    playlists,
    settings,
    updateSettings,
    createPlaylist,
    importAudioFiles,
  } = useLibrary();
  const { audioError, clearAudioError, currentTrack } = usePlayer();

  const [view, setView] = useState<AppView>({ name: 'home' });
  const [importOpen, setImportOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalDragActive, setGlobalDragActive] = useState(false);

  const likedCount = useMemo(() => tracks.filter((t) => t.liked).length, [tracks]);

  const handleGlobalDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setGlobalDragActive(false);
    if (importOpen) return;
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      await importAudioFiles(files, false);
    }
  };

  return (
    <div
      className="h-screen w-screen overflow-hidden flex flex-col bg-zinc-50 dark:bg-[#090A0D] text-zinc-900 dark:text-zinc-100"
      onDragOver={(e) => {
        if (!importOpen && e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setGlobalDragActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setGlobalDragActive(false);
      }}
      onDrop={(e) => void handleGlobalDrop(e)}
    >
      {/* Main Middle Area: Sidebar + Scrollable Main Content */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          currentView={view}
          onNavigate={setView}
          collapsed={settings.sidebarCollapsed}
          onToggleCollapse={() =>
            void updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })
          }
          playlists={playlists}
          likedCount={likedCount}
          onOpenImport={() => setImportOpen(true)}
          onCreatePlaylist={async (name) => {
            const pl = await createPlaylist(name);
            setView({ name: 'playlist', playlistId: pl.id });
          }}
          mobileMenuOpen={mobileMenuOpen}
          onCloseMobileMenu={() => setMobileMenuOpen(false)}
        />

        <main className="flex-1 min-w-0 overflow-y-auto relative">
          {/* Mobile Top Header (scrolls with content so fixed bottom bars stay <= 13% viewport height) */}
          <header className="lg:hidden h-[48px] px-4 border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation drawer"
                className="w-10 h-10 -ml-2 rounded-xl flex items-center justify-center text-zinc-700 dark:text-zinc-200"
              >
                <Menu size={20} />
              </button>
              <button
                type="button"
                onClick={() => setView({ name: 'home' })}
                aria-label="SYRØ Home"
              >
                <SyroLogo size="sm" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              aria-label="Import Music"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
            >
              <FolderPlus size={14} />
              <span>Import</span>
            </button>
          </header>
          {audioError && (
            <div
              role="alert"
              className="mx-5 md:mx-8 mt-4 px-4 py-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
            >
              <span>{audioError}</span>
              <button
                type="button"
                onClick={clearAudioError}
                aria-label="Dismiss audio alert"
                className="p-1"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="p-8 space-y-6">
              <div className="h-10 w-64 rounded-xl bg-black/5 dark:bg-white/5 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-16 rounded-xl bg-black/5 dark:bg-white/5 animate-pulse"
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="aspect-square rounded-2xl bg-black/5 dark:bg-white/5 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : (
            <>
              {view.name === 'home' && (
                <HomeView
                  onNavigate={setView}
                  onOpenImport={() => setImportOpen(true)}
                  onEditTrack={setEditingTrack}
                />
              )}
              {view.name === 'search' && (
                <SearchView onNavigate={setView} onEditTrack={setEditingTrack} />
              )}
              {view.name === 'library' && (
                <LibraryView
                  key={view.tab ?? 'songs'}
                  initialTab={view.tab}
                  onNavigate={setView}
                  onOpenImport={() => setImportOpen(true)}
                  onEditTrack={setEditingTrack}
                />
              )}
              {view.name === 'artist' && (
                <ArtistView
                  artistName={view.artistName}
                  onNavigate={setView}
                  onEditTrack={setEditingTrack}
                />
              )}
              {view.name === 'album' && (
                <AlbumView
                  albumName={view.albumName}
                  artistName={view.artistName}
                  onNavigate={setView}
                  onEditTrack={setEditingTrack}
                />
              )}
              {view.name === 'playlist' && (
                <PlaylistView
                  mode="custom"
                  playlistId={view.playlistId}
                  onNavigate={setView}
                  onEditTrack={setEditingTrack}
                />
              )}
              {view.name === 'smart-playlist' && (
                <PlaylistView
                  mode="smart"
                  smartId={view.smartId}
                  onNavigate={setView}
                  onEditTrack={setEditingTrack}
                />
              )}
              {view.name === 'wrapped' && <WrappedView onNavigate={setView} />}
              {view.name === 'settings' && <SettingsView />}
            </>
          )}
        </main>
      </div>

      {/* Persistent Bottom Player */}
      <PlayerBar onNavigate={setView} />

      {/* Mobile Bottom Nav Bar (compact 46px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden h-[46px] shrink-0 bg-white dark:bg-[#0D0F14] border-t border-black/[0.06] dark:border-white/[0.06] grid grid-cols-5 items-center"
      >
        {[
          { label: 'Home', icon: <Home size={18} />, target: { name: 'home' } as AppView },
          { label: 'Search', icon: <Search size={18} />, target: { name: 'search' } as AppView },
          {
            label: 'Library',
            icon: <Library size={18} />,
            target: { name: 'library', tab: 'songs' } as AppView,
          },
          { label: 'Stats', icon: <BarChart3 size={18} />, target: { name: 'wrapped' } as AppView },
          {
            label: 'Settings',
            icon: <Settings size={18} />,
            target: { name: 'settings' } as AppView,
          },
        ].map((item) => {
          const active = view.name === item.target.name;
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => setView(item.target)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[var(--accent)]' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Overlays & Modals */}
      <QueueDrawer />
      <FullScreenPlayer
        onOpenLyricsEditor={() => {
          if (currentTrack) setEditingTrack(currentTrack);
        }}
      />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <TrackEditModal
        key={editingTrack?.id ?? 'none'}
        track={editingTrack}
        onClose={() => setEditingTrack(null)}
      />

      {/* Global Drag & Drop Overlay */}
      {globalDragActive && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center pointer-events-none">
          <div className="p-8 rounded-3xl border-2 border-dashed border-[var(--accent)] bg-[#13161D] text-center text-white">
            <FolderPlus size={36} className="mx-auto mb-3 text-[var(--accent)]" />
            <div className="text-lg font-bold">Drop audio files to import into SYRØ</div>
            <div className="text-xs text-zinc-400 mt-1">MP3, FLAC, WAV, M4A, OGG supported</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <LibraryProvider>
      <PlayerProvider>
        <AppShell />
      </PlayerProvider>
    </LibraryProvider>
  );
}
