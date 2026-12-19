import * as cloud from '../cloud';
import React from 'react';
import { Disc3, Ellipsis, Film, Maximize, Mic2, Music2, Minimize, UserRound, X } from 'lucide-react';
import { PlaybackMenu } from './PlaybackMenu';

export type PlaybackView = 'artwork' | 'video' | 'lyrics' | 'eq';

interface PlaybackToolbarProps {
  panel: PlaybackView;
  source: string;
  onSelect: (panel: PlaybackView) => void;
  hasVideo: boolean;
  artist: string;
  onOpenArtist: () => void;
  onEditLyrics: () => void;
  fullscreen: boolean;
  fullscreenAvailable: boolean;
  onEnterFullscreen: () => void;
  onExit: () => void;
}

export function PlaybackToolbar({
  panel, source, onSelect, hasVideo, artist, onOpenArtist, onEditLyrics, fullscreen,
  fullscreenAvailable, onEnterFullscreen, onExit,
}: PlaybackToolbarProps) {
  const videoTitle = hasVideo ? 'Music video' : 'Music video unavailable for this track';
  const exitTitle = fullscreen ? 'Exit fullscreen' : 'Close expanded player';
  if (panel === 'video') {
    return (
      <nav data-platform={window.syroDesktop?.platform} className={`syro-video-toolbar syro-playback-tools ${window.syroDesktop ? 'syro-desktop-titlebar' : ''}`} aria-label="Music video controls">
        <span className="syro-video-source" title={source}>{source}</span>
        <button type="button" className="syro-playback-icon syro-switch-video" title="Switch to audio"
          onClick={() => onSelect('artwork')}><Music2 size={17} /><span>Switch to audio</span></button>
        <PlaybackMenu label="Video options" icon={<Ellipsis size={20} />} items={[
          { label: 'Show lyrics', onSelect: () => onSelect('lyrics') },
          { label: 'About the artist', onSelect: onOpenArtist },
        ]} />
        {fullscreenAvailable && !fullscreen && (
          <button type="button" className="syro-playback-icon" aria-label="Enter fullscreen" title="Enter fullscreen"
            onClick={onEnterFullscreen}><Maximize size={18} /></button>
        )}
        <button type="button" className="syro-playback-icon" aria-label={exitTitle} title={exitTitle} onClick={onExit}>
          {fullscreen ? <Minimize size={18} /> : <X size={18} />}
        </button>
      </nav>
    );
  }
  return (
    <nav className="syro-playback-tools" aria-label="Playback views and display">
      <button type="button" className="syro-playback-icon" aria-label="Now Playing" title="Now Playing"
        aria-pressed={panel === 'artwork'} onClick={() => onSelect('artwork')}>
        <Disc3 size={17} />
      </button>
      <span title={videoTitle}>
        <button type="button" className="syro-playback-icon" aria-label={videoTitle} title={videoTitle}
          disabled={!hasVideo} onClick={() => onSelect('video')}>
          <Film size={16} />
        </button>
      </span>
      <span title={artist.trim() ? `About ${artist}` : 'Artist information unavailable'}>
        <button type="button" className="syro-playback-icon" aria-label="Artist information"
          title={artist.trim() ? `About ${artist}` : 'Artist information unavailable'}
          disabled={!artist.trim()} onClick={onOpenArtist}>
          <UserRound size={17} />
        </button>
      </span>
      <button type="button" className="syro-playback-icon" aria-label="Lyrics" title="Lyrics"
        aria-pressed={panel === 'lyrics'} onClick={() => onSelect('lyrics')}>
        <Mic2 size={17} />
      </button>
      <PlaybackMenu label="Playback options" icon={<Ellipsis size={19} />} items={[
        ...(cloud.canEdit() ? [{ label: 'Edit or import lyrics', onSelect: onEditLyrics }] : []),
        { label: 'Equalizer & crossfade', onSelect: () => onSelect('eq') },
      ]} />
      <span title={fullscreen ? 'Already in fullscreen' : fullscreenAvailable ? 'Enter fullscreen' : 'Fullscreen unavailable'}>
        <button type="button" className="syro-playback-icon" aria-label="Enter fullscreen"
          title={fullscreen ? 'Already in fullscreen' : fullscreenAvailable ? 'Enter fullscreen' : 'Fullscreen unavailable'}
          disabled={!fullscreenAvailable || fullscreen} onClick={onEnterFullscreen}>
          <Maximize size={17} />
        </button>
      </span>
      <button type="button" className="syro-playback-icon" aria-label={exitTitle} title={exitTitle} onClick={onExit}>
        {fullscreen ? <Minimize size={17} /> : <X size={17} />}
      </button>
    </nav>
  );
}
