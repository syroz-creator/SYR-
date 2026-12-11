import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface PlaylistCoverEditorProps {
  customCover: string | null;
  onSave: (cover: string | null) => Promise<void>;
  onClose: () => void;
}

const SIZE = 512;
const actionClass = 'rounded-lg bg-black/5 px-3 py-2 text-sm font-medium hover:bg-black/10 disabled:opacity-50 dark:bg-white/10 dark:hover:bg-white/15';

export function PlaylistCoverEditor({ customCover, onSave, onClose }: PlaylistCoverEditorProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [file, setFile] = useState<File>();
  const [image, setImage] = useState<HTMLImageElement>();
  const [zoom, setZoom] = useState(1);
  const [horizontal, setHorizontal] = useState(50);
  const [vertical, setVertical] = useState(50);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    if (!file && !customCover) return;
    const objectUrl = file && URL.createObjectURL(file);
    const source = objectUrl || customCover;
    const nextImage = new Image();
    nextImage.onload = () => setImage(nextImage);
    nextImage.onerror = () => setError('Could not open that image. Choose another file.');
    if (source) nextImage.src = source;
    return () => {
      nextImage.onload = null;
      nextImage.onerror = null;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file, customCover]);

  useEffect(() => {
    if (!image) return;
    const context = canvasRef.current?.getContext('2d');
    if (!context) return;
    const scale = SIZE / Math.min(image.naturalWidth, image.naturalHeight) * zoom;
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.clearRect(0, 0, SIZE, SIZE);
    context.drawImage(image, (SIZE - width) * horizontal / 100, (SIZE - height) * vertical / 100, width, height);
  }, [image, zoom, horizontal, vertical]);

  const save = async (automatic = false) => {
    setSaving(true);
    setError('');
    try {
      const cover = automatic ? null : canvasRef.current?.toDataURL('image/webp', 0.9);
      if (cover === undefined) return;
      await onSave(cover);
      onClose();
    } catch {
      setError('Could not save the playlist cover. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="playlist-cover-title"
      data-player-shortcuts="off"
      onDragOver={(event) => event.stopPropagation()}
      onDrop={(event) => event.stopPropagation()}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(92vw,28rem)] overflow-y-auto rounded-2xl bg-white p-5 text-zinc-900 shadow-2xl backdrop:bg-black/65 dark:bg-[#151820] dark:text-white"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 id="playlist-cover-title" className="text-lg font-bold">Edit playlist cover</h2>
        <button type="button" aria-label="Close cover editor" disabled={saving} onClick={onClose} className={actionClass}>
          <X size={18} />
        </button>
      </div>
      {image && (
        <canvas ref={canvasRef} width={SIZE} height={SIZE} aria-label="Cover crop preview"
          className="mx-auto mb-4 aspect-square w-48 rounded-xl bg-zinc-100 dark:bg-black/25" />
      )}
      <label className="block text-sm font-medium">
        Choose an image
        <input type="file" disabled={saving} accept="image/*" className="mt-1 block w-full text-xs"
          onChange={(event) => {
            const selected = event.target.files?.[0];
            if (!selected) return;
            setImage(undefined);
            setFile(selected);
            setError('');
            setZoom(1);
            setHorizontal(50);
            setVertical(50);
          }} />
      </label>
      {image && (
        <div className="mt-4 space-y-2">
          <label className="flex items-center justify-between gap-3 text-sm">Zoom
            <input type="range" min={1} max={3} step={0.05} value={zoom} onChange={(event) => setZoom(event.target.valueAsNumber)} />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">Horizontal position
            <input type="range" min={0} max={100} value={horizontal} onChange={(event) => setHorizontal(event.target.valueAsNumber)} />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">Vertical position
            <input type="range" min={0} max={100} value={vertical} onChange={(event) => setVertical(event.target.valueAsNumber)} />
          </label>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {customCover && <button type="button" disabled={saving} className={actionClass} onClick={() => void save(true)}>Use automatic cover</button>}
        <button type="button" disabled={!image || saving} className={actionClass} onClick={() => void save()}>Save cover</button>
      </div>
    </dialog>
  );
}
