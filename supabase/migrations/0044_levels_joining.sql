-- Colour levels (the studio's "belts") and the joining form, 29 Dec 2026. Checked by tests/features/joining.test.mjs.

-- ---------- 1. a page for each level: its order, what to work on, a video. Families only see published pages ----------
-- Which level a child is on always comes from EFC (efc_members.levels). The hub never writes it.
create table public.level_pages (
  id uuid primary key default gen_random_uuid(),
  programme text not null check (length(programme) between 1 and 80), level text not null check (length(level) between 1 and 80),
  sort int not null default 0, notes text check (length(notes) <= 2000), video text check (video ~ '^https://[^\s"<>]+$' and length(video) <= 400),
  published boolean not null default false, updated_at timestamptz not null default now(), unique (programme, level));
-- a level's skills are ordinary skills, so the stars, report cards and "latest stars" all work with them
alter table public.skills add column if not exists page_id uuid references public.level_pages(id) on delete cascade,
  add column if not exists video text check (video ~ '^https://[^\s"<>]+$' and length(video) <= 400);
create index if not exists skills_page on public.skills (page_id);

-- moving up: a teacher says a child is ready, an owner agrees, it's handed over, then EFC is changed by hand
create table public.level_moves (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references public.students(id) on delete cascade,
  programme text not null check (length(programme) between 1 and 80), from_level text check (length(from_level) <= 80), to_level text not null check (length(to_level) between 1 and 80),
  status text not null default 'ready' check (status in ('ready', 'approved', 'given', 'no')), note text check (length(note) <= 500),
  by uuid references public.staff(id) default public.my_staff_id(), decided_by uuid references public.staff(id), decided_at timestamptz, given_at timestamptz,
  created_at timestamptz not null default now());
create unique index level_moves_open on public.level_moves (student_id, programme, to_level) where status in ('ready', 'approved');

-- the levels EFC has today, in the usual order (EFC doesn't say). Nothing on them yet, and not shown to families until published.
insert into public.level_pages (programme, level, sort)
select p, l, n * 10 from (values
  ('Acrobatics', array['Pink (Stage 1)','Purple (Stage 1)','Rainbow (Stage 1)','Yellow (Stage 2)','Green (Stage 2)','Blue (Stage 2)','Orange (Stage 3)','Navy (Stage 3)','Red (Stage 3)']),
  ('Circus', array['Pink (Stage 1)','Purple (Stage 1)','Rainbow (Stage 1)','Yellow (Stage 2)','Green Blue (Stage 2)','Blue (Stage 2)','Orange (Stage 3)','Red (Stage 3)']),
  ('Ballet', array['Leap N Learn','Beginner 1','Beginner 2','Intermediate 1','Intermediate 2','Advanced 1','Advanced 2','Elite 1']),
  ('Contemporary/Lyrical', array['Beginner 1','Beginner 2','Intermediate 1','Intermediate 2','Advanced 1','Advanced 2']),
  ('Hip Hop', array['Beginner 1','Beginner 2','Intermediate 1','Intermediate 2','Advanced 1','Elite 1']),
  ('Jazz', array['Beginner 1','Beginner 2','Intermediate 1','Intermediate 2','Advanced 1','Advanced 2','Elite 1','Elite 2']),
  ('Tap', array['Beginner 1','Beginner 2','Intermediate 1','Intermediate 2','Elite 1']),
  ('Dance Program', array['Beginner','Intermediate']), ('Star Academy', array['Entry Level']),
  ('Tiny Stars Enrichment Program', array['Level 1','Level 2','Level 3','Level 4'])) v(p, ls), unnest(ls) with ordinality u(l, n);

create or replace function public.level_moves_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'ready' and not can_approve('progress') then raise exception 'An owner needs to approve this first.'; end if;
    new.by := my_staff_id(); return new;
  end if;
  if (new.student_id, new.programme, new.to_level) is distinct from (old.student_id, old.programme, old.to_level) then raise exception 'Take this off the list and add it again instead.'; end if;
  if new.status is distinct from old.status and not can_approve('progress') and not (old.status = 'approved' and new.status = 'given') then raise exception 'Only an owner can decide who moves up.'; end if;
  if new.status is distinct from old.status and new.status in ('approved', 'no') then new.decided_by := my_staff_id(); new.decided_at := now(); end if;
  if new.status = 'given' and old.status <> 'given' then new.given_at := now(); end if;
  return new;
end $$;
create trigger level_moves_guard before insert or update on public.level_moves for each row execute function public.level_moves_guard();

alter table public.level_pages enable row level security; alter table public.level_moves enable row level security;
create policy staff_read on public.level_pages for select to authenticated using ((select public.is_staff()));
create policy admin_write on public.level_pages for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy staff_read on public.level_moves for select to authenticated using ((select public.is_staff()));
create policy staff_add on public.level_moves for insert to authenticated with check ((select public.is_staff()));
create policy staff_change on public.level_moves for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));
create policy staff_remove on public.level_moves for delete to authenticated using (status = 'ready' and (by = (select public.my_staff_id()) or (select public.is_admin())));

