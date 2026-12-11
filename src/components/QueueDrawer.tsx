import React from 'react';
import { ArrowDown, ArrowUp, Play, Trash2, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { formatDuration } from '../utils/musicMath';
import { CoverArt } from './CoverArt';
import { usePanelWidth } from './PanelResize';

export const QueueDrawer: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const queuePanel = usePanelWidth({
    id: 'queue', label: 'Resize playback queue', side: 'right', initial: 384, min: 280, max: 620,
  });
  const {
    queue,
    queueIndex,
    currentTrack,
    isQueueOpen,
    setQueueOpen,
    playCollection,
    removeFromQueue,
    reorderQueue,
    clearUpcomingQueue,
  } = usePlayer();

  if (!isQueueOpen) return null;

  const upcoming = queue.slice(queueIndex + 1);

  return (
    <aside
      aria-label="Playback queue"
      className={`${embedded ? 'syro-now-playing-queue dark' : 'fixed right-0 top-0 bottom-[76px] md:bottom-[84px] w-[min(100vw,var(--queue-width))]'} z-40 bg-white dark:bg-[#101319] border-l border-black/10 dark:border-white/10 shadow-2xl flex flex-col`}
      style={{ '--queue-width': queuePanel.width + 'px' } as React.CSSProperties}
    >
      {queuePanel.handle}
      <div className="h-16 px-5 border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between shrink-0">
        <h2 className="text-base font-bold text-zinc-900 dark:text-white">Playback Queue</h2>
        <button
          type="button"
          onClick={() => setQueueOpen(false)}
          aria-label="Close playback queue"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {currentTrack && (
          <section>
            <div className="text-xs font-semibold text-zinc-500 dark:text-[var(--syro-secondary)] mb-2">
              Now Playing
            </div>
            <div className="p-2.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center gap-3">
              <CoverArt
                src={currentTrack.coverDataUrl}
                alt={currentTrack.title}
                accentColor={currentTrack.dominantColor}
                className="w-11 h-11"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[var(--accent)] [overflow-wrap:anywhere]">
                  {currentTrack.title}
                </div>
                <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] truncate">
                  {currentTrack.artist}
                </div>
              </div>
              <span className="text-xs font-mono-nums text-zinc-400">
                {formatDuration(currentTrack.duration)}
              </span>
            </div>
          </section>
        )}

        <section>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-zinc-500 dark:text-[var(--syro-secondary)]">
              Next Up ({upcoming.length})
            </span>
            {upcoming.length > 0 && (
              <button
                type="button"
                onClick={clearUpcomingQueue}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
              >
                Clear upcoming
              </button>
            )}
          </div>

          {upcoming.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] py-6 text-center">
              Queue is clear after the current track.
            </p>
          ) : (
            <div className="space-y-1">
              {upcoming.map((tr, offset) => {
                const absIdx = queueIndex + 1 + offset;
                return (
                  <div
                    key={`${tr.id}-${absIdx}`}
                    className="group flex items-center gap-2.5 p-2 rounded-xl hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                  >
                    <button
                      type="button"
                      onClick={() => void playCollection(queue, absIdx)}
                      aria-label={`Play ${tr.title} from queue`}
                      className="relative shrink-0"
                    >
                      <CoverArt
                        src={tr.coverDataUrl}
                        alt={tr.title}
                        className="w-10 h-10"
                        rounded="rounded-lg"
                      />
                      <span className="absolute inset-0 bg-black/50 rounded-lg opacity-0 group-hover:opacity-100 flex items-center justify-center text-white">
                        <Play size={14} className="fill-current" />
                      </span>
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 [overflow-wrap:anywhere]">
                        {tr.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-[var(--syro-secondary)] truncate">
                        {tr.artist}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        disabled={offset === 0}
                        onClick={() => reorderQueue(absIdx, absIdx - 1)}
                        aria-label={`Move ${tr.title} earlier in queue`}
                        className="w-7 h-7 rounded flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={offset === upcoming.length - 1}
                        onClick={() => reorderQueue(absIdx, absIdx + 1)}
                        aria-label={`Move ${tr.title} later in queue`}
                        className="w-7 h-7 rounded flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white disabled:opacity-25"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromQueue(absIdx)}
                        aria-label={`Remove ${tr.title} from queue`}
                        className="w-7 h-7 rounded flex items-center justify-center text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
};
