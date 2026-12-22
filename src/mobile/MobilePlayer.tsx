import React, { useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2, VolumeX,
  SkipBack,
  SkipForward,
  ChevronDown,
  Ellipsis,
  Shuffle,
  Repeat,
  Repeat1,
  ListMusic,
  Heart,
  Mic2,
  Film,
  Pencil,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { CoverArt } from '../components/CoverArt';
import { LyricsView } from '../components/LyricsView';
import { MusicVideo } from '../components/MusicVideo';
import type { Track } from '../types/music';

const clock = (seconds: number) =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
export function MobilePlayer({
  track: t,
  queue,
  options,
  edit,
}: {
  track: Track;
  queue: () => void;
  options: () => void;
  edit: () => void;
}) {
  const p = usePlayer(),
    { toggleLikeTrack } = useLibrary();
  const [panel, setPanel] = useState('art');
  const touch = useRef(0);
  const down = (e: React.TouchEvent) => {
    touch.current = e.touches[0].clientY;
  };
  const end = (e: React.TouchEvent) => {
    const dy = e.changedTouches[0].clientY - touch.current;
    if (Math.abs(dy) > 45) p.setFullScreenOpen(dy < 0);
  };
  const art = <CoverArt src={t.coverDataUrl || t.videoThumbnail} alt={t.title} rounded="rounded-md" />;
  const text = (
    <span className="copy">
      {t.title}
      <small>{t.artist}</small>
    </span>
  );
  const Toggle = p.isPlaying || p.isStarting ? Pause : Play;
  const play = (
    <button
      aria-label={p.isStarting ? 'Cancel playback' : p.isPlaying ? 'Pause' : 'Play'}
      className="transport"
      onClick={() => p.togglePlayPause()}
    >
      <Toggle fill="currentColor" />
    </button>
  );
  const next = (
    <button aria-label="Next" onClick={() => p.nextTrack()}>
      <SkipForward fill="currentColor" />
    </button>
  );
  const duration = p.duration || t.duration || 1;
  const video = t.format === 'MP4';
  return (
    <div style={{ '--song': t.dominantColor || 'var(--accent)' } as React.CSSProperties}>
      <div className="mini line" inert={p.isFullScreenOpen} onTouchStart={down} onTouchEnd={end}>
        <button className="line grow" aria-label="Now playing" onClick={() => p.setFullScreenOpen(true)}>
          <span className="thumb">{art}</span>
          {text}
        </button>
        <button className="pc-only" aria-label="Previous track" onClick={()=>p.prevTrack()}><SkipBack/></button>
        {play}
        {next}
        <button className="pc-only" aria-label="Open lyrics" onClick={()=>{setPanel('lyrics');p.setFullScreenOpen(true)}}><Mic2/></button>
        <button className="pc-only" aria-label="Open queue" onClick={queue}><ListMusic/></button>
        <button className="pc-only" aria-label={p.isMuted?'Unmute':'Mute'} onClick={p.toggleMute}>{p.isMuted?<VolumeX/>:<Volume2/>}</button>
        <input className="pc-only" aria-label="Volume" type="range" min="0" max="1" step=".01" value={p.isMuted?0:p.volume} onChange={e=>p.setVolume(+e.target.value)}/>
        <i style={{ width: Math.min(100, (p.currentTime / duration) * 100) + '%' }} />
      </div>
      {p.isFullScreenOpen && (
        <div className="playing" role="dialog" aria-modal="true" aria-label="Now playing">
          <header className="line" onTouchStart={down} onTouchEnd={end}>
            <button aria-label="Minimize" onClick={() => p.setFullScreenOpen(false)}>
              <ChevronDown />
            </button>
            <b className="copy">{p.playbackSource?.label || 'Now playing'}</b>
            <button aria-label="Song options" onClick={options}>
              <Ellipsis />
            </button>
          </header>
          <div className="stage" onTouchStart={down} onTouchEnd={panel === 'lyrics' ? undefined : end}>
            {panel === 'lyrics' ? (
              <LyricsView lyricsText={t.lyricsText} onOpenLyricsEditor={edit} />
            ) : panel === 'video' && video ? (
              <MusicVideo
                audioBlobId={t.audioBlobId}
                title={t.title}
                currentTime={p.currentTime}
                isPlaying={p.isPlaying}
              />
            ) : (
              art
            )}
          </div>
          <div className="line title">
            {text}
            <button aria-label="Like" data-active={t.liked} onClick={() => toggleLikeTrack(t.id)}>
              <Heart fill={t.liked ? 'currentColor' : 'none'} />
            </button>
          </div>
          <input
            aria-label="Seek"
            type="range"
            min={0}
            max={duration}
            step={0.1}
            value={p.currentTime}
            onChange={(e) => p.seek(+e.target.value)}
          />
          <div className="times">
            <span>{clock(p.currentTime)}</span>
            {clock(duration)}
          </div>
          <div className="line controls">
            <button aria-label="Shuffle" data-active={p.shuffle} onClick={p.toggleShuffle}>
              <Shuffle />
            </button>
            <button aria-label="Previous" onClick={() => p.prevTrack()}>
              <SkipBack fill="currentColor" />
            </button>
            {play}
            {next}
            <button aria-label="Repeat" data-active={p.repeatMode !== 'off'} onClick={p.cycleRepeatMode}>
              {p.repeatMode === 'one' ? <Repeat1 /> : <Repeat />}
            </button>
          </div>
          <footer className="line">
            <button
              data-active={panel === 'lyrics'}
              onClick={() => setPanel(panel === 'lyrics' ? 'art' : 'lyrics')}
            >
              <Mic2 />
              Lyrics
            </button>
            {panel === 'lyrics' && (
              <button aria-label="Edit lyrics" onClick={edit}>
                <Pencil />
              </button>
            )}
            {video && (
              <button
                data-active={panel === 'video'}
                onClick={() => setPanel(panel === 'video' ? 'art' : 'video')}
              >
                <Film />
                Video
              </button>
            )}
            <button onClick={queue}>
              <ListMusic />
              Queue
            </button>
          </footer>
        </div>
      )}
    </div>
  );
}
