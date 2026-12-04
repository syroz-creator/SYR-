import type {
  AlbumSummary,
  ArtistSummary,
  EQPresetId,
  EqualizerBands,
  ListeningEvent,
  PersonalizedMix,
  Playlist,
  Track,
} from '../types/music';

export const EQ_PRESETS: Record<EQPresetId, { label: string; bands: EqualizerBands }> = {
  flat: { label: 'Flat Reference', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  bass_boost: { label: 'Deep Bass', bands: [6, 5, 4, 2, 0, 0, 1, 2, 2, 1] },
  acoustic: { label: 'Acoustic Warmth', bands: [2, 2, 1, 0, 1, 2, 3, 3, 2, 1] },
  electronic: { label: 'Electronic Club', bands: [5, 4, 2, 0, -1, 1, 2, 4, 5, 4] },
  late_night: { label: 'Late Night', bands: [-2, -1, 0, 2, 3, 3, 2, 0, -1, -2] },
  vocal: { label: 'Vocal Presence', bands: [-2, -1, 0, 2, 4, 4, 3, 2, 0, -1] },
  custom: { label: 'Custom Curve', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
};

export const ACCENT_SWATCHES = [
  { name: 'Acid Mint', hex: '#1ED760', contrast: '#05140A' },
  { name: 'Solar Amber', hex: '#F59E0B', contrast: '#181002' },
  { name: 'Cobalt Pulse', hex: '#3B82F6', contrast: '#FFFFFF' },
  { name: 'Crimson Studio', hex: '#EF4444', contrast: '#FFFFFF' },
  { name: 'Electric Violet', hex: '#8B5CF6', contrast: '#FFFFFF' },
  { name: 'Coral Rose', hex: '#F43F5E', contrast: '#FFFFFF' },
] as const;

export function getTimeGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return 'Late night listening';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 22) return 'Good evening';
  return 'Late night listening';
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatHoursMinutes(totalMs: number): string {
  if (!Number.isFinite(totalMs) || totalMs <= 0) return '0m';
  const totalMins = Math.round(totalMs / 60000);
  if (totalMins < 1) {
    const secs = Math.max(1, Math.round(totalMs / 1000));
    return `${secs}s`;
  }
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function buildShuffledOrder(
  trackIds: string[],
  anchorTrackId?: string,
  rng: () => number = Math.random,
): string[] {
  const unique = Array.from(new Set(trackIds));
  if (unique.length <= 1) return unique;

  const rest = anchorTrackId ? unique.filter((id) => id !== anchorTrackId) : [...unique];
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  if (anchorTrackId && unique.includes(anchorTrackId)) {
    return [anchorTrackId, ...rest];
  }
  return rest;
}

export function getLikedTracks(tracks: Track[]): Track[] {
  return [...tracks].filter((t) => t.liked).sort((a, b) => b.addedAt - a.addedAt);
}

export function getRecentlyPlayedTracks(tracks: Track[], limit = 24): Track[] {
  return [...tracks]
    .filter((t) => t.lastPlayedAt !== null)
    .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0))
    .slice(0, limit);
}

export function getMostPlayedTracks(tracks: Track[], limit = 24): Track[] {
  return [...tracks]
    .filter((t) => t.playCount > 0)
    .sort((a, b) => b.playCount - a.playCount || b.totalListeningMs - a.totalListeningMs)
    .slice(0, limit);
}

export function getRecentlyImportedTracks(tracks: Track[], limit = 12): Track[] {
  return [...tracks].sort((a, b) => b.addedAt - a.addedAt).slice(0, limit);
}

export function getRecommendedTracks(tracks: Track[], limit = 8): Track[] {
  if (tracks.length === 0) return [];
  // Favor genres/artists the user likes or plays often, surfacing lesser-played tracks from those affinities
  const genreWeights = new Map<string, number>();
  const artistWeights = new Map<string, number>();

  for (const t of tracks) {
    const score = t.playCount * 2 + (t.liked ? 5 : 0);
    genreWeights.set(t.genre, (genreWeights.get(t.genre) ?? 0) + score);
    artistWeights.set(t.artist, (artistWeights.get(t.artist) ?? 0) + score);
  }

  return [...tracks]
    .map((t) => {
      const affinity = (genreWeights.get(t.genre) ?? 0) + (artistWeights.get(t.artist) ?? 0);
      const freshnessBoost = t.playCount === 0 ? 12 : Math.max(0, 8 - t.playCount);
      return { track: t, rank: affinity + freshnessBoost };
    })
    .sort((a, b) => b.rank - a.rank)
    .slice(0, limit)
    .map((item) => item.track);
}

