import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import type { Track } from '../types/music';
import { DEFAULT_SETTINGS, type PortableLibrarySnapshot } from './db';
import { readPortableBackup } from './libraryBackup';
import { mergeBackup } from './libraryMerge';

const artwork = 'data:image/png;base64,iVBORw0KGgo=';
const mp3 = new Uint8Array([0xff, 0xfb, 0x90, 0x64]);
const mp4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
const song: Track = {
  id: 'song', audioBlobId: 'audio-song', title: 'Edited song', artist: 'Edited artist', album: 'Collection',
  genre: 'Rock', year: 2026, trackNumber: 1, format: 'MP3', fileSize: mp3.length, duration: 150,
  fileName: 'C:\\Music\\Original.mp3', fingerprint: 'original', lyricsText: '[00:01.00]Imported lyric',
  coverDataUrl: artwork, dominantColor: '#ff0000', customArtwork: true, liked: true,
  playCount: 1, totalListeningMs: 2000, addedAt: 3, lastPlayedAt: 4,
};
const video: Track = {
  ...song, id: 'video', audioBlobId: 'audio-video', title: 'Video', format: 'MP4',
  fileName: 'Video.mp4', fileSize: mp4.length, liked: false,
};
const library: PortableLibrarySnapshot = {
  version: 1, exportedAt: 1000, tracks: [song, video], artistPortraits: { 'Edited artist': artwork },
  history: [{ id: 'event', trackId: 'song', artist: song.artist, album: song.album, genre: song.genre, playedAt: 4, durationListenedMs: 2000 }],
  playlists: [{ id: 'playlist', name: 'Mixed media', description: 'Custom order', coverDataUrl: artwork,
    trackIds: ['video', 'song'], createdAt: 3, updatedAt: 4 }],
  settings: { ...DEFAULT_SETTINGS, theme: 'light', wallpaperDataUrl: artwork, volume: 0.4 },
  recentSearches: ['rock'],
  videoThumbnails: { [video.audioBlobId]: { url: artwork, useAsCover: true } },
};

function checksum(bytes: Uint8Array) {
  return createHash('sha256').update(bytes).digest('hex');
}

const manifest = {
  format: 'syro-library', library,
  media: [
    { id: song.audioBlobId, path: 'media/0.mp3', size: mp3.length, type: 'audio/mpeg', sha256: checksum(mp3) },
    { id: video.audioBlobId, path: 'media/1.mp4', size: mp4.length, type: 'video/mp4', sha256: checksum(mp4) },
  ],
};

function fileAt(path: string, content: BlobPart) {
  const file = new File([content], path.split(/[\\/]/).pop()!);
  return Object.defineProperty(file, 'webkitRelativePath', { value: path });
}

test('a relocated folder resolves Windows-style paths and keeps media and library details', async () => {
  const { library: result, media } = await readPortableBackup([
    fileAt('Renamed backup\\manifest.json', JSON.stringify(manifest)),
    fileAt('Renamed backup\\media\\0.mp3', mp3),
    fileAt('Renamed backup\\media\\1.mp4', mp4),
  ], () => {});
  assert.deepEqual(result, { ...library, tracks: [{ ...song, fileName: 'Original.mp3' }, video] });
  assert.equal(media.get('audio-song')?.blob.type, 'audio/mpeg');
  assert.deepEqual(new Uint8Array(await media.get('audio-song')!.blob.arrayBuffer()), mp3);
  assert.equal(media.get('audio-video')?.blob.type, 'video/mp4');
  assert.deepEqual(new Uint8Array(await media.get('audio-video')!.blob.arrayBuffer()), mp4);
});

test('unsafe paths, missing media, and same-size corrupt media are rejected', async () => {
  const backupFile = fileAt('Backup/manifest.json', JSON.stringify(manifest));
  const audio = fileAt('Backup/media/0.mp3', mp3);
  await assert.rejects(readPortableBackup([backupFile, audio], () => {}), /missing or incomplete/);
  await assert.rejects(readPortableBackup([
    backupFile, audio, fileAt('Backup/media/1.mp4', new Uint8Array(mp4.length)),
  ], () => {}), /damaged/);

  const unsafe = { ...manifest, media: [{ ...manifest.media[0], path: 'media/../0.mp3' }, manifest.media[1]] };
  await assert.rejects(readPortableBackup([
    fileAt('Backup/manifest.json', JSON.stringify(unsafe)), audio,
  ], () => {}), /supported SYRØ library backup/);
});

test('merging matches by bytes and remaps playlist, history, and thumbnail references', () => {
  const destination = { ...song, id: 'existing', audioBlobId: 'existing-audio', title: 'Local title', liked: false, playCount: 7 };
  const collision = { ...video, id: 'video', audioBlobId: 'audio-video', title: 'Different local video' };
  const media = new Map([[song.audioBlobId, { blob: new Blob([mp3]), hash: checksum(mp3) }],
    [video.audioBlobId, { blob: new Blob([mp4]), hash: checksum(mp4) }]]);

  const result = mergeBackup({ tracks: [destination, collision], playlists: [], audioIds: new Set(['existing-audio', 'audio-video']) },
    library, media, new Map([['existing-audio', checksum(mp3)]]));
  assert.equal(result.duplicates, 1);
  assert.deepEqual(result.tracks.get(destination.id), { ...song, id: destination.id, audioBlobId: destination.audioBlobId, playCount: 7 });
  const restoredVideo = [...result.tracks.values()].find((track) => track.title === video.title)!;
  assert.notEqual(restoredVideo.id, collision.id);
  assert.notEqual(restoredVideo.audioBlobId, collision.audioBlobId);
  assert.deepEqual(result.playlists[0].trackIds, [restoredVideo.id, destination.id]);
  assert.equal(result.playlists[0].coverDataUrl, artwork);
  assert.equal(result.history[0].trackId, destination.id);
  assert.deepEqual(result.thumbnails.get(restoredVideo.audioBlobId), library.videoThumbnails[video.audioBlobId]);
  assert.deepEqual([...result.audio.keys()], [restoredVideo.audioBlobId]);
});
