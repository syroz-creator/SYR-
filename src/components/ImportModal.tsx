import React, { useRef, useState } from 'react';
import { CheckCircle2, FileAudio, FolderOpen, Upload, X, AlertCircle } from 'lucide-react';
import { useLibrary, type ImportSummary } from '../context/LibraryContext';
import { isSupportedAudioFile } from '../utils/audioTags';

interface ImportModalProps {
  open: boolean;
  initialFiles?: File[];
  onClose: () => void;
}

async function readAllFilesFromDataTransfer(dt: DataTransfer): Promise<File[]> {
  const files: File[] = [];
  const items = dt.items;
  if (!items || items.length === 0) {
    return Array.from(dt.files);
  }

  const traverseEntry = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      const fileEntry = entry as FileSystemFileEntry;
      await new Promise<void>((resolve) => {
        fileEntry.file(
          (f) => {
            files.push(f);
            resolve();
          },
          () => resolve(),
        );
      });
    } else if (entry.isDirectory) {
      const dirEntry = entry as FileSystemDirectoryEntry;
      const reader = dirEntry.createReader();
      const readBatch = async (): Promise<void> => {
        const entries = await new Promise<FileSystemEntry[]>((resolve) => {
          reader.readEntries(
            (res) => resolve(res),
            () => resolve([]),
          );
        });
        if (entries.length === 0) return;
        for (const child of entries) {
          await traverseEntry(child);
        }
        await readBatch();
      };
      await readBatch();
    }
  };

  const entries: FileSystemEntry[] = [];
  for (let i = 0; i < items.length; i++) {
    const entry = items[i].webkitGetAsEntry?.();
    if (entry) entries.push(entry);
  }

  if (entries.length > 0) {
    for (const entry of entries) {
      await traverseEntry(entry);
    }
    return files;
  }

  return Array.from(dt.files);
}

export const ImportModal: React.FC<ImportModalProps> = ({ open, onClose }) => {
  const { importAudioFiles } = useLibrary();
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [allowDuplicates, setAllowDuplicates] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const processFiles = async (rawFiles: File[]) => {
    const audioCandidates = rawFiles.filter((f) => isSupportedAudioFile(f.name, f.type));
    const nonAudioCount = rawFiles.length - audioCandidates.length;

    setIsImporting(true);
    setSummary(null);
    try {
      const res = await importAudioFiles(audioCandidates, allowDuplicates);
      if (nonAudioCount > 0 && res.failedFiles.length === 0 && res.imported.length === 0) {
        res.failedFiles.push(`${nonAudioCount} non-audio file(s) ignored`);
      }
      setSummary(res);
    } finally {
      setIsImporting(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = await readAllFilesFromDataTransfer(e.dataTransfer);
    if (files.length > 0) {
      await processFiles(files);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/65 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-xl rounded-3xl bg-white dark:bg-[#13161D] border border-black/10 dark:border-white/10 shadow-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2
              id="import-modal-title"
              className="text-xl font-bold text-zinc-950 dark:text-white"
            >
              Import Local Music
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              MP3, WAV, FLAC, M4A, AAC, and OGG files are stored offline in your browser
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import dialog"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
          >
            <X size={18} />
          </button>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => void handleDrop(e)}
          className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
            isDragging
              ? 'border-[var(--accent)] bg-[var(--accent)]/10'
              : 'border-black/15 dark:border-white/15 bg-zinc-50 dark:bg-white/[0.03]'
          }`}
        >
          <div className="w-12 h-12 rounded-2xl mx-auto mb-3 flex items-center justify-center bg-black/[0.06] dark:bg-white/[0.08]">
            <Upload size={22} className="text-[var(--accent)]" />
          </div>
          <div className="text-sm font-semibold text-zinc-900 dark:text-white">
            {isImporting
              ? 'Extracting metadata, artwork, and storing audio...'
              : 'Drag and drop songs or entire music folders here'}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Automatically reads ID3, FLAC, MP4/M4A, and WAV tags plus embedded album covers
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
            <button
              type="button"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
            >
              <FileAudio size={15} />
              <span>Select Audio Files</span>
            </button>
            <button
              type="button"
              disabled={isImporting}
              onClick={() => folderInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl text-xs font-medium bg-black/[0.07] dark:bg-white/[0.09] text-zinc-900 dark:text-white flex items-center gap-2 disabled:opacity-50"
            >
              <FolderOpen size={15} />
              <span>Select Folder</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus"
            onChange={(e) => {
              const list = e.target.files ? Array.from(e.target.files) : [];
              if (list.length > 0) void processFiles(list);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
            onChange={(e) => {
              const list = e.target.files ? Array.from(e.target.files) : [];
              if (list.length > 0) void processFiles(list);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>

        {/* Duplicate detection toggle */}
        <label className="flex items-center justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
          <span>Allow importing duplicate tracks (same title, artist, duration & size)</span>
          <input
            type="checkbox"
            checked={allowDuplicates}
            onChange={(e) => setAllowDuplicates(e.target.checked)}
            className="w-4 h-4 accent-[var(--accent)]"
          />
        </label>

        {/* Import Result Summary */}
        {summary && (
          <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.07] p-4 space-y-2 text-xs">
            {summary.imported.length > 0 && (
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 size={15} />
                <span>
                  Imported {summary.imported.length}{' '}
                  {summary.imported.length === 1 ? 'track' : 'tracks'} into your library.
                </span>
              </div>
            )}
            {summary.skippedDuplicates.length > 0 && (
              <div className="flex items-start gap-2 text-amber-600 dark:text-amber-400">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <div>
                  Skipped {summary.skippedDuplicates.length} duplicate{' '}
                  {summary.skippedDuplicates.length === 1 ? 'file' : 'files'}:{' '}
                  {summary.skippedDuplicates.slice(0, 3).join(', ')}
                </div>
              </div>
            )}
            {summary.failedFiles.length > 0 && (
              <div className="flex items-start gap-2 text-red-600 dark:text-red-400">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <div>Unsupported or unreadable: {summary.failedFiles.slice(0, 3).join(', ')}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
