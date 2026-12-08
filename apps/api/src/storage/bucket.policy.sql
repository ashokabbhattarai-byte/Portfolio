-- Portfolio Storage Bucket: portfolio-storage
-- Run in Supabase Dashboard → SQL Editor. Creates public read, authenticated write.

-- 1. Create bucket if not exists (or via Dashboard → Storage → New bucket)
insert into storage.buckets (id, name, public)
values ('portfolio-storage', 'portfolio-storage', true)
on conflict (id) do nothing;

-- 2. Allow public read (CDN) – portfolio images are public
create policy "Public read portfolio-storage"
on storage.objects for select
using (bucket_id = 'portfolio-storage');

-- 3. Allow authenticated users / service_role only to insert/update/delete
create policy "Auth write portfolio-storage"
on storage.objects for insert
to authenticated
with check (bucket_id = 'portfolio-storage' and auth.role() = 'authenticated');

create policy "Auth update portfolio-storage"
on storage.objects for update
to authenticated
using (bucket_id = 'portfolio-storage' and auth.role() = 'authenticated')
with check (bucket_id = 'portfolio-storage' and auth.role() = 'authenticated');

create policy "Auth delete portfolio-storage"
on storage.objects for delete
to authenticated
using (bucket_id = 'portfolio-storage' and auth.role() = 'authenticated');

-- 4. Enable RLS (Supabase storage has RLS enabled by default)
-- Verify bucket is public for getPublicUrl edge cache:
-- Dashboard → Storage → portfolio-storage → Edit bucket → Public = true
