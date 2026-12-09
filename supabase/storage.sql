-- Run this AFTER setup.sql. It only affects voice recordings.
insert into storage.buckets (id, name, public) values ('audio', 'audio', false) on conflict do nothing;
drop policy if exists "own audio" on storage.objects;
create policy "own audio" on storage.objects for all
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);
