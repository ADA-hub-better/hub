-- Gradings, 30 Dec 2026 (Tate): a sheet for each grading: what to get done, each child's skills, and a tick once they're ready for it.
-- Before the grading a teacher, or the family from the parent app, can send in a video, which a person marks. Claude only suggests a mark,
-- and only if an owner switches that on. The videos are of children: a private folder, for staff with the permission only, and none at all
-- of a child whose parent said no to photos. A family sees the answer to a video they sent, never the videos themselves. Checked by tests/features/grading.test.mjs.

-- ---------- 1. permissions: PERMS in site/app.js has to match ----------
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"learn.delete":"w--",', '"learn.delete":"w--",' || chr(10) || '    "grading.prep":"www", "grading.videos":"w-w", "grading.mark":"w-w",');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;

-- ---------- 2. what to get done for a grading ----------
create table public.grading_todos (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200), sort int not null default 0,
  done_at timestamptz, done_by uuid references public.staff(id) on delete set null, created_at timestamptz not null default now());
create index grading_todos_event on public.grading_todos (event_id, sort);

-- a tick is always signed by the person who made it
create function public.grading_todos_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.done_at is null then new.done_by := null;
  elsif tg_op = 'INSERT' or old.done_at is null then new.done_at := now(); new.done_by := my_staff_id();
  else new.done_at := old.done_at; new.done_by := old.done_by; end if;
  return new;
end $$;
create trigger grading_todos_guard before insert or update on public.grading_todos for each row execute function public.grading_todos_guard();

-- ready for the grading: on the child's entry, signed by whoever ticked it. Needs events.students, like the rest of the entry (parts_guard).
alter table public.event_entries add column ready_at timestamptz, add column ready_by uuid references public.staff(id) on delete set null;
create function public.entry_ready_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.ready_at is null then new.ready_by := null;
  elsif tg_op = 'INSERT' or old.ready_at is null then new.ready_at := now(); new.ready_by := my_staff_id();
  else new.ready_at := old.ready_at; new.ready_by := old.ready_by; end if;
  return new;
end $$;
create trigger entry_ready_guard before insert or update on public.event_entries for each row execute function public.entry_ready_guard();

