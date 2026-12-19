import { createClient } from 'npm:@supabase/supabase-js@2';
const env = (key: string) => Deno.env.get(key)!;
const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
const bucket = admin.storage.from('syro-media');
async function signed(path:string, seconds:number){
  const {data,error}=await bucket.createSignedUrl(path,seconds);
  if(error)throw error;
  return data.signedUrl;
}
const types: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
};

Deno.serve(async (req) => {
  const origin=req.headers.get('origin');
  if(origin && !['syro://app','https://syro-music.onrender.com'].includes(origin))return new Response(null,{status:403});
  const headers={'Access-Control-Allow-Origin':origin??'https://syro-music.onrender.com','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store',Vary:'Origin'};
  const reply=(value:unknown,status=200)=>Response.json(value,{headers,status});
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
    const owner = !!user.email && user.email.toLowerCase() === env('SYRO_OWNER_EMAIL');
    if (!(await admin.rpc('admit', { uid: user.id })).data) return reply('Quota reached', 429);
    const { action, id, hash, size, tags, published } = await req.json();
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
                await signed(row.digest+'.jpg',3600),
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
      const {error}=await bucket.upload(digest+'.jpg',body,{contentType:'image/jpeg',upsert:true,cacheControl:'900'});
      if(error)throw error;
      tags.art=true;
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
      await catalog().update({metadata:tags}).eq('id',id).eq('ready',false).throwOnError();
      const {data:exists}=await bucket.exists(hash);
      if(exists)return reply({complete:true});
      const {data,error:signError}=await bucket.createSignedUploadUrl(hash);
      if(signError)throw signError;
      return reply({token:data.token,contentType:types[ext]});
    }
    const {data:row}=await catalog().select().eq('id',id).single();
    if(!row||(!owner&&!row.published))return reply('Unavailable',404);
    if(action==='play'&&row.ready)return reply({url:await signed(row.digest,900)});
    if(!owner)return reply('Forbidden',403);
    if(action==='delete'){
      await catalog().update({published:false}).eq('id',id).throwOnError();
      const {error}=await bucket.remove([row.digest,row.digest+'.jpg']);
      if(error)throw error;
      await catalog().delete().eq('id',id).throwOnError();
    } else if(action==='finish'){
      const part=await fetch(await signed(row.digest,60),{headers:{Range:'bytes=0-15'}});
      if(part.status!==206||Number(part.headers.get('content-range')?.split('/')[1])!==row.bytes)return reply('Incomplete',409);
      const b=new Uint8Array(await part.arrayBuffer());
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
