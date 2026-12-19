-- Private by default. No storage.objects grants to browsers.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('syro-media','syro-media',false,50000000,
 array['audio/mpeg','audio/wav','audio/flac','audio/mp4','video/mp4','image/jpeg']);
grant select on public.requests to service_role;
