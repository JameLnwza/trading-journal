-- ============================================================================
-- Screenshot storage bucket + policies.
-- Run this AFTER schema.sql, in the Supabase SQL Editor.
--
-- Files are stored as:  screenshots/<user_id>/<trade_id | observation_id>/<uuid>.<ext>
-- The first path segment is the owner's user id, which is what the policies
-- below check. That keeps every screenshot private to the trader who took it.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'screenshots',
  'screenshots',
  false,
  10485760,  -- 10 MB per file
  array['image/png','image/jpeg','image/webp','image/gif']
)
on conflict (id) do update
  set file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types,
      public             = excluded.public;

drop policy if exists "screenshots read own"   on storage.objects;
drop policy if exists "screenshots insert own" on storage.objects;
drop policy if exists "screenshots update own" on storage.objects;
drop policy if exists "screenshots delete own" on storage.objects;

create policy "screenshots read own" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "screenshots insert own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "screenshots update own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "screenshots delete own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'screenshots'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
