import { useEffect, useState } from 'react';
import App from './App';
import * as cloud from './cloud';
import { useLibrary } from './context/LibraryContext';
import { readPortableBackup } from './utils/libraryBackup';
import { readPortableLibrary } from './utils/db';
import type { Track } from './types/music';
import { TrackEditModal } from './components/TrackEditModal';

const auth = cloud.client?.auth!;
const redirectTo = window.syroDesktop ? 'https://syro-music.onrender.com/iphone/' : location.origin + location.pathname;
const panel =
  'grid gap-4 rounded-3xl bg-zinc-900 text-white p-6 [&_input]:bg-black/40 [&_input]:p-3 [&_input]:rounded-xl [&_button]:text-emerald-300';
export function CloudApp() {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(true);
  const [mode, setMode] = useState(location.hash.includes('type=recovery') ? 'Reset password' : 'Sign in');
  const [loading, setLoading] = useState(0);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const listener = (e: Event) => setMessage((e as CustomEvent).detail);
    const buffering = (e: Event) => setLoading((n) => Math.max(0, n + (e as CustomEvent).detail));
    window.addEventListener('stream-loading', buffering);
    window.addEventListener('sync-error', listener);
    const { data } = auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setMode('Reset password');
      if (event === 'SIGNED_OUT' || (cloud.account && session?.user.id !== cloud.account)) {
        location.reload();
        return;
      }
      if (!session) {
        setBusy(false);
        return;
      }
      if (cloud.account) return;
      setTimeout(async () => {
        try {
          const { owner } = await cloud.media('session');
          cloud.identify(session.user.id, owner);
          const queue = await cloud.preference('queue');
          if (queue) localStorage.setItem('syro.playbackSession' + cloud.account, JSON.stringify(queue));
          setName(session.user.user_metadata.name || session.user.email);
        } catch (e) {
          cloud.identify('', false);
          cloud.report(e);
        } finally {
          setBusy(false);
        }
      });
    });
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener('stream-loading', buffering);
      window.removeEventListener('sync-error', listener);
    };
  }, []);
  async function submit(form: FormData) {
    setBusy(true);
    setMessage('');
    const email = String(form.get('email')),
      password = String(form.get('password'));
    try {
      const { error } =
        mode === 'Register'
          ? await auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } })
          : mode === 'Recover'
            ? await auth.resetPasswordForEmail(email, { redirectTo })
            : mode === 'Reset password'
              ? await auth.updateUser({ password })
              : await auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (['Recover', 'Register'].includes(mode)) setMessage('Check your email for a confirmation link.');
      setMode('Sign in');
    } catch (e) {
      cloud.report(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {loading > 0 && (
        <div role="status" className="fixed top-2 left-2 z-[9999] rounded-full bg-black p-2 text-white">
          Opening stream...
        </div>
      )}
      {message && (
        <button
          role="alert"
          className="fixed z-[99999] top-6 left-4 right-4 p-4 bg-zinc-800 text-white rounded-xl"
          onClick={() => setMessage('')}
        >
          {message} ×
        </button>
      )}
      {name && mode !== 'Reset password' ? (
        <App
          iphone
          accountName={name}
          onSignOut={async () => {
            const { error } = await auth.signOut({ scope: 'local' });
            if (error) cloud.report(error);
          }}
        />
      ) : (
        <main className="min-h-dvh grid place-items-center bg-black p-5">
          <form
            className={panel + ' w-full max-w-sm'}
            onSubmit={(e) => {
              e.preventDefault();
              void submit(new FormData(e.currentTarget));
            }}
          >
            <h1 className="text-3xl font-bold tracking-widest">SYRO</h1>
            {mode !== 'Reset password' && <input type="email" name="email" required placeholder="Email" />}
            {mode !== 'Recover' && (
              <input type="password" name="password" required minLength={8} placeholder="Password" />
            )}
            <button disabled={busy} className="bg-emerald-950 rounded-xl py-3">
              {busy ? 'Connecting…' : mode}
            </button>
            {['Sign in', 'Register', 'Recover']
              .filter((m) => m !== mode)
              .map((m) => (
                <button type="button" key={m} onClick={() => setMode(m)}>
                  {m}
                </button>
              ))}
          {window.syroDesktop && <button type="button" onClick={()=>{sessionStorage.setItem('localMode','1');location.reload()}}>Open local library</button>}
          </form>
        </main>
      )}
    </>
  );
}

