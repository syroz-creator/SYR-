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
      <img src="/syro-icon.svg" width={iconSize} height={iconSize} alt={collapsed ? "SYRO" : ""} className="shrink-0" />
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
