import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanFileTitle,
  computeTrackFingerprint,
  findActiveLyricIndex,
  parseAudioMetadataFromBytes,
  parseLrcLyrics,
} from './audioTags';
import {
  buildPersonalizedMixes,
  buildShuffledOrder,
  computeListeningStats,
  exportPlaylistM3U,
  formatDuration,
  formatHoursMinutes,
  getTimeGreeting,
  parseM3UPlaylist,
  searchLibrary,
} from './musicMath';
import type { ListeningEvent, Playlist, Track } from '../types/music';

function makeTrack(overrides: Partial<Track>): Track {
  return {
    id: 't1',
    title: 'Midnight Rain',
    artist: 'Kaito Vance',
    album: 'Nocturne Echoes',
    genre: 'Electronic',
    year: 2025,
    trackNumber: 1,
    duration: 215,
    format: 'FLAC',
    fileSize: 2400000,
    fileName: '01 - Midnight Rain.flac',
    fingerprint: 'midnightrain::kaitovance::215::2400000',
    audioBlobId: 'blob-1',
    coverDataUrl: null,
    dominantColor: '#3B82F6',
    lyricsText: '',
    liked: false,
    playCount: 0,
    totalListeningMs: 0,
    addedAt: 1700000000000,
    lastPlayedAt: null,
    ...overrides,
  };
}

test('cleanFileTitle extracts track number, artist, and title from filename', () => {
  const res = cleanFileTitle('03 - Kaito Vance - Neon Harbor.mp3');
  assert.equal(res.trackNumber, 3);
  assert.equal(res.artist, 'Kaito Vance');
  assert.equal(res.title, 'Neon Harbor');
});

test('parseAudioMetadataFromBytes parses ID3v2.3 TIT2 and TPE1 frames', () => {
  const encoder = new TextEncoder();
  const titlePayload = new Uint8Array([0, ...encoder.encode('Glass Horizon')]);
  const artistPayload = new Uint8Array([0, ...encoder.encode('Mira Solis')]);

  const makeFrame = (id: string, payload: Uint8Array) => {
    const frame = new Uint8Array(10 + payload.length);
    frame.set(encoder.encode(id), 0);
    frame[4] = (payload.length >>> 24) & 0xff;
    frame[5] = (payload.length >>> 16) & 0xff;
    frame[6] = (payload.length >>> 8) & 0xff;
    frame[7] = payload.length & 0xff;
    frame.set(payload, 10);
    return frame;
  };

  const f1 = makeFrame('TIT2', titlePayload);
  const f2 = makeFrame('TPE1', artistPayload);
  const totalSize = f1.length + f2.length;

  const id3 = new Uint8Array(10 + totalSize);
  id3.set([0x49, 0x44, 0x33, 3, 0, 0], 0);
  // synchsafe size (<128 bytes so straightforward)
  id3[9] = totalSize & 0x7f;
  id3.set(f1, 10);
  id3.set(f2, 10 + f1.length);

  const parsed = parseAudioMetadataFromBytes(id3, 'unknown_track.mp3', 'audio/mpeg');
  assert.equal(parsed.title, 'Glass Horizon');
  assert.equal(parsed.artist, 'Mira Solis');
  assert.equal(parsed.format, 'MP3');
});

test('parseLrcLyrics and findActiveLyricIndex resolve timestamped lines accurately', () => {
  const lrc = `[ar:Mira Solis]\n[00:02.00]Rain taps on the studio glass\n[00:08.50]Neon fades into indigo\n[00:15.00]Stay until morning`;
  const lines = parseLrcLyrics(lrc);
  assert.equal(lines.length, 3);
  assert.equal(lines[0].timeSec, 2);
  assert.equal(lines[1].text, 'Neon fades into indigo');
  assert.equal(findActiveLyricIndex(lines, 1.0), -1);
  assert.equal(findActiveLyricIndex(lines, 9.0), 1);
  assert.equal(findActiveLyricIndex(lines, 18.0), 2);
});

test('computeTrackFingerprint detects duplicate audio files reliably', () => {
  const fpA = computeTrackFingerprint({
    title: 'Velvet Horizon!',
    artist: 'Mira Solis',
    album: 'A',
    duration: 184.4,
    fileSize: 1024000,
  });
  const fpB = computeTrackFingerprint({
    title: 'velvet horizon',
    artist: 'mira solis',
    album: 'B',
    duration: 184.1,
    fileSize: 1024000,
  });
  assert.equal(fpA, fpB);
});