type Entry = { id: string; metadata: Track; published: boolean; ready: boolean; bytes: number };
export function CloudSettings() {
  const lib = useLibrary();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [usage, setUsage] = useState({ bytes: 0, database: 0, users: 0, calls: 0 });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Track>();
  const [logs, setLogs] = useState<string[]>([]);
  useEffect(() => {
    const log = (e: Event) =>
      setLogs((list) =>
        [new Date().toLocaleTimeString() + ' ' + (e as CustomEvent).detail, ...list].slice(0, 20),
      );
    window.addEventListener('sync-error', log);
    return () => window.removeEventListener('sync-error', log);
  }, []);
  const [rights, setRights] = useState(false);
  async function reload() {
    setUsage(await cloud.media('usage'));
    setEntries(await cloud.media('list'));
  }
  useEffect(() => {
    if (!cloud.owner) return;
    const progress = (e: Event) => setStatus((e as CustomEvent).detail);
    window.addEventListener('upload-progress', progress);
    void reload().catch(cloud.report);
    return () => window.removeEventListener('upload-progress', progress);
  }, []);
  async function run(job: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await job();
      await reload();
      await lib.refreshLibrary({ showLoading: false });
    } catch (e) {
      cloud.report(e);
    } finally {
      setBusy(false);
    }
  }
  function check(bytes: number) {
    if (!rights) throw Error('Confirm distribution rights first.');
    if (usage.bytes + bytes > 9e8)
      throw Error(
        'Need ' + bytes + ' bytes. Available ' + (9e8 - usage.bytes) + ' bytes. Select fewer files.',
      );
  }
  function upload(files: FileList) {
    const list = Array.from(files);
    if (list.some(f=>f.size>50000000)) return setStatus('Select files up to 50 MB each. No uploads started.');
    void run(async () => {
      check(
        list.reduce(
          (n, f) =>
            n +
            (entries.some((e) => !e.ready && e.metadata.fileName === f.name && e.bytes === f.size)
              ? 0
              : f.size + 200000),
          0,
        ),
      );
      const result = await lib.importAudioFiles(list, false, (n) => setStatus(n + ' / ' + list.length));
      setStatus(
        result.imported.length +
          ' drafts · ' +
          result.skippedDuplicates.length +
          ' duplicates · ' +
          result.failedFiles.length +
          ' failed · ' +
          result.unsupportedCount +
          ' unsupported',
      );
    });
  }
  async function migrate(files?: File[]) {
    const backup = files ? await readPortableBackup(files, setStatus) : null;
    const { library, media } = backup
      ? { library: backup.library, media: new Map([...backup.media].map(([id, m]) => [id, m.blob])) }
      : await readPortableLibrary();
    const pending = library.tracks.filter((t) => !entries.some((e) => e.id === t.id));
    const total = pending.filter(t=>(media.get(t.audioBlobId)?.size??0)<=50000000).reduce((n,t)=>n+200000+(media.get(t.audioBlobId)?.size??0),0);
    const oversized = pending.filter(t=>(media.get(t.audioBlobId)?.size??0)>50000000);
    const skipped = new Set(oversized.map(t=>t.id));
    check(total);
    if (
      !confirm(
        (skipped.size ? skipped.size+' files exceed 50 MB and will stay local. ' : '') + 'Reserve ' +
          total +
          ' new bytes as drafts and copy this device’s playlists, history and preferences to your account?',
      )
    )
      return;
    for (const track of library.tracks) {
      if(skipped.has(track.id)) continue;
      const file = media.get(track.audioBlobId);
      if (!file) throw Error('Missing ' + track.title);
      {
        const original = track.id;
        await cloud.upload(track, file, (p) => setStatus(track.title + ' · ' + p + '%'));
        if (original !== track.id) throw Error('Conflicting track ID');
      }
      await cloud.save('stats', track.id, cloud.personal(track));
    }
    for (const p of library.playlists) await cloud.save('playlist', p.id, p);
    for (const h of library.history) await cloud.save('history', h.id, h);
    await cloud.save('preferences', 'settings', library.settings);
    await cloud.save('preferences', 'searches', library.recentSearches);
    setStatus('Copied. '+skipped.size+' oversized files stayed local. Review drafts before publishing.');
  }
  return (
    <section className={panel}>
      <button
        onClick={async () => {
          const name = prompt('Display name')?.trim();
          if (name) {
            const { error } = await auth.updateUser({ data: { name } });
            if (error) cloud.report(error);
            else location.reload();
          }
        }}
      >
        Change display name
      </button>
      {cloud.owner && (
        <>
          <h2>Catalog studio</h2>
          {logs.length > 0 && (
            <details>
              <summary>Session errors</summary>
              {logs.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </details>
          )}
          <meter className="w-full" value={usage.bytes} max={1e9} high={8e8} />
          <small>
            {(usage.bytes / 1e9).toFixed(3)} GB reserved · 900 MB limit / 1 GB
            <br />
            Database {(usage.database / 1e6).toFixed(1)} MB · {usage.users} users · {usage.calls} function
            requests this month
          </small>
          <label>
            <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} /> I can
            distribute this media, artwork and lyrics.
          </label>
          <fieldset disabled={busy} className="grid gap-3 min-w-0">
            <label
              className="border border-dashed border-zinc-600 rounded-xl p-5"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                upload(e.dataTransfer.files);
              }}
            >
              Drop or select music and videos
              <input
                className="w-full"
                type="file"
                multiple
                accept=".mp3,.flac,.wav,.m4a,.mp4"
                onChange={(e) => {
                  if (e.target.files) upload(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
            <label>
              Import a verified desktop backup folder
              <input
                type="file"
                multiple
                {...{ webkitdirectory: '' }}
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  if (files.length) void run(() => migrate(files));
                  e.target.value = '';
                }}
              />
            </label>
            <button onClick={() => run(migrate)}>Import this device’s local library</button>
            <output>
              {busy ? 'Working… ' : ''}
              {status}
            </output>
            {entries.map((e) => (
              <article key={e.id} className="border-t border-white/10 py-3">
                <strong>{e.metadata.title}</strong> {e.published?'Published':'Private draft'}
                <p>
                  {e.metadata.artist} · {e.metadata.album}
                </p>
                {e.ready ? (
                  <div className="flex gap-4">
                    <button
                      onClick={async () => {
                        const art = await cloud.media('artwork', { id: [e.id] });
                        setEditing({ ...e.metadata, coverDataUrl: art[e.id] ?? null });
                      }}
                    >
                      Edit
                    </button>
                    <button
                      disabled={!rights && !e.published}
                      onClick={() =>
                        run(async () => {
                          await cloud.media('edit', { id: e.id, published: !e.published });
                        })
                      }
                    >
                      {e.published ? 'Unpublish' : 'Publish'}
                    </button>
                  </div>
                ) : (
                  'Incomplete'
                )}
                <button
                  onClick={() => {
                    if (confirm('Delete this media for everyone?'))
                      void run(async () => {
                        await cloud.media('delete', { id: e.id });
                      });
                  }}
                >
                  Delete
                </button>
              </article>
            ))}
          </fieldset>
          {editing && (
            <TrackEditModal
              track={editing}
              onClose={() => {
                setEditing(undefined);
                void reload().catch(cloud.report);
              }}
            />
          )}
        </>
      )}
    </section>
  );
}
