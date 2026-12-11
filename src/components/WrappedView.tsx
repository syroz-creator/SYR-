import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Disc3, Music2, Play, Users } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import { computeListeningStats, formatHoursMinutes } from '../utils/musicMath';
import type { AppView } from '../types/music';
import { CoverArt } from './CoverArt';

interface WrappedViewProps {
  onNavigate: (view: AppView) => void;
}

export const WrappedView: React.FC<WrappedViewProps> = ({ onNavigate }) => {
  const { tracks, history, artistPortraits } = useLibrary();
  const { playTrack } = usePlayer();
  const [recapSlide, setRecapSlide] = useState(0);
  const [activityMode, setActivityMode] = useState<'daily' | 'monthly'>('daily');

  const stats = useMemo(() => computeListeningStats(tracks, history), [tracks, history]);

  const recapSlides = useMemo(() => {
    const topArtist = stats.topArtists[0];
    const topSong = stats.topSongs[0];
    const topGenre = stats.topGenres[0];
    return [
      {
        kicker: `${new Date().getFullYear()} SYRØ Recap`,
        headline: formatHoursMinutes(stats.totalListeningMs),
        subtext: `Total personal listening time across ${stats.totalSessions} sessions`,
        accent: '#1ED760',
      },
      {
        kicker: 'Your #1 Artist',
        headline: topArtist ? topArtist.name : 'No plays recorded yet',
        subtext: topArtist
          ? `${topArtist.plays} plays · ${formatHoursMinutes(topArtist.ms)} listened`
          : 'Play any song to start tracking',
        accent: '#F59E0B',
      },
      {
        kicker: 'Your #1 Track',
        headline: topSong ? topSong.track.title : 'No top track yet',
        subtext: topSong
          ? `by ${topSong.track.artist} · ${topSong.plays} plays`
          : 'Listen to tracks in your library',
        accent: '#3B82F6',
      },
      {
        kicker: 'Sound Identity',
        headline: stats.listenerPersona,
        subtext: topGenre
          ? `${topGenre.name} accounted for ${topGenre.percentage}% of your listening`
          : 'Import and listen to unlock your genre profile',
        accent: '#84AA98',
      },
    ];
  }, [stats]);

  const activeSlide = recapSlides[recapSlide % recapSlides.length];
  const chartSeries = activityMode === 'daily' ? stats.dailyActivity : stats.monthlyActivity;
  const maxMinutes = Math.max(1, ...chartSeries.map((d) => d.minutes));

  const trackById = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);

  return (
    <div className="px-5 md:px-8 pt-6 pb-12 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-4xl font-bold tracking-tight text-zinc-950 dark:text-white">
            Listening Statistics
          </h1>
          <p className="text-sm text-zinc-500 dark:text-[var(--syro-secondary)] mt-1">
            Real playback analytics recorded locally from your personal collection
          </p>
        </div>
      </div>

      {/* Personal Yearly Music Recap Interactive Card */}
      <section aria-label="Personal yearly music recap">
        <div
          className="relative overflow-hidden rounded-3xl p-6 md:p-8 border border-black/[0.07] dark:border-white/[0.08] text-white transition-colors duration-500"
          style={{
            background: `radial-gradient(circle at 85% 20%, ${activeSlide.accent}66, transparent 55%), linear-gradient(135deg, #111319 0%, #1B1F2A 100%)`,
          }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-white/70">{activeSlide.kicker}</div>
              <div className="text-3xl md:text-5xl font-bold tracking-tight mt-2">
                {activeSlide.headline}
              </div>
              <p className="text-sm text-white/80 mt-2 max-w-xl">{activeSlide.subtext}</p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setRecapSlide((i) => (i - 1 + recapSlides.length) % recapSlides.length)
                }
                aria-label="Previous recap card"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => setRecapSlide((i) => (i + 1) % recapSlides.length)}
                aria-label="Next recap card"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 mt-6">
            {recapSlides.map((slide, idx) => (
              <button
                key={slide.kicker}
                type="button"
                onClick={() => setRecapSlide(idx)}
                aria-label={`Show recap slide ${idx + 1}: ${slide.kicker}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === recapSlide ? 'w-8 bg-white' : 'w-3 bg-white/30 hover:bg-white/50'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
            <span>Total listening time</span>
            <Clock size={15} />
          </div>
          <div className="text-2xl font-bold text-zinc-950 dark:text-white mt-2 font-mono-nums">
            {formatHoursMinutes(stats.totalListeningMs)}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
            <span>Playback sessions</span>
            <Music2 size={15} />
          </div>
          <div className="text-2xl font-bold text-zinc-950 dark:text-white mt-2 font-mono-nums">
            {stats.totalSessions}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
            <span>Artists heard</span>
            <Users size={15} />
          </div>
          <div className="text-2xl font-bold text-zinc-950 dark:text-white mt-2 font-mono-nums">
            {stats.uniqueArtists}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
            <span>Unique tracks played</span>
            <Disc3 size={15} />
          </div>
          <div className="text-2xl font-bold text-zinc-950 dark:text-white mt-2 font-mono-nums">
            {stats.uniqueTracksPlayed}
          </div>
        </div>
      </div>

      {/* Daily & Monthly Listening Activity Chart */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
              Listening activity
            </h2>
            <p className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
              Minutes listened {activityMode === 'daily' ? 'over the last 14 days' : 'over the last 12 months'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]">
            <button
              type="button"
              onClick={() => setActivityMode('daily')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activityMode === 'daily'
                  ? 'bg-white dark:bg-[#1C202B] text-zinc-900 dark:text-white shadow-sm'
                  : 'text-zinc-500 dark:text-[var(--syro-secondary)]'
              }`}
            >
              Daily (14d)
            </button>
            <button
              type="button"
              onClick={() => setActivityMode('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activityMode === 'monthly'
                  ? 'bg-white dark:bg-[#1C202B] text-zinc-900 dark:text-white shadow-sm'
                  : 'text-zinc-500 dark:text-[var(--syro-secondary)]'
              }`}
            >
              Monthly (12m)
            </button>
          </div>
        </div>

        <div className="h-44 flex items-end gap-2">
          {chartSeries.map((pt) => {
            const pct = pt.minutes > 0 ? Math.max(8, (pt.minutes / maxMinutes) * 100) : 3;
            return (
              <div
                key={'dateKey' in pt ? pt.dateKey : pt.monthKey}
                className="flex-1 flex flex-col items-center justify-end h-full group min-w-0"
              >
                <div className="text-[10px] font-mono-nums text-zinc-500 dark:text-[var(--syro-secondary)] opacity-0 group-hover:opacity-100 transition-opacity mb-1">
                  {pt.minutes}m
                </div>
                <div className="w-full flex-1 flex items-end">
                  <div
                    className="w-full rounded-t-md transition-all duration-300"
                    style={{
                      height: `${pct}%`,
                      backgroundColor:
                        pt.minutes > 0 ? 'var(--accent)' : 'rgba(128,128,140,0.18)',
                    }}
                    title={`${pt.label}: ${pt.minutes} min`}
                  />
                </div>
                <div className="text-[10px] text-zinc-500 dark:text-[var(--syro-secondary)] mt-2 truncate max-w-full">
                  {pt.label}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Top Artists & Top Genres */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-4">Top artists</h2>
          {stats.topArtists.length === 0 ? (
            <p className="text-xs text-zinc-500">Play tracks to build your top artists ranking.</p>
          ) : (
            <div className="space-y-3">
              {stats.topArtists.map((art, i) => (
                <button
                  key={art.name}
                  type="button"
                  onClick={() => onNavigate({ name: 'artist', artistName: art.name })}
                  className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-left transition-colors"
                >
                  <span className="w-5 text-xs font-mono-nums text-zinc-400">{i + 1}</span>
                  <CoverArt
                    src={artistPortraits[art.name]}
                    alt={art.name}
                    className="w-11 h-11"
                    rounded="rounded-full"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                      {art.name}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] font-mono-nums">
                      {art.plays} plays · {formatHoursMinutes(art.ms)}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="p-5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-4">
            Most listened-to genres
          </h2>
          {stats.topGenres.length === 0 ? (
            <p className="text-xs text-zinc-500">No genre activity recorded yet.</p>
          ) : (
            <div className="space-y-4">
              {stats.topGenres.map((g) => (
                <div key={g.name}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-zinc-900 dark:text-zinc-100">{g.name}</span>
                    <span className="font-mono-nums text-zinc-500 dark:text-[var(--syro-secondary)]">
                      {g.percentage}% · {formatHoursMinutes(g.ms)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-200 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(4, g.percentage)}%`,
                        backgroundColor: 'var(--accent)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Top Songs & Top Albums */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="p-5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-4">Top songs</h2>
          {stats.topSongs.length === 0 ? (
            <p className="text-xs text-zinc-500">No songs played yet.</p>
          ) : (
            <div className="space-y-2">
              {stats.topSongs.map((item, i) => (
                <button
                  key={item.track.id}
                  type="button"
                  onClick={() => void playTrack(item.track, tracks)}
                  className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-left transition-colors"
                >
                  <span className="w-5 text-xs font-mono-nums text-zinc-400">{i + 1}</span>
                  <CoverArt
                    src={item.track.coverDataUrl}
                    alt={item.track.title}
                    className="w-10 h-10"
                    rounded="rounded-lg"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-zinc-900 dark:text-white truncate">
                      {item.track.title}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] truncate">
                      {item.track.artist}
                    </div>
                  </div>
                  <span className="text-xs font-mono-nums text-zinc-500 dark:text-[var(--syro-secondary)] shrink-0">
                    {item.plays} plays
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="p-5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-4">Top albums</h2>
          {stats.topAlbums.length === 0 ? (
            <p className="text-xs text-zinc-500">No albums played yet.</p>
          ) : (
            <div className="space-y-2">
              {stats.topAlbums.map((alb, i) => (
                <button
                  key={`${alb.name}::${alb.artist}`}
                  type="button"
                  onClick={() =>
                    onNavigate({ name: 'album', albumName: alb.name, artistName: alb.artist })
                  }
                  className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-black/[0.04] dark:hover:bg-white/[0.05] text-left transition-colors"
                >
                  <span className="w-5 text-xs font-mono-nums text-zinc-400">{i + 1}</span>
                  <CoverArt src={alb.coverDataUrl} alt={alb.name} className="w-10 h-10" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-zinc-900 dark:text-white truncate">
                      {alb.name}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)] truncate">
                      {alb.artist}
                    </div>
                  </div>
                  <span className="text-xs font-mono-nums text-zinc-500 dark:text-[var(--syro-secondary)] shrink-0">
                    {formatHoursMinutes(alb.ms)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Listening History Log */}
      <section className="p-5 rounded-2xl bg-white dark:bg-[#13161D] border border-black/[0.06] dark:border-white/[0.06]">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-white mb-4">
          Listening history
        </h2>
        {history.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-[var(--syro-secondary)]">
            Listening history is empty. Start playing tracks to record sessions.
          </p>
        ) : (
          <div className="divide-y divide-black/[0.05] dark:divide-white/[0.05] max-h-80 overflow-y-auto">
            {history.slice(0, 25).map((ev) => {
              const tr = trackById.get(ev.trackId);
              return (
                <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CoverArt
                      src={tr?.coverDataUrl ?? null}
                      alt={tr?.title ?? ev.album}
                      className="w-9 h-9"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                        {tr?.title ?? 'Removed Track'}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-[var(--syro-secondary)] truncate">
                        {ev.artist} · {ev.album}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] font-mono-nums text-zinc-400">
                      {new Date(ev.playedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                    {tr && (
                      <button
                        type="button"
                        onClick={() => void playTrack(tr, tracks)}
                        aria-label={`Replay ${tr.title}`}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-[var(--accent)]"
                      >
                        <Play size={14} className="fill-current" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
