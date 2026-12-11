import type { ListeningEvent, Playlist, Track } from '../types/music';
import type { PortableLibrarySnapshot, VideoThumbnail } from './db';

export interface BackupMedium {
  blob: Blob;
  hash: string;
}

export function mergeBackup(
  destination: { tracks: Track[]; playlists: Playlist[]; audioIds: Set<string> },
  backup: PortableLibrarySnapshot,
  media: ReadonlyMap<string, BackupMedium>,
  destinationHashes: ReadonlyMap<string, string>,
) {
  const existingTracks = new Map(destination.tracks.map((track) => [track.id, track]));
  const usedAudioIds = new Set(destination.audioIds);
  const tracksByHash = new Map<string, Track>();
  for (const track of destination.tracks) {
    const hash = destinationHashes.get(track.audioBlobId);
    if (hash && !tracksByHash.has(hash)) tracksByHash.set(hash, track);
  }

  const trackIds = new Map<string, string>();
  const tracks = new Map<string, Track>();
  const audio = new Map<string, Blob>();
  const thumbnails = new Map<string, VideoThumbnail>();
  let duplicates = 0;

  for (const track of backup.tracks) {
    const medium = media.get(track.audioBlobId);
    if (!medium) throw new Error('A backup track is missing its media.');
    const match = tracksByHash.get(medium.hash);
    const id = match?.id ?? (existingTracks.has(track.id) ? crypto.randomUUID() : track.id);
    const audioBlobId = match?.audioBlobId ?? (usedAudioIds.has(track.audioBlobId) ? crypto.randomUUID() : track.audioBlobId);
    const merged = { ...track, id, audioBlobId };

    if (match) {
      duplicates += 1;
      merged.liked = track.liked || match.liked;
      merged.playCount = Math.max(track.playCount, match.playCount);
      merged.totalListeningMs = Math.max(track.totalListeningMs, match.totalListeningMs);
      merged.addedAt = Math.min(track.addedAt, match.addedAt);
      merged.lastPlayedAt = Math.max(track.lastPlayedAt ?? 0, match.lastPlayedAt ?? 0) || null;
    } else {
      audio.set(audioBlobId, medium.blob);
      usedAudioIds.add(audioBlobId);
    }

    existingTracks.set(id, merged);
    trackIds.set(track.id, id);
    tracksByHash.set(medium.hash, merged);
    tracks.set(id, merged);
    if (Object.hasOwn(backup.videoThumbnails, track.audioBlobId)) {
      thumbnails.set(audioBlobId, backup.videoThumbnails[track.audioBlobId]);
    }
  }

  const existingPlaylists = new Map(destination.playlists.map((playlist) => [playlist.id, playlist]));
  const playlists: Playlist[] = backup.playlists.map((playlist) => {
    const importedIds = playlist.trackIds.flatMap((id) => trackIds.get(id) ?? []);
    const imported = new Set(importedIds);
    const localIds = existingPlaylists.get(playlist.id)?.trackIds.filter((id) => !imported.has(id)) ?? [];
    return { ...playlist, trackIds: [...importedIds, ...localIds] };
  });
  const history: ListeningEvent[] = backup.history.map((event) => ({
    ...event,
    trackId: trackIds.get(event.trackId) ?? event.trackId,
  }));

  return { tracks, audio, playlists, history, thumbnails, duplicates };
}
