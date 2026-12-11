import { useState } from 'react';

interface PanelWidthOptions {
  id: string;
  label: string;
  side: 'left' | 'right';
  initial: number;
  min: number;
  max: number;
}

export function usePanelWidth({ id, label, side, initial, min, max }: PanelWidthOptions) {
  const storageKey = 'syro.panelWidth.' + id;
  const clamp = (value: number) => Math.max(min, Math.min(max, value));
  const [width, setWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(storageKey));
      if (saved >= min && saved <= max) return saved;
    } catch {
      // The panel can still be resized for this session.
    }
    return initial;
  });

  const save = (value: number) => {
    const next = clamp(value);
    setWidth(next);
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      // The panel can still be resized for this session.
    }
  };

  const direction = side === 'left' ? 1 : -1;
  return {
    width,
    handle: (
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={width}
        tabIndex={0}
        className={`absolute inset-y-0 z-30 hidden w-2 touch-none cursor-col-resize outline-none hover:bg-[var(--accent)]/40 focus-visible:bg-[var(--accent)]/60 lg:block ${side === 'left' ? 'right-0' : 'left-0'}`}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.focus();
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const handle = event.currentTarget;
          if (!handle.hasPointerCapture(event.pointerId)) return;
          const panel = handle.parentElement?.getBoundingClientRect();
          if (!panel) return;
          const next = side === 'left' ? event.clientX - panel.left : panel.right - event.clientX;
          setWidth(clamp(Math.round(next)));
        }}
        onLostPointerCapture={() => save(width)}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 48 : 16;
          switch (event.key) {
            case 'ArrowLeft': save(width - direction * step); break;
            case 'ArrowRight': save(width + direction * step); break;
            case 'Home': save(min); break;
            case 'End': save(max); break;
            default: return;
          }
          event.preventDefault();
          event.stopPropagation();
        }}
      />
    ),
  };
}
