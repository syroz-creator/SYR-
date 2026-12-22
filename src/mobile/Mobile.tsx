import { appleMobile } from '../audio/appleMobile';
import { readAllFilesFromDataTransfer } from '../components/ImportModal';
import { exportPortableLibrary, importPortableLibrary } from '../utils/libraryBackup';
﻿import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  Home,
  Search,
  Library,
  Plus,
  Import,
  Music2,
  Play,
  ChevronLeft,
  Ellipsis,
  Heart,
  ListPlus,
  ListEnd,
  X,
  Disc3,
  Check,
  ArrowUp,
  ArrowDown,
  Pencil,
  Trash2,
  Settings,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { EQ_FREQUENCIES } from '../types/music';
import { EQ_PRESETS } from '../utils/musicMath';
import type { Track, EQPresetId } from '../types/music';
import { CoverArt } from '../components/CoverArt';
import { TrackEditModal } from '../components/TrackEditModal';
import { MobilePlayer } from './MobilePlayer';
import './mobile.css';

type Group = {
  id: string;
  name: string;
  items: Track[];
  cover?: string | string[];
  artist?: boolean;
  subtitle?: string;
  playlist?: string;
};
type Sheet =
  | 'Create'
  | 'New playlist'
  | 'Queue'
  | 'Options'
  | 'Add to playlist'
  | 'Edit'
  | 'Rename'
  | 'Delete playlist'
  | 'Delete song'
  | 'Add songs';
const tabs = ['Home', 'Search', 'Your Library', 'Create'] as const;
const icons = [Home, Search, Library, Plus];
const filters = ['All', 'Music', 'Playlists', 'Albums'];
const count = (n: number) => n + (n === 1 ? ' song' : ' songs');
const photo = (t?: Track) => t?.coverDataUrl || t?.videoThumbnail;
function Art({ group }: { group: Group }) {
  return (
    <CoverArt
      src={group.cover || photo(group.items[0])}
      alt={group.name}
      rounded={group.artist ? 'rounded-full' : 'rounded-md'}
    />
  );
}
function indexMusic(tracks: Track[], artist: boolean, portraits: Record<string, string>) {
  const map = new Map<string, Group>();
  for (const t of tracks) {
    const id = artist ? 'artist:' + t.artist : JSON.stringify([t.album, t.artist]);
    if (!map.has(id))
      map.set(id, {
        id,
        name: artist ? t.artist : t.album,
        artist,
        items: [],
        cover: artist ? portraits[t.artist] : undefined,
        subtitle: artist ? 'Artist' : t.artist,
      });
    map.get(id)!.items.push(t);
  }
  return [...map.values()];
}

// Limit DOM work on long libraries without truncating the playback queue.
function SongRows({ items, render }: {
  items: Track[];
  render: (track: Track, index: number) => React.ReactNode;
}) {
  const [limit, setLimit] = useState(60);
  const more = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const node = more.current;
    if (!node || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        setLimit(count => count + 60);
      }
    }, { root: node.closest('main'), rootMargin: '700px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [limit, items.length]);
  return <>
    {items.slice(0, limit).map(render)}
    {limit < items.length && (
      <button ref={more} onClick={() => setLimit(count => count + 60)}>Show more songs</button>
    )}
  </>;
}

