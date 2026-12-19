import * as cloud from '../cloud';
import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { findActiveLyricIndex, parseLrcLyrics } from '../utils/audioTags';

interface LyricsViewProps {
  lyricsText: string;
  onOpenLyricsEditor: () => void;
}

const FOLLOW_DELAY_MS = 6000;
const ACTIVE_LINE_OFFSET = 48;
const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'];

export const LyricsView: React.FC<LyricsViewProps> = ({ lyricsText, onOpenLyricsEditor }) => {
  const { currentTime, seek } = usePlayer();
  const lines = useMemo(() => parseLrcLyrics(lyricsText), [lyricsText]);
  const synchronized = useMemo(() => lines.some((line) => line.timeSec !== null), [lines]);
  const activeIndex = findActiveLyricIndex(lines, currentTime);
  const viewportRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<HTMLOListElement>(null);
  const activeLineRef = useRef<HTMLLIElement>(null);
  const resumeTimer = useRef<number | undefined>(undefined);
  const [following, setFollowing] = useState(true);
  const [showSync, setShowSync] = useState(false);

  const alignActiveLine = useCallback((behavior: ScrollBehavior) => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const line = activeLineRef.current;
    const top = line
      ? viewport.scrollTop + line.getBoundingClientRect().top
        - viewport.getBoundingClientRect().top - ACTIVE_LINE_OFFSET
      : 0;
    const reduceMotion = document.documentElement.classList.contains('syro-reduced-motion')
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    viewport.scrollTo({ top, behavior: reduceMotion ? 'instant' : behavior });
  }, []);

  const updateSyncVisibility = useCallback(() => {
    const viewport = viewportRef.current;
    const line = activeLineRef.current;
    const bounds = viewport?.getBoundingClientRect();
    const lyric = line?.getBoundingClientRect();
    const outside = !!bounds && !!lyric && (lyric.bottom <= bounds.top || lyric.top >= bounds.bottom);

    // Keep the control visible during the return scroll until the line re-enters the viewport.
    setShowSync((shown) => outside && (!following || shown));
  }, [following]);

  const resumeFollowing = () => {
    window.clearTimeout(resumeTimer.current);
    resumeTimer.current = undefined;
    setFollowing(true);
  };

  const scheduleResume = () => {
    window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(resumeFollowing, FOLLOW_DELAY_MS);
  };

  const suspendFollowing = () => {
    if (!synchronized) return;

    const viewport = viewportRef.current;
    if (resumeTimer.current === undefined && viewport) {
      // Cancel any in-flight automatic scroll before the native scroll gesture takes over.
      viewport.scrollTo({ top: viewport.scrollTop, behavior: 'instant' });
      setFollowing(false);
    }
    scheduleResume();
  };

  useLayoutEffect(() => {
    if (following && synchronized) alignActiveLine('smooth');
  }, [activeIndex, lines, following, synchronized, alignActiveLine]);

  useLayoutEffect(() => {
    updateSyncVisibility();
  }, [activeIndex, lines, updateSyncVisibility]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const list = linesRef.current;
    if (!viewport || !list || !synchronized) return;

    // The first notification arrives on mount. Keep the initial smooth alignment.
    let previousWidth = viewport.clientWidth;
    let previousHeight = viewport.clientHeight;
    let previousListHeight = list.offsetHeight;
    const observer = new ResizeObserver(() => {
      const width = viewport.clientWidth;
      const height = viewport.clientHeight;
      const listHeight = list.offsetHeight;
      const changed = width !== previousWidth || height !== previousHeight || listHeight !== previousListHeight;
      previousWidth = width;
      previousHeight = height;
      previousListHeight = listHeight;
      if (changed && resumeTimer.current === undefined) alignActiveLine('instant');
      updateSyncVisibility();
    });
    observer.observe(viewport);
    observer.observe(list);
    return () => observer.disconnect();
  }, [synchronized, alignActiveLine, updateSyncVisibility]);

  useLayoutEffect(() => () => window.clearTimeout(resumeTimer.current), []);

  if (!lines.length) {
    return (
      <section className="syro-lyrics-empty" aria-label="Lyrics">
        <h2>No lyrics for this track</h2>
        {cloud.canEdit() && <button type="button" onClick={onOpenLyricsEditor}>Add or import lyrics</button>}
      </section>
    );
  }

  return (
    <section className="syro-lyrics" aria-label="Lyrics" style={{ '--lyric-offset': `${ACTIVE_LINE_OFFSET}px` } as React.CSSProperties}>
      <div
        ref={viewportRef}
        className="syro-lyrics-scroll"
        role="region"
        aria-label="Scrollable lyrics"
        tabIndex={0}
        onWheel={(event) => {
          if (event.deltaY !== 0 && !event.ctrlKey) suspendFollowing();
        }}
        onTouchMove={suspendFollowing}
        onScroll={() => {
          if (resumeTimer.current !== undefined) scheduleResume();
          updateSyncVisibility();
        }}
        onKeyDown={(event) => {
          if (SCROLL_KEYS.includes(event.key)) suspendFollowing();
        }}
        onFocusCapture={(event) => {
          if (event.target !== event.currentTarget && event.target.matches(':focus-visible')) suspendFollowing();
        }}
      >
        <ol ref={linesRef} className="syro-lyric-lines" data-synchronized={synchronized} role="list">
          {lines.map(({ timeSec, text }, index) => {
            const active = index === activeIndex;
            return (
              <li
                key={index}
                ref={active ? activeLineRef : undefined}
                className="syro-lyric-line"
                data-past={synchronized && index < activeIndex}
                aria-current={active ? 'true' : undefined}
              >
                {timeSec === null ? text : (
                  <button
                    type="button"
                    onClick={() => {
                      seek(timeSec);
                      if (!following && active) alignActiveLine('smooth');
                      resumeFollowing();
                    }}
                  >
                    {text}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </div>
      {synchronized && (
        <button
          type="button"
          className="syro-lyrics-sync"
          data-visible={showSync}
          aria-hidden={!showSync}
          tabIndex={showSync ? 0 : -1}
          onClick={() => {
            viewportRef.current?.focus({ preventScroll: true });
            if (following) alignActiveLine('smooth');
            resumeFollowing();
          }}
        >
          <RefreshCw size={13} aria-hidden="true" />
          Sync
        </button>
      )}
    </section>
  );
};
