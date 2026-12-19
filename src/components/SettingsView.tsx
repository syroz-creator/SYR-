import * as cloud from '../cloud';
import {CloudSettings} from '../CloudApp';
import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  HardDrive,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { CloudSyncSettings } from './CloudSyncSettings';
import { useLibrary } from '../context/LibraryContext';
import {
  EQ_FREQUENCIES,
  type EQPresetId,
} from '../types/music';
import { ACCENT_SWATCHES, EQ_PRESETS, exportPlaylistM3U, formatBytes, parseM3UPlaylist } from '../utils/musicMath';
import type { LibraryBackupPayload } from '../utils/db';
import { exportPortableLibrary, importPortableLibrary } from '../utils/libraryBackup';

export const SettingsView: React.FC<{ accountName?: string }> = ({ accountName }) => {
  const {
    tracks,
    playlists,
    settings,
    updateSettings,
    setEqPreset,
    setEqBand,
    clearListeningHistory,
    exportBackup,
    restoreBackup,
    refreshLibrary,
    isLoading,
    createPlaylist,
    fetchStorageStats,
  } = useLibrary();

  const [storageInfo, setStorageInfo] = useState<{
    audioBytes: number;
    trackCount: number;
    playlistCount: number;
    historyCount: number;
    browserUsedBytes: number | null;
    browserQuotaBytes: number | null;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [transferringLibrary, setTransferringLibrary] = useState(false);

  const folderInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const playlistImportRef = useRef<HTMLInputElement>(null);
  const libraryTransfer = useRef(false);
  const tooLarge = tracks.filter(t => t.fileSize > 50000000);
  const reserved = tracks.reduce((sum,t)=>sum+t.fileSize+200000,0);
  const backupWriter = window.syroLibraryBackup;

  useEffect(() => {
    void fetchStorageStats().then(setStorageInfo);
  }, [fetchStorageStats, tracks.length, playlists.length]);

  const transferLibrary = async (action: () => Promise<void>) => {
    if (libraryTransfer.current) return;
    libraryTransfer.current = true;
    setTransferringLibrary(true);
    try {
      await action();
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Could not transfer the library.');
    } finally {
      libraryTransfer.current = false;
      setTransferringLibrary(false);
    }
  };

  const handleExportLibrary = () => transferLibrary(async () => {
    if (!backupWriter) return;
    setStatusMessage('Choose where to save your library backup.');
    const result = await exportPortableLibrary(backupWriter, setStatusMessage);
    setStatusMessage(result ? `Exported ${result.tracks} tracks and ${result.playlists} playlists to ${result.folder}.` : null);
  });

  const handleImportLibrary = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length) return;
    void transferLibrary(async () => {
      setStatusMessage('Reading your library backup…');
      const result = await importPortableLibrary(files, setStatusMessage);
      await refreshLibrary({ showLoading: false });
      setStatusMessage(`Imported ${result.added} new tracks and ${result.playlists} playlists. Merged ${result.matched} matching tracks.`);
    });
  };

  const handleExportBackup = async () => {
    setStatusMessage('Preparing full library backup...');
    const payload = await exportBackup();
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `syro-library-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported ${payload.tracks.length} tracks and ${payload.playlists.length} playlists.`);
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const payload = JSON.parse(text) as LibraryBackupPayload;
      const res = await restoreBackup(payload);
      setStatusMessage(
        `Restored ${res.tracksRestored} tracks and ${res.playlistsRestored} playlists.`,
      );
    } catch {
      setStatusMessage('Failed to restore backup. Please choose a valid SYRØ JSON backup file.');
    }
    e.target.value = '';
  };

  const handleImportPlaylistFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      if (file.name.endsWith('.json')) {
        const parsed = JSON.parse(content) as { name?: string; description?: string; trackIds?: string[] };
        const validIds = (parsed.trackIds ?? []).filter((id) => tracks.some((t) => t.id === id));
        await createPlaylist(parsed.name || file.name.replace(/\.json$/i, ''), parsed.description || '', validIds);
        setStatusMessage(`Imported JSON playlist with ${validIds.length} matched songs.`);
      } else {
        const res = parseM3UPlaylist(content, tracks);
        await createPlaylist(res.name, 'Imported from M3U playlist', res.matchedTrackIds);
        setStatusMessage(
          `Imported "${res.name}" (${res.matchedTrackIds.length} matched, ${res.unmatchedEntries.length} unmatched).`,
        );
      }
    } catch {
      setStatusMessage('Unable to parse playlist file.');
    }
    e.target.value = '';
  };

  const handleExportAllPlaylists = () => {
    if (playlists.length === 0) {
      setStatusMessage('No playlists available to export.');
      return;
    }
    const bundle = playlists.map((pl) => ({
      name: pl.name,
      description: pl.description,
      m3u: exportPlaylistM3U(pl, tracks),
      trackIds: pl.trackIds,
    }));
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `syro-playlists-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`Exported ${playlists.length} playlists.`);
  };

  const formatFreq = (hz: number) => (hz >= 1000 ? `${hz / 1000}k` : `${hz}`);

  return (
    <div className="px-5 md:px-8 pt-6 pb-12 max-w-4xl space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-zinc-950 dark:text-white">
          Settings
        </h1>
        <p className="text-sm text-zinc-500 dark:text-[var(--syro-secondary)] mt-1">
          Personalize appearance, audio engine, equalizer curves, and local storage
        </p>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] text-xs font-medium text-zinc-900 dark:text-zinc-100 flex items-center justify-between gap-3"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {cloud.account ? <CloudSettings/> : <>
      <section className="rounded-2xl p-5 bg-white dark:bg-[var(--syro-panel)] space-y-3">
        <h2 className="font-semibold">Supabase Free storage check</h2>
        <p>Local mode. No files uploaded.</p>
        {import.meta.env.VITE_SUPABASE_URL && <button className="text-emerald-400" onClick={()=>{sessionStorage.setItem('localMode','cloud');location.reload()}}>Sign in to SYRO Cloud</button>}
        <meter className="w-full" max={900000000} value={reserved}/>
        <p>{(reserved/1e6).toFixed(1)} MB estimated including artwork / 900 MB app limit</p>
        {tooLarge.length>0 && <details><summary>{tooLarge.length} files exceed 50 MB each</summary>
          {tooLarge.map(t=><p key={t.id}>{t.title} ({(t.fileSize/1e6).toFixed(2)} MB)</p>)}
        </details>}
      </section>
      {accountName && <CloudSyncSettings accountName={accountName} />}</>}

      <section className="p-5 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] space-y-6">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
          Theme & Accent Color
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Color Theme
            </div>
            <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
              Switch between dark studio mode and crisp daylight mode
            </div>
          </div>

          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]">
            <button
              type="button"
              onClick={() => void updateSettings({ theme: 'dark' })}
              aria-pressed={settings.theme === 'dark'}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                settings.theme === 'dark'
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-[var(--syro-secondary)]'
              }`}
            >
              <Moon size={14} />
              <span>Dark</span>
            </button>
            <button
              type="button"
              onClick={() => void updateSettings({ theme: 'light' })}
              aria-pressed={settings.theme === 'light'}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                settings.theme === 'light'
                  ? 'bg-white text-zinc-900 shadow-sm'
                  : 'text-zinc-600 dark:text-[var(--syro-secondary)]'
              }`}
            >
              <Sun size={14} />
              <span>Light</span>
            </button>
          </div>
        </div>

        <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Accent Color
            </div>
            <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
              Applies to active controls, progress sliders, and highlights
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {ACCENT_SWATCHES.map((sw) => {
              const selected = settings.accentColor.toLowerCase() === sw.hex.toLowerCase();
              return (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => void updateSettings({ accentColor: sw.hex })}
                  aria-label={`Set accent color ${sw.name}`}
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-110 ring-offset-2 ring-offset-white dark:ring-offset-[#191919] focus-visible:ring-2"
                  style={{
                    backgroundColor: sw.hex,
                    color: sw.contrast,
                  }}
                >
                  {selected && <Check size={14} strokeWidth={3} />}
                </button>
              );
            })}

            <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300 pl-2 cursor-pointer">
              <span>Custom</span>
              <input
                type="color"
                aria-label="Custom accent hex color"
                value={settings.accentColor}
                onChange={(e) => void updateSettings({ accentColor: e.target.value })}
                className="w-8 h-8 rounded-lg border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl bg-white p-5 dark:bg-[var(--syro-panel)]">
        <h2 className="text-lg font-bold">Wallpaper</h2>
        <div className="flex flex-wrap items-center gap-3">
          <label className="cursor-pointer rounded-full bg-black/5 px-4 py-2 text-sm focus-within:outline dark:bg-white/10">
            Choose image
            <input type="file" accept="image/*" className="sr-only" onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') void updateSettings({ wallpaperDataUrl: reader.result });
              };
              reader.readAsDataURL(file);
            }} />
          </label>
          {settings.wallpaperDataUrl && (
            <button type="button" className="text-sm hover:underline" onClick={() => void updateSettings({ wallpaperDataUrl: null })}>
              Remove wallpaper
            </button>
          )}
        </div>
        <div className="grid max-w-xl gap-3">
          {([
            { key: 'wallpaperOpacity', label: 'Wallpaper opacity', max: 1, step: 0.01, unit: '%' },
            { key: 'wallpaperBlur', label: 'Wallpaper blur', max: 24, step: 1, unit: 'px' },
            { key: 'wallpaperDimming', label: 'Background dimming', max: 0.85, step: 0.01, unit: '%' },
          ] as const).map(({ key, label, max, step, unit }) => (
            <label key={key} className="grid grid-cols-[9rem_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
              {label}
              <input type="range" className="syro-range w-full" min={0} max={max} step={step}
                value={settings[key]} disabled={!settings.wallpaperDataUrl}
                onChange={(event) => void updateSettings({ [key]: event.target.valueAsNumber })} />
              <span className="text-right tabular-nums">{Math.round(settings[key] * (unit === '%' ? 100 : 1))}{unit}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-lg bg-white p-5 dark:bg-[var(--syro-panel)]">
        <h2 className="text-lg font-semibold">Accessibility</h2>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={settings.reduceMotion} className="accent-[var(--accent)]"
            onChange={(event) => void updateSettings({ reduceMotion: event.target.checked })} />
          Reduce motion
        </label>
        <p className="text-xs text-[var(--syro-secondary)]">Reduce transitions and animated video backgrounds. System motion preferences also apply.</p>
      </section>

      {/* Audio Engine & Equalizer */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] space-y-6">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
          Playback, Crossfade & Equalizer
        </h2>

        {/* Quality */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Audio Playback Quality
            </div>
            <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
              SYRO plays the quality of your imported file without re-encoding it.
            </div>
          </div>
          <span className="text-sm font-medium">Original file</span>
        </div>

        {/* Crossfade */}
        <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-5">
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Crossfade Duration
              </div>
              <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
                Smoothly blend the end of one song into the next
              </div>
            </div>
            <span className="text-sm font-mono-nums font-semibold text-[var(--accent)]">
              {settings.crossfadeSeconds === 0 ? 'Off' : `${settings.crossfadeSeconds}s`}
            </span>
          </div>
          <input
            type="range"
            aria-label="Crossfade duration in seconds"
            min={0}
            max={12}
            step={1}
            value={settings.crossfadeSeconds}
            onChange={(e) =>
              void updateSettings({ crossfadeSeconds: Number.parseInt(e.target.value, 10) })
            }
            className="syro-range w-full h-5"
          />
        </div>

        {/* 10-Band EQ */}
        <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                10-Band Audio Equalizer
              </div>
              <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
                Real-time Web Audio API peaking filters (-12 dB to +12 dB)
              </div>
            </div>
            <button
              type="button"
              onClick={() => void setEqPreset('flat')}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
            >
              <RotateCcw size={13} />
              <span>Reset Flat</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(EQ_PRESETS) as EQPresetId[]).map((presetId) => {
              const active = settings.eqPreset === presetId;
              return (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => void setEqPreset(presetId)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? ''
                      : 'bg-black/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300'
                  }`}
                  style={
                    active
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }
                      : undefined
                  }
                >
                  {EQ_PRESETS[presetId].label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 pt-2">
            {EQ_FREQUENCIES.map((freq, idx) => {
              const gain = settings.eqBands[idx];
              return (
                <div
                  key={freq}
                  className="flex flex-col items-center justify-between h-36 py-2.5 px-1.5 rounded-xl bg-zinc-50 dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.05]"
                >
                  <span className="text-[11px] font-mono-nums text-zinc-600 dark:text-zinc-300">
                    {gain > 0 ? `+${gain}` : gain}
                  </span>
                  <div className="h-20 flex items-center justify-center">
                    <input
                      type="range"
                      aria-label={`${formatFreq(freq)} Hz equalizer band`}
                      min={-12}
                      max={12}
                      step={1}
                      value={gain}
                      onChange={(e) => void setEqBand(idx, Number.parseInt(e.target.value, 10))}
                      className="syro-range w-20 h-5 -rotate-90"
                    />
                  </div>
                  <span className="text-[10px] font-mono-nums text-zinc-500 dark:text-[var(--syro-secondary)]">
                    {formatFreq(freq)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Storage, Backup & Playlists */}
      {!cloud.account && (<section className="p-5 rounded-2xl bg-white dark:bg-[var(--syro-panel)] border border-black/[0.06] dark:border-white/[0.06] space-y-5">
        <div className="flex items-center gap-2">
          <HardDrive size={18} className="text-[var(--accent)]" />
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
            Storage, Backup & Data
          </h2>
        </div>

        {storageInfo && (
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.05] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <div className="text-zinc-500 dark:text-[var(--syro-secondary)]">Audio Library</div>
              <div className="text-sm font-bold text-zinc-900 dark:text-white font-mono-nums mt-0.5">
                {formatBytes(storageInfo.audioBytes)}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-[var(--syro-secondary)]">Stored Tracks</div>
              <div className="text-sm font-bold text-zinc-900 dark:text-white font-mono-nums mt-0.5">
                {storageInfo.trackCount}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-[var(--syro-secondary)]">Playlists</div>
              <div className="text-sm font-bold text-zinc-900 dark:text-white font-mono-nums mt-0.5">
                {storageInfo.playlistCount}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-[var(--syro-secondary)]">Browser Used</div>
              <div className="text-sm font-bold text-zinc-900 dark:text-white font-mono-nums mt-0.5">
                {storageInfo.browserUsedBytes !== null
                  ? formatBytes(storageInfo.browserUsedBytes)
                  : 'IndexedDB'}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void (backupWriter ? handleExportLibrary() : handleExportBackup())}
            disabled={transferringLibrary || isLoading}
            className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-2"
          >
            <Download size={14} />
            <span>{backupWriter ? 'Export Library' : 'Export JSON Backup'}</span>
          </button>
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            disabled={transferringLibrary || isLoading}
            className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-2"
          >
            <Upload size={14} />
            <span>Import Library</span>
          </button>
          <input
            ref={folderInputRef}
            type="file"
            multiple
            {...{ webkitdirectory: '' }}
            onChange={handleImportLibrary}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            disabled={transferringLibrary || isLoading}
            className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-2"
          >
            <Upload size={14} />
            <span>Restore JSON Backup</span>
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleRestoreBackup(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => playlistImportRef.current?.click()}
            className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-2"
          >
            <Upload size={14} />
            <span>Import Playlist (M3U / JSON)</span>
          </button>
          <input
            ref={playlistImportRef}
            type="file"
            accept=".m3u,.m3u8,.json"
            onChange={(e) => void handleImportPlaylistFile(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleExportAllPlaylists}
            className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-2"
          >
            <Download size={14} />
            <span>Export All Playlists</span>
          </button>
        </div>

        <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Clear Listening History
            </div>
            <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
              Removes playback timestamps and resets Listening Statistics while keeping your files
            </div>
          </div>

          {!confirmClearHistory ? (
            <button
              type="button"
              onClick={() => setConfirmClearHistory(true)}
              className="px-4 py-2 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/20 flex items-center gap-1.5"
            >
              <Trash2 size={14} />
              <span>Clear History</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await clearListeningHistory();
                  setConfirmClearHistory(false);
                  setStatusMessage('Listening history cleared.');
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-red-600 text-white"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearHistory(false)}
                className="px-3 py-2 rounded-xl text-xs text-zinc-500"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>)}
    </div>
  );
};