export function Mobile() {
  const lib = useLibrary(),
    p = usePlayer();
  const { tracks, playlists, playlistCovers, artistPortraits } = lib;
  const [tab, setTab] = useState<string>('Home'),
    [filter, setFilter] = useState('All'),
    [query, setQuery] = useState('');
  const [detail, open] = useState(''),
    [sheet, show] = useState<Sheet | null>(null),
    [selection, select] = useState<{ id: string; index?: number }>();
  const [message, notify] = useState(''),
    [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const scroll = useRef(0),
    main = useRef<HTMLElement>(null);
  const { added, recent, artists, albums, lists, liked, byId } = useMemo(() => {
    const added = [...tracks].sort((a, b) => b.addedAt - a.addedAt);
    const recent = tracks
      .filter((t) => t.lastPlayedAt)
      .sort((a, b) => b.lastPlayedAt! - a.lastPlayedAt!)
      .slice(0, 8);
    const byId = new Map(tracks.map((t) => [t.id, t]));
    const lists: Group[] = playlists.map((l) => ({
      id: 'list:' + l.id,
      playlist: l.id,
      name: l.name,
      cover: playlistCovers.get(l.id),
      items: l.trackIds.map((id) => byId.get(id)).filter(Boolean) as Track[],
    }));
    const liked: Group = { id: 'liked', name: 'Liked songs', items: added.filter((t) => t.liked) };
    const artists = indexMusic(added, true, artistPortraits)
      .map((g) => ({ ...g, score: g.items.reduce((n, t) => n + t.playCount + Number(t.liked), 0) }))
      .sort((a, b) => b.score - a.score);
    const albums = indexMusic(added, false, artistPortraits);
    for (const a of albums) a.items.sort((a, b) => (a.trackNumber ?? 0) - (b.trackNumber ?? 0));
    return { added, recent, artists, albums, lists, liked, byId };
  }, [tracks, playlists, playlistCovers, artistPortraits]);
  const group = useMemo(() => detail
    ? lists.find(g => g.id === detail) ?? albums.find(g => g.id === detail)
      ?? artists.find(g => g.id === detail) ?? (liked.id === detail ? liked : undefined)
    : undefined, [lists, albums, artists, liked, detail]);
  const target = selection && byId.get(selection.id);
  const settings = detail === 'settings';
  const current = p.hasPlaybackSession ? p.currentTrack : null;
  const color =
    group?.items[0]?.dominantColor ||
    current?.dominantColor ||
    recent[0]?.dominantColor ||
    added[0]?.dominantColor ||
    'var(--accent)';
  const pick = () => {
    show(null);
    void navigator.storage?.persist?.().catch(() => false);
    input.current?.click();
  };
  async function load(files: File[]) {
    if (busy || !files.length) return;
    setBusy(true);
    try {
      const result = await lib.importAudioFiles(files, false, (n) =>
        notify('Importing ' + n + ' of ' + files.length),
      );
      const skipped = files.length - result.imported.length;
      notify('Imported ' + result.imported.length + (skipped ? ' · Skipped ' + skipped : ''));
    } catch {
      notify('Import failed. Check available storage.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!busy && message) {
      const timer = setTimeout(() => notify(''), 3600);
      return () => clearTimeout(timer);
    }
  }, [busy, message]);
  function navigate(next: string) {
    setTab(next);
    setFilter('All');
    open('');
    scroll.current = 0;
    main.current?.scrollTo(0, 0);
  }
  function visit(id: string) {
    scroll.current = main.current?.scrollTop || 0;
    open(id);
  }
  function back() {
    open('');
    requestAnimationFrame(() => main.current?.scrollTo(0, scroll.current));
  }
  function options(t: Track, index?: number) {
    select({ id: t.id, index });
    show('Options');
  }
  const action = (fn: () => unknown) => () => {
    show(null);
    fn();
  };
  const importButton = (
    <button className="pill" disabled={busy} onClick={pick}>
      <Import size={18} />
      Import music
    </button>
  );
  const create = (
    <button
      className="line"
      onClick={() => {
        select(undefined);
        show('New playlist');
      }}
    >
      <Plus />
      New playlist
    </button>
  );
  const banner = (
    <div className="welcome">
      <div className="vinyl">
        <Disc3 size={82} strokeWidth={1.25} />
      </div>
      <h1>Your sound, in SYRO</h1>
      <p>Bring your songs and music videos together. Listen right from this device.</p>
      {importButton}
    </div>
  );
  const rows = (items: Track[]) =>
    <SongRows key={tab === 'Search' ? query : detail || tab} items={items} render={(t, i) => (
      <div className="line song" key={t.id + i}>
        <button
          className="line grow"
          onPointerDown={() => p.prepareTrack(t)}
          onClick={() =>
            p.playCollection(items, i, undefined, { id: detail || tab, label: group?.name || tab })
          }
        >
          <span className="thumb">
            <CoverArt src={photo(t)} alt={t.title} rounded="rounded-md" />
          </span>
          <span className="copy" data-active={current?.id === t.id}>
            {t.title}
            <small>
              {t.format === 'MP4' ? 'Video · ' : ''}
              {t.artist}
            </small>
          </span>
        </button>
        <button aria-label={'Options for ' + t.title} onClick={() => options(t, i)}>
          <Ellipsis />
        </button>
      </div>
    )} />;
  function cards(groups: Group[], title?: string) {
    if (!groups.length) return null;
    return (
      <section>
        {title && <h2>{title}</h2>}
        <div className={title ? 'rail' : 'tiles'}>
          {groups.map((g) => (
            <button key={g.id} onClick={() => visit(g.id)}>
              <span className="square">
                <Art group={g} />
              </span>
              <span className="copy">
                {g.name}
                <small>{g.subtitle || count(g.items.length)}</small>
              </span>
            </button>
          ))}
        </div>
      </section>
    );
  }
  const term = query.trim().toLowerCase();
  const matches = (v: string) => v.toLowerCase().includes(term);
  const page = useMemo(() => {
    if (lib.isLoading) return <p role="status">Loading library…</p>;
    if (settings) return <Preferences />;
    if (group)
      return (
        <>
          <div className="hero">
            <Art group={group} />
          </div>
          <h1>{group.name}</h1>
          <div className="line">
            <p className="grow">
              {group.subtitle && group.subtitle + ' · '}
              {count(group.items.length)}
            </p>
            {group.playlist && (
              <>
                <button aria-label="Add songs" onClick={() => show('Add songs')}>
                  <Plus />
                </button>
                <button
                  aria-label="Playlist options"
                  onClick={() => {
                    select(undefined);
                    show('Options');
                  }}
                >
                  <Ellipsis />
                </button>
              </>
            )}
            {!!group.items.length && (
              <button
                className="pill"
                aria-label="Play collection"
                onClick={() =>
                  p.playCollection(group.items, 0, undefined, { id: group.id, label: group.name })
                }
              >
                <Play fill="currentColor" />
              </button>
            )}
          </div>
          {rows(group.items)}
          {!group.items.length && (
            <p>{group.playlist ? 'Tap + to add songs.' : 'Like songs to save them here.'}</p>
          )}
        </>
      );
    if (tab === 'Search') {
      const results = !query.trim() ? added : added.filter((t) => matches([t.title, t.artist, t.album].join(' ')));
      const groups = !query.trim() ? [] : [...lists, ...artists, ...albums].filter((g) => matches(g.name));
      return (
        <>
          <h1>Search</h1>
          <label className="line field">
            <Search />
            <input
              type="search"
              placeholder="Songs, artists, albums, playlists"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {query.trim() && cards(groups, 'Collections')}
          <h2>{query.trim() ? 'Songs' : 'Recently added'}</h2>
          {rows(results)}
          {!results.length && (
            <p>{tracks.length ? 'No matching songs' : 'Import music to search your library.'}</p>
          )}
        </>
      );
    }
    const home = tab === 'Home';
    return (
      <>
        {!home && (
          <div className="line">
            <h1 className="grow">Your Library</h1>
            {importButton}
          </div>
        )}
        <div className="chips">
          {home && (
            <button aria-label="Settings" className="avatar" onClick={() => visit('settings')}>
              <Settings size={19} />
            </button>
          )}
          {filters.map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
          {home && tracks.length > 0 && <div className="pc-import">{importButton}</div>}
        </div>
        {filter === 'Playlists' ? (
          <>
            {create}
            {cards(lists)}
          </>
        ) : filter === 'Albums' ? (
          cards(albums) || banner
        ) : filter === 'Music' ? (
          <>
            <h2>All music</h2>
            {tracks.length ? rows(added) : banner}
          </>
        ) : (
          <>
            {home && !!recent.length && (
              <div className="recent">
                {recent.map((t, i) => (
                  <button key={t.id} onPointerDown={() => p.prepareTrack(t)} onClick={() => p.playCollection(recent, i)}>
                    <span className="thumb">
                      <CoverArt src={photo(t)} alt={t.title} rounded="" />
                    </span>
                    <b>{t.title}</b>
                  </button>
                ))}
              </div>
            )}
            {!home && (
              <button className="line" onClick={() => visit('liked')}>
                <Heart fill="var(--accent)" />
                Liked songs · {liked.items.length}
              </button>
            )}
            {cards(lists, 'Your playlists')}
            {!tracks.length ? (
              banner
            ) : home ? (
              <>
                <section>
                  <h2>Recently added</h2>
                  <div className="rail">
                    {added.slice(0, 20).map((t, i) => (
                      <button key={t.id} onPointerDown={() => p.prepareTrack(t)} onClick={() => p.playCollection(added, i)}>
                        <span className="square">
                          <CoverArt src={photo(t)} alt={t.title} rounded="rounded-md" />
                        </span>
                        <span className="copy">
                          {t.title}
                          <small>{t.artist}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
                {cards(
                  artists.filter((g) => g.score > 0),
                  'Favorite artists',
                )}
                {cards(albums, 'Albums')}
              </>
            ) : (
              <>
                <h2>Songs</h2>
                {rows(added)}
              </>
            )}
          </>
        )}
      </>
    );
  }, [lib, detail, tab, filter, query, current?.id, p.playCollection, busy]);
  const drag = useRef(0);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (sheet && sheet !== 'Edit') dialog.current?.showModal();
  }, [sheet]);
  return (
    <div className="phone" data-desktop={!!window.syroDesktop}
      onDragOver={e=>{if(e.dataTransfer.types.includes('Files')) e.preventDefault()}}
      onDrop={e=>{
        if(!e.dataTransfer.types.includes('Files'))return;
        e.preventDefault();
        if(!busy && !sheet) void readAllFilesFromDataTransfer(e.dataTransfer).then(load).catch(()=>notify('Could not read these files.'));
      }}
      style={{ '--tint': color } as React.CSSProperties}>
      <input
        hidden
        ref={input}
        type="file"
        accept="audio/*,video/mp4,.mp4,.flac,.ogg,.m4a"
        multiple
        onChange={(e) => {
          void load(Array.from(e.target.files || []));
          e.target.value = '';
        }}
      />
      <main
        data-home={tab === 'Home' && !detail}
        ref={main}
        key={detail || tab}
        data-playing={!!current}
        inert={(!!current && p.isFullScreenOpen) || sheet === 'Edit'}
      >
        {detail && (
          <button aria-label="Back" onClick={back}>
            <ChevronLeft />
          </button>
        )}
        {page}
      </main>
      <div className="dock" inert={sheet === 'Edit'}>
        {current && (
          <MobilePlayer
            track={current}
            queue={() => show('Queue')}
            options={() => options(current)}
            edit={() => {
              select({ id: current.id });
              show('Edit');
            }}
          />
        )}
        <nav inert={!!current && p.isFullScreenOpen}>
          {tabs.map((name, i) => {
            const Icon = icons[i];
            return (
              <button
                key={name}
                aria-current={tab === name ? 'page' : undefined}
                onClick={() => (name === 'Create' ? show('Create') : navigate(name))}
              >
                <Icon size={26} strokeWidth={tab === name ? 2.6 : 1.85} />
                {name}
              </button>
            );
          })}
        </nav>
      </div>
      {sheet === 'Edit' && target ? (
        <TrackEditModal track={target} onClose={() => show(null)} />
      ) : (
        sheet && (
          <dialog
            key={sheet}
            ref={dialog}
            onCancel={() => show(null)}
            onClick={(e) => {
              if (e.target === dialog.current) show(null);
            }}
          >
            <div className="sheet">
              <header
                className="line"
                onTouchStart={(e) => {
                  drag.current = e.touches[0].clientY;
                }}
                onTouchEnd={(e) => {
                  if (e.changedTouches[0].clientY - drag.current > 55) show(null);
                }}
              >
                <h2 className="grow">{sheet === 'Options' ? target?.title || group?.name : sheet}</h2>
                <button aria-label="Close" onClick={() => show(null)}>
                  <X />
                </button>
              </header>
              {sheet === 'Create' && (
                <>
                  {create}
                  <button className="line" disabled={busy} onClick={pick}>
                    <Import />
                    Import music
                  </button>
                </>
              )}
              {(sheet === 'New playlist' || sheet === 'Rename') && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const name = String(new FormData(e.currentTarget).get('name')).trim();
                    if (!name) return;
                    if (sheet === 'Rename' && group?.playlist)
                      await lib.updatePlaylist(group.playlist, { name });
                    else {
                      const list = await lib.createPlaylist(name, '', target ? [target.id] : []);
                      p.setFullScreenOpen(false);
                      visit('list:' + list.id);
                    }
                    show(null);
                  }}
                >
                  <input
                    className="field"
                    autoFocus
                    required
                    name="name"
                    placeholder="Playlist name"
                    defaultValue={sheet === 'Rename' ? group?.name : ''}
                  />
                  <button className="pill">Save</button>
                </form>
              )}
              {sheet === 'Options' && target && (
                <>
                  <button className="line" onClick={action(() => lib.toggleLikeTrack(target.id))}>
                    <Heart />
                    {target.liked ? 'Unlike' : 'Like song'}
                  </button>
                  <button className="line" onClick={action(() => p.playNextInQueue(target))}>
                    <ListPlus />
                    Play next
                  </button>
                  <button className="line" onClick={action(() => p.addToQueue(target))}>
                    <ListEnd />
                    Add to queue
                  </button>
                  <button className="line" onClick={() => show('Add to playlist')}>
                    <Plus />
                    Add to playlist
                  </button>
                  {group?.playlist && selection?.index != null && (
                    <button
                      className="line"
                      onClick={action(() => lib.removeTrackFromPlaylist(group.playlist!, selection.index!))}
                    >
                      Remove from playlist
                    </button>
                  )}
                  <button className="line" onClick={() => show('Edit')}>
                    <Pencil />
                    Edit song and lyrics
                  </button>
                  <button className="line" onClick={() => show('Delete song')}>
                    <Trash2 />
                    Delete song
                  </button>
                </>
              )}
              {sheet === 'Options' && !target && group?.playlist && (
                <>
                  <button className="line" onClick={() => show('Rename')}>
                    Rename
                  </button>
                  <button className="line" onClick={() => show('Delete playlist')}>
                    Delete playlist
                  </button>
                </>
              )}
              {sheet.startsWith('Delete') && (
                <>
                  <p>Remove {target?.title || group?.name} from your library?</p>
                  <button
                    className="pill"
                    onClick={action(() => {
                      if (target) return lib.deleteTrack(target.id);
                      if (group?.playlist) {
                        back();
                        return lib.deletePlaylist(group.playlist);
                      }
                    })}
                  >
                    Delete
                  </button>
                </>
              )}
              {sheet === 'Add songs' && group?.playlist && (
                <>
                  {!added.length && importButton}
                  {added.map((t) => {
                    const saved = group.items.includes(t);
                    return (
                      <button
                        className="line"
                        key={t.id}
                        disabled={saved}
                        onClick={() => lib.addTrackToPlaylist(group.playlist!, t.id)}
                      >
                        {saved ? <Check /> : <Plus />}
                        {t.title}
                      </button>
                    );
                  })}
                </>
              )}
              {sheet === 'Add to playlist' && target && (
                <>
                  <button className="line" onClick={() => show('New playlist')}>
                    <Plus />
                    New playlist
                  </button>
                  {lists.map((l) => (
                    <button
                      key={l.id}
                      className="line"
                      onClick={action(() => lib.addTrackToPlaylist(l.playlist!, target.id))}
                    >
                      {l.name}
                    </button>
                  ))}
                </>
              )}
              {sheet === 'Queue' && (
                <>
                  <p>Playing · {current?.title}</p>
                  {p.queue.map(
                    (t, i) =>
                      i > p.queueIndex && (
                        <div key={i} className="line">
                          <span className="copy">
                            {t.title}
                            <small>{t.artist}</small>
                          </span>
                          <button
                            aria-label="Move up"
                            disabled={i === p.queueIndex + 1}
                            onClick={() => p.reorderQueue(i, i - 1)}
                          >
                            <ArrowUp />
                          </button>
                          <button
                            aria-label="Move down"
                            disabled={i === p.queue.length - 1}
                            onClick={() => p.reorderQueue(i, i + 1)}
                          >
                            <ArrowDown />
                          </button>
                          <button aria-label="Remove" onClick={() => p.removeFromQueue(i)}>
                            <X />
                          </button>
                        </div>
                      ),
                  )}
                  <button className="line" onClick={p.clearUpcomingQueue}>
                    Clear upcoming
                  </button>
                </>
              )}
            </div>
          </dialog>
        )
      )}
      {((message && !p.isFullScreenOpen) || p.audioError) && (
        <button
          className="notice"
          role="status"
          onClick={() => {
            notify('');
            p.clearAudioError();
          }}
        >
          {p.audioError || message}
        </button>
      )}
    </div>
  );
}

