-- Instructor hub, 29 Dec 2026: the studio's curriculum (lesson plans, skills, routines, documents), for staff only.
-- The lessons themselves are not in this repository. Checked by tests/features/learn.test.mjs.
create table public.learn_sections (
  id uuid primary key default gen_random_uuid(), parent_id uuid references public.learn_sections(id) on delete restrict check (parent_id <> id),
  title text not null check (length(title) between 1 and 160), about text check (length(about) <= 2000), sort int not null default 0,
  published boolean not null default true, updated_at timestamptz not null default now());
create table public.learn_lessons (
  id uuid primary key default gen_random_uuid(), section_id uuid not null references public.learn_sections(id) on delete restrict,
  title text not null check (length(title) between 1 and 160), body text check (length(body) <= 60000),
  video text check (video ~ '^https://[^\s"<>]+$' and length(video) <= 600), pic text check (pic ~ '^[0-9a-f-]{36}\.webp$'), sort int not null default 0,
  published boolean not null default true, updated_at timestamptz not null default now());
create index learn_lessons_section on public.learn_lessons (section_id, sort);
create index learn_sections_parent on public.learn_sections (parent_id);

-- a section shows when it and everything above it is showing
create function public.learn_open() returns setof uuid language sql stable security definer set search_path = public as $$
  with recursive o as (select id from learn_sections where parent_id is null and published
    union select s.id from learn_sections s join o on s.parent_id = o.id where s.published) select id from o $$;
revoke all on function public.learn_open() from public, anon; grant execute on function public.learn_open() to authenticated, service_role;

-- its own area in Settings, Permissions: teachers and front desk read, managers and owners change
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"events.list":"www"', '"learn.lessons":"wrr", "learn.delete":"w--",' || chr(10) || '    "events.list":"www"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;

alter table public.learn_sections enable row level security; alter table public.learn_lessons enable row level security;
revoke all on public.learn_sections, public.learn_lessons from anon;
do $$ declare t text; k text; begin
  foreach t in array array['learn_sections', 'learn_lessons'] loop
    k := case t when 'learn_sections' then 'id' else 'section_id' end;
    execute format($p$create policy perm_read on public.%I for select to authenticated using ((select can_do('learn.lessons', 'write')) or ((select can_do('learn.lessons', 'read')) and published and %I in (select learn_open())))$p$, t, k);
    execute format($p$create policy perm_insert on public.%I for insert to authenticated with check ((select can_do('learn.lessons', 'write')))$p$, t);
    execute format($p$create policy perm_update on public.%I for update to authenticated using ((select can_do('learn.lessons', 'write'))) with check ((select can_do('learn.lessons', 'write')))$p$, t);
    execute format($p$create policy perm_delete on public.%I for delete to authenticated using ((select can_do('learn.lessons', 'write')) and (select can_do('learn.delete', 'write')))$p$, t);
  end loop; end $$;

-- the lesson pictures: a private folder, opened through short-lived links. Nobody uploads from the app.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('lessons', 'lessons', false, 200000, array['image/webp']) on conflict (id) do nothing;
create policy lessons_staff_read on storage.objects for select to authenticated using (bucket_id = 'lessons' and (select public.can_do('learn.lessons', 'read')));
