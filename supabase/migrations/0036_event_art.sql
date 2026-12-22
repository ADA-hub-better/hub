-- 22 Dec 2026 (Mark): photos for event artwork. Staff upload photos in the event builder or the event pack; they're used on the
-- flyer, the booking page, the family email and the foyer TV. The folder is public to read (the booking page and emails need it),
-- and only staff can add, change or remove photos. Keep it to event artwork: no student photos with names.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-art', 'event-art', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];
drop policy if exists event_art_staff_insert on storage.objects;
drop policy if exists event_art_staff_update on storage.objects;
drop policy if exists event_art_staff_delete on storage.objects;
create policy event_art_staff_insert on storage.objects for insert to authenticated with check (bucket_id = 'event-art' and public.is_staff());
create policy event_art_staff_update on storage.objects for update to authenticated using (bucket_id = 'event-art' and public.is_staff());
create policy event_art_staff_delete on storage.objects for delete to authenticated using (bucket_id = 'event-art' and public.is_staff());