export function buildPersonalizedMixes(tracks: Track[]): PersonalizedMix[] {
  if (tracks.length === 0) return [];
  const mixes: PersonalizedMix[] = [];

  // Group by top genres
  const genreBuckets = new Map<string, Track[]>();
  for (const t of tracks) {
    const list = genreBuckets.get(t.genre) ?? [];
    list.push(t);
    genreBuckets.set(t.genre, list);
  }

  const sortedGenres = [...genreBuckets.entries()].sort((a, b) => {
    const scoreA = a[1].reduce((sum, t) => sum + t.playCount + (t.liked ? 2 : 0), 0);
    const scoreB = b[1].reduce((sum, t) => sum + t.playCount + (t.liked ? 2 : 0), 0);
    return scoreB - scoreA || b[1].length - a[1].length;
  });

  sortedGenres.slice(0, 3).forEach(([genre, genreTracks], idx) => {
    const ordered = [...genreTracks].sort(
      (a, b) => b.playCount - a.playCount || (b.liked ? 1 : 0) - (a.liked ? 1 : 0),
    );
    const lead = ordered[0];
    mixes.push({
      id: `mix-genre-${idx + 1}`,
      title: `${genre} Mix`,
      subtitle: `${ordered.map((t) => t.artist).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join(', ')}`,
      accent: lead?.dominantColor ?? '#3B82F6',
      coverDataUrl: lead?.coverDataUrl ?? null,
      trackIds: ordered.map((t) => t.id),
    });
  });

  // Heavy Rotation Mix
  const heavy = getMostPlayedTracks(tracks, 12);
  if (heavy.length > 0) {
    mixes.push({
      id: 'mix-heavy-rotation',
      title: 'On Repeat Mix',
      subtitle: 'Tracks you keep coming back to',
      accent: heavy[0].dominantColor,
      coverDataUrl: heavy[0].coverDataUrl,
      trackIds: heavy.map((t) => t.id),
    });
  }

  return mixes.slice(0, 4);
}

export function deriveArtists(tracks: Track[]): ArtistSummary[] {
  const map = new Map<
    string,
    {
      tracks: Track[];
      albums: Set<string>;
      totalListeningMs: number;
      totalDurationSec: number;
      playCount: number;
    }
  >();

  for (const t of tracks) {
    const entry = map.get(t.artist) ?? {
      tracks: [],
      albums: new Set<string>(),
      totalListeningMs: 0,
      totalDurationSec: 0,
      playCount: 0,
    };
    entry.tracks.push(t);
    entry.albums.add(t.album);
    entry.totalListeningMs += t.totalListeningMs;
    entry.totalDurationSec += t.duration;
    entry.playCount += t.playCount;
    map.set(t.artist, entry);
  }

  return [...map.entries()]
    .map(([name, entry]) => {
      const lead = entry.tracks.find((t) => t.coverDataUrl) ?? entry.tracks[0];
      return {
        name,
        trackCount: entry.tracks.length,
        albumCount: entry.albums.size,
        totalListeningMs: entry.totalListeningMs,
        totalDurationSec: entry.totalDurationSec,
        playCount: entry.playCount,
        coverDataUrl: lead?.coverDataUrl ?? null,
        dominantColor: lead?.dominantColor ?? '#1ED760',
      };
    })
    .sort((a, b) => b.playCount - a.playCount || a.name.localeCompare(b.name));
}

export function deriveAlbums(tracks: Track[]): AlbumSummary[] {
  const map = new Map<
    string,
    {
      name: string;
      artist: string;
      tracks: Track[];
      year: number | null;
      totalDurationSec: number;
      playCount: number;
    }
  >();

  for (const t of tracks) {
    const key = `${t.album}::${t.artist}`;
    const entry = map.get(key) ?? {
      name: t.album,
      artist: t.artist,
      tracks: [],
      year: t.year,
      totalDurationSec: 0,
      playCount: 0,
    };
    entry.tracks.push(t);
    if (entry.year === null && t.year !== null) entry.year = t.year;
    entry.totalDurationSec += t.duration;
    entry.playCount += t.playCount;
    map.set(key, entry);
  }

  return [...map.values()]
    .map((entry) => {
      const lead = entry.tracks.find((t) => t.coverDataUrl) ?? entry.tracks[0];
      return {
        name: entry.name,
        artist: entry.artist,
        year: entry.year,
        trackCount: entry.tracks.length,
        totalDurationSec: entry.totalDurationSec,
        playCount: entry.playCount,
        coverDataUrl: lead?.coverDataUrl ?? null,
        dominantColor: lead?.dominantColor ?? '#3B82F6',
      };
    })
    .sort((a, b) => b.playCount - a.playCount || a.name.localeCompare(b.name));
}

