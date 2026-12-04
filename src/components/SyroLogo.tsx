import React from 'react';

interface SyroLogoProps {
  collapsed?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const SyroLogo: React.FC<SyroLogoProps> = ({ collapsed = false, size = 'md' }) => {
  const iconSize = size === 'sm' ? 28 : size === 'lg' ? 40 : 32;
  const textClass =
    size === 'sm'
      ? 'text-lg'
      : size === 'lg'
        ? 'text-2xl'
        : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 select-none shrink-0">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx="10"
          fill="var(--accent)"
        />
        {/* Outer acoustic ring */}
        <circle
          cx="20"
          cy="20"
          r="10.5"
          stroke="var(--accent-contrast)"
          strokeWidth="2.6"
        />
        {/* Precision Ø slash */}
        <path
          d="M12.5 28.5L27.5 11.5"
          stroke="var(--accent-contrast)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        {/* Center spindle dot */}
        <circle cx="20" cy="20" r="2.2" fill="var(--accent-contrast)" />
      </svg>
      {!collapsed && (
        <span
          className={`font-display font-bold tracking-tight ${textClass} text-zinc-900 dark:text-zinc-50 whitespace-nowrap`}
        >
          SYRØ
        </span>
      )}
    </div>
  );
};
