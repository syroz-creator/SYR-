import { hashBlob } from './utils/libraryBackup';
import { createClient } from '@supabase/supabase-js';
import type { Track } from './types/music';

const url = import.meta.env?.VITE_SUPABASE_URL;
export const client =
  url && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
    ? createClient(url, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
    : null;
export let account = '';
export let owner = false;
export const canEdit = () => !account || owner;
export function identify(id: string, admin: boolean) {
  account = id;
  owner = admin;
}
export function report(error: unknown) {
  window.dispatchEvent(
    new CustomEvent('sync-error', { detail: error instanceof Error ? error.message : 'Sync failed' }),
  );
}
export async function media(action: string, fields: object = {}) {
  const { data, error } = await client!.functions.invoke('media', { body: { action, ...fields } });
  if (error) {
    const message = await error.context?.json?.().catch(() => null);
    throw new Error(typeof message === 'string' ? message : error.message);
  }
  return data;
}
export async function stream(id: string): Promise<string> {
  window.dispatchEvent(new CustomEvent('stream-loading', { detail: 1 }));
  try {
    return (await media('play', { id })).url;
  } finally {
    window.dispatchEvent(new CustomEvent('stream-loading', { detail: -1 }));
  }
}
export async function rows<T>(kind: string): Promise<T[]> {
  const result: T[] = [];
  for (let from = 0; ; from += 500) {
    const { data } = await client!
      .from('library')
      .select('value')
      .eq('account', account)
      .eq('kind', kind)
      .order('id')
      .range(from, from + 499)
      .throwOnError();
    result.push(...data.map((row) => row.value));
    if (data.length < 500) return result;
  }
}
export async function preference<T>(id: string): Promise<T | undefined> {
  const { data } = await client!
    .from('library')
    .select('value')
    .eq('account', account)
    .eq('kind', 'preferences')
    .eq('id', id)
    .maybeSingle()
    .throwOnError();
  return data?.value;
}
export async function save(kind: string, id: string, value: unknown) {
  try {
    await client!.from('library').upsert({ account, kind, id, value }).throwOnError();
  } catch (error) {
    report(error);
    throw error;
  }
}
export async function remove(kind: string, id?: string) {
  const query = client!.from('library').delete().eq('account', account).eq('kind', kind);
  await (id ? query.eq('id', id) : query).throwOnError();
}
export function personal({ id, liked, playCount, totalListeningMs, lastPlayedAt }: Track) {
  return { id, liked, playCount, totalListeningMs, lastPlayedAt };
}
export async function catalog(): Promise<Track[]> {
  const stats = new Map((await rows<Track>('stats')).map((t) => [t.id, t]));
  const result: Track[] = [];
  if (owner) {
    const entries: {id:string;metadata:Track;ready:boolean}[] = await media('list');
    const ready = entries.filter(e=>e.ready);
    const art:Record<string,string> = {};
    for(let i=0;i<ready.length;i+=200){
      Object.assign(art,await media('artwork',{id:ready.slice(i,i+200).map(e=>e.id)}));
    }
    return ready.map(({id,metadata})=>({...metadata,...stats.get(id),coverDataUrl:art[id]??null,id,audioBlobId:id}));
  }
  for (let from = 0; ; from += 200) {
    const { data } = await client!
      .from('catalog')
      .select('id,metadata')
      .order('id')
      .range(from, from + 199)
      .throwOnError();
    const ids = data.filter((row) => row.metadata.art).map((row) => row.id);
    const art = ids.length ? await media('artwork', { id: ids }) : {};
    for (const row of data)
      result.push({
        ...row.metadata,
        coverDataUrl: art[row.id] ?? null,
        ...stats.get(row.id),
        id: row.id,
        audioBlobId: row.id,
      });
    if (data.length < 200) return result;
  }
}
export async function tags(track: Track) {
  let coverDataUrl = track.coverDataUrl ?? track.videoThumbnail ?? null;
  if (coverDataUrl?.startsWith('data:')) {
    const image = new Image();
    image.src = coverDataUrl;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 360;
    canvas.getContext('2d')!.drawImage(image, 0, 0, 360, 360);
    coverDataUrl = canvas.toDataURL('image/jpeg', 0.76);
  }
  return {
    ...track,
    coverDataUrl,
    videoThumbnail: null,
    liked: false,
    playCount: 0,
    totalListeningMs: 0,
    lastPlayedAt: null,
    audioBlobId: track.id,
  };
}
export async function upload(track: Track, file: Blob, progress?: (percent: number) => void) {
  if (!owner) throw Error('Owner only');
  const hash = await hashBlob(file);
  const existing = await media('lookup', { hash });
  if (existing?.ready && existing.id !== track.id) throw Error('Duplicate');
  if (existing?.ready) return;
  if (existing) track.id = existing.id;
  const update =
    progress ??
    ((percent: number) =>
      window.dispatchEvent(
        new CustomEvent('upload-progress', { detail: track.title + ' - ' + percent + '%' }),
      ));
  const ticket=await media('reserve',{id:track.id,hash,size:file.size,tags:await tags(track)});
  if(!ticket.complete){
    const {Upload}=await import('tus-js-client');
    await new Promise<void>((resolve,reject)=>{
      const task=new Upload(file,{
        endpoint:url.replace('.supabase.co','.storage.supabase.co')+'/storage/v1/upload/resumable/sign',
        headers:{'x-signature':ticket.token},
        metadata:{bucketName:'syro-media',objectName:hash,contentType:ticket.contentType,cacheControl:'600'},
        fingerprint:async()=>account+'-'+hash,
        chunkSize:6*1024*1024,retryDelays:[0,2000,5000],removeFingerprintOnSuccess:true,
        onProgress:(sent,total)=>update(Math.round(sent/total*100)),
        onSuccess:()=>resolve(),onError:reject
      });
      task.findPreviousUploads().then(prior=>{
        if(prior.length)task.resumeFromPreviousUpload(prior[0]);
        task.start();
      }).catch(reject);
    });
  }
  await media('finish', { id: track.id });
  track.audioBlobId = track.id;
}
