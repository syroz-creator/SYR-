import * as cloud from '../cloud';
﻿import { useCallback, useEffect, useRef, useState } from 'react';
import { useLibrary } from '../context/LibraryContext';

interface MusicVideoProps {
  audioBlobId: string;
  title: string;
  currentTime: number;
  isPlaying: boolean;
  inlineBackdrop?: boolean;
  poster?: string;
}

export function MusicVideo({ audioBlobId, title, currentTime, isPlaying, inlineBackdrop = false, poster }: MusicVideoProps) {
  const { getTrackAudioBlob } = useLibrary();
  const backdropRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [source, setSource] = useState<{ blobId: string; url: string }>();
  const [failedBlobId, setFailedBlobId] = useState<string>();
  const retryAt = useRef(0);
  const src = source?.blobId === audioBlobId ? source.url : undefined;
  const hasError = failedBlobId === audioBlobId;

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | undefined;

    async function loadVideo() {
      try {
        if(cloud.account){const url=await cloud.stream(audioBlobId); if(!cancelled)setSource({blobId:audioBlobId,url});return}
        const blob = await getTrackAudioBlob(audioBlobId);
        if (cancelled) return;
        if (!blob) {
          setFailedBlobId(audioBlobId);
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setSource({ blobId: audioBlobId, url: objectUrl });
      } catch {
        if (!cancelled) setFailedBlobId(audioBlobId);
      }
    }

    void loadVideo();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [audioBlobId, getTrackAudioBlob]);

  const syncTime = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.readyState === 0 || !Number.isFinite(video.duration)) return;

    const target = Math.min(currentTime, video.duration);
    const tolerance = isPlaying ? 0.35 : 0.02;
    if (Math.abs(video.currentTime - target) > tolerance) {
      video.currentTime = target;
    }
  }, [currentTime, isPlaying]);

  useEffect(syncTime, [syncTime]);

  useEffect(() => {
    const video = videoRef.current;
    if (!src || !video) return;
    if (!isPlaying) {
      video.pause();
      return;
    }
    // The audio engine plays the soundtrack and owns the transport controls.
    let cancelled = false;
    void video.play().catch((error: unknown) => {
      if (!cancelled && !(error instanceof DOMException && error.name === 'AbortError')) {
        setFailedBlobId(audioBlobId);
      }
    });
    return () => { cancelled = true; };
  }, [src, isPlaying, audioBlobId]);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = backdropRef.current;
    if (!src || !video || !canvas || hasError) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    function paint() {
      if (!video || !canvas || !context || video.readyState < 2 || !video.videoWidth) return;
      const height = Math.max(1, Math.round(96 * video.videoHeight / video.videoWidth));
      if (canvas.height !== height) canvas.height = height;
      context.drawImage(video, 0, 0, 96, height);
      canvas.style.opacity = '1';
    }
    video.addEventListener('loadeddata', paint);
    video.addEventListener('seeked', paint);
    paint();
    const timer = isPlaying ? window.setInterval(() => {
      if (!document.hidden && !document.documentElement.classList.contains('syro-reduced-motion') && !matchMedia('(prefers-reduced-motion: reduce)').matches) paint();
    }, 160) : undefined;
    return () => {
      video.removeEventListener('loadeddata', paint);
      video.removeEventListener('seeked', paint);
      window.clearInterval(timer);
    };
  }, [src, hasError, isPlaying, inlineBackdrop]);

  return (
    <div className={inlineBackdrop ? 'syro-cinematic-frame' : 'syro-video-frame'}>
      {inlineBackdrop && <canvas ref={backdropRef} width={96} height={54} className="syro-video-ambient" aria-hidden="true" />}
      {hasError ? (
        <p role="status" className="text-sm text-white/75">Unable to show this music video.</p>
      ) : (
        <video
          key={audioBlobId}
          ref={videoRef}
          src={src}
          muted
          poster={poster}
          playsInline
          preload="metadata"
          onLoadedMetadata={syncTime}
          onError={() => {
            if (cloud.account && Date.now() - retryAt.current > 30000) {
              retryAt.current = Date.now();
              void cloud.stream(audioBlobId).then(url => setSource({blobId:audioBlobId,url})).catch(()=>setFailedBlobId(audioBlobId));
            } else setFailedBlobId(audioBlobId);
          }}
          aria-label={title + ' music video'}
          className={inlineBackdrop ? 'syro-cinematic-video' : 'h-full w-full object-contain'}
        />
      )}
    </div>
  );
}
