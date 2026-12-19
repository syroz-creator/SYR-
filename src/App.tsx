import * as cloud from './cloud';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Home,
  Library,
  Menu,
  Search,
  Settings,
  UserRound,
  X,
} from 'lucide-react';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import type { AppView, Track } from './types/music';
import { Sidebar } from './components/Sidebar';
import { NowPlayingPanel } from './components/NowPlayingPanel';
import { PlayerBar } from './components/PlayerBar';
import { HomeView } from './components/HomeView';
import { SearchView } from './components/SearchView';
import { LibraryView } from './components/LibraryView';
import { ArtistView } from './components/ArtistView';
import { AlbumView } from './components/AlbumView';
import { PlaylistView } from './components/PlaylistView';
import { WrappedView } from './components/WrappedView';
import { SettingsView } from './components/SettingsView';
import { ImportModal, readAllFilesFromDataTransfer } from './components/ImportModal';
import { TrackEditModal } from './components/TrackEditModal';
import { QueueDrawer } from './components/QueueDrawer';
import { FullScreenPlayer } from './components/FullScreenPlayer';
import { PlaybackMenu } from './components/PlaybackMenu';
import { SyroLogo } from './components/SyroLogo';
import { Mobile } from './mobile/Mobile';

interface AppProps {
  accountName?: string;
  onSignOut?: () => void | Promise<void>;
  iphone?: boolean;
}

