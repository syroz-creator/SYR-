import React from 'react';

interface PlaybackMenuProps {
  label: string;
  icon: React.ReactNode;
  items: { label: string; onSelect: () => void }[];
  className?: string;
}

export function PlaybackMenu({ label, icon, items, className = '' }: PlaybackMenuProps) {
  return (
    <details
      className={`syro-playback-menu ${className}`}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }}
    >
      <summary className="syro-playback-icon" aria-label={label} title={label}>{icon}</summary>
      <div className="syro-playback-menu-items">
        {items.map(({ label: itemLabel, onSelect }) => (
          <button key={itemLabel} type="button" onClick={(event) => {
            const menu = event.currentTarget.closest('details');
            if (menu) {
              menu.open = false;
              menu.querySelector('summary')?.focus();
            }
            onSelect();
          }}>
            {itemLabel}
          </button>
        ))}
      </div>
    </details>
  );
}
