import {
  exportLibrarySnapshot,
  getAudioBlob,
  replaceLibrarySnapshot,
  saveAudioBlob,
  type LibrarySnapshot,
} from './db';

export interface CloudSession {
  url: string;
  token: string;
  name: string;
}

const sessionKey = 'syro-cloud-session';
const revisionKey = 'syro-cloud-revisions';

export function readCloudSession(): CloudSession | null {
  const value = localStorage.getItem(sessionKey);
  return value ? JSON.parse(value) as CloudSession : null;
}

export function saveCloudSession(session: CloudSession | null) {
  if (session) localStorage.setItem(sessionKey, JSON.stringify(session));
  else localStorage.removeItem(sessionKey);
}

function revisions(): Record<string, string> {
  return JSON.parse(localStorage.getItem(revisionKey) ?? '{}');
}

function revisionId(session: CloudSession) {
  return session.url + '/' + session.name.toLowerCase();
}

function saveRevision(session: CloudSession, revision: string) {
  localStorage.setItem(revisionKey, JSON.stringify({ ...revisions(), [revisionId(session)]: revision }));
}

async function request(url: string, route: string, options: RequestInit = {}, token?: string) {
  const headers = new Headers(options.headers);
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(url + '/api/sync' + route, { ...options, headers });
  if (!response.ok && !(options.method === 'HEAD' && response.status === 404)) {
    const failure = await response.json().catch(() => null);
    throw new Error(failure?.error ?? 'Cloud request failed (' + response.status + ').');
  }
  return response;
}

export async function connectCloud(url: string, name: string, password: string, linkKey?: string): Promise<CloudSession> {
  const endpoint = new URL(url.trim());
  const loopback = ['localhost', '127.0.0.1'].includes(endpoint.hostname);
  if (endpoint.protocol !== 'https:' && !(loopback && endpoint.protocol === 'http:')) {
    throw new Error('Enter the HTTPS address for your SYRØ cloud service.');
  }

  const response = await request(endpoint.origin, '/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, password, linkKey }),
  });
  return { url: endpoint.origin, ...await response.json() };
}

interface CloudLibrary {
  revision: string;
  library: LibrarySnapshot;
}

async function remoteLibrary(session: CloudSession): Promise<CloudLibrary | null> {
  const response = await request(session.url, '/library', {}, session.token);
  return response.json();
}

export async function uploadCloudLibrary(session: CloudSession, setStatus: (status: string) => void) {
  const remote = await remoteLibrary(session);
  const known = revisions()[revisionId(session)] ?? null;
  if (remote && remote.revision !== known) {
    throw new Error('The cloud library changed. Download it before uploading again.');
  }
  const snapshot = await exportLibrarySnapshot();
  const ids = [...new Set(snapshot.tracks.map((track) => track.audioBlobId))];

  for (const [index, id] of ids.entries()) {
    setStatus('Checking file ' + (index + 1) + ' of ' + ids.length + '…');
    const route = '/media/' + encodeURIComponent(id);
    const existing = await request(session.url, route, { method: 'HEAD' }, session.token);
    if (existing.ok) continue;
    const blob = await getAudioBlob(id);
    if (!blob) throw new Error('A song or video file is missing from this device.');
    setStatus('Uploading file ' + (index + 1) + ' of ' + ids.length + '…');
    await request(session.url, route, { method: 'PUT', body: blob }, session.token);
  }
  const response = await request(session.url, '/library', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ baseRevision: remote?.revision ?? null, library: snapshot }),
  }, session.token);
  saveRevision(session, (await response.json()).revision);
}

const mimeTypes: Record<string, string> = {
  MP3: 'audio/mpeg', WAV: 'audio/wav', FLAC: 'audio/flac', M4A: 'audio/mp4',
  AAC: 'audio/aac', OGG: 'audio/ogg', OPUS: 'audio/ogg', WEBM: 'audio/webm',
  AIFF: 'audio/aiff', MP4: 'video/mp4',
};

export async function downloadCloudLibrary(session: CloudSession, setStatus: (status: string) => void) {
  const remote = await remoteLibrary(session);
  if (!remote) return false;
  const files = new Map(remote.library.tracks.map((track) => [track.audioBlobId, track.format]));

  let index = 0;
  for (const [id, format] of files) {
    index += 1;
    if (await getAudioBlob(id)) continue;
    setStatus('Downloading file ' + index + ' of ' + files.size + '…');
    const response = await request(session.url, '/media/' + encodeURIComponent(id), {}, session.token);
    const downloaded = await response.blob();
    await saveAudioBlob(id, downloaded.slice(0, downloaded.size, mimeTypes[format] ?? ''));
  }
  await replaceLibrarySnapshot(remote.library);
  saveRevision(session, remote.revision);
  return true;
}
