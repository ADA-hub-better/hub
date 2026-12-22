-- 22 Dec 2026: uploads (upsert) also need staff to be able to read the event-art folder through the API.
drop policy if exists event_art_staff_read on storage.objects;
create policy event_art_staff_read on storage.objects for select to authenticated using (bucket_id = 'event-art' and public.is_staff());
drop policy if exists event_art_staff_update on storage.objects;
create policy event_art_staff_update on storage.objects for update to authenticated using (bucket_id = 'event-art' and public.is_staff()) with check (bucket_id = 'event-art' and public.is_staff());
