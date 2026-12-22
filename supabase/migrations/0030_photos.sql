-- 22 Dec 2026 (Mark): profile photos for students and staff. A private bucket: only signed-in staff can see or change them,
-- through links that last a few hours. Never public, never on the website or the parent app.
alter table public.students add column if not exists photo text;
alter table public.staff add column if not exists photo text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists photos_staff_read on storage.objects;
drop policy if exists photos_staff_add on storage.objects;
drop policy if exists photos_staff_change on storage.objects;
drop policy if exists photos_staff_remove on storage.objects;
create policy photos_staff_read on storage.objects for select to authenticated using (bucket_id = 'photos' and public.is_staff());
create policy photos_staff_add on storage.objects for insert to authenticated with check (bucket_id = 'photos' and public.is_staff() and (storage.foldername(name))[1] in ('students', 'staff'));
create policy photos_staff_change on storage.objects for update to authenticated using (bucket_id = 'photos' and public.is_staff()) with check (bucket_id = 'photos' and public.is_staff());
create policy photos_staff_remove on storage.objects for delete to authenticated using (bucket_id = 'photos' and public.is_staff());
