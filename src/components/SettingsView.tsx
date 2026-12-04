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
import { useLibrary } from '../context/LibraryContext';
import {
  EQ_FREQUENCIES,
  type AudioQualityPreference,
  type EQPresetId,
} from '../types/music';
import { ACCENT_SWATCHES, EQ_PRESETS, exportPlaylistM3U, formatBytes, parseM3UPlaylist } from '../utils/musicMath';
import type { LibraryBackupPayload } from '../utils/db';

export const SettingsView: React.FC = () => {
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

  const backupInputRef = useRef<HTMLInputElement>(null);
  const playlistImportRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void fetchStorageStats().then(setStorageInfo);
  }, [fetchStorageStats, tracks.length, playlists.length]);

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
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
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

      {/* Appearance */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] space-y-6">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
          Theme & Accent Color
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Color Theme
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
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
                  : 'text-zinc-600 dark:text-zinc-400'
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
                  : 'text-zinc-600 dark:text-zinc-400'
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
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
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
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-transform hover:scale-110 ring-offset-2 ring-offset-white dark:ring-offset-[#13161D] focus-visible:ring-2"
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

      {/* Audio Engine & Equalizer */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] space-y-6">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
          Playback, Crossfade & Equalizer
        </h2>

        {/* Quality */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Audio Playback Quality
            </div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
              Native lossless decoding for WAV/FLAC with zero compression artifacts
            </div>
          </div>
          <select
            aria-label="Audio playback quality"
            value={settings.audioQuality}
            onChange={(e) =>
              void updateSettings({ audioQuality: e.target.value as AudioQualityPreference })
            }
            className="h-9 px-3 rounded-xl bg-zinc-100 dark:bg-white/[0.07] border border-black/10 dark:border-white/10 text-xs font-medium text-zinc-900 dark:text-white"
          >
            <option value="lossless">Lossless (Original File)</option>
            <option value="high">High Fidelity</option>
            <option value="balanced">Balanced (Low Power)</option>
          </select>
        </div>

        {/* Crossfade */}
        <div className="border-t border-black/[0.06] dark:border-white/[0.06] pt-5">
          <div className="flex items-center justify-between mb-2">
            <div>
              <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Crossfade Duration
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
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
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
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
                  <span className="text-[10px] font-mono-nums text-zinc-500 dark:text-zinc-400">
                    {formatFreq(freq)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Storage, Backup & Playlists */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06] space-y-5">
        <div className="flex items-center gap-2">
          <HardDrive size={18} className="text-[var(--accent)]" />
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
            Storage, Backup & Data
          </h2>
        </div>

        {storageInfo && (
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.05] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">Audio Library</div>
              <div className="text-sm font-bold text-zinc-900 dark:text-white font-mono-nums mt-0.5">
                {formatBytes(storageInfo.audioBytes)}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">Stored Tracks</div>
              <div className="text-sm font-bold text-zinc-900 dark:text-white font-mono-nums mt-0.5">
                {storageInfo.trackCount}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">Playlists</div>
              <div className="text-sm font-bold text-zinc-900 dark:text-white font-mono-nums mt-0.5">
                {storageInfo.playlistCount}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">Browser Used</div>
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
            onClick={() => void handleExportBackup()}
            className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-2"
          >
            <Download size={14} />
            <span>Export Full Library Backup</span>
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-900 dark:text-white flex items-center gap-2"
          >
            <Upload size={14} />
            <span>Restore Library Backup</span>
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
            <div className="text-xs text-zinc-500 dark:text-zinc-400">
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
      </section>
    </div>
  );
};