-- ---------- 3. the videos ----------
create table public.grading_videos (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references public.students(id) on delete cascade,
  event_id uuid references public.events(id) on delete set null, skill_id uuid references public.skills(id) on delete set null,
  discipline text not null check (length(discipline) <= 60), level text not null check (length(level) <= 120),
  path text not null unique, seconds int check (seconds between 0 and 7200), note text check (length(note) <= 500),
  source text not null default 'staff' check (source in ('staff', 'family')), uploaded boolean not null default true, -- false: a family's upload that hasn't finished
  sent_by uuid references public.staff(id) on delete set null, created_at timestamptz not null default now(),
  result text check (result in ('ready', 'not_yet')), feedback text check (length(feedback) <= 2000),
  marked_by uuid references public.staff(id) on delete set null, marked_at timestamptz,
  ai jsonb, ai_at timestamptz,
  check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(mp4|mov|webm)$' and split_part(path, '/', 1) = student_id::text));
create index grading_videos_student on public.grading_videos (student_id);
create index grading_videos_event on public.grading_videos (event_id);
create index grading_videos_skill on public.grading_videos (skill_id);

create function public.grading_videos_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- the server: Claude's suggestion
  if tg_op = 'INSERT' then
    if exists (select 1 from students where id = new.student_id and media_ok is false) then raise exception 'The parent said no to photos, so this child can''t be filmed.'; end if;
    new.source := 'staff'; new.uploaded := true; new.sent_by := my_staff_id(); new.created_at := now(); new.result := null; new.feedback := null; new.marked_by := null; new.marked_at := null; new.ai := null; new.ai_at := null;
    return new;
  end if;
  -- a link to an event or skill that was deleted clears itself; everything else about the video stays as it was sent in
  if (to_jsonb(new) - array['result', 'feedback', 'marked_by', 'marked_at', 'event_id', 'skill_id', 'sent_by']) is distinct from (to_jsonb(old) - array['result', 'feedback', 'marked_by', 'marked_at', 'event_id', 'skill_id', 'sent_by'])
    or (new.event_id is not null and new.event_id is distinct from old.event_id) or (new.skill_id is not null and new.skill_id is distinct from old.skill_id) or (new.sent_by is not null and new.sent_by is distinct from old.sent_by) then
    raise exception 'Only the marking can be changed. Send the video in again instead.'; end if;
  if (new.result, new.feedback) is distinct from (old.result, old.feedback) then
    if not can_do('grading.mark', 'write') then raise exception 'Your permissions don''t include marking grading videos.'; end if;
    if new.result is null then raise exception 'Choose a result.'; end if;
    new.marked_by := my_staff_id(); new.marked_at := now();
  elsif (new.marked_by is not null and new.marked_by is distinct from old.marked_by) or new.marked_at is distinct from old.marked_at then
    raise exception 'Only the marking can be changed. Send the video in again instead.';
  end if;
  return new;
end $$;
create trigger grading_videos_guard before insert or update on public.grading_videos for each row execute function public.grading_videos_guard();
revoke all on function public.entry_ready_guard(), public.grading_todos_guard(), public.grading_videos_guard() from public, anon, authenticated;

-- ---------- 4. who can do what ----------
alter table public.grading_todos enable row level security; alter table public.grading_videos enable row level security;
revoke all on public.grading_todos, public.grading_videos from anon;
create policy perm_read on public.grading_todos for select to authenticated using ((select can_do('grading.prep', 'read')));
create policy perm_insert on public.grading_todos for insert to authenticated with check ((select can_do('grading.prep', 'write')));
create policy perm_update on public.grading_todos for update to authenticated using ((select can_do('grading.prep', 'write'))) with check ((select can_do('grading.prep', 'write')));
create policy perm_delete on public.grading_todos for delete to authenticated using ((select can_do('grading.prep', 'write')));

create policy perm_read on public.grading_videos for select to authenticated using (uploaded and (select can_any('grading.videos:read', 'grading.mark:write')));
create policy perm_insert on public.grading_videos for insert to authenticated with check ((select can_do('grading.videos', 'write')));
create policy perm_update on public.grading_videos for update to authenticated using ((select can_do('grading.mark', 'write'))) with check ((select can_do('grading.mark', 'write')));
-- whoever sent it in can take it back until it's marked
create policy perm_delete on public.grading_videos for delete to authenticated using ((select can_do('grading.mark', 'write')) or (marked_at is null and sent_by = (select my_staff_id()) and (select can_do('grading.videos', 'write'))));

-- the files: a private folder, opened through links that last an hour. 50 MB each.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('grading', 'grading', false, 52428800, array['video/mp4', 'video/quicktime', 'video/webm'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create policy grading_read on storage.objects for select to authenticated using (bucket_id = 'grading' and (select public.can_any('grading.videos:read', 'grading.mark:write', 'settings.privacy:write')));
create policy grading_add on storage.objects for insert to authenticated with check (bucket_id = 'grading' and (select public.can_do('grading.videos', 'write'))
  and exists (select 1 from public.students s where s.id::text = (storage.foldername(name))[1] and s.media_ok is distinct from false));
-- the same people who can delete its record; a file with no record (the save failed, or the family was deleted) can go too
create policy grading_remove on storage.objects for delete to authenticated using (bucket_id = 'grading' and ((select public.can_any('grading.mark:write', 'settings.privacy:write'))
  or ((select public.can_do('grading.videos', 'write')) and not exists (select 1 from public.grading_videos v where v.path = name and (v.marked_at is not null or v.sent_by is distinct from (select public.my_staff_id()))))));

-- ---------- 5. families, from the parent app ----------
-- the gradings coming up that their children are in, and the answer to each video they sent. Nothing about Ready: that's for staff.
create function public.portal_gradings(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('entry', n.id, 'student', s.id, 'event', e.name, 'date', e.date, 'level', g.name, 'no', s.media_ok is false,
    'ai', coalesce((select value ->> 'ai' = 'true' from settings where key = 'grading'), false),
    'videos', (select coalesce(jsonb_agg(jsonb_build_object('at', v.created_at, 'result', v.result, 'feedback', v.feedback) order by v.created_at desc), '[]')
      from grading_videos v where v.student_id = s.id and v.event_id = e.id and v.source = 'family' and v.uploaded)) order by e.date nulls last, s.first), '[]')
  from families f join students s on s.family_id = f.id and s.status <> 'past' join event_entries n on n.student_id = s.id
  join events e on e.id = n.event_id and e.kind = 'exam' and e.status = 'upcoming' and (e.date is null or e.date >= syd_today()) join event_groups g on g.id = n.group_id
  where f.portal_token = p_token and length(p_token) >= 32
$$;
revoke all on function public.portal_gradings(text) from public; grant execute on function public.portal_gradings(text) to anon, authenticated;

-- the grading-video function asks these two; browsers can't. Start holds a place (3 waiting and 10 a week for each child), done says it arrived.
create function public.grading_family_start(p_token text, p_entry uuid, p_ext text, p_seconds int, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
declare n record; vid uuid := gen_random_uuid(); old text[]; begin
  select s.id sid, s.media_ok, e.id eid, coalesce(g.discipline, '') d, coalesce(g.level, g.name) l into n from families f join students s on s.family_id = f.id and s.status <> 'past' join event_entries x on x.student_id = s.id
    join events e on e.id = x.event_id and e.kind = 'exam' and e.status = 'upcoming' and (e.date is null or e.date >= syd_today()) join event_groups g on g.id = x.group_id
    where f.portal_token = p_token and length(p_token) >= 32 and x.id = p_entry for update of s;
  if n.sid is null then return jsonb_build_object('ok', false, 'error', 'We couldn''t find that grading. Please message us.'); end if;
  if n.media_ok is false then return jsonb_build_object('ok', false, 'error', 'You''ve told us no photos or videos. You can change that under Health and photos.'); end if;
  if p_ext is null or p_ext not in ('mp4', 'mov', 'webm') then return jsonb_build_object('ok', false, 'error', 'That file isn''t a video we can play. Please send an MP4 or a phone video.'); end if;
  -- ones that never finished
  with gone as (delete from grading_videos where student_id = n.sid and not uploaded and created_at < now() - interval '3 hours' returning path) select coalesce(array_agg(path), '{}') into old from gone;
  if (select count(*) from grading_videos where student_id = n.sid and source = 'family' and marked_at is null) >= 3 then return jsonb_build_object('ok', false, 'old', to_jsonb(old), 'error', 'We already have 3 videos waiting. We''ll look at those first.'); end if;
  if (select count(*) from grading_videos where student_id = n.sid and source = 'family' and created_at > now() - interval '7 days') >= 10 then return jsonb_build_object('ok', false, 'old', to_jsonb(old), 'error', 'That''s 10 videos this week. Please message us instead.'); end if;
  insert into grading_videos (id, student_id, event_id, discipline, level, path, seconds, note, source, uploaded)
    values (vid, n.sid, n.eid, left(n.d, 60), left(n.l, 120), n.sid || '/' || vid || '.' || p_ext, least(greatest(p_seconds, 0), 7200), nullif(left(trim(p_note), 500), ''), 'family', false);
  return jsonb_build_object('ok', true, 'id', vid, 'path', n.sid || '/' || vid || '.' || p_ext, 'old', to_jsonb(old));
end $$;
create function public.grading_family_done(p_token text, p_id uuid) returns boolean language sql security definer set search_path = public as $$
  with x as (update grading_videos v set uploaded = true from students s join families f on f.id = s.family_id
    where v.id = p_id and v.student_id = s.id and v.source = 'family' and f.portal_token = p_token and length(p_token) >= 32 returning 1) select exists (select 1 from x)
$$;
revoke all on function public.grading_family_start(text, uuid, text, int, text), public.grading_family_done(text, uuid) from public, anon, authenticated;
grant execute on function public.grading_family_start(text, uuid, text, int, text), public.grading_family_done(text, uuid) to service_role;

-- ---------- 6. deleting a family takes their videos too ----------
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.family_erase(uuid)'::regprocedure);
  n := replace(d, 'paths text[];', 'paths text[]; vids text[];'); if n = d then raise exception 'family_erase: declare not found'; end if; d := n;
  n := replace(d, '  delete from attendance where student_id = any(ks);', '  select coalesce(array_agg(path), ''{}'') into vids from grading_videos where student_id = any(ks); delete from grading_videos where student_id = any(ks);' || chr(10) || '  delete from attendance where student_id = any(ks);');
  if n = d then raise exception 'family_erase: records not found'; end if; d := n;
  n := replace(d, '''photos'', to_jsonb(coalesce(paths, ''{}'')),', '''photos'', to_jsonb(coalesce(paths, ''{}'')), ''videos'', to_jsonb(vids),'); if n = d then raise exception 'family_erase: answer not found'; end if; execute n;
end $$;
