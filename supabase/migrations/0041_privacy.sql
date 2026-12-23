-- Privacy, 23 Dec 2026: consent, photo answers, opting out of marketing, deletion requests, and clearing old copies.

-- ---------- 1. photos: a real yes or no from the parent. Empty = not asked, which everyone treats as no ----------
alter table public.students alter column media_ok drop default, alter column media_ok drop not null;
alter table public.students add column if not exists media_at timestamptz; -- when it was answered
-- the hub had filled in "yes" for everyone; keep only answers a parent gave in the parent app
update public.students s set media_ok = null where media_ok
  and not exists (select 1 from public.notes n where n.family_id = s.family_id and n.body like 'Parent updated medical / photo details%');
create or replace function public.media_stamp() returns trigger language plpgsql set search_path = public as $$
begin
  if new.media_ok is null then new.media_at := null; elsif tg_op = 'INSERT' or new.media_ok is distinct from old.media_ok or old.media_at is null then new.media_at := now(); end if;
  return new;
end $$;
create trigger media_stamp before insert or update of media_ok on public.students for each row execute function public.media_stamp();

-- ---------- 2. consent: when a parent or guardian agreed, and to which version of the privacy page ----------
alter table public.families add column if not exists consent_at timestamptz, add column if not exists consent_v text, add column if not exists erased_at timestamptz;
alter table public.pass_requests add column if not exists consent_at timestamptz, add column if not exists consent_v text;
alter table public.event_bookings add column if not exists consent_at timestamptz, add column if not exists consent_v text;
-- pages opened before this update don't send an answer: they still work, and staff see "not recorded"
create or replace function public.consent_check(p jsonb) returns timestamptz language plpgsql set search_path = public as $$
begin
  if not p ? 'consent' then return null; end if;
  if coalesce(p->>'consent', '') not in ('true', 'on') then raise exception 'Please tick the box to say you are the parent or guardian and agree to our privacy page.'; end if;
  return now();
end $$;
revoke all on function public.consent_check(jsonb) from public, anon, authenticated;

