import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { findActiveLyricIndex, parseLrcLyrics } from '../utils/audioTags';

interface LyricsViewProps {
  lyricsText: string;
  onOpenLyricsEditor: () => void;
}

const FOLLOW_DELAY_MS = 6000;
const ACTIVE_LINE_POSITION = 0.475;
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

  const alignActiveLine = useCallback((behavior: ScrollBehavior) => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const line = activeLineRef.current;
    const top = line
      ? viewport.scrollTop + line.getBoundingClientRect().top
        - viewport.getBoundingClientRect().top - viewport.clientHeight * ACTIVE_LINE_POSITION
      : 0;
    const reduceMotion = document.documentElement.classList.contains('syro-reduced-motion')
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    viewport.scrollTo({ top, behavior: reduceMotion ? 'instant' : behavior });
  }, []);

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
    });
    observer.observe(viewport);
    observer.observe(list);
    return () => observer.disconnect();
  }, [synchronized, alignActiveLine]);

  useLayoutEffect(() => () => window.clearTimeout(resumeTimer.current), []);

  if (!lines.length) {
    return (
      <section className="syro-lyrics-empty" aria-label="Lyrics">
        <h2>No lyrics for this track</h2>
        <button type="button" onClick={onOpenLyricsEditor}>Add or import lyrics</button>
      </section>
    );
  }

  return (
    <section className="syro-lyrics" aria-label="Lyrics" style={{ '--lyric-position': `${ACTIVE_LINE_POSITION * 100}cqh` } as React.CSSProperties}>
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
      {synchronized && !following && (
        <button
          type="button"
          className="syro-lyrics-return"
          onClick={() => {
            viewportRef.current?.focus({ preventScroll: true });
            resumeFollowing();
          }}
        >
          <LocateFixed size={16} aria-hidden="true" />
          Return to current line
        </button>
      )}
    </section>
  );
};
