import * as cloud from '../cloud';
import { useId, useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Disc3, Pause, Play, Shuffle } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { buildPersonalizedMixes, deriveAlbums, deriveArtists, getRecentlyPlayedTracks, getRecentlyImportedTracks, getRecommendedTracks } from '../utils/musicMath';
import type { AppView, Track } from '../types/music';
import { CoverArt, MixArtwork } from './CoverArt';

interface HomeItem {
  id: string;
  title: string;
  detail?: string;
  cover?: string | string[] | null;
  destination?: AppView;
  play?: () => void;
  playing?: boolean;
  mix?: { color: string; covers: string[] };
  portrait?: boolean;
}

function HomeShelf({ title, items, expanded, onExpand, onOpen }: {
  title: string;
  items: HomeItem[];
  expanded: boolean;
  onExpand: () => void;
  onOpen: (item: HomeItem) => void;
}) {
  const id = useId();
  if (!items.length) return null;

  function scroll(direction: number) {
    const shelf = document.getElementById(id);
    shelf?.scrollBy({ left: shelf.clientWidth * direction, behavior: (document.documentElement.classList.contains('syro-reduced-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'instant' : 'smooth' });
  }

  return (
    <section aria-label={title}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[clamp(20px,3.15cqw,24px)] font-semibold leading-tight tracking-tight">{title}</h2>
        {!expanded && (
          <div className="flex items-center gap-1">
            {items.length > 2 && [-1, 1].map((direction) => (
              <button key={direction} type="button" className="hidden rounded-full p-1 hover:bg-black/5 dark:hover:bg-white/10 sm:block"
                aria-label={direction < 0 ? `Scroll ${title} left` : `Scroll ${title} right`} onClick={() => scroll(direction)}>
                {direction < 0 ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
              </button>
            ))}
            <button type="button" aria-label={`Show all ${title}`} onClick={onExpand}
              className="whitespace-nowrap px-1 text-xs font-semibold text-zinc-600 hover:underline dark:text-[var(--syro-secondary)]">Show all</button>
          </div>
        )}
      </div>
      <div id={id} className={expanded ? 'syro-home-grid' : 'syro-home-shelf'}>
        {items.map((item) => (
          <article className="syro-home-card relative min-w-0" key={item.id}>
            <button type="button" onClick={() => onOpen(item)} className="block w-full min-w-0 text-left" title={item.title}>
              {item.mix ? (
                <MixArtwork id={item.id} title={item.title} {...item.mix} />
              ) : (
                <CoverArt src={item.cover} alt={item.title} className="aspect-square w-full"
                  rounded={item.portrait ? 'rounded-full' : 'rounded-md'} iconSize={38} />
              )}
              <span className="mt-2 block truncate text-sm font-semibold">{item.title}</span>
              {item.detail && <span className="mt-0.5 block truncate text-xs text-zinc-600 dark:text-[var(--syro-secondary)]">{item.detail}</span>}
            </button>
            {item.play && (
              <button type="button" aria-label={`${item.playing ? 'Pause' : 'Play'} ${item.title}`} onClick={item.play} className="syro-home-play">
                {item.playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
              </button>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

export function HomeView({ onNavigate, onOpenImport }: { onNavigate: (view: AppView) => void; onOpenImport: () => void }) {
  const { tracks, playlists, playlistCovers, artistPortraits, history } = useLibrary();
  const { currentTrack, hasPlaybackSession, isPlaying, playTrack, playCollection, togglePlayPause } = usePlayer();
  const [expanded, setExpanded] = useState<string | null>(null);
  const { albums, artists, recent, mixes, recommended, trackMap } = useMemo(() => ({
    albums: deriveAlbums(tracks).filter((album) => album.name !== 'Imported Singles'),
    artists: deriveArtists(tracks).filter((artist) => artist.name !== 'Unknown Artist'),
    recent: getRecentlyPlayedTracks(tracks, tracks.length),
    mixes: buildPersonalizedMixes(tracks, playlists),
    recommended: getRecommendedTracks(tracks, 24),
    trackMap: new Map(tracks.map((track) => [track.id, track])),
  }), [tracks, playlists]);

  function song(track: Track, collection: Track[]): HomeItem {
    const selected = hasPlaybackSession && currentTrack?.id === track.id;
    return {
      id: track.id, title: track.title, detail: track.artist, cover: track.coverDataUrl, playing: selected && isPlaying,
      play: () => void (selected ? togglePlayPause() : playTrack(track, collection)),
    };
  }

  function open(item: HomeItem) {
    if (item.destination) onNavigate(item.destination);
    else item.play?.();
  }

  const albumItems = albums.map((album): HomeItem => ({
    id: JSON.stringify([album.artist.toLowerCase(), album.name.toLowerCase()]), title: album.name, detail: album.artist,
    cover: album.coverDataUrl, destination: { name: 'album', albumName: album.name, artistName: album.artist },
    play: () => {
      const collection = tracks.filter((track) => track.album.toLowerCase() === album.name.toLowerCase() && track.artist.toLowerCase() === album.artist.toLowerCase())
        .sort((a, b) => (a.trackNumber ?? 999) - (b.trackNumber ?? 999));
      void playCollection(collection, 0, false);
    },
  }));
  const playlistItems = playlists.map((playlist): HomeItem => ({
    id: playlist.id, title: playlist.name, detail: 'Playlist', cover: playlistCovers.get(playlist.id),
    destination: { name: 'playlist', playlistId: playlist.id },
    play: playlist.trackIds.length ? () => void playCollection(
      playlist.trackIds.flatMap((id) => trackMap.get(id) ?? []), 0, false,
    ) : undefined,
  }));
  const recentAlbums = [...new Set(recent.map((track) => JSON.stringify([track.artist.toLowerCase(), track.album.toLowerCase()])))]
    .flatMap((id) => {
      const album = albumItems.find((item) => item.id === id);
      return album ? [album] : [];
    });
  const quickSongs = [...new Map([
    ...(hasPlaybackSession && currentTrack ? [currentTrack] : []), ...recent, ...tracks,
  ].map((track) => [track.id, track])).values()].slice(0, 4);
  const quickAlbums = (recentAlbums.length ? recentAlbums : albumItems).slice(0, 2);
  const priority = [...quickSongs.map((track) => song(track, quickSongs)), ...quickAlbums, ...playlistItems.slice(0, 2)];
  const known = new Set(priority.map((item) => item.id));
  const shortcuts = [...priority, ...tracks.filter((track) => !known.has(track.id)).slice(0, 8).map((track) => song(track, tracks))]
    .slice(0, 8);
  const mixItems = mixes.map((mix): HomeItem => {
    const collection = mix.trackIds.flatMap((id) => trackMap.get(id) ?? []);
    return {
      id: mix.id, title: mix.title, detail: mix.subtitle,
      mix: { covers: [...new Set(collection.flatMap((track) => track.coverDataUrl ?? []))].slice(0, 3), color: mix.accent },
      destination: { name: 'smart-playlist', smartId: mix.id as `mix-${string}` },
      play: () => void playCollection(collection, 0, true),
    };
  });
  const favoriteArtistNames = new Set(tracks.filter((track) => track.liked).map((track) => track.artist));
  const historyTracks = [...new Set(history.map((event) => event.trackId))].flatMap((id) => trackMap.get(id) ?? []);
  const rotation = mixes.find((mix) => mix.id === 'mix-heavy-rotation');
  const repeatTracks = rotation?.trackIds.flatMap((id) => trackMap.get(id) ?? []) ?? [];
  const imported = getRecentlyImportedTracks(tracks, 12);
  const displayed = new Set([...repeatTracks, ...imported.slice(0, 5)].map((track) => track.id));
  const suggestions = recommended.filter((track) => !displayed.has(track.id));
  const shelves = [
    { title: 'Made for you', items: mixItems.filter((item) => /^mix-(daily|genre)/.test(item.id)) },
    { title: 'On Repeat', items: mixItems.filter((item) => item.id === 'mix-heavy-rotation').concat(repeatTracks.map((track) => song(track, repeatTracks))) },
    { title: 'Favorite artists', items: artists.filter((artist) => artist.playCount > 0 || favoriteArtistNames.has(artist.name)).map((artist): HomeItem => ({
      id: artist.name, title: artist.name, detail: `${artist.trackCount} ${artist.trackCount === 1 ? 'track' : 'tracks'}`,
      cover: artistPortraits[artist.name], portrait: true, destination: { name: 'artist', artistName: artist.name },
      play: () => void playCollection(tracks.filter((track) => track.artist === artist.name), 0, true),
    })) },
    { title: 'Recently played albums', items: recentAlbums },
    { title: 'Recommended for you', items: suggestions.map((track) => song(track, suggestions)) },
    { title: 'Rediscover your library', items: mixItems.filter((item) => item.id === 'mix-rediscover') },
    { title: 'Your playlists', items: playlistItems },
    { title: 'Recently imported', items: imported.map((track) => song(track, imported)) },
    { title: 'Listening history', items: historyTracks.map((track) => song(track, historyTracks)) },
  ];
  const visibleShelves = expanded ? shelves.filter(({ title }) => title === expanded) : shelves;
  const accent = currentTrack?.dominantColor ?? recent[0]?.dominantColor ?? tracks[0]?.dominantColor;

  if (!tracks.length) return (
    <div className="mx-auto max-w-lg px-6 py-20 text-center">
      <Disc3 size={35} className="mx-auto mb-4 text-[var(--accent)]" />
      <h1 className="text-3xl font-bold">Make SYRO yours</h1>
      <p className="mb-5 mt-2 text-sm text-zinc-600 dark:text-[var(--syro-secondary)]">{cloud.account ? 'No songs available yet.' : 'Import your music to start listening.'}</p>
      {cloud.canEdit() && (<button type="button" onClick={onOpenImport} className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-contrast)]">Import music</button>)}
    </div>
  );

  return (
    <div className="relative isolate space-y-6 px-4 pb-10 pt-5 @min-[700px]/tracks:px-7">
      <div key={accent} className="syro-collection-backdrop syro-track-enter -z-10" style={{ '--art-color': accent } as CSSProperties} aria-hidden="true" />
      {expanded ? (
        <button type="button" onClick={() => setExpanded(null)} className="flex items-center gap-2 text-sm font-semibold hover:underline">
          <ArrowLeft size={17} /> Back to Home
        </button>
      ) : (
        <section aria-label="Quick access">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            {cloud.account ? (
              <nav aria-label="Browse music" className="syro-browse">
                <button aria-current="page" onClick={()=>onNavigate({name:'home'})}>All</button>
                {(['songs','playlists','albums'] as const).map((tab,i)=>
                  <button key={tab} onClick={()=>onNavigate({name:'library',tab})}>{['Music','Playlists','Albums'][i]}</button>
                )}
              </nav>
            ) : <h1 className="text-lg font-bold tracking-tight">Home</h1>}
            <button type="button" onClick={() => void playCollection(tracks, 0, true)}
              className="flex items-center gap-2 rounded-full bg-black/5 px-3 py-2 text-xs font-semibold hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15">
              <Shuffle size={15} /> Shuffle library
            </button>
          </div>
          <div className="syro-home-shortcuts">
            {shortcuts.map((item) => (
              <button key={item.id} type="button" onClick={() => open(item)} title={item.title}
                className="flex min-w-0 items-center gap-2 overflow-hidden rounded-md bg-black/[.07] pr-2 text-left hover:bg-black/15 dark:bg-white/[.09] dark:hover:bg-white/[.16]">
                <CoverArt src={item.cover} alt={item.title} className="h-12 w-12" rounded="rounded-none" iconSize={17} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold sm:text-sm">{item.title}</span>
                  {item.detail && <span className="block truncate text-[11px] text-[var(--syro-secondary)]">{item.detail}</span>}
                </span>
                {item.playing && <Pause size={13} className="shrink-0 text-[var(--accent)]" />}
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="syro-home-sections" data-expanded={!!expanded}>
      {visibleShelves.map((shelf) => (
        <HomeShelf key={shelf.title} {...shelf} expanded={expanded === shelf.title} onOpen={open}
          onExpand={() => {
            setExpanded(shelf.title);
            document.querySelector('main')?.scrollTo(0, 0);
          }} />
      ))}
      </div>
    </div>
  );
}
