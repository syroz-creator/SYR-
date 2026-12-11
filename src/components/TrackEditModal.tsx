import React, { useRef, useState } from 'react';
import { Camera, FileText, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import type { Track } from '../types/music';
import { extractDominantColor } from '../utils/synthAudio';
import { CoverArt } from './CoverArt';

interface TrackEditModalProps {
  track: Track | null;
  onClose: () => void;
}

export const TrackEditModal: React.FC<TrackEditModalProps> = ({ track, onClose }) => {
  const { updateTrackMetadata } = useLibrary();

  const [title, setTitle] = useState(track?.title ?? '');
  const [artist, setArtist] = useState(track?.artist ?? '');
  const [album, setAlbum] = useState(track?.album ?? '');
  const [genre, setGenre] = useState(track?.genre ?? '');
  const [year, setYear] = useState(track?.year ? String(track.year) : '');
  const [trackNumber, setTrackNumber] = useState(
    track?.trackNumber ? String(track.trackNumber) : '',
  );
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(track?.coverDataUrl ?? null);
  const [creditsText, setCreditsText] = useState(track?.creditsText ?? '');
  const [lyricsText, setLyricsText] = useState(track?.lyricsText ?? '');
  const [saving, setSaving] = useState(false);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const lrcInputRef = useRef<HTMLInputElement>(null);

  if (!track) return null;

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        setCoverDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLrcUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setLyricsText(text);
    e.target.value = '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const dominantColor = await extractDominantColor(coverDataUrl, track.dominantColor);
      await updateTrackMetadata(track.id, {
        title: title.trim(),
        artist: artist.trim() || 'Unknown Artist',
        album: album.trim() || 'Imported Singles',
        genre: genre.trim() || 'Personal Collection',
        year: year ? Number.parseInt(year, 10) || null : null,
        trackNumber: trackNumber ? Number.parseInt(trackNumber, 10) || null : null,
        ...(coverDataUrl !== track.coverDataUrl ? { coverDataUrl, customArtwork: true } : {}),
        dominantColor,
        lyricsText,
        creditsText: creditsText.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-track-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[var(--syro-panel)] border border-black/10 dark:border-white/10 shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="edit-track-modal-title"
            className="text-xl font-bold text-zinc-950 dark:text-white"
          >
            Edit Song Info & Lyrics
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close metadata editor"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
          <div className="flex flex-col sm:flex-row gap-5 items-start">
            <div className="relative group shrink-0">
              <CoverArt
                src={coverDataUrl}
                alt={album || title}
                accentColor={track.dominantColor}
                className="w-32 h-32"
                rounded="rounded-2xl"
              />
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                aria-label="Upload custom album cover"
                className="mt-2 w-full py-1.5 px-2.5 rounded-lg text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] text-zinc-800 dark:text-zinc-200 flex items-center justify-center gap-1.5"
              >
                <Camera size={13} />
                <span>Change Cover</span>
              </button>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={handleCoverChange}
                className="hidden"
              />
            </div>

            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-zinc-500 dark:text-[var(--syro-secondary)] mb-1">
                  Song Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-zinc-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-[var(--syro-secondary)] mb-1">
                  Artist
                </label>
                <input
                  type="text"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-zinc-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-[var(--syro-secondary)] mb-1">
                  Album
                </label>
                <input
                  type="text"
                  value={album}
                  onChange={(e) => setAlbum(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-zinc-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-[var(--syro-secondary)] mb-1">
                  Genre
                </label>
                <input
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-zinc-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-[var(--syro-secondary)] mb-1">
                    Year
                  </label>
                  <input
                    type="number"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    placeholder="2026"
                    className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-zinc-900 dark:text-white font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-[var(--syro-secondary)] mb-1">
                    Track #
                  </label>
                  <input
                    type="number"
                    value={trackNumber}
                    onChange={(e) => setTrackNumber(e.target.value)}
                    placeholder="1"
                    className="w-full h-10 px-3 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-sm text-zinc-900 dark:text-white font-mono-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          <label className="block space-y-2 text-sm font-semibold">
            <span>Credits</span>
            <textarea
              rows={3}
              value={creditsText}
              onChange={(e) => setCreditsText(e.target.value)}
              placeholder="Name and role, one credit per line"
              className="block w-full rounded-xl border border-black/10 bg-transparent p-3 text-sm font-normal dark:border-white/15"
            />
          </label>

          {/* Lyrics Editor + LRC Import */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-zinc-500 dark:text-[var(--syro-secondary)]">
                Lyrics (plain text or timestamped LRC format)
              </label>
              <button
                type="button"
                onClick={() => lrcInputRef.current?.click()}
                className="text-xs font-medium text-[var(--accent)] flex items-center gap-1 hover:underline"
              >
                <FileText size={13} />
                <span>Import .LRC / .TXT</span>
              </button>
              <input
                ref={lrcInputRef}
                type="file"
                accept=".lrc,.txt"
                onChange={(e) => void handleLrcUpload(e)}
                className="hidden"
              />
            </div>
            <textarea
              rows={5}
              value={lyricsText}
              onChange={(e) => setLyricsText(e.target.value)}
              placeholder="[00:12.00] First synced lyric line..."
              className="w-full p-3 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-xs font-mono text-zinc-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
