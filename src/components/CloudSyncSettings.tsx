import { useEffect, useState } from 'react';
import { useLibrary } from '../context/LibraryContext';
import {
  connectCloud,
  downloadCloudLibrary,
  readCloudSession,
  saveCloudSession,
  uploadCloudLibrary,
} from '../utils/cloudSync';

export function CloudSyncSettings({ accountName }: { accountName: string }) {
  const [session, setSession] = useState(readCloudSession);
  const [url, setUrl] = useState(session?.url ?? '');
  const [password, setPassword] = useState('');
  const [linkKey, setLinkKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [confirmDownload, setConfirmDownload] = useState(false);
  const { refreshLibrary } = useLibrary();
  const desktop = window.syroDesktop;

  useEffect(() => {
    setConfirmDownload(false);
  }, [session]);

  async function perform(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await task();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Cloud sync failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-black/10 p-5 dark:border-white/10">
      <h2 className="text-lg font-bold">Cloud library</h2>
      <p className="text-sm text-zinc-600 dark:text-[var(--syro-secondary)]">
        Upload your library from one device and download it on the other. Songs, videos, playlists, and edits travel together.
      </p>
      {desktop && !session && (
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          void perform(async () => {
            if (!await desktop.verifyPassword(password)) throw new Error('Incorrect Windows account password.');
            setStatus('Connecting your account…');
            const connected = await connectCloud(url, accountName, password, linkKey || undefined);
            saveCloudSession(connected);
            setSession(connected);
            setPassword('');
            setLinkKey('');
            setStatus('Connected. Select Upload library to send your music to the cloud.');
          });
        }}>
          <label className="block text-sm">
            Cloud service URL
            <input type="url" required value={url} onChange={(event) => setUrl(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-current/15 bg-transparent p-2.5" />
          </label>
          <label className="block text-sm">
            Windows account password
            <input type="password" required autoComplete="current-password" value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-current/15 bg-transparent p-2.5" />
          </label>
          <label className="block text-sm">
            Cloud setup key (first connection)
            <input type="password" value={linkKey} onChange={(event) => setLinkKey(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-current/15 bg-transparent p-2.5" />
          </label>
          <button disabled={busy} className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] disabled:opacity-50">
            Connect cloud account
          </button>
        </form>
      )}
      {session && (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void perform(async () => {
            setStatus('Preparing upload…');
            await uploadCloudLibrary(session, setStatus);
            setStatus('Library uploaded.');
          })} className="rounded-lg bg-black/5 px-3 py-2 text-sm font-semibold dark:bg-white/10">
            Upload library
          </button>
          <button type="button" disabled={busy} onClick={() => setConfirmDownload(true)}
            className="rounded-lg bg-black/5 px-3 py-2 text-sm font-semibold dark:bg-white/10">
            Download library
          </button>
          {desktop && (
            <button type="button" disabled={busy} onClick={() => {
              saveCloudSession(null);
              setSession(null);
              setStatus('');
            }} className="rounded-lg bg-black/5 px-3 py-2 text-sm dark:bg-white/10">
              Disconnect cloud
            </button>
          )}
        </div>
      )}
      {session && confirmDownload && (
        <div className="space-y-2 rounded-lg bg-amber-500/10 p-3 text-sm">
          <p>Downloading replaces this device’s library with the cloud copy. Upload or back up any local edits you need first.</p>
          <div className="flex gap-3">
            <button type="button" disabled={busy} className="font-semibold underline"
              onClick={() => void perform(async () => {
                setConfirmDownload(false);
                setStatus('Checking the cloud library…');
                const downloaded = await downloadCloudLibrary(session, setStatus);
                if (downloaded) await refreshLibrary();
                setStatus(downloaded ? 'Library downloaded.' : 'Upload your library from the PC first.');
              })}>Replace from cloud</button>
            <button type="button" onClick={() => setConfirmDownload(false)}>Cancel</button>
          </div>
        </div>
      )}
      {status && <p role="status" className="text-sm">{status}</p>}
    </section>
  );
}