function Preferences() {
  const [transfer,setTransfer] = useState('');
  const [working,setWorking] = useState(false);
  const folder=useRef<HTMLInputElement>(null);
  async function backup(files?:File[]){
    if(working||!window.syroLibraryBackup)return;
    setWorking(true);
    try{
      if(files){
        const result=await importPortableLibrary(files,setTransfer);
        await refreshLibrary({showLoading:false});
        setTransfer('Imported '+result.added+' tracks and '+result.playlists+' playlists.');
      }else{
        const result=await exportPortableLibrary(window.syroLibraryBackup,setTransfer);
        setTransfer(result?'Saved '+result.tracks+' tracks to '+result.folder:'');
      }
    }catch(error){setTransfer(error instanceof Error?error.message:'Transfer failed')}
    finally{setWorking(false)}
  }
  const { refreshLibrary, settings: s, updateSettings: update, setEqPreset, setEqBand } = useLibrary();
  return (
    <>
      <h1>Settings</h1>
      <p>Music stored on this device</p>
      <h2>Appearance</h2>
      <label className="line">
        Dark mode
        <input
          type="checkbox"
          checked={s.theme === 'dark'}
          onChange={(e) => update({ theme: e.target.checked ? 'dark' : 'light' })}
        />
      </label>
      <label className="line">
        Accent color
        <input
          type="color"
          value={s.accentColor}
          onChange={(e) => update({ accentColor: e.target.value, accentCustomized: true })}
        />
      </label>
      <label className="line">
        Reduce motion
        <input
          type="checkbox"
          checked={s.reduceMotion}
          onChange={(e) => update({ reduceMotion: e.target.checked })}
        />
      </label>
      <h2>Playback</h2>
      {appleMobile ? <p>Imported songs are saved on this device. Lock the screen while a song plays to keep listening. Crossfade and EQ are unavailable on iOS.</p> : <>
      <label className="line">
        Crossfade · {s.crossfadeSeconds}s
        <input
          type="range"
          min="0"
          max="12"
          value={s.crossfadeSeconds}
          onChange={(e) => update({ crossfadeSeconds: +e.target.value })}
        />
      </label>
      <label className="line">
        Equalizer
        <select value={s.eqPreset} onChange={(e) => setEqPreset(e.target.value as EQPresetId)}>
          {Object.keys(EQ_PRESETS).map((id) => (
            <option value={id} key={id}>
              {EQ_PRESETS[id as EQPresetId].label}
            </option>
          ))}
        </select>
      </label>
      {s.eqPreset === 'custom' &&
        EQ_FREQUENCIES.map((hz, i) => (
          <label key={hz} className="line">
            {hz} Hz · {s.eqBands[i]} dB
            <input
              type="range"
              min="-12"
              max="12"
              value={s.eqBands[i]}
              onChange={(e) => setEqBand(i, +e.target.value)}
            />
          </label>
        ))}
      </>}
      {window.syroLibraryBackup && <>
        <h2>Local library</h2>
        <button disabled={working} onClick={()=>void backup()}>Export library</button>
        <button disabled={working} onClick={()=>folder.current?.click()}>Import backup folder</button>
        <input hidden multiple type="file" ref={folder} {...{webkitdirectory:''}} onChange={e=>{
          const files=Array.from(e.target.files??[]); e.target.value=''; if(files.length)void backup(files);
        }}/>
        <output>{transfer}</output>
      </>}
    </>
  );
}