export interface SearchResults {
  songs: Track[];
  artists: ArtistSummary[];
  albums: AlbumSummary[];
  playlists: Playlist[];
  genres: { name: string; count: number; tracks: Track[] }[];
}

export function searchLibrary(
  query: string,
  tracks: Track[],
  playlists: Playlist[],
): SearchResults {
  const q = query.trim().toLowerCase();
  const artists = deriveArtists(tracks);
  const albums = deriveAlbums(tracks);

  const genreMap = new Map<string, Track[]>();
  for (const t of tracks) {
    const arr = genreMap.get(t.genre) ?? [];
    arr.push(t);
    genreMap.set(t.genre, arr);
  }
  const allGenres = [...genreMap.entries()].map(([name, list]) => ({
    name,
    count: list.length,
    tracks: list,
  }));

  if (!q) {
    return {
      songs: tracks,
      artists,
      albums,
      playlists,
      genres: allGenres,
    };
  }

  return {
    songs: tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q),
    ),
    artists: artists.filter((a) => a.name.toLowerCase().includes(q)),
    albums: albums.filter(
      (al) => al.name.toLowerCase().includes(q) || al.artist.toLowerCase().includes(q),
    ),
    playlists: playlists.filter(
      (p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q),
    ),
    genres: allGenres.filter((g) => g.name.toLowerCase().includes(q)),
  };
}

export interface ListeningStatsSnapshot {
  totalListeningMs: number;
  totalSessions: number;
  uniqueArtists: number;
  uniqueTracksPlayed: number;
  topArtists: { name: string; ms: number; plays: number; coverDataUrl: string | null }[];
  topSongs: { track: Track; ms: number; plays: number }[];
  topAlbums: { name: string; artist: string; ms: number; plays: number; coverDataUrl: string | null }[];
  topGenres: { name: string; ms: number; percentage: number }[];
  dailyActivity: { dateKey: string; label: string; minutes: number }[];
  monthlyActivity: { monthKey: string; label: string; minutes: number }[];
  listenerPersona: string;
}

