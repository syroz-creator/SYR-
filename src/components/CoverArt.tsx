import React, { useState } from 'react';

interface CoverArtProps {
  src: string | string[] | null | undefined;
  alt: string;
  accentColor?: string;
  className?: string;
  rounded?: string;
  iconSize?: number;
}

export function artworkPalette(label: string): [string, string, string] {
  let hash = 0;
  for (const character of label.toLowerCase()) hash = (31 * hash + character.charCodeAt(0)) >>> 0;
  const hue = hash % 360;
  return [`hsl(${hue} 66% 44%)`, `hsl(${(hue + 55) % 360} 75% 66%)`, `hsl(${(hue + 320) % 360} 72% 24%)`];
}

export const CoverArt: React.FC<CoverArtProps> = ({
  src,
  alt,
  accentColor = '#3B82F6',
  className = 'w-full h-full',
  rounded = 'rounded-xl',
  iconSize = 24,
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>();

  if (Array.isArray(src) && src.length === 4) {
    return (
      <div role="img" aria-label={alt || undefined} className={`${className} ${rounded} grid shrink-0 grid-cols-2 grid-rows-2 overflow-hidden`}>
        {src.map((image) => <CoverArt key={image} src={image} alt="" rounded="" className="h-full min-h-0 w-full" />)}
      </div>
    );
  }

  const image = Array.isArray(src) ? src[0] : src;
  if (!image || failedSrc === image) {
    const [base, light, shadow] = artworkPalette(alt || accentColor);
    return (
      <div
        className={`${className} ${rounded} relative overflow-hidden flex items-center justify-center shrink-0 select-none`}
        style={{
          background: `radial-gradient(ellipse at 22% 78%, ${light}, transparent 55%), repeating-radial-gradient(ellipse at 90% 12%, transparent 0 12%, #ffffff23 13% 15%, transparent 16% 23%), linear-gradient(140deg, ${base}, ${shadow})`,
        }}
        aria-label={alt}
      >
        {alt && (
          <span aria-hidden="true" className="font-black uppercase text-white/85 drop-shadow" style={{ fontSize: iconSize }}>
            {alt.trim().charAt(0)}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={image}
      alt={alt}
      draggable={false}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(image)}
      className={`${className} ${rounded} object-cover shrink-0 bg-zinc-900`}
    />
  );
};

export function MixArtwork({ id, title, color, covers, className = '' }: {
  id: string;
  title: string;
  color: string;
  covers: string[];
  className?: string;
}) {
  const variant = id.includes('daily') ? 'daily' : id.includes('genre') ? 'genre' : id.includes('repeat') ? 'repeat' : 'rediscover';
  return (
    <div role="img" aria-label={title + ' cover'} data-variant={variant} className={`syro-mix-art ${className}`}
      style={{ '--mix-color': color } as React.CSSProperties}>
      {covers.slice(0, variant === 'daily' ? 2 : 1).map((cover) => (
        <CoverArt key={cover} src={cover} alt="" className="syro-mix-image" rounded="" />
      ))}
      <span className="syro-mix-banner">{title}</span>
    </div>
  );
}