const AppShell: React.FC<AppProps> = ({ accountName, onSignOut, iphone }) => {
  const {
    isLoading,
    tracks,
    playlists,
    playlistCovers,
    settings,
    updateSettings,
    createPlaylist,
    addRecentSearch,
  } = useLibrary();
  const { audioError, clearAudioError, currentTrack, isFullScreenOpen, setFullScreenOpen } = usePlayer();

  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || !searchRef.current?.offsetWidth) return;
      event.preventDefault();
      searchRef.current.focus();
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);
  const mainRef = useRef<HTMLElement>(null);
  const scrollPositions = useRef(new Map<number, number>());
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [videoRequest, setVideoRequest] = useState(0);
  const [lyricsRequest, setLyricsRequest] = useState(0);
  const openLyrics = () => {
    setLyricsRequest((request) => request + 1);
    setFullScreenOpen(true);
  };
  const openVideo = () => {
    setVideoRequest((request) => request + 1);
    setFullScreenOpen(true);
  };
  const [navigation, setNavigation] = useState<{ entries: AppView[]; index: number }>({
    entries: [{ name: 'home' }],
    index: 0,
  });
  const view = navigation.entries[navigation.index];
  const rememberScroll = () => scrollPositions.current.set(navigation.index, mainRef.current?.scrollTop ?? 0);
  useLayoutEffect(() => {
    if (!isLoading && mainRef.current) mainRef.current.scrollTop = scrollPositions.current.get(navigation.index) ?? 0;
  }, [navigation.index, isLoading]);
  const setView = (destination: AppView) => {
    rememberScroll();
    for (const index of scrollPositions.current.keys()) {
      if (index > navigation.index) scrollPositions.current.delete(index);
    }
    setNavigation(({ entries, index }) => ({
      entries: [...entries.slice(0, index + 1), destination],
      index: index + 1,
    }));
  };
  const [globalSearch, setGlobalSearch] = useState('');
  const [accountError, setAccountError] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<Promise<File[]> | null>(null);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalDragActive, setGlobalDragActive] = useState(false);

  const likedCount = useMemo(() => tracks.filter((t) => t.liked).length, [tracks]);

  const openImport = () => {
    if (!cloud.canEdit()) return;
    if (cloud.account) navigateFromPlayer({name:'settings'});
    else setImportOpen(true);
  };
  const handleGlobalDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setGlobalDragActive(false);
    if (cloud.account || importOpen || !e.dataTransfer.types.includes('Files')) return;
    setDroppedFiles(readAllFilesFromDataTransfer(e.dataTransfer));
    setImportOpen(true);
  };

  const expandedPlayerOpen = isFullScreenOpen && Boolean(currentTrack);
  const navigateFromPlayer = (destination: AppView) => {
    setView(destination);
    setFullScreenOpen(false);
  };
  const moveInHistory = (step: -1 | 1) => {
    rememberScroll();
    setNavigation((state) => ({ ...state, index: state.index + step }));
    setFullScreenOpen(false);
  };
  const signOut = () => void Promise.resolve(onSignOut?.()).catch(() => setAccountError(true));
  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = globalSearch.trim();
    navigateFromPlayer({ name: 'search', query });
    if (query) void addRecentSearch(query);
  };
  const searchForm = (
    <form className="syro-global-search flex min-w-0 w-full max-w-lg items-center gap-2 rounded-full bg-black/5 px-4 dark:bg-white/[.07]"
      onSubmit={submitSearch}>
      <Search size={17} className="shrink-0 text-zinc-500" />
      <input ref={searchRef} type="search" aria-keyshortcuts="Control+K Meta+K" aria-label="Search your music" placeholder="Search your music"
        value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)}
        className="min-w-0 w-full bg-transparent py-2 text-sm outline-none" />
    </form>
  );
  const playbackNavigation = (
    <header className={`syro-playback-navigation ${expandedPlayerOpen ? '' : 'syro-global-navigation'}`}>
      <nav aria-label="Main navigation" data-platform={window.syroDesktop?.platform} className={window.syroDesktop ? 'syro-desktop-titlebar' : undefined}>
        <div className="syro-playback-history">
          <button type="button" className="syro-playback-icon" aria-label="Go back" title="Go back"
            disabled={navigation.index === 0} onClick={() => moveInHistory(-1)}>
            <ChevronLeft size={21} />
          </button>
          <button type="button" className="syro-playback-icon" aria-label="Go forward" title="Go forward"
            disabled={navigation.index === navigation.entries.length - 1} onClick={() => moveInHistory(1)}>
            <ChevronRight size={21} />
          </button>
        </div>
        <div className="syro-playback-search">
          <button type="button" className="syro-playback-icon syro-playback-home" aria-label="Home" title="Home"
            onClick={() => navigateFromPlayer({ name: 'home' })}>
            <Home size={19} />
          </button>
          {searchForm}
        </div>
        <div className="syro-global-shortcuts">
          <button type="button" className="syro-playback-icon" aria-label="Browse library" title="Browse library"
            onClick={() => navigateFromPlayer({ name: 'library' })}><Library size={19} /></button>
          <PlaybackMenu className="syro-playback-profile" label={accountName ? `Profile for ${accountName}` : 'Profile'}
          icon={accountName ? <span>{Array.from(accountName)[0]?.toLocaleUpperCase()}</span> : <UserRound size={17} />}
          items={[
            ...(cloud.canEdit() ? [{ label: cloud.account ? 'Add songs' : 'Import music', onSelect: openImport }] : []),
            ...(cloud.account && window.syroDesktop ? [{ label: 'Local library', onSelect: () => { sessionStorage.setItem('localMode','1'); location.reload(); } }] : []),
            { label: 'Listening stats', onSelect: () => navigateFromPlayer({ name: 'wrapped' }) },
            { label: 'Settings', onSelect: () => navigateFromPlayer({ name: 'settings' }) },
            ...(accountName && onSignOut ? [{ label: `Sign out of ${accountName}`, onSelect: signOut }] : []),
          ]}
          />
        </div>
      </nav>
      {accountError && <p className="syro-fullscreen-error" role="alert">Could not sign out. Try again.</p>}
    </header>
  );

  return (
    <div
      className={`syro-app-frame h-dvh w-full overflow-hidden flex flex-col text-zinc-900 dark:text-zinc-100 ${iphone ? 'syro-iphone' : ''}`}
      onDragOver={(e) => {
        if (!cloud.account && !importOpen && e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setGlobalDragActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setGlobalDragActive(false);
      }}
      onDrop={(e) => void handleGlobalDrop(e)}
    >
      {settings.wallpaperDataUrl && (
        <div className="syro-wallpaper" aria-hidden="true" style={{ opacity: settings.wallpaperOpacity }}>
          <img src={settings.wallpaperDataUrl} alt="" style={{
            filter: `blur(${settings.wallpaperBlur}px) brightness(${1 - settings.wallpaperDimming})`,
            scale: 1 + settings.wallpaperBlur / 150,
          }} />
        </div>
      )}
      {!expandedPlayerOpen && playbackNavigation}

      {/* Main Middle Area: Sidebar + Scrollable Main Content */}
      <div inert={expandedPlayerOpen} className="syro-workspace relative flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          currentView={view}
          onNavigate={setView}
          collapsed={settings.sidebarCollapsed}
          onToggleCollapse={() =>
            void updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })
          }
          playlists={playlists}
          playlistCovers={playlistCovers}
          likedCount={likedCount}
          tracks={tracks}
          onOpenImport={openImport}
          onCreatePlaylist={async (name) => {
            const pl = await createPlaylist(name);
            setView({ name: 'playlist', playlistId: pl.id });
          }}
          mobileMenuOpen={mobileMenuOpen}
          onCloseMobileMenu={() => setMobileMenuOpen(false)}
        />

        <main ref={mainRef} data-cloud={cloud.account ? view.name : undefined} className="syro-main @container/tracks flex-1 min-w-0 overflow-y-auto relative">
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
            {cloud.canEdit() && (<button
              type="button"
              onClick={openImport}
              aria-label="Import Music"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
            >
              <FolderPlus size={14} />
              <span>Import</span>
            </button>)}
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
                  onOpenImport={openImport}
                />
              )}
              {view.name === 'search' && (
                <SearchView
                  key={navigation.index}
                  initialQuery={view.query}
                  onNavigate={setView}
                  onEditTrack={setEditingTrack}
                />
              )}
              {view.name === 'library' && (
                <LibraryView
                  key={view.tab ?? 'songs'}
                  initialTab={view.tab}
                  onNavigate={setView}
                  onOpenImport={openImport}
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
                  key={view.playlistId}
                  mode="custom"
                  owner={accountName}
                  onShowNowPlaying={() => setNowPlayingOpen(true)}
                  playlistId={view.playlistId}
                  onNavigate={setView}
                  onEditTrack={setEditingTrack}
                />
              )}
              {view.name === 'smart-playlist' && (
                <PlaylistView
                  key={view.smartId}
                  mode="smart"
                  smartId={view.smartId}
                  onNavigate={setView}
                  onEditTrack={setEditingTrack}
                />
              )}
              {view.name === 'wrapped' && <WrappedView onNavigate={setView} />}
              {view.name === 'settings' && <SettingsView accountName={accountName} />}
            </>
          )}
        </main>
        {nowPlayingOpen && <NowPlayingPanel
          onOpenLyrics={openLyrics}
          onClose={() => setNowPlayingOpen(false)}
          onOpenArtist={(artistName) => {
            setView({ name: 'artist', artistName });
            setNowPlayingOpen(false);
          }}
          onEditTrack={setEditingTrack}
        />}
      </div>

      <div inert={expandedPlayerOpen} className="contents">
        {/* Persistent Bottom Player */}
        <PlayerBar
          onNavigate={setView}
          nowPlayingOpen={nowPlayingOpen}
          onOpenLyrics={openLyrics}
          onOpenVideo={openVideo}
          onToggleNowPlaying={() => iphone ? setFullScreenOpen(true) : setNowPlayingOpen((open) => !open)}
          opensFullScreen={iphone}
        />

        {/* Mobile Bottom Nav Bar (compact 46px) */}
        <nav
          aria-label="Mobile navigation"
          className={`lg:hidden shrink-0 bg-white dark:bg-[#0D0F14] border-t border-black/[0.06] dark:border-white/[0.06] grid items-center ${iphone ? 'syro-iphone-tabs h-14 grid-cols-3' : 'h-[46px] grid-cols-5'}`}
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
          ].filter((item) => !iphone || (item.target.name !== 'wrapped' && item.target.name !== 'settings')).map((item) => {
            const active = view.name === item.target.name;
            return (
              <button
                key={item.label}
                type="button"
                aria-current={active ? 'page' : undefined}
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

      </div>

      {/* Overlays & Modals */}
      {!expandedPlayerOpen && <QueueDrawer />}
      <FullScreenPlayer
        lyricsRequest={lyricsRequest}
        videoRequest={videoRequest}
        navigation={playbackNavigation}
        onOpenArtist={(artistName) => navigateFromPlayer({ name: 'artist', artistName })}
        onOpenLyricsEditor={() => {
          if (cloud.canEdit() && currentTrack) setEditingTrack(currentTrack);
        }}
      />
      <ImportModal
        open={importOpen}
        droppedFiles={droppedFiles}
        onClose={() => {
          setImportOpen(false);
          setDroppedFiles(null);
        }}
      />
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
            <div className="text-lg font-bold">Drop audio or MP4 files to import into SYRØ</div>
            <div className="text-xs text-zinc-400 mt-1">MP3, FLAC, WAV, M4A, OGG, and MP4 supported</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App(props: AppProps) {
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const query = matchMedia('(max-width: 767px)');
    const resize = () => setCompact(query.matches);
    query.addEventListener('change', resize);
    return () => query.removeEventListener('change', resize);
  }, []);
  const mobile = compact && !window.syroDesktop;
  return (
    <LibraryProvider>
      <PlayerProvider>
        {mobile ? <Mobile {...props} /> : <AppShell {...props} iphone={false} />}
      </PlayerProvider>
    </LibraryProvider>
  );
}