-- the parent app: each child's levels, with the page and skills once the studio has published them
create or replace function public.level_name(p text) returns text language sql immutable set search_path = public as $$ select trim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')) $$;
create or replace function public.portal_levels(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  with k as (
    select s.id, coalesce((select m.levels from efc_members m where m.id = s.efc_id),
      (select m.levels from efc_members m where m9(m.mobile) in (m9(f.mobile), m9(f.mobile2)) and regexp_replace(lower(m.student), '[^a-z]', '', 'g') = regexp_replace(lower(s.first || s.last), '[^a-z]', '', 'g') limit 1)) lv
    from families f join students s on s.family_id = f.id where f.portal_token = p_token and length(p_token) >= 32 and s.status <> 'past'),
  x as (select k.id, level_name(l->>'p') p, level_name(l->>'g') g from k, jsonb_array_elements(case when jsonb_typeof(k.lv) = 'array' then k.lv else '[]' end) l)
  select coalesce(jsonb_agg(jsonb_build_object('student', x.id, 'programme', x.p, 'level', x.g,
    'page', case when pg.id is not null then jsonb_build_object('notes', pg.notes, 'video', pg.video,
      'next', (select n.level from level_pages n where n.programme = pg.programme and n.sort > pg.sort order by n.sort limit 1),
      'skills', coalesce((select jsonb_agg(jsonb_build_object('name', sk.name, 'video', sk.video, 'on', ss.achieved_on) order by sk.sort, sk.name)
        from skills sk left join student_skills ss on ss.skill_id = sk.id and ss.student_id = x.id where sk.page_id = pg.id), '[]'::jsonb)) end) order by x.p), '[]'::jsonb)
  from x left join level_pages pg on pg.programme = x.p and pg.level = x.g and pg.published
  where x.g <> '' and x.p !~* 'private'
$$;

-- the starter skills keep driving Star Stage and the general progress bars; a level's own skills show with that level instead
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.portal_get(text)'::regprocedure);
  n := replace(d, 'from skills sk group by sk.discipline, sk.level', 'from skills sk where sk.page_id is null group by sk.discipline, sk.level');
  if n = d then raise exception 'portal_get: levels not found'; end if; d := n;
  n := regexp_replace(d, '(left join student_skills k on k\.skill_id = sk\.id and k\.student_id = s\.id)(\s+group by)', '\1 where sk.page_id is null\2');
  if n = d then raise exception 'portal_get: progress not found'; end if; execute n;
  d := pg_get_functiondef('public.game_view(uuid)'::regprocedure);
  n := replace(d, 'k.student_id = p_student group by sk.discipline, sk.level', 'k.student_id = p_student where sk.page_id is null group by sk.discipline, sk.level');
  if n = d then raise exception 'game_view: levels not found'; end if; execute n;
end $$;

-- ---------- 2. the joining form ----------
alter table public.families add column if not exists emergency_name text, add column if not exists emergency_phone text;
create sequence public.joins_ref;
create table public.joins (
  id uuid primary key default gen_random_uuid(), ref text not null unique default 'JF-' || lpad(nextval('public.joins_ref')::text, 4, '0'),
  token text not null unique default public.rand_token(), family_id uuid not null references public.families(id),
  kids jsonb not null, weekly numeric(8,2) not null default 0 check (weekly between 0 and 5000), due numeric(8,2) not null default 0 check (due between 0 and 20000), due_note text check (length(due_note) <= 200),
  pay_url text check (pay_url ~ '^https://[^\s"<>]+$' and length(pay_url) <= 600),
  terms jsonb not null, terms_v text not null, status text not null default 'open' check (status in ('open', 'signed', 'void')),
  step int not null default 0, opened_at timestamptz, signed_name text, signed_at timestamptz, done_at timestamptz,
  created_by uuid references public.staff(id) default public.my_staff_id(), created_at timestamptz not null default now());
create index joins_family on public.joins (family_id);
create unique index joins_one_open on public.joins (family_id) where status = 'open';
-- what the parent typed so far, and the signed copy. Kept apart so the hub's opening request stays small.
create table public.join_forms (join_id uuid primary key references public.joins(id) on delete cascade, draft jsonb, draft_at timestamptz, data jsonb, signature text);

-- the terms are the ones an owner published at that moment, and only the parent's own page can sign
create or replace function public.joins_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare t jsonb; k jsonb;
begin
  if auth.uid() is null or coalesce(current_setting('hub.join', true), '') = '1' then return new; end if;
  if tg_op = 'INSERT' then
    select value -> 'live' into t from settings where key = 'join_terms';
    if t is null or jsonb_typeof(t -> 'list') is distinct from 'array' or jsonb_array_length(t -> 'list') = 0 then raise exception 'An owner needs to publish the joining terms first, in Settings, Joining terms.'; end if;
    if jsonb_typeof(new.kids) is distinct from 'array' or jsonb_array_length(new.kids) not between 1 and 8 then raise exception 'Choose who is joining.'; end if;
    for k in select * from jsonb_array_elements(new.kids) loop
      if not exists (select 1 from students where id::text = k ->> 'student_id' and family_id = new.family_id) then raise exception 'That child is not in this family.'; end if;
      if length(trim(coalesce(k ->> 'plan', ''))) not between 1 and 80 then raise exception 'Choose a membership for each child.'; end if;
    end loop;
    new.terms := t -> 'list'; new.terms_v := coalesce(t ->> 'v', '1'); new.token := rand_token(); new.status := 'open'; new.step := 0; new.opened_at := null; new.signed_name := null; new.signed_at := null; new.done_at := null;
    new.created_by := my_staff_id(); new.created_at := now(); return new;
  end if;
  if (to_jsonb(new) - 'status' - 'pay_url' - 'done_at') is distinct from (to_jsonb(old) - 'status' - 'pay_url' - 'done_at') then raise exception 'A joining form can''t be changed once it''s made. Withdraw it and make a new one.'; end if;
  if new.status is distinct from old.status and not (old.status = 'open' and new.status = 'void') then raise exception 'Only the parent can sign this form.'; end if;
  if new.done_at is not null and new.status <> 'signed' then raise exception 'It hasn''t been signed yet.'; end if;
  return new;
end $$;
create trigger joins_guard before insert or update on public.joins for each row execute function public.joins_guard();
create or replace function public.join_terms_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin if auth.uid() is not null and 'join_terms' in (new.key, case when tg_op = 'UPDATE' then old.key end) and not is_owner() then raise exception 'Only an owner can change the joining terms.'; end if; return new; end $$;
create trigger join_terms_guard before insert or update on public.settings for each row execute function public.join_terms_guard();

alter table public.joins enable row level security; alter table public.join_forms enable row level security;
create policy staff_read on public.joins for select to authenticated using ((select public.can_area('passes', 'view')));
create policy area_add on public.joins for insert to authenticated with check ((select public.can_area('passes', 'edit')));
create policy area_change on public.joins for update to authenticated using ((select public.can_area('passes', 'edit'))) with check ((select public.can_area('passes', 'edit')));
create policy staff_read on public.join_forms for select to authenticated using ((select public.can_area('passes', 'view')));

create or replace function public.join_get(p_token text, p_preview boolean default false) returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare j joins; f families; x join_forms;
begin
  select * into j from joins where token = p_token and length(p_token) >= 32; if j.id is null then return null; end if;
  if j.status = 'void' or (j.status = 'open' and j.created_at < now() - interval '60 days') then return jsonb_build_object('status', 'void', 'studio', studio_public()); end if;
  select * into f from families where id = j.family_id; select * into x from join_forms where join_id = j.id;
  if j.status = 'open' and j.opened_at is null and not coalesce(p_preview, false) then perform set_config('hub.join', '1', true); update joins set opened_at = now() where id = j.id; perform set_config('hub.join', '', true); end if;
  return jsonb_build_object('status', j.status, 'ref', j.ref, 'studio', studio_public(), 'first', f.parent_first, 'weekly', j.weekly, 'due', j.due, 'due_note', j.due_note, 'pay_url', case when j.status = 'signed' and j.done_at is null then j.pay_url end,
    'terms', j.terms, 'terms_v', j.terms_v, 'plan', (select jsonb_agg(jsonb_build_object('name', k ->> 'name', 'plan', k ->> 'plan')) from jsonb_array_elements(j.kids) k),
    'signed_name', j.signed_name, 'signed_at', j.signed_at)
  || case when j.status = 'open' then jsonb_build_object('draft', x.draft, 'step', j.step, 'ask_source', f.source is null,
    'me', jsonb_build_object('parent_first', f.parent_first, 'parent_last', f.parent_last, 'mobile', f.mobile, 'email', f.email, 'emergency_name', f.emergency_name, 'emergency_phone', f.emergency_phone),
    'kids', (select jsonb_agg(jsonb_build_object('id', s.id, 'first', s.first, 'last', s.last, 'dob', s.dob, 'school_year', s.school_year, 'medical', s.medical, 'media_ok', s.media_ok, 'plan', k ->> 'plan') order by n)
      from jsonb_array_elements(j.kids) with ordinality q(k, n) join students s on s.id::text = k ->> 'student_id' and s.family_id = j.family_id)) else '{}'::jsonb end;
end $$;

-- saved as they type, so they can finish on another phone. Nothing is kept until they've ticked that they're the parent or guardian.
create or replace function public.join_draft(p_token text, p jsonb, p_step int) returns jsonb language plpgsql security definer set search_path = public as $$
declare jid uuid;
begin
  select id into jid from joins where token = p_token and length(p_token) >= 32 and status = 'open' and created_at > now() - interval '60 days';
  if jid is null or jsonb_typeof(p) is distinct from 'object' or length(p::text) > 12000 or p ->> 'consent' is distinct from 'true' then return jsonb_build_object('ok', false); end if;
  insert into join_forms (join_id, draft, draft_at) values (jid, p - 'signature', now()) on conflict (join_id) do update set draft = excluded.draft, draft_at = now();
  perform set_config('hub.join', '1', true); update joins set step = greatest(0, least(3, coalesce(p_step, 0))) where id = jid; perform set_config('hub.join', '', true);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.join_submit(p_token text, p jsonb, p_name text, p_signature text) returns jsonb language plpgsql security definer set search_path = public as $$
declare j joins; f families; k jsonb; s students; b date; sy text; kidsv jsonb := '[]'; mob text := trim(coalesce(p ->> 'mobile', '')); em text := lower(trim(coalesce(p ->> 'email', ''))); moved boolean;
  t record; clean jsonb := '{}'; med text; ph boolean;
begin
  select * into j from joins where token = p_token and length(p_token) >= 32 for update;
  if j.id is null then raise exception 'This link is not working. Please call us.'; end if;
  if j.status = 'signed' then return jsonb_build_object('ok', true, 'again', true, 'pay_url', j.pay_url); end if;
  if j.status <> 'open' or j.created_at < now() - interval '60 days' then raise exception 'This form is no longer open. Please call us and we will send a new one.'; end if;
  if not coalesce(p ? 'consent', false) or consent_check(p) is null then raise exception 'Please tick the box to say you are the parent or guardian.'; end if;
  if p ->> 'agree' is distinct from 'true' then raise exception 'Please tick the box to accept the terms.'; end if;
  for t in select * from (values ('parent_first', 60, 'your first name'), ('parent_last', 60, 'your last name'), ('emergency_name', 80, 'an emergency contact')) v(k, n, w) loop
    if trim(coalesce(p ->> t.k, '')) = '' then raise exception 'Please add %.', t.w; end if; clean := clean || jsonb_build_object(t.k, left(trim(p ->> t.k), t.n)); end loop;
  if m9(mob) is null or length(mob) > 20 then raise exception 'Please check your mobile.'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(em) > 120 then raise exception 'Please check your email.'; end if;
  if length(regexp_replace(coalesce(p ->> 'emergency_phone', ''), '\D', '', 'g')) not between 8 and 15 then raise exception 'Please check the emergency contact''s phone number.'; end if;
  if length(trim(coalesce(p_name, ''))) < 3 then raise exception 'Please type your full name.'; end if;
  if length(coalesce(p_signature, '')) not between 100 and 400000 or not file_ok(p_signature, array['image/png']) then raise exception 'That signature did not come through. Please sign again.'; end if;
  if jsonb_typeof(p -> 'kids') is distinct from 'array' or jsonb_array_length(p -> 'kids') <> jsonb_array_length(j.kids) then raise exception 'Please check the children''s details.'; end if;
  select * into f from families where id = j.family_id for update;
  for t in select x ->> 'student_id' sid, x ->> 'plan' plan from jsonb_array_elements(j.kids) x loop
    select * into s from students where id::text = t.sid and family_id = j.family_id; select x into k from jsonb_array_elements(p -> 'kids') x where x ->> 'id' = t.sid;
    if s.id is null or k is null or trim(coalesce(k ->> 'first', '')) = '' or trim(coalesce(k ->> 'last', '')) = '' then raise exception 'Please add each child''s name.'; end if;
    begin b := (k ->> 'dob')::date; exception when others then b := null; end;
    if b is null or b > syd_today() or b < syd_today() - 36525 then raise exception 'Please check %''s date of birth.', left(trim(k ->> 'first'), 60); end if;
    sy := case when k ->> 'school_year' in ('Pre','K','1','2','3','4','5','6','7','8','9','10','11','12') then k ->> 'school_year' else s.school_year end;
    med := nullif(left(trim(coalesce(k ->> 'medical', '')), 500), ''); ph := case k ->> 'photo_ok' when 'true' then true when 'false' then false else s.media_ok end;
    update students set first = left(trim(k ->> 'first'), 60), last = left(trim(k ->> 'last'), 60), dob = b, school_year = sy, medical = med, media_ok = ph where id = s.id;
    kidsv := kidsv || jsonb_build_object('name', left(trim(k ->> 'first'), 60) || ' ' || left(trim(k ->> 'last'), 60), 'dob', b, 'plan', t.plan, 'photos', ph, 'medical', med is not null);
  end loop;
  moved := m9(f.mobile) is distinct from m9(mob) or lower(trim(coalesce(f.email, ''))) <> em;
  update families set parent_first = clean ->> 'parent_first', parent_last = clean ->> 'parent_last', mobile = mob, email = em, emergency_name = clean ->> 'emergency_name', emergency_phone = left(trim(p ->> 'emergency_phone'), 20),
    source = coalesce(source, nullif(left(trim(coalesce(p ->> 'source', '')), 40), '')), consent_at = now(), consent_v = left(p ->> 'consent_v', 20) where id = f.id;
  perform set_config('hub.join', '1', true);
  update joins set status = 'signed', signed_name = left(trim(p_name), 120), signed_at = now(), step = 3 where id = j.id;
  perform set_config('hub.join', '', true);
  insert into join_forms (join_id, data, signature) values (j.id, clean || jsonb_build_object('mobile', mob, 'email', em, 'emergency_phone', left(trim(p ->> 'emergency_phone'), 20), 'kids', kidsv), p_signature)
    on conflict (join_id) do update set data = excluded.data, signature = excluded.signature, draft = null, draft_at = null;
  insert into tasks (title, family_id) values ('Joining form signed (' || j.ref || '): ' || (clean ->> 'parent_first') || ' ' || (clean ->> 'parent_last') || '. Set up their payments in EFC and start the membership.' || case when moved then ' Their mobile or email is different to what we had: update EFC too.' else '' end, f.id);
  return jsonb_build_object('ok', true, 'pay_url', j.pay_url);
end $$;

-- ---------- 3. privacy: deleting a family, and half-filled forms ----------
do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.family_erase(uuid)'::regprocedure);
  n := replace(d, '  kept := jsonb_strip_nulls(', '  delete from level_moves where student_id = any(ks); delete from joins where family_id = f.id and status <> ''signed'';' || chr(10) || '  kept := jsonb_strip_nulls(');
  if n = d then raise exception 'family_erase: records not found'; end if; d := n;
  n := replace(d, '(select count(*) from changes where family_id = f.id) +', '(select count(*) from changes where family_id = f.id) + (select count(*) from joins where family_id = f.id) +');
  if n = d then raise exception 'family_erase: agreements not found'; end if; d := n;
  -- a signed form keeps the names, plan, terms and signature: the agreement itself
  n := replace(d, '    update holds set cert_file = null where family_id = f.id;', '    update holds set cert_file = null where family_id = f.id;' || chr(10) ||
    '    update joins set token = rand_token(), pay_url = null where family_id = f.id;' || chr(10) || '    update join_forms set draft = null, data = null where join_id in (select id from joins where family_id = f.id);');
  if n = d then raise exception 'family_erase: holds not found'; end if; d := n;
  n := replace(d, 'update families set email = null,', 'update families set emergency_name = null, emergency_phone = null, email = null,');
  if n = d then raise exception 'family_erase: family not found'; end if;
  -- erasing runs as an admin, whose own changes the joining form guard would refuse
  n := replace(n, '  -- records the law says to keep', '  perform set_config(''hub.join'', ''1'', true);' || chr(10) || '  -- records the law says to keep');
  if n not like '%hub.join%' then raise exception 'family_erase: start not found'; end if;
  execute n;
  d := pg_get_functiondef('public.privacy_tidy()'::regprocedure);
  n := replace(d, '  q := ghl_quiet();', '  update join_forms set draft = null, draft_at = null where draft_at < now() - interval ''60 days'';' || chr(10) || '  q := ghl_quiet();');
  if n = d then raise exception 'privacy_tidy: place not found'; end if; execute n;
  d := pg_get_functiondef('public.hub_load(date)'::regprocedure);
  n := replace(d, '''attendance'', (select', '''level_pages'', (select coalesce(json_agg(x), ''[]'') from level_pages x),
    ''level_moves'', (select coalesce(json_agg(x), ''[]'') from level_moves x),
    ''joins'', (select coalesce(json_agg(x), ''[]'') from joins x),
    ''attendance'', (select');
  if n = d then raise exception 'hub_load: place not found'; end if; execute n;
end $$;

do $$ declare fn text; begin
  foreach fn in array array['portal_levels(text)', 'join_get(text,boolean)', 'join_draft(text,jsonb,int)', 'join_submit(text,jsonb,text,text)'] loop
    execute 'revoke all on function public.' || fn || ' from public'; execute 'grant execute on function public.' || fn || ' to anon, authenticated'; end loop;
  foreach fn in array array['level_moves_guard()', 'joins_guard()', 'join_terms_guard()', 'level_name(text)'] loop execute 'revoke all on function public.' || fn || ' from public, anon, authenticated'; end loop;
  revoke all on sequence public.joins_ref from anon;
end $$;