-- the class pass form: no date of birth or suburb any more
create or replace function public.pass_request(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare mob text := regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'); ref uuid; cid uuid; sd date; ok_at timestamptz;
begin
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true); end if; -- spam trap
  if length(trim(coalesce(p->>'parent_first', ''))) < 1 or length(mob) < 9 or length(trim(coalesce(p->>'child_first', ''))) < 1 then
    raise exception 'Please fill in your name, mobile and your child''s name.'; end if;
  ok_at := consent_check(p);
  begin cid := nullif(p->>'class_id', '')::uuid; exception when others then cid := null; end;
  if cid is not null and not exists (select 1 from classes where id = cid and active) then cid := null; end if;
  if sent_before('pass', p->>'key') then return jsonb_build_object('ok', true, 'again', true, 'full', cid is not null and (select class_regulars(cid) >= capacity from classes where id = cid)); end if;
  if (select count(*) from pass_requests where regexp_replace(mobile, '\D', '', 'g') = mob and created_at > now() - interval '1 day') >= 3
     or (select count(*) from pass_requests where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'We have your request already. We will be in touch soon.'; end if;
  begin sd := nullif(p->>'start_date', '')::date; exception when others then sd := null; end;
  if sd is not null and (sd < syd_today() or sd > syd_today() + 120) then sd := null; end if;
  select id into ref from families where referral_code = upper(trim(coalesce(p->>'ref', ''))) and coalesce(p->>'ref', '') <> '';
  insert into pass_requests (parent_first, parent_last, mobile, email, child_first, child_last, school_year, medical, class_id, start_date, source, ref_code, referrer_family_id, note, status, consent_at, consent_v)
  values (left(trim(p->>'parent_first'), 60), left(trim(p->>'parent_last'), 60), left(trim(p->>'mobile'), 20), left(lower(trim(p->>'email')), 120),
    left(trim(p->>'child_first'), 60), left(trim(p->>'child_last'), 60), left(p->>'school_year', 4), left(p->>'medical', 300),
    cid, sd, left(p->>'source', 40), left(upper(p->>'ref'), 12), ref, left(p->>'note', 500), 'new', ok_at, case when ok_at is not null then left(p->>'consent_v', 20) end);
  return jsonb_build_object('ok', true, 'full', cid is not null and (select class_regulars(cid) >= capacity from classes where id = cid));
end $$;

-- event bookings: the same function as 0038, with the consent answer and an unanswered photo question kept as "not asked"
do $$ declare d text := pg_get_functiondef('public.event_book(jsonb)'::regprocedure); n text; begin
  n := replace(d, 'coalesce(kid->>''photo_ok'', ''true'') <> ''false''', '(case kid->>''photo_ok'' when ''true'' then true when ''false'' then false end)');
  if n = d then raise exception 'event_book: photo part not found'; end if; d := n;
  n := replace(d, 'left_ int; age int; had record;', 'left_ int; age int; had record; ok_at timestamptz;');
  if n = d then raise exception 'event_book: declare part not found'; end if; d := n;
  n := replace(d, '  if jsonb_typeof(p->''kids'') is distinct', '  ok_at := consent_check(p);' || chr(10) || '  if jsonb_typeof(p->''kids'') is distinct');
  if n = d then raise exception 'event_book: check part not found'; end if; d := n;
  n := replace(d, 'source, status) values (left(trim(p->>''parent_first'')', 'consent_at, consent_v, source, status) values (left(trim(p->>''parent_first'')');
  if n = d then raise exception 'event_book: family columns not found'; end if; d := n;
  n := replace(d, 'left(''Event: '' || e.name, 80), ''lead'')', 'ok_at, case when ok_at is not null then left(p->>''consent_v'', 20) end, left(''Event: '' || e.name, 80), ''lead'')');
  if n = d then raise exception 'event_book: family values not found'; end if; d := n;
  n := replace(d, 'photo_ok, amount, status)', 'photo_ok, consent_at, consent_v, amount, status)');
  if n = d then raise exception 'event_book: booking columns not found'; end if; d := n;
  n := replace(d, 'then false end), g.fee,', 'then false end), ok_at, case when ok_at is not null then left(p->>''consent_v'', 20) end, g.fee,');
  if n = d then raise exception 'event_book: booking values not found'; end if;
  -- a "no" always counts, even for a child already on file (anyone can fill in this form, so a "yes" there never overrides)
  n := replace(n, '    foreach gid in array gids loop', '    if kid->>''photo_ok'' = ''false'' then update students set media_ok = false where id = sid and media_ok is distinct from false; end if;' || chr(10) || '    foreach gid in array gids loop');
  execute n;
end $$;

-- the parent app: health details need a parent's OK, and photos can be answered on their own
drop function if exists public.portal_update(text, uuid, text, boolean);
create or replace function public.portal_update(p_token text, p_student uuid, p_medical text, p_media_ok boolean, p_consent text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  select f.id into fid from families f join students s on s.family_id = f.id where f.portal_token = p_token and length(p_token) >= 32 and s.id = p_student;
  if fid is null then raise exception 'Link not valid.'; end if;
  update students set medical = nullif(left(trim(coalesce(p_medical, '')), 500), ''), media_ok = coalesce(p_media_ok, media_ok) where id = p_student;
  if coalesce(p_consent, '') <> '' then update families set consent_at = now(), consent_v = left(p_consent, 20) where id = fid; end if;
  insert into notes (family_id, body) values (fid, 'Parent updated medical / photo details in the parent app.');
  return jsonb_build_object('ok', true);
end $$;
create or replace function public.portal_photo(p_token text, p_student uuid, p_ok boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare fid uuid; nm text;
begin
  select f.id, s.first into fid, nm from families f join students s on s.family_id = f.id where f.portal_token = p_token and length(p_token) >= 32 and s.id = p_student;
  if fid is null or p_ok is null then raise exception 'Link not valid.'; end if;
  update students set media_ok = p_ok where id = p_student and media_ok is distinct from p_ok;
  if found then insert into notes (family_id, body) values (fid, 'Parent answered photos for ' || nm || ' in the parent app: ' || case when p_ok then 'yes' else 'no' end || '.'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 3. opting out of marketing ----------
-- marketing = anything beyond running the booking they already have. New messages count as marketing.
alter table public.automations add column if not exists marketing boolean not null default true;
update public.automations set marketing = false where audience = 'staff' or key in ('pass_welcome', 'hold_sign', 'hold_remind', 'hold_signed', 'hold_start', 'hold_mid', 'hold_back',
  'cancel_sign', 'cancel_signed', 'cancel_earlystop', 'cancel_sendoff', 'change_sign', 'makeup_owed', 'spot_offer', 'portal_invite', 'level_complete');
create or replace function public.marketing_guard() returns trigger language plpgsql set search_path = public as $$
begin -- only the owner changes whether a message counts as marketing (a new one can't send until an owner approves it)
  if auth.uid() is not null and not is_owner() then new.marketing := old.marketing; end if;
  return new;
end $$;
create trigger marketing_guard before update on public.automations for each row execute function public.marketing_guard();

create table public.text_suppress (
  mobile9 text primary key check (mobile9 ~ '^\d{9}$'),
  family_id uuid references public.families(id) on delete set null,
  why text,
  by uuid references public.staff(id) on delete set null default public.my_staff_id(),
  at timestamptz not null default now()
);
alter table public.text_suppress enable row level security;
revoke all on public.text_suppress from anon;
do $$ declare t text; begin -- the front desk takes "please stop" calls too
  foreach t in array array['text_suppress', 'mail_suppress'] loop
    execute format('drop policy if exists staff_read on public.%I', t); execute format('drop policy if exists staff_write on public.%I', t); execute format('drop policy if exists staff_delete on public.%I', t);
    execute format('create policy staff_read on public.%I for select to authenticated using ((select public.can_area(''inbox'', ''view'')) or (select public.can_area(''mail'', ''view'')))', t);
    execute format('create policy staff_write on public.%I for insert to authenticated with check ((select public.can_area(''inbox'', ''edit'')) or (select public.can_area(''mail'', ''edit'')))', t);
    execute format('create policy staff_delete on public.%I for delete to authenticated using ((select public.can_area(''inbox'', ''edit'')) or (select public.can_area(''mail'', ''edit'')))', t);
  end loop;
end $$;

create or replace function public.m9(p text) returns text language sql immutable as $$ select case when length(d) >= 9 then right(d, 9) end from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') d) x $$;
create or replace function public.opted_out(p_channel text, p_addr text) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_channel = 'sms' then exists (select 1 from text_suppress where mobile9 = m9(p_addr)) else exists (select 1 from mail_suppress where lower(email) = lower(trim(p_addr))) end
$$;
revoke all on function public.opted_out(text, text) from public, anon, authenticated; grant execute on function public.opted_out(text, text) to service_role;

-- STOP (or START) texted to the studio, the moment the Inbox sync brings it in. The newest one in the conversation counts.
create or replace function public.text_opt(p_conv text) returns void language plpgsql security definer set search_path = public as $$
declare m9_ text; b text; w timestamptz;
begin
  select m9(t.mobile9) into m9_ from msg_threads t where t.id = p_conv; if m9_ is null then return; end if;
  select body, at into b, w from msg_messages where conv_id = p_conv and dir = 'in' and channel = 'sms' and body ~* '^\W*(stop|stop ?all|unsub|unsubscribe|opt[ -]?out|remove me|start|unstop|subscribe|resubscribe)(\W+(please|thanks|thank you))*\W*$' order by at desc limit 1;
  if b is null then return; end if;
  if b ~* '^\W*(start|unstop|subscribe|resubscribe)' then delete from text_suppress where mobile9 = m9_ and at < w;
  else insert into text_suppress (mobile9, family_id, why, by, at) values (m9_, (select id from families where m9(mobile) = m9_ order by created_at limit 1), 'Texted STOP', null, w) on conflict do nothing; end if;
end $$;
revoke all on function public.text_opt(text) from public, anon, authenticated;
create or replace function public.text_opt_new() returns trigger language plpgsql security definer set search_path = public as $$ begin perform text_opt(new.conv_id); return null; end $$;
create trigger text_opt after insert on public.msg_messages for each row when (new.dir = 'in' and new.channel = 'sms' and length(new.body) < 40 and new.body ~* '(stop|unsub|opt|remove|start|subscribe)') execute function public.text_opt_new();
select public.text_opt(x.conv_id) from (select distinct conv_id from public.msg_messages where dir = 'in' and channel = 'sms' and length(body) < 40 and body ~* '(stop|unsub|opt|remove)') x;

-- a new number or email keeps the old one's choice
create or replace function public.opt_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if m9(new.mobile) is not null and m9(new.mobile) is distinct from m9(old.mobile) and opted_out('sms', old.mobile) then
    insert into text_suppress (mobile9, family_id, why, by) values (m9(new.mobile), new.id, 'Changed number', null) on conflict do nothing; end if;
  if coalesce(trim(new.email), '') <> '' and lower(trim(new.email)) is distinct from lower(trim(old.email)) and opted_out('email', old.email) then
    insert into mail_suppress (email, family_id, why, by) values (lower(trim(new.email)), new.id, 'Changed email', null) on conflict do nothing; end if;
  return null;
end $$;
create trigger opt_follow after update of mobile, email on public.families for each row execute function public.opt_follow();

-- a marketing message to someone who opted out is never lined up; emails get their own unsubscribe link
alter table public.outbox add column if not exists unsub_token text unique;
create or replace function public.outbox_optout() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('queued', 'recorded') and new.family_id is not null and exists (select 1 from families where id = new.family_id and erased_at is not null) then
    new.status := 'skipped'; new.error := 'This family''s details were deleted.'; return new; end if;
  if new.automation is null or not coalesce((select marketing and audience = 'family' from automations where key = new.automation), false) then return new; end if;
  if new.channel = 'email' and new.unsub_token is null then new.unsub_token := replace(gen_random_uuid()::text, '-', ''); end if;
  if new.status in ('queued', 'recorded') and opted_out(new.channel, new.to_addr) then new.status := 'skipped'; new.error := 'They unsubscribed.'; end if;
  return new;
end $$;
drop trigger if exists outbox_optout on public.outbox;
create trigger outbox_optout before insert or update of status, to_addr on public.outbox for each row execute function public.outbox_optout();

-- ---------- 4. asking us to delete their data ----------
create table public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default 'PR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  family_id uuid references public.families(id) on delete set null,
  name text not null, email text, mobile text, note text,
  source text not null default 'staff' check (source in ('app', 'web', 'staff')),
  status text not null default 'open' check (status in ('open', 'done', 'refused')),
  steps jsonb not null default '{}'::jsonb,   -- what staff have ticked off: {"efc": "2026-12-23T.."}
  kept jsonb,                                 -- what the law says to keep, counted when the hub part was deleted
  erased_at timestamptz,
  created_by uuid references public.staff(id) on delete set null default public.my_staff_id(),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
alter table public.privacy_requests enable row level security;
revoke all on public.privacy_requests from anon;
create policy admin_read on public.privacy_requests for select to authenticated using ((select public.can_area('settings', 'view')));
create policy admin_add on public.privacy_requests for insert to authenticated with check ((select public.can_area('settings', 'edit')) and source = 'staff' and status = 'open' and erased_at is null);
create policy admin_edit on public.privacy_requests for update to authenticated using ((select public.can_area('settings', 'edit'))) with check ((select public.can_area('settings', 'edit')));
create or replace function public.privacy_guard() returns trigger language plpgsql set search_path = public as $$
begin -- only the delete itself can say the hub part is done
  if auth.uid() is not null and current_user = 'authenticated' then new.erased_at := old.erased_at; new.kept := old.kept; new.source := old.source; if old.source <> 'web' then new.family_id := old.family_id; end if; new.created_at := old.created_at;
    if new.status = 'done' then new.status := old.status; end if; end if; -- 'done' is privacy_finish's to say
  return new;
end $$;
create trigger privacy_guard before update on public.privacy_requests for each row execute function public.privacy_guard();

create or replace function public.portal_privacy(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('texts_off', opted_out('sms', f.mobile), 'emails_off', opted_out('email', f.email),
    'request', (select jsonb_build_object('ref', r.ref, 'at', r.created_at) from privacy_requests r where r.family_id = f.id and r.status = 'open' order by r.created_at desc limit 1))
  from families f where f.portal_token = p_token and length(p_token) >= 32
$$;
create or replace function public.portal_prefs(p_token text, p_texts boolean, p_emails boolean) returns jsonb language plpgsql security definer set search_path = public as $$
declare f families;
begin
  select * into f from families where portal_token = p_token and length(p_token) >= 32; if f.id is null then raise exception 'Link not valid.'; end if;
  if m9(f.mobile) is not null then if p_texts then delete from text_suppress where mobile9 = m9(f.mobile); elsif not p_texts then insert into text_suppress (mobile9, family_id, why, by) values (m9(f.mobile), f.id, 'Parent app', null) on conflict do nothing; end if; end if;
  if coalesce(trim(f.email), '') <> '' then if p_emails then delete from mail_suppress where lower(email) = lower(trim(f.email)); elsif not p_emails then insert into mail_suppress (email, family_id, why, by) values (lower(trim(f.email)), f.id, 'Parent app', null) on conflict do nothing; end if; end if;
  return portal_privacy(p_token);
end $$;
create or replace function public.portal_delete_request(p_token text, p_note text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare f families; r text;
begin
  select * into f from families where portal_token = p_token and length(p_token) >= 32 for update; if f.id is null then raise exception 'Link not valid.'; end if;
  select ref into r from privacy_requests where family_id = f.id and status = 'open' order by created_at desc limit 1; -- asking twice is one request
  if r is null then
    insert into privacy_requests (family_id, name, email, mobile, note, source, created_by) values (f.id, trim(f.parent_first || ' ' || coalesce(f.parent_last, '')), f.email, f.mobile, left(trim(p_note), 600), 'app', null) returning ref into r;
    insert into tasks (title, due, family_id) values ('Privacy: ' || trim(f.parent_first || ' ' || coalesce(f.parent_last, '')) || ' asked us to delete their data (' || r || '). An owner or admin does this in Settings, Privacy.', syd_today(), f.id);
  end if;
  return jsonb_build_object('ok', true, 'ref', r);
end $$;
-- the form on the privacy page. It says the same thing whether or not we know them.
create or replace function public.privacy_request(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare nm text := left(trim(coalesce(p->>'name', '')), 120); em text := nullif(left(lower(trim(coalesce(p->>'email', ''))), 120), ''); mo text := nullif(left(trim(coalesce(p->>'mobile', '')), 20), ''); fid uuid; r text;
begin
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true); end if; -- spam trap
  if length(nm) < 2 or (m9(mo) is null and coalesce(em, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then raise exception 'Please add your name, and the mobile or email we have for you.'; end if;
  if sent_before('privacy', p->>'key') then return jsonb_build_object('ok', true); end if;
  if (select count(*) from privacy_requests where source = 'web' and created_at > now() - interval '1 day' and (m9(mobile) = m9(mo) or lower(email) = em)) >= 3
     or (select count(*) from privacy_requests where source = 'web' and created_at > now() - interval '1 hour') >= 20 then raise exception 'We have your request. Please call us if it is urgent.'; end if;
  select id into fid from families where (m9(mobile) = m9(mo) or lower(trim(email)) = em) and erased_at is null order by created_at limit 1;
  insert into privacy_requests (family_id, name, email, mobile, note, source, created_by) values (fid, nm, em, mo, left(trim(p->>'note'), 600), 'web', null) returning ref into r;
  insert into tasks (title, due) values ('Privacy: ' || nm || ' asked us to delete their data (' || r || '). An owner or admin does this in Settings, Privacy.', syd_today());
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 5. deleting a family from the hub ----------
-- What was deleted must not come back with the next EFC or GHL sync. We keep only scrambled codes, not the details.
create table private.erased (h text primary key, grp uuid not null, at timestamptz not null default now());
create table private.erase_salt (k text not null); insert into private.erase_salt values (replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''));
create or replace function private.eh(p_kind text, p_val text) returns text language sql stable security definer set search_path = private as $$ select encode(sha256(convert_to((select k from private.erase_salt) || ':' || p_kind || ':' || p_val, 'UTF8')), 'hex') $$;
create or replace function private.was_erased(p_mobile text, p_email text, p_kind text default null, p_id text default null) returns boolean language sql stable security definer set search_path = private, public as $$
  select exists (select 1 from private.erased where h = any (array_remove(array[private.eh('m', public.m9(p_mobile)), private.eh('e', nullif(lower(trim(p_email)), '')), private.eh(p_kind, p_id)], null)))
$$;
create or replace function public.erased_skip() returns trigger language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new); gone boolean;
begin
  gone := case tg_table_name
    when 'efc_members' then private.was_erased(j->>'mobile', j->>'email', 'efc', j->>'id')
    when 'efc_bookings' then private.was_erased(null, null, 'efc', j->>'member_id')
    when 'ghl_contacts' then private.was_erased(j->>'phone', j->>'email', 'ghl', j->>'id')
    else private.was_erased(j->>'phone', j->>'email', 'ghl', j->>'contact_id') end;
  return case when gone then null else new end;
end $$;
do $$ declare t text; begin foreach t in array array['efc_members', 'efc_bookings', 'ghl_contacts', 'msg_threads'] loop
  execute format('create trigger erased_skip before insert on public.%I for each row execute function public.erased_skip()', t); end loop; end $$;
-- they came back: a new family with the same mobile or email is welcome again
create or replace function public.erased_return() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from private.erased where grp in (select grp from private.erased where h in (private.eh('m', m9(new.mobile)), private.eh('e', nullif(lower(trim(new.email)), ''))));
  return null;
end $$;
create trigger erased_return after insert on public.families for each row execute function public.erased_return();

create or replace function public.family_erase(p_request uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare r privacy_requests; f families; ks uuid[]; keepers uuid[]; mobs text[]; ems text[]; efc text[]; ghl text[]; paths text[]; kept jsonb; n_kept int; others text[]; shared int;
begin
  if not is_admin() then raise exception 'Only an owner or admin can delete a family''s data.'; end if;
  select * into r from privacy_requests where id = p_request and status = 'open' and erased_at is null for update;
  if r.id is null then raise exception 'This request is already finished.'; end if;
  if not (r.steps ? 'identity' and r.steps ? 'billing') then raise exception 'First check it''s really them, and that their membership has finished.'; end if;
  select * into f from families where id = r.family_id and erased_at is null for update;
  if r.family_id is null then f.mobile := r.mobile; f.email := r.email; elsif f.id is null then raise exception 'This family''s details are already deleted.'; end if; -- no family here: only their messages, enquiries and contact card
  if exists (select 1 from memberships m join students s on s.id = m.student_id where s.family_id = f.id and m.status <> 'ended') then raise exception 'They still have a membership in the hub. Finish that first.'; end if;
  select coalesce(array_agg(id), '{}'), array_remove(array_agg(photo), null) into ks, paths from students where family_id = f.id;
  -- a mobile or email another family also uses stays with that family, and so does the conversation on it
  select coalesce(array_agg(x), '{}') into others from (select m9(v) x from families o, unnest(array[o.mobile, o.mobile2]) v where o.id is distinct from f.id) q where x is not null;
  select coalesce(array_agg(x), '{}') into mobs from (select distinct m9(v) x from unnest(array[f.mobile, f.mobile2]) v) q where x is not null and not exists (select 1 from families o where o.id is distinct from f.id and x in (m9(o.mobile), m9(o.mobile2)));
  select coalesce(array_agg(x), '{}') into ems from (select nullif(lower(trim(f.email)), '') x) q where x is not null and not exists (select 1 from families o where o.id is distinct from f.id and lower(trim(o.email)) = x);
  select coalesce(array_agg(distinct x), '{}') into efc from (select efc_id x from students where family_id = f.id union select id from efc_members where m9(mobile) = any(mobs) or lower(trim(email)) = any(ems)) q where x is not null;
  select coalesce(array_agg(distinct x), '{}') into ghl from (select id x from ghl_contacts where m9(phone) = any(mobs) or lower(trim(email)) = any(ems) union select contact_id from msg_threads where m9(phone) = any(mobs) or lower(trim(email)) = any(ems)) q where x is not null;
  select count(*) into shared from ghl_contacts where id = any(ghl) and m9(phone) = any(others);
  select coalesce(array_agg(x), '{}') into ghl from unnest(ghl) x where not exists (select 1 from ghl_contacts where id = x and m9(phone) = any(others)) and not exists (select 1 from msg_threads where contact_id = x and m9(phone) = any(others));

  -- records the law says to keep: signed agreements, payments, incidents
  delete from event_bookings where family_id = f.id and status in ('pending', 'cancelled');
  delete from parties where family_id = f.id and coalesce(deposit, 0) = 0 and coalesce(total, 0) = 0;
  kept := jsonb_strip_nulls(jsonb_build_object(
    'agreements', nullif((select count(*) from holds where family_id = f.id) + (select count(*) from cancellations where family_id = f.id) + (select count(*) from changes where family_id = f.id) + (select count(*) from memberships where student_id = any(ks)), 0),
    'payments', nullif((select count(*) from event_bookings where family_id = f.id) + (select count(*) from parties where family_id = f.id), 0),
    'incidents', nullif((select count(*) from incidents where family_id = f.id or student_id = any(ks)), 0)));
  select coalesce(sum(value::int), 0) into n_kept from jsonb_each_text(kept);

  delete from attendance where student_id = any(ks); delete from enrolments where student_id = any(ks); delete from makeups where student_id = any(ks); delete from trials where family_id = f.id;
  delete from student_skills where student_id = any(ks); delete from report_cards where student_id = any(ks); delete from game_state where student_id = any(ks); delete from event_entries where student_id = any(ks);
  delete from notes where family_id = f.id; delete from checkins where family_id = f.id; delete from tasks where family_id = f.id or title like '%(' || r.ref || ')%';
  delete from reenrol where family_id = f.id; delete from referrals where f.id in (referrer_family_id, new_family_id);
  delete from waitlist where family_id = f.id or student_id = any(ks) or m9(mobile) = any(mobs);
  delete from pass_requests where family_id = f.id or m9(mobile) = any(mobs) or lower(trim(email)) = any(ems);
  delete from outbox where family_id = f.id or (channel = 'sms' and m9(to_addr) = any(mobs)) or (channel = 'email' and lower(trim(to_addr)) = any(ems));
  delete from mail_items where family_id = f.id or lower(email) = any(ems);
  delete from msg_threads where contact_id = any(ghl) or m9(phone) = any(mobs) or (lower(trim(email)) = any(ems) and not coalesce(m9(phone) = any(others), false));
  delete from efc_bookings where member_id = any(efc); delete from efc_members where id = any(efc); delete from ghl_contacts where id = any(ghl);
  delete from text_suppress where mobile9 = any(mobs); delete from mail_suppress where lower(email) = any(ems);
  update audit set detail = detail - 'to' - 'subject' where lower(detail->>'to') = any(ems);
  insert into private.erased (h, grp) select h, r.id from (select private.eh('m', x) h from unnest(mobs) x union select private.eh('e', x) from unnest(ems) x union select private.eh('efc', x) from unnest(efc) x union select private.eh('ghl', x) from unnest(ghl) x) q on conflict do nothing;

  if n_kept = 0 then delete from families where id = f.id;
  else -- the family stays as a name on those records, with everything else gone and the parent app link switched off
    update holds set cert_file = null where family_id = f.id;
    update event_bookings set mobile = null, email = null, medical = null, photo_ok = false, child_age = null where family_id = f.id;
    update parties set mobile = null, email = null, notes = null where family_id = f.id;
    update sign_requests set status = case when status = 'open' then 'void' else status end, token = rand_token() where family_id = f.id;
    select coalesce(array_agg(distinct x), '{}') into keepers from (select unnest(student_ids) x from holds where family_id = f.id union select unnest(student_ids) from cancellations where family_id = f.id union select student_id from changes where family_id = f.id
      union select student_id from memberships where student_id = any(ks) union select student_id from event_bookings where family_id = f.id union select student_id from incidents where student_id = any(ks)) q where x is not null;
    delete from students where family_id = f.id and not (id = any(keepers));
    update students set dob = null, school_year = null, medical = null, media_ok = false, photo = null, efc_id = null, status = 'past' where family_id = f.id;
    update families set email = null, mobile = null, mobile2 = null, suburb = null, source = null, notes = null, referred_by = null, status = 'past', portal_token = rand_token(), erased_at = now() where id = f.id;
  end if;
  update privacy_requests set erased_at = now(), kept = kept_, steps = steps || jsonb_build_object('hub', now()), note = null from (select kept kept_) k where id = r.id;
  insert into audit (by, action, detail) values (my_staff_id(), 'family_erased', jsonb_build_object('request', r.ref, 'kept', kept));
  return jsonb_build_object('ok', true, 'kept', kept, 'photos', to_jsonb(coalesce(paths, '{}')), 'shared', shared);
end $$;

-- finished: what's left of the request is a name and the dates, as proof it was done
create or replace function public.privacy_finish(p_request uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare r privacy_requests;
begin
  if not is_admin() then raise exception 'Only an owner or admin can finish this.'; end if;
  select * into r from privacy_requests where id = p_request and status = 'open' for update; if r.id is null then raise exception 'This request is already finished.'; end if;
  if not (r.steps ?& array['identity', 'billing', 'hub', 'efc', 'ghl', 'stripe', 'gmail', 'told']) then raise exception 'Tick off every step first.'; end if;
  update privacy_requests set status = 'done', done_at = now(), email = null, mobile = null, note = null where id = r.id;
  delete from tasks where title like '%(' || r.ref || ')%';
  return jsonb_build_object('ok', true);
end $$;

-- ---------- 6. clearing old copies ----------
-- GHL contacts we've had nothing to do with for 12 months stay in GHL and are hidden here
alter table public.ghl_contacts add column if not exists quiet boolean not null default false;
drop policy if exists staff_read on public.ghl_contacts;
create policy staff_read on public.ghl_contacts for select to authenticated using ((select public.is_staff()) and not quiet);
create or replace function public.ghl_quiet() returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with busy as (select contact_id id from msg_threads where greatest(last_at, conv_at) >= now() - interval '12 months'), fam as (select m9(mobile) m, lower(trim(email)) e from families where erased_at is null),
    want as (select c.id, not (coalesce(c.added_at, now()) >= now() - interval '12 months' or c.id in (select id from busy where id is not null) or coalesce(m9(c.phone) in (select m from fam where m is not null), false) or coalesce(lower(trim(c.email)) in (select e from fam where e is not null), false)) q from ghl_contacts c)
  update ghl_contacts c set quiet = w.q from want w where w.id = c.id and c.quiet <> w.q;
  select count(*) into n from ghl_contacts where quiet; return n;
end $$;
-- messages over 12 months old: not brought in, and cleared each night (GHL keeps the originals)
create or replace function public.msg_too_old() returns trigger language plpgsql set search_path = public as $$ begin return case when new.at < now() - interval '12 months' then null else new end; end $$;
create trigger msg_too_old before insert on public.msg_messages for each row execute function public.msg_too_old();
create or replace function public.privacy_tidy() returns jsonb language plpgsql security definer set search_path = public as $$
declare certs int; msgs int; conv text[]; q int; c text;
begin
  update holds set cert_file = null where cert_file is not null and greatest(end_date, resumed_at::date) < syd_today() - interval '12 months'; get diagnostics certs = row_count;
  with gone as (delete from msg_messages where at < now() - interval '12 months' returning conv_id) select count(*), array_agg(distinct conv_id) into msgs, conv from gone;
  if msgs > 0 then
    foreach c in array conv loop if exists (select 1 from msg_messages where conv_id = c) then perform msg_thread_refresh(c); else update msg_threads set n = 0, last_body = null, last_at = null, last_in = false, channels = '' where id = c; end if; end loop;
  end if;
  q := ghl_quiet();
  return jsonb_build_object('certificates', certs, 'messages', msgs, 'hidden_contacts', q);
end $$;
select public.ghl_quiet();
select cron.schedule('hub-privacy-tidy', '17 16 * * *', 'select public.privacy_tidy()');

-- ---------- who may call what ----------
do $$ declare fn text; begin
  foreach fn in array array['portal_update(text,uuid,text,boolean,text)', 'portal_photo(text,uuid,boolean)', 'portal_privacy(text)', 'portal_prefs(text,boolean,boolean)', 'portal_delete_request(text,text)', 'privacy_request(jsonb)'] loop
    execute 'revoke all on function public.' || fn || ' from public'; execute 'grant execute on function public.' || fn || ' to anon, authenticated'; end loop;
  foreach fn in array array['family_erase(uuid)', 'privacy_finish(uuid)'] loop execute 'revoke all on function public.' || fn || ' from public, anon'; execute 'grant execute on function public.' || fn || ' to authenticated'; end loop;
  foreach fn in array array['privacy_tidy()', 'ghl_quiet()', 'text_opt_new()', 'opt_follow()', 'outbox_optout()', 'erased_skip()', 'erased_return()', 'msg_too_old()', 'media_stamp()', 'marketing_guard()', 'privacy_guard()'] loop
    execute 'revoke all on function public.' || fn || ' from public, anon, authenticated'; end loop;
  grant execute on function public.ghl_quiet() to service_role;
end $$;

-- the hub's opening request gets the new lists
do $$ declare d text := pg_get_functiondef('public.hub_load(date)'::regprocedure); n text; begin
  n := replace(d, '''attendance'', (select', '''privacy_requests'', (select coalesce(json_agg(x), ''[]'') from privacy_requests x),
    ''text_suppress'', (select coalesce(json_agg(x), ''[]'') from text_suppress x),
    ''mail_suppress'', (select coalesce(json_agg(x), ''[]'') from mail_suppress x),
    ''attendance'', (select');
  if n = d then raise exception 'hub_load: place not found'; end if; execute n;
end $$;