test('buildShuffledOrder keeps anchor track first and preserves all track IDs', () => {
  const ids = ['t1', 't2', 't3', 't4', 't5'];
  const shuffled = buildShuffledOrder(ids, 't3', () => 0.42);
  assert.equal(shuffled[0], 't3');
  assert.equal(shuffled.length, 5);
  assert.deepEqual([...shuffled].sort(), [...ids].sort());
});

test('computeListeningStats aggregates top artists, genres, and time properly', () => {
  const t1 = makeTrack({ id: 't1', artist: 'Kaito Vance', genre: 'Electronic', playCount: 4 });
  const t2 = makeTrack({ id: 't2', title: 'Golden Hour', artist: 'Mira Solis', genre: 'Indie Soul', playCount: 2 });
  const now = new Date('2026-12-04T12:00:00Z');
  const events: ListeningEvent[] = [
    { id: 'e1', trackId: 't1', artist: 'Kaito Vance', album: 'Nocturne Echoes', genre: 'Electronic', playedAt: now.getTime() - 3600_000, durationListenedMs: 180_000 },
    { id: 'e2', trackId: 't1', artist: 'Kaito Vance', album: 'Nocturne Echoes', genre: 'Electronic', playedAt: now.getTime() - 1800_000, durationListenedMs: 120_000 },
    { id: 'e3', trackId: 't2', artist: 'Mira Solis', album: 'Velvet Horizon', genre: 'Indie Soul', playedAt: now.getTime() - 900_000, durationListenedMs: 100_000 },
  ];

  const stats = computeListeningStats([t1, t2], events, now);
  assert.equal(stats.totalListeningMs, 400_000);
  assert.equal(stats.totalSessions, 3);
  assert.equal(stats.topArtists[0].name, 'Kaito Vance');
  assert.equal(stats.topGenres[0].name, 'Electronic');
  assert.equal(stats.topGenres[0].percentage, 75);
  assert.equal(stats.dailyActivity.length, 14);
  assert.equal(stats.monthlyActivity.length, 12);
});

test('searchLibrary filters across songs, artists, albums, playlists, and genres', () => {
  const t1 = makeTrack({ id: 't1', title: 'Rain in Tokyo', artist: 'Kaito Vance', album: 'Nocturne', genre: 'Ambient' });
  const t2 = makeTrack({ id: 't2', title: 'Sunlit Brass', artist: 'Mira Solis', album: 'Velvet', genre: 'Jazz' });
  const p1: Playlist = {
    id: 'p1',
    name: 'Tokyo Late Night',
    description: 'Ambient rain sessions',
    coverDataUrl: null,
    trackIds: ['t1'],
    createdAt: 1,
    updatedAt: 1,
  };

  const results = searchLibrary('tokyo', [t1, t2], [p1]);
  assert.equal(results.songs.length, 1);
  assert.equal(results.songs[0].id, 't1');
  assert.equal(results.playlists.length, 1);
  assert.equal(results.artists.length, 0);
});

test('exportPlaylistM3U and parseM3UPlaylist round-trip matching library tracks', () => {
  const t1 = makeTrack({ id: 't1', title: 'Midnight Rain', artist: 'Kaito Vance', fileName: 'midnight_rain.wav' });
  const t2 = makeTrack({ id: 't2', title: 'Dune Echo', artist: 'Soren Lind', fileName: 'dune_echo.wav' });
  const pl: Playlist = {
    id: 'p1',
    name: 'Night Drive',
    description: '',
    coverDataUrl: null,
    trackIds: ['t1', 't2'],
    createdAt: 1,
    updatedAt: 1,
  };

  const m3u = exportPlaylistM3U(pl, [t1, t2]);
  const parsed = parseM3UPlaylist(m3u, [t1, t2]);
  assert.equal(parsed.name, 'Night Drive');
  assert.deepEqual(parsed.matchedTrackIds, ['t1', 't2']);
  assert.equal(parsed.unmatchedEntries.length, 0);
});

test('buildPersonalizedMixes and format helpers produce clean values', () => {
  const tracks = [
    makeTrack({ id: 't1', genre: 'Ambient', playCount: 5 }),
    makeTrack({ id: 't2', genre: 'Jazz', artist: 'Mira Solis', liked: true }),
  ];
  const mixes = buildPersonalizedMixes(tracks);
  assert.ok(mixes.length >= 2);
  assert.equal(formatDuration(125), '2:05');
  assert.equal(formatHoursMinutes(5_400_000), '1h 30m');
  assert.equal(getTimeGreeting(new Date('2026-12-04T09:00:00')), 'Good morning');
});
