-- Back button, 22 Dec 2026: the same form sent twice (back, double tap, a dropped connection) is saved once.
-- The page sends a random key with each form. Pages opened before this update send no key and work as before.
create table if not exists private.sent_keys (scope text not null, key text not null, at timestamptz not null default now(), primary key (scope, key));

-- True when this key was already used. Part of the caller's transaction: if saving fails the key is free again, and a second
-- copy arriving at the same moment waits for the first.
create or replace function public.sent_before(p_scope text, p_key text) returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_key is null or length(p_key) not between 16 and 64 then return false; end if;
  delete from private.sent_keys where at < now() - interval '14 days';
  insert into private.sent_keys (scope, key) values (p_scope, p_key) on conflict do nothing;
  get diagnostics n = row_count; return n = 0;
end $$;
revoke all on function public.sent_before(text, text) from public, anon, authenticated;

create or replace function public.pass_request(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare mob text := regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'); ref uuid; cid uuid; sd date;
begin
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true); end if; -- spam trap
  if length(trim(coalesce(p->>'parent_first', ''))) < 1 or length(mob) < 9 or length(trim(coalesce(p->>'child_first', ''))) < 1 then
    raise exception 'Please fill in your name, mobile and your child''s name.'; end if;
  begin cid := nullif(p->>'class_id', '')::uuid; exception when others then cid := null; end;
  if cid is not null and not exists (select 1 from classes where id = cid and active) then cid := null; end if;
  if sent_before('pass', p->>'key') then return jsonb_build_object('ok', true, 'again', true, 'full', cid is not null and (select class_regulars(cid) >= capacity from classes where id = cid)); end if;
  if (select count(*) from pass_requests where regexp_replace(mobile, '\D', '', 'g') = mob and created_at > now() - interval '1 day') >= 3
     or (select count(*) from pass_requests where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'We have your request already. We will be in touch soon.'; end if;
  begin sd := nullif(p->>'start_date', '')::date; exception when others then sd := null; end;
  if sd is not null and (sd < syd_today() or sd > syd_today() + 120) then sd := null; end if;
  select id into ref from families where referral_code = upper(trim(coalesce(p->>'ref', ''))) and coalesce(p->>'ref', '') <> '';
  insert into pass_requests (parent_first, parent_last, mobile, email, suburb, child_first, child_last, school_year, dob, medical, class_id, start_date, source, ref_code, referrer_family_id, note, status)
  values (left(trim(p->>'parent_first'), 60), left(trim(p->>'parent_last'), 60), left(trim(p->>'mobile'), 20), left(lower(trim(p->>'email')), 120), left(trim(p->>'suburb'), 60),
    left(trim(p->>'child_first'), 60), left(trim(p->>'child_last'), 60), left(p->>'school_year', 4),
    case when coalesce(p->>'dob', '') ~ '^\d{4}-\d{2}-\d{2}$' then (p->>'dob')::date end, left(p->>'medical', 300),
    cid, sd, left(p->>'source', 40), left(upper(p->>'ref'), 12), ref, left(p->>'note', 500), 'new');
  return jsonb_build_object('ok', true, 'full', cid is not null and (select class_regulars(cid) >= capacity from classes where id = cid));
end $$;

drop function if exists public.portal_request(text, text, uuid, uuid, date, text);
create or replace function public.portal_request(p_token text, p_kind text, p_student uuid, p_class uuid, p_from date, p_text text, p_key text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare f families; kid students; c classes; t text; cur text;
begin
  select * into f from families where portal_token = p_token and length(p_token) >= 32;
  if f.id is null then raise exception 'Link not valid.'; end if;
  if p_student is not null then select * into kid from students where id = p_student and family_id = f.id; if kid.id is null then raise exception 'Link not valid.'; end if; end if;
  if p_class is not null then select * into c from classes where id = p_class and active; end if;
  if sent_before('ask:' || f.id, p_key) then return jsonb_build_object('ok', true, 'again', true); end if;
  if (select count(*) from tasks where family_id = f.id and title like 'Parent hub:%' and created_at > now() - interval '1 day') >= 8 then raise exception 'Thanks, we have your requests. We will be in touch soon.'; end if;
  select string_agg(c2.name || ' ' || (array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[c2.day + 1] || ' ' || to_char(c2.start_time, 'FMHH12:MIam'), ', ')
    into cur from enrolments e join classes c2 on c2.id = e.class_id where e.student_id = kid.id and (e.end_date is null or e.end_date >= syd_today());
  t := case p_kind
    when 'move' then 'Parent hub: move ' || kid.first || ' from ' || coalesce(cur, 'their class') || ' to ' || c.name || ' ' || (array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[c.day + 1] || ' ' || to_char(c.start_time, 'FMHH12:MIam')
    when 'add' then 'Parent hub: add ' || c.name || ' ' || (array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'])[c.day + 1] || ' ' || to_char(c.start_time, 'FMHH12:MIam') || ' for ' || kid.first
    when 'hold' then 'Parent hub: ' || coalesce(kid.first, 'Whole family') || ' needs a break (hold)'
    when 'stop' then 'Parent hub: thinking of stopping' || coalesce(' (' || kid.first || ')', '') || '. Please call them'
    else 'Parent hub: message' end;
  if p_kind in ('move','add') and c.id is null then raise exception 'Please choose a class.'; end if;
  if p_from is not null then t := t || ' from ' || to_char(p_from, 'Dy FMDD Mon'); end if;
  if length(trim(coalesce(p_text, ''))) > 0 then t := t || '. "' || left(trim(p_text), 600) || '"'; elsif p_kind = 'other' then raise exception 'Please write a message.'; end if;
  insert into tasks (title, due, family_id) values (t, syd_today(), f.id);
  return jsonb_build_object('ok', true);
end $$;

drop function if exists public.portal_message(text, text);
create or replace function public.portal_message(p_token text, p_text text, p_key text default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare f families;
begin
  select * into f from families where portal_token = p_token and length(p_token) >= 32;
  if f.id is null then raise exception 'Link not valid.'; end if;
  if length(trim(coalesce(p_text, ''))) < 2 then raise exception 'Please write a message.'; end if;
  if sent_before('msg:' || f.id, p_key) then return jsonb_build_object('ok', true, 'again', true); end if;
  if (select count(*) from tasks where family_id = f.id and title like 'Message from the parent app%' and created_at > now() - interval '1 day') >= 5 then raise exception 'Thanks, we have your messages. We will reply soon.'; end if;
  insert into tasks (title, due, family_id) values ('Message from the parent app: ' || left(trim(p_text), 900), syd_today(), f.id);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.portal_request(text, text, uuid, uuid, date, text, text), public.portal_message(text, text, text) from public;
grant execute on function public.portal_request(text, text, uuid, uuid, date, text, text), public.portal_message(text, text, text) to anon, authenticated;
