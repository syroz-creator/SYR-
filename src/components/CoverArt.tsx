import React, { useState } from 'react';
import { Disc3 } from 'lucide-react';

interface CoverArtProps {
  src: string | null | undefined;
  alt: string;
  accentColor?: string;
  className?: string;
  rounded?: string;
  iconSize?: number;
}

export const CoverArt: React.FC<CoverArtProps> = ({
  src,
  alt,
  accentColor = '#3B82F6',
  className = 'w-full h-full',
  rounded = 'rounded-xl',
  iconSize = 24,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} ${rounded} relative overflow-hidden flex items-center justify-center shrink-0 select-none border border-black/10 dark:border-white/10`}
        style={{
          background: `radial-gradient(circle at 25% 20%, ${accentColor}55, transparent 70%), linear-gradient(135deg, #181A20 0%, #0D0E12 100%)`,
        }}
        aria-label={alt}
      >
        <Disc3 size={iconSize} className="text-white/60" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} ${rounded} object-cover shrink-0 bg-zinc-900`}
    />
  );
};
