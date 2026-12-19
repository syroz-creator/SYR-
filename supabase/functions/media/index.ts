import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  S3Client,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  ListPartsCommand,
  AbortMultipartUploadCommand,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from 'npm:@aws-sdk/client-s3@3.1190.0';
import { getSignedUrl } from 'npm:@aws-sdk/s3-request-presigner@3.1190.0';

const env = (key: string) => Deno.env.get(key)!;
const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
const s3 = new S3Client({
  region: env('STORAGE_REGION'),
  endpoint: env('SUPABASE_URL').replace('.supabase.co', '.storage.supabase.co') + '/storage/v1/s3',
  forcePathStyle: true,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  credentials: { accessKeyId: env('STORAGE_S3_ACCESS_KEY_ID'), secretAccessKey: env('STORAGE_S3_SECRET_ACCESS_KEY') },
});
const headers = {
  'Access-Control-Allow-Origin': env('SYRO_ORIGIN'),
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const reply = (value: unknown, status = 200) => Response.json(value, { headers, status });
const types: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST' || Number(req.headers.get('content-length')) > 500000)
    return reply('Invalid request', 400);
  try {
    const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) return reply('Sign in', 401);
    const {
      data: { user },
    } = await admin.auth.getUser(token);
    if (!user?.email_confirmed_at || user.is_anonymous) return reply('Verify email', 403);
    const owner = user.id === env('SYRO_OWNER_UUID');
    if (!(await admin.rpc('admit', { uid: user.id })).data) return reply('Quota reached', 429);
    const { action, id, hash, size, tags, published, partNumber } = await req.json();
    if (action === 'session') return reply({ owner });
    if (action === 'artwork') {
      const query = admin
        .from('catalog')
        .select('id,digest,metadata')
        .in('id', Array.isArray(id) ? id.slice(0, 200) : []);
      const { data } = await (owner ? query : query.eq('published', true)).throwOnError();
      return reply(
        Object.fromEntries(
          await Promise.all(
            data
              .filter((row) => row.metadata.art)
              .map(async (row) => [
                row.id,
                await getSignedUrl(
                  s3,
                  new GetObjectCommand({ Bucket: 'syro-media', Key: row.digest + '.jpg' }),
                  { expiresIn: 3600 },
                ),
              ]),
          ),
        ),
      );
    }
    if (action !== 'play' && !owner) return reply('Forbidden', 403);
    const catalog = () => admin.from('catalog');
    if (action === 'lookup') {
      const { data } = await catalog().select('id,ready').eq('digest', hash).maybeSingle().throwOnError();
      return reply(data);
    }
    if (action === 'usage') {
      const { data } = await admin.rpc('budget').throwOnError();
      const { data: count } = await admin
        .from('requests')
        .select('n')
        .eq('bucket', new Date().toISOString().slice(0, 7))
        .maybeSingle();
      return reply({ ...data, calls: count?.n ?? 0 });
    }
    if (action === 'list')
      return reply((await catalog().select('id,metadata,published,ready,bytes,digest').throwOnError()).data);
    async function artwork(digest: string) {
      if (!tags?.coverDataUrl?.startsWith('data:image/')) return;
      const body = Uint8Array.from(atob(tags.coverDataUrl.split(',')[1]), (c) => c.charCodeAt(0));
      if (body.length > 200000 || body[0] !== 255 || body[1] !== 216) throw Error('Invalid artwork');
      await s3.send(
        new PutObjectCommand({
          Bucket: 'syro-media',
          Key: digest + '.jpg',
          Body: body,
          ContentType: 'image/jpeg',
          CacheControl: 'private, max-age=900',
        }),
      );
      tags.art = true;
      tags.coverDataUrl = null;
    }
    if (action === 'reserve') {
      const ext = String(tags.fileName).split('.').pop()!.toLowerCase();
      if (size > 50000000) return reply('Free storage allows 50 MB per file', 413);
      if (!Object.hasOwn(types, ext) || !Number.isSafeInteger(size) || !size)
        return reply('Unsupported file', 400);
      const { error } = await admin.rpc('reserve_media', { track: id, hash, size_bytes: size, tags });
      if (error) return reply(error.code === '23505' ? 'Duplicate' : 'Check storage or metadata size', 409);
      await artwork(hash);
      const { data: pending } = await catalog().select('upload_id').eq('id', id).single().throwOnError();
      const base = { Bucket: 'syro-media', Key: hash };
      const update = { metadata: tags, upload_id: pending.upload_id };
      if (!update.upload_id) {
        const created = await s3.send(
          new CreateMultipartUploadCommand({
            ...base,
            ContentType: types[ext],
            CacheControl: 'private, max-age=600',
          }),
        );
        update.upload_id = created.UploadId;
      }
      await catalog().update(update).eq('id', id).eq('ready', false).throwOnError();
      const { Parts } = await s3.send(new ListPartsCommand({ ...base, UploadId: update.upload_id }));
      return reply({ done: Parts?.map((p) => p.PartNumber) ?? [] });
    }
    const { data: row } = await catalog().select().eq('id', id).single();
    if (!row || (!owner && !row.published)) return reply('Unavailable', 404);
    const object = { Bucket: 'syro-media', Key: row.digest };
    if (action === 'play' && row.ready)
      return reply({ url: await getSignedUrl(s3, new GetObjectCommand(object), { expiresIn: 900 }) });
    if (!owner) return reply('Forbidden', 403);
    const multipart = { ...object, UploadId: row.upload_id };
    const chunk = 16 * 1024 * 1024;
    if (
      action === 'part' &&
      !row.ready &&
      row.upload_id &&
      Number.isInteger(partNumber) &&
      partNumber > 0 &&
      partNumber <= Math.ceil(row.bytes / chunk)
    ) {
      const length = Math.min(chunk, row.bytes - (partNumber - 1) * chunk);
      const url = await getSignedUrl(
        s3,
        new UploadPartCommand({ ...multipart, PartNumber: partNumber, ContentLength: length }),
        { expiresIn: 600, signableHeaders: new Set(['content-length']) },
      );
      return reply({ url });
    }
    if (action === 'delete') {
      if (row.upload_id)
        await s3.send(new AbortMultipartUploadCommand(multipart)).catch((e) => {
          if (e.name !== 'NoSuchUpload') throw e;
        });
      await s3.send(new DeleteObjectCommand({ ...object, Key: row.digest + '.jpg' }));
      await catalog().update({ published: false }).eq('id', id).throwOnError();
      await s3.send(new DeleteObjectCommand(object));
      await catalog().delete().eq('id', id).throwOnError();
    } else if (action === 'finish') {
      if (row.upload_id) {
        const { Parts = [] } = await s3.send(new ListPartsCommand(multipart));
        if (
          Parts.length !== Math.ceil(row.bytes / chunk) ||
          Parts.reduce((n, p) => n + (p.Size ?? 0), 0) !== row.bytes
        )
          return reply('Missing parts', 409);
        await s3.send(
          new CompleteMultipartUploadCommand({
            ...multipart,
            MultipartUpload: { Parts: Parts.map(({ ETag, PartNumber }) => ({ ETag, PartNumber })) },
          }),
        );
        await catalog().update({ upload_id: null }).eq('id', id).throwOnError();
      }
      const head = await s3.send(new HeadObjectCommand(object));
      if (head.ContentLength !== row.bytes) return reply('Incomplete', 409);
      const part = await s3.send(new GetObjectCommand({ ...object, Range: 'bytes=0-15' }));
      const b = await part.Body!.transformToByteArray();
      const signature = String.fromCharCode(...b);
      const ext = row.metadata.fileName.split('.').pop().toLowerCase();
      const valid =
        ext === 'mp3'
          ? signature.startsWith('ID3') || (b[0] === 255 && (b[1] & 224) === 224)
          : ext === 'wav'
            ? signature.startsWith('RIFF') && signature.slice(8, 12) === 'WAVE'
            : ext === 'flac'
              ? signature.startsWith('fLaC')
              : signature.slice(4, 8) === 'ftyp';
      if (!valid) return reply('Invalid media', 400);
      await catalog().update({ ready: true }).eq('id', id).throwOnError();
    } else if (action === 'edit' && row.ready) {
      if (tags) {
        if (tags.coverDataUrl?.startsWith('https://')) {
          tags.coverDataUrl = null;
          tags.art = row.metadata.art;
        } else if (!tags.coverDataUrl) tags.art = false;
        else await artwork(row.digest);
      }
      await catalog()
        .update(tags ? { metadata: tags } : { published })
        .eq('id', id)
        .throwOnError();
    } else return reply('Invalid action', 400);
    return reply(true);
  } catch (e) {
    console.error('media request failed', e instanceof Error ? e.name : 'unknown');
    return reply('Request failed', 500);
  }
});