export function computeListeningStats(
  tracks: Track[],
  events: ListeningEvent[],
  now = new Date(),
): ListeningStatsSnapshot {
  const trackById = new Map(tracks.map((t) => [t.id, t]));

  let totalListeningMs = 0;
  const artistAgg = new Map<string, { ms: number; plays: number }>();
  const songAgg = new Map<string, { ms: number; plays: number }>();
  const albumAgg = new Map<string, { name: string; artist: string; ms: number; plays: number }>();
  const genreAgg = new Map<string, number>();

  for (const ev of events) {
    totalListeningMs += ev.durationListenedMs;
    const tr = trackById.get(ev.trackId);
    const artist = tr?.artist ?? ev.artist;
    const album = tr?.album ?? ev.album;
    const genre = tr?.genre ?? ev.genre;

    const a = artistAgg.get(artist) ?? { ms: 0, plays: 0 };
    a.ms += ev.durationListenedMs;
    a.plays += 1;
    artistAgg.set(artist, a);

    const s = songAgg.get(ev.trackId) ?? { ms: 0, plays: 0 };
    s.ms += ev.durationListenedMs;
    s.plays += 1;
    songAgg.set(ev.trackId, s);

    const albKey = `${album}::${artist}`;
    const al = albumAgg.get(albKey) ?? { name: album, artist, ms: 0, plays: 0 };
    al.ms += ev.durationListenedMs;
    al.plays += 1;
    albumAgg.set(albKey, al);

    genreAgg.set(genre, (genreAgg.get(genre) ?? 0) + ev.durationListenedMs);
  }

  const artistCoverMap = new Map<string, string | null>();
  const albumCoverMap = new Map<string, string | null>();
  for (const t of tracks) {
    if (!artistCoverMap.has(t.artist) && t.coverDataUrl) artistCoverMap.set(t.artist, t.coverDataUrl);
    const k = `${t.album}::${t.artist}`;
    if (!albumCoverMap.has(k) && t.coverDataUrl) albumCoverMap.set(k, t.coverDataUrl);
  }

  const topArtists = [...artistAgg.entries()]
    .map(([name, val]) => ({
      name,
      ms: val.ms,
      plays: val.plays,
      coverDataUrl: artistCoverMap.get(name) ?? null,
    }))
    .sort((a, b) => b.ms - a.ms || b.plays - a.plays)
    .slice(0, 6);

  const topSongs = [...songAgg.entries()]
    .map(([id, val]) => {
      const track = trackById.get(id);
      return track ? { track, ms: val.ms, plays: val.plays } : null;
    })
    .filter((item): item is { track: Track; ms: number; plays: number } => item !== null)
    .sort((a, b) => b.plays - a.plays || b.ms - a.ms)
    .slice(0, 8);

  const topAlbums = [...albumAgg.entries()]
    .map(([key, val]) => ({
      name: val.name,
      artist: val.artist,
      ms: val.ms,
      plays: val.plays,
      coverDataUrl: albumCoverMap.get(key) ?? null,
    }))
    .sort((a, b) => b.ms - a.ms || b.plays - a.plays)
    .slice(0, 6);

  const totalGenreMs = [...genreAgg.values()].reduce((s, v) => s + v, 0) || 1;
  const topGenres = [...genreAgg.entries()]
    .map(([name, ms]) => ({
      name,
      ms,
      percentage: Math.round((ms / totalGenreMs) * 100),
    }))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 6);

  // Daily activity for last 14 days
  const dailyMap = new Map<string, number>();
  for (const ev of events) {
    const d = new Date(ev.playedAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    dailyMap.set(key, (dailyMap.get(key) ?? 0) + ev.durationListenedMs / 60000);
  }

  const dailyActivity: { dateKey: string; label: string; minutes: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    dailyActivity.push({
      dateKey: key,
      label,
      minutes: Math.round((dailyMap.get(key) ?? 0) * 10) / 10,
    });
  }

  // Monthly activity for last 12 months
  const monthlyMap = new Map<string, number>();
  for (const ev of events) {
    const d = new Date(ev.playedAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthlyMap.set(key, (monthlyMap.get(key) ?? 0) + ev.durationListenedMs / 60000);
  }

  const monthlyActivity: { monthKey: string; label: string; minutes: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short' });
    monthlyActivity.push({
      monthKey: key,
      label,
      minutes: Math.round(monthlyMap.get(key) ?? 0),
    });
  }

  const topGenreName = topGenres[0]?.name ?? 'Eclectic';
  const listenerPersona =
    events.length === 0
      ? 'Ready to Begin'
      : topArtists.length >= 4
        ? `${topGenreName} Explorer`
        : `${topGenreName} Devotee`;

  return {
    totalListeningMs,
    totalSessions: events.length,
    uniqueArtists: artistAgg.size,
    uniqueTracksPlayed: songAgg.size,
    topArtists,
    topSongs,
    topAlbums,
    topGenres,
    dailyActivity,
    monthlyActivity,
    listenerPersona,
  };
}

export function exportPlaylistM3U(playlist: Playlist, tracks: Track[]): string {
  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const lines = ['#EXTM3U', `#PLAYLIST:${playlist.name}`];
  for (const id of playlist.trackIds) {
    const t = trackMap.get(id);
    if (!t) continue;
    lines.push(`#EXTINF:${Math.round(t.duration)},${t.artist} - ${t.title}`);
    lines.push(t.fileName || `${t.artist} - ${t.title}.${t.format.toLowerCase()}`);
  }
  return lines.join('\n');
}

export function parseM3UPlaylist(
  content: string,
  libraryTracks: Track[],
): { name: string; matchedTrackIds: string[]; unmatchedEntries: string[] } {
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let name = 'Imported Playlist';
  const matchedTrackIds: string[] = [];
  const unmatchedEntries: string[] = [];

  let pendingMeta: { artist?: string; title?: string } | null = null;

  for (const line of lines) {
    if (line.startsWith('#PLAYLIST:')) {
      name = line.slice('#PLAYLIST:'.length).trim() || name;
    } else if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.indexOf(',');
      if (commaIdx !== -1) {
        const info = line.slice(commaIdx + 1).trim();
        const parts = info.split(' - ');
        if (parts.length >= 2) {
          pendingMeta = { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
        } else {
          pendingMeta = { title: info };
        }
      }
    } else if (!line.startsWith('#')) {
      const fileBase = line.split(/[\\/]/).pop()?.toLowerCase() ?? '';
      const matched = libraryTracks.find((t) => {
        if (t.fileName.toLowerCase() === fileBase) return true;
        if (pendingMeta?.title) {
          const titleOk = t.title.toLowerCase() === pendingMeta.title.toLowerCase();
          const artistOk = !pendingMeta.artist || t.artist.toLowerCase() === pendingMeta.artist.toLowerCase();
          return titleOk && artistOk;
        }
        return false;
      });
      if (matched) {
        if (!matchedTrackIds.includes(matched.id)) matchedTrackIds.push(matched.id);
      } else {
        unmatchedEntries.push(pendingMeta?.title ? `${pendingMeta.artist ?? ''} - ${pendingMeta.title}` : line);
      }
      pendingMeta = null;
    }
  }

  return { name, matchedTrackIds, unmatchedEntries };
}
