-- Security review, 22 Dec 2026. Every rule here is checked by tests/security/db.test.mjs (npm run test:security).

-- ---------- 1. what a parent's link may upload: real PNG, JPG or PDF bytes, and nothing after the base64 ----------
create or replace function public.file_ok(p text, p_kinds text[]) returns boolean language plpgsql immutable set search_path = public as $$
declare k text; b text; h text;
begin
  k := substring(p from '^data:([a-z]+/[a-z]+);base64,'); if k is null or not k = any(p_kinds) then return false; end if;
  b := substr(p, length(k) + 14); if length(b) < 8 or b !~ '^[A-Za-z0-9+/]+={0,2}$' then return false; end if;
  begin h := encode(decode(substr(b, 1, 8), 'base64'), 'hex'); exception when others then return false; end;
  return case k when 'image/png' then h like '89504e470d0a%' when 'image/jpeg' then h like 'ffd8ff%' when 'application/pdf' then h like '255044462d%' else false end;
end $$;
revoke all on function public.file_ok(text, text[]) from public, anon, authenticated;

create or replace function public.files_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'sign_requests' then
    if new.signature is not null and (tg_op = 'INSERT' or new.signature is distinct from old.signature) and not file_ok(new.signature, array['image/png']) then raise exception 'That signature did not come through. Please sign again.'; end if;
  elsif new.cert_file is not null and (tg_op = 'INSERT' or new.cert_file is distinct from old.cert_file) and not file_ok(new.cert_file, array['image/jpeg', 'image/png', 'application/pdf']) then
    raise exception 'Please choose a photo or a PDF under 2 MB.';
  end if;
  return new;
end $$;
drop trigger if exists files_guard on public.sign_requests; create trigger files_guard before insert or update on public.sign_requests for each row execute function public.files_guard();
drop trigger if exists files_guard on public.holds; create trigger files_guard before insert or update on public.holds for each row execute function public.files_guard();

-- the signing page only needs the studio's public details
create or replace function public.sign_get(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('title', r.title, 'lines', r.lines, 'terms', r.terms, 'status', r.status, 'kind', r.kind,
    'signed_name', r.signed_name, 'signed_at', r.signed_at, 'ref', coalesce(h.ref, c.ref, m.ref),
    'rstatus', coalesce(h.status, c.status, m.status),
    'cert', case when r.kind = 'hold' and h.reason = 'medical' then coalesce(h.cert, 'received') end,
    'parent', f.parent_first || ' ' || f.parent_last, 'first', f.parent_first, 'studio', studio_public())
  from sign_requests r join families f on f.id = r.family_id
  left join holds h on r.kind = 'hold' and h.id = r.record_id
  left join cancellations c on r.kind = 'cancel' and c.id = r.record_id
  left join changes m on r.kind = 'change' and m.id = r.record_id
  where r.token = p_token and length(p_token) >= 24
$$;

-- ---------- 2. access levels, enforced here and not only in the menu ----------
-- The same defaults as ACCESS_DEFAULT in site/app.js; what owners set in Settings -> Access levels (settings 'access') wins.
create or replace function public.can_area(p_area text, p_level text default 'view') returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff s where s.user_id = auth.uid() and s.active and (s.role = 'owner' or
    array_position(array['none','view','edit','approve'], coalesce(
      (select value -> p_area ->> s.role from settings where key = 'access'),
      ('{"inbox":{"admin":"edit","desk":"edit","teacher":"none"},"families":{"admin":"edit","desk":"edit","teacher":"view"},"passes":{"admin":"edit","desk":"edit","teacher":"none"},
         "memberships":{"admin":"edit","desk":"edit","teacher":"none"},"reenrol":{"admin":"edit","desk":"edit","teacher":"none"},"events":{"admin":"edit","desk":"edit","teacher":"edit"},
         "automations":{"admin":"edit","desk":"view","teacher":"none"},"workflows":{"admin":"edit","desk":"view","teacher":"none"},"mail":{"admin":"edit","desk":"none","teacher":"none"},
         "messages":{"admin":"view","desk":"view","teacher":"none"},"parties":{"admin":"edit","desk":"edit","teacher":"none"},"shop":{"admin":"edit","desk":"edit","teacher":"none"},
         "prints":{"admin":"edit","desk":"view","teacher":"none"},"settings":{"admin":"edit","desk":"none","teacher":"none"}}'::jsonb -> p_area ->> s.role), 'none'))
    >= array_position(array['none','view','edit','approve'], p_level)))
$$;
revoke all on function public.can_area(text, text) from public, anon;
grant execute on function public.can_area(text, text) to authenticated, service_role;

do $$ declare x text[]; begin
  -- table, who may read, who may write
  foreach x slice 1 in array array[
    ['msg_threads', 'inbox:view', ''], ['msg_messages', 'inbox:view', ''], ['msg_notes', 'inbox:view', ''],
    ['mail_items', 'mail:view', ''], ['mail_events', 'mail:view', ''], ['mail_suppress', 'mail:view', ''],
    ['sign_requests', 'memberships:view', 'memberships:edit'], ['holds', 'staff', 'memberships:edit'], ['cancellations', 'staff', 'memberships:edit'], ['changes', 'staff', 'memberships:edit'],
    ['pass_requests', 'passes:view', 'passes:edit'], ['reenrol', 'reenrol:view', 'reenrol:edit'], ['parties', 'parties:view', 'parties:edit'], ['stock_moves', 'shop:view', 'shop:edit'],
    ['plans', 'staff', 'settings:edit'], ['event_bookings', 'events:view', '']] loop
    execute format('drop policy if exists staff_all on public.%I', x[1]); execute format('drop policy if exists staff_read on public.%I', x[1]); execute format('drop policy if exists area_write on public.%I', x[1]);
    execute format('create policy staff_read on public.%I for select to authenticated using (%s)', x[1], case when x[2] = 'staff' then '(select public.is_staff())' else format('(select public.can_area(%L, %L))', split_part(x[2], ':', 1), split_part(x[2], ':', 2)) end);
    if x[3] <> '' then execute format('create policy area_write on public.%I for all to authenticated using ((select public.can_area(%L, %L))) with check ((select public.can_area(%L, %L)))', x[1], split_part(x[3], ':', 1), split_part(x[3], ':', 2), split_part(x[3], ':', 1), split_part(x[3], ':', 2)); end if;
  end loop;
end $$;
drop policy if exists staff_update on public.msg_threads;
create policy staff_update on public.msg_threads for update to authenticated using ((select public.can_area('inbox', 'edit'))) with check ((select public.can_area('inbox', 'edit')));
drop policy if exists staff_insert on public.msg_notes;
create policy staff_insert on public.msg_notes for insert to authenticated with check ((select public.can_area('inbox', 'edit')) and by = (select public.my_staff_id()));
drop policy if exists staff_write on public.mail_suppress; drop policy if exists staff_delete on public.mail_suppress;
create policy staff_write on public.mail_suppress for insert to authenticated with check ((select public.can_area('mail', 'edit')));
create policy staff_delete on public.mail_suppress for delete to authenticated using ((select public.can_area('mail', 'edit')));
-- family emails: the mail screen, or the event builder making a draft for its event
drop policy if exists staff_read on public.mail_jobs; drop policy if exists staff_draft_insert on public.mail_jobs; drop policy if exists staff_draft_update on public.mail_jobs; drop policy if exists staff_draft_delete on public.mail_jobs;
create policy staff_read on public.mail_jobs for select to authenticated using ((select public.can_area('mail', 'view')) or (select public.can_area('events', 'edit')));
create policy staff_draft_insert on public.mail_jobs for insert to authenticated with check (status = 'draft' and ((select public.can_area('mail', 'edit')) or (select public.can_area('events', 'edit'))));
create policy staff_draft_update on public.mail_jobs for update to authenticated using (status = 'draft' and ((select public.can_area('mail', 'edit')) or (select public.can_area('events', 'edit')))) with check (status = 'draft');
create policy staff_draft_delete on public.mail_jobs for delete to authenticated using (status = 'draft' and (select public.can_area('mail', 'edit')));
-- print requests: the prints screen, or the event builder asking for a flyer
drop policy if exists staff_all on public.print_requests; drop policy if exists prints_read on public.print_requests; drop policy if exists prints_add on public.print_requests; drop policy if exists prints_write on public.print_requests;
create policy prints_read on public.print_requests for select to authenticated using ((select public.can_area('prints', 'view')) or requested_by = (select public.my_staff_id()));
create policy prints_add on public.print_requests for insert to authenticated with check ((select public.can_area('prints', 'edit')) or (((select public.can_area('events', 'edit')) or (select public.can_area('prints', 'view'))) and requested_by = (select public.my_staff_id())));
-- you can also cancel your own request (prints_guard stops you approving it)
create policy prints_write on public.print_requests for update to authenticated using ((select public.can_area('prints', 'edit')) or requested_by = (select public.my_staff_id())) with check ((select public.can_area('prints', 'edit')) or requested_by = (select public.my_staff_id()));
-- settings: owners and admins, unless an owner switched the admin's Settings access off
drop policy if exists admin_write on public.settings;
create policy admin_write on public.settings for all to authenticated using ((select public.can_area('settings', 'edit'))) with check ((select public.can_area('settings', 'edit')));

-- the message log holds signing links: for people with Automatic messages, plus whatever you queued yourself
alter table public.outbox add column if not exists created_by uuid default public.my_staff_id();
drop policy if exists staff_all on public.outbox; drop policy if exists outbox_read on public.outbox; drop policy if exists outbox_add on public.outbox; drop policy if exists outbox_write on public.outbox;
create policy outbox_read on public.outbox for select to authenticated using ((select public.can_area('messages', 'view')) or created_by = (select public.my_staff_id()));
create policy outbox_add on public.outbox for insert to authenticated with check ((select public.is_staff()) and created_by = (select public.my_staff_id()));
create policy outbox_write on public.outbox for update to authenticated using ((select public.can_area('messages', 'view')) or created_by = (select public.my_staff_id())) with check ((select public.is_staff()));

-- the info@ inbox follows the Inbox access level too
create or replace function public.is_inbox_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid() and active and role in ('owner','admin','desk')) and can_area('inbox', 'view')
$$;

-- the history log: add only, always in your own name; managers can read it
drop policy if exists staff_all on public.audit; drop policy if exists audit_add on public.audit; drop policy if exists audit_read on public.audit;
create policy audit_add on public.audit for insert to authenticated with check ((select public.is_staff()) and by = (select public.my_staff_id()));
create policy audit_read on public.audit for select to authenticated using ((select public.is_admin()) or by = (select public.my_staff_id()));

-- ---------- 3. approvals can't be stepped around ----------
-- a hold's length with the holds it extends
create or replace function public.hold_days(p_days int, p_extends uuid) returns int language plpgsql stable security definer set search_path = public as $$
declare d int := p_days; x uuid := p_extends; n int := 0;
begin
  while x is not null and n < 20 loop select d + coalesce(h.end_date - h.start_date, 0), h.extends into d, x from holds h where h.id = x; n := n + 1; end loop;
  return d;
end $$;
revoke all on function public.hold_days(int, uuid) from public, anon, authenticated;
create or replace function public.holds_decide_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare days int; cap int;
begin
  if auth.uid() is null or public.can_approve('memberships') then return new; end if;
  if tg_op = 'INSERT' then
    if new.status in ('waiting', 'makeups') then return new; end if;
    if new.status <> 'sent' then raise exception 'A new hold starts by going to the family to sign, or to an owner.'; end if;
    cap := coalesce(nullif((select value ->> 'hold_max_weeks' from settings where key = 'studio'), '')::int, 6) * 7;
    days := hold_days(new.end_date - new.start_date, new.extends);
    if new.reason <> 'medical' or days is null or days > cap then raise exception 'This hold is outside the terms, so an owner needs to approve it.'; end if;
    return new;
  end if;
  if old.status in ('waiting', 'declined', 'withdrawn', 'makeups', 'cancelling') and new.status in ('sent', 'signed', 'active', 'ended', 'done', 'declined') and new.status <> old.status then
    raise exception 'Only an owner can approve or decline this hold.';
  end if;
  -- stretching the dates or changing the reason of an agreed hold has to stay inside the terms
  if new.status in ('sent', 'signed', 'active', 'ended') and (new.end_date - new.start_date > old.end_date - old.start_date or new.reason is distinct from old.reason or new.extends is distinct from old.extends) then
    cap := coalesce(nullif((select value ->> 'hold_max_weeks' from settings where key = 'studio'), '')::int, 6) * 7;
    if new.reason <> 'medical' or hold_days(new.end_date - new.start_date, new.extends) > cap then raise exception 'That puts this hold outside the terms, so an owner needs to change it.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists holds_decide_guard on public.holds;
create trigger holds_decide_guard before insert or update on public.holds for each row execute function public.holds_decide_guard();

create or replace function public.cx_decide_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null or public.can_approve('memberships') then return new; end if;
  if new.notice_via = 'inperson' and (tg_op = 'INSERT' or old.notice_via is distinct from new.notice_via) and not public.is_admin() then raise exception 'Only an owner or a manager can take notice in person.'; end if;
  if new.early and (tg_op = 'INSERT' or not old.early) then raise exception 'Only an owner can approve an early stop.'; end if;
  if tg_op = 'INSERT' then
    if new.status not in ('saved', 'waiting', 'awaiting', 'sent') then raise exception 'A new cancellation goes to the family to sign first.'; end if;
    n := coalesce(nullif((select value ->> 'notice_days' from settings where key = 'studio'), '')::int, 30);
    if new.status = 'sent' and (new.notice_start is null or new.last_class is null or new.last_class < new.notice_start + n) then raise exception 'That is an early stop, so an owner needs to approve it.'; end if;
    return new;
  end if;
  if new.status in ('sent', 'signed') and not coalesce(old.early, false) and (new.last_class, new.notice_start, new.status = 'waiting') is distinct from (old.last_class, old.notice_start, old.status = 'waiting') then
    n := coalesce(nullif((select value ->> 'notice_days' from settings where key = 'studio'), '')::int, 30);
    if new.last_class is not null and (new.notice_start is null or new.last_class < new.notice_start + n) then raise exception 'That is an early stop, so an owner needs to approve it.'; end if;
  end if;
  if old.status in ('awaiting', 'withdrawn', 'saved') and new.status not in (old.status, 'withdrawn', 'saved') then raise exception 'Only an owner can decide this.'; end if;
  return new;
end $$;
drop trigger if exists cx_decide_guard on public.cancellations;
create trigger cx_decide_guard before insert or update on public.cancellations for each row execute function public.cx_decide_guard();

create or replace function public.prints_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.link is not null and new.link !~* '^https?://' and (tg_op = 'INSERT' or new.link is distinct from old.link) then raise exception 'The link needs to start with https://'; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'requested' then raise exception 'A print request starts by asking an owner.'; end if;
    return new;
  end if;
  if old.status in ('requested', 'declined', 'cancelled') and new.status in ('approved', 'declined') and new.status <> old.status and not public.can_approve('prints') then raise exception 'Only an owner can approve or decline a print request.'; end if;
  if old.status in ('requested', 'declined', 'cancelled') and new.status in ('ordered', 'received') then raise exception 'It needs approving before it is ordered.'; end if;
  return new;
end $$;
drop trigger if exists prints_guard on public.print_requests;
create trigger prints_guard before insert or update on public.print_requests for each row execute function public.prints_guard();

create or replace function public.report_cards_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.can_approve('events') then return new; end if;
  if new.status in ('approved', 'shared') and (tg_op = 'INSERT' or old.status is distinct from new.status
     or (new.level, new.result, new.strengths, new.working_on, new.comment, new.student_id) is distinct from (old.level, old.result, old.strengths, old.working_on, old.comment, old.student_id)) then
    raise exception 'Only an owner can approve, share or change a finished report card.';
  end if;
  return new;
end $$;

-- the price and places of a live event were approved by an owner: changing them needs one too
create or replace function public.event_groups_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.can_approve('events') then return new; end if;
  if exists (select 1 from events where id = new.event_id and pack = 'live') and (tg_op = 'INSERT' and new.fee > 0 or tg_op = 'UPDATE' and (new.fee, new.capacity) is distinct from (old.fee, old.capacity)) then
    raise exception 'This event is live, so only an owner can change its price or places.';
  end if;
  return new;
end $$;
drop trigger if exists event_groups_guard on public.event_groups;
create trigger event_groups_guard before insert or update on public.event_groups for each row execute function public.event_groups_guard();

-- ---------- 4. staff ----------
create or replace function public.staff_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_owner() then return coalesce(new, old); end if;
  if tg_op = 'DELETE' then if old.role in ('owner', 'admin') then raise exception 'Only an owner can remove an owner or manager.'; end if; return old; end if;
  if tg_op = 'INSERT' and new.role in ('owner', 'admin') then raise exception 'Only an owner can add an owner or manager.'; end if;
  if tg_op = 'UPDATE' and (new.role is distinct from old.role or old.role = 'owner') then
    -- linking your own login on first sign-in is fine; anything else that touches a role or an owner is not
    if not (old.user_id is null and new.user_id = auth.uid() and new.role = old.role) then raise exception 'Only an owner can change roles or owners.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists staff_guard on public.staff;
create trigger staff_guard before insert or update or delete on public.staff for each row execute function public.staff_guard();

create or replace function public.link_me(p_name text default null) returns staff language plpgsql security definer set search_path = public as $$
declare me staff; em text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into me from staff where user_id = auth.uid();
  if found then return me; end if;
  -- the login's email as confirmed with Supabase, never what the browser says
  select lower(email) into em from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if em is null then return null; end if;
  update staff set user_id = auth.uid() where lower(email) = em and user_id is null and active returning * into me;
  return me; -- null when this email is not on the staff list
end $$;

-- ---------- 5. outgoing messages only go to a family or staff contact ----------
create or replace function public.outbox_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare d text := right(regexp_replace(coalesce(new.to_addr, ''), '\D', '', 'g'), 9);
begin
  if new.status = 'queued' and new.automation is not null
     and not exists (select 1 from automations a where a.key = new.automation and a.mode = 'send' and a.approved_at is not null) then
    new.status := 'recorded';
  end if;
  if auth.uid() is not null and new.status = 'queued' and new.to_addr is not null and (tg_op = 'INSERT' or new.to_addr is distinct from old.to_addr or old.status <> 'queued') then
    if new.channel = 'sms' and not exists (select 1 from families where length(d) = 9 and d in (right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 9), right(regexp_replace(coalesce(mobile2, ''), '\D', '', 'g'), 9)))
         and not exists (select 1 from staff where length(d) = 9 and d = right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 9))
       or new.channel = 'email' and not exists (select 1 from families where lower(trim(email)) = lower(trim(new.to_addr))) and not exists (select 1 from staff where lower(trim(email)) = lower(trim(new.to_addr))) then
      raise exception 'Messages can only go to a family or staff member on file.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists outbox_guard on public.outbox;
create trigger outbox_guard before insert or update of status, to_addr on public.outbox for each row execute function public.outbox_guard();

-- ---------- 6. prices are never negative ----------
alter table public.event_groups drop constraint if exists event_groups_ok; alter table public.event_groups add constraint event_groups_ok check (fee between 0 and 10000 and (capacity is null or capacity between 0 and 5000)) not valid;
alter table public.plans drop constraint if exists plans_ok; alter table public.plans add constraint plans_ok check (weekly_price between 0 and 10000) not valid;
alter table public.products drop constraint if exists products_ok; alter table public.products add constraint products_ok check (price between 0 and 10000) not valid;
alter table public.stock_moves drop constraint if exists stock_moves_ok; alter table public.stock_moves add constraint stock_moves_ok check (change between -10000 and 10000) not valid;
alter table public.event_bookings drop constraint if exists event_bookings_ok; alter table public.event_bookings add constraint event_bookings_ok check (amount >= 0) not valid;

-- ---------- 7. event bookings and payments ----------
alter table public.event_bookings add column if not exists booking_key text;
alter table public.event_bookings add column if not exists held_until timestamptz not null default now() + interval '30 minutes'; -- places are kept until then while they pay
create index if not exists event_bookings_key on public.event_bookings (booking_key) where booking_key is not null;
-- one payment page per booking: the page we made last, and how many we've made
create table if not exists private.event_checkouts (ref text primary key, session text, url text, expires_at timestamptz, tries int not null default 0);

create or replace function public.event_public(p_slug text, p_preview text default null) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', e.id, 'name', e.name, 'kind', e.kind, 'date', e.date, 'end_date', e.end_date, 'venue', e.venue, 'details', e.details, 'live', e.pack = 'live',
    'studio', studio_public(), 'pay', coalesce((select (value ->> 'stripe_on')::boolean from settings where key = 'stripe'), false),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'date', g.date, 'start', to_char(g.start_time, 'HH24:MI'), 'end', to_char(g.end_time, 'HH24:MI'),
        'fee', g.fee, 'left', case when g.capacity is null then null else greatest(0, g.capacity
          - (select count(*) from event_bookings b where b.group_id = g.id and b.status in ('paid','pay_at_studio','pending') and (b.status <> 'pending' or b.held_until > now()))
          - (select count(*) from event_entries en where en.group_id = g.id and not exists (select 1 from event_bookings b2 where b2.group_id = g.id and b2.student_id = en.student_id))) end)
      order by g.date nulls last, g.start_time, g.sort) from event_groups g where g.event_id = e.id and (g.date is null or g.date >= syd_today())), '[]'::jsonb))
  from events e where e.slug = p_slug and (e.pack = 'live' or (p_preview is not null and e.preview_token = p_preview))
$$;

create or replace function public.event_book(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare e events; mob text := regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'); r text := upper(left(replace(gen_random_uuid()::text, '-', ''), 10)); k text := nullif(left(coalesce(p->>'key', ''), 64), '');
  fam uuid; kid jsonb; sid uuid; gid uuid; gids uuid[]; g event_groups; tot numeric := 0; n int := 0; pay boolean; left_ int; age int; had record;
begin
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true, 'ref', r, 'total', 0); end if; -- spam trap
  select * into e from events where slug = p->>'slug' and pack = 'live' and status <> 'done';
  if e.id is null then raise exception 'Bookings for this event aren''t open.'; end if;
  if length(trim(coalesce(p->>'parent_first', ''))) < 1 or length(mob) not between 9 and 15 or coalesce(p->>'email', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please fill in your name, mobile and email.'; end if;
  if jsonb_typeof(p->'kids') is distinct from 'array' or jsonb_typeof(p->'sessions') is distinct from 'array' or jsonb_array_length(p->'kids') < 1 or jsonb_array_length(p->'sessions') < 1 then raise exception 'Pick at least one child and one day.'; end if;
  if jsonb_array_length(p->'kids') > 8 or jsonb_array_length(p->'sessions') > 40 then raise exception 'That is a big booking! Please call us and we will set it up.'; end if;

  -- the same form sent again (back button, double tap, a dropped connection) is the same booking
  if k is not null then
    if length(k) < 16 then k := null; else
      perform pg_advisory_xact_lock(hashtextextended('event_book:' || k, 0));
      select b.ref, sum(b.amount) total, count(*) n, bool_or(b.status = 'pending') owing, bool_or(b.status = 'pending' and b.held_until < now()) old into had
        from event_bookings b where b.booking_key = k and b.event_id = e.id and b.status <> 'cancelled' group by b.ref limit 1;
      if had.ref is not null and not had.old then return jsonb_build_object('ok', true, 'ref', had.ref, 'total', had.total, 'count', had.n, 'pay', had.owing, 'again', true); end if;
      if had.ref is not null then update event_bookings set status = 'cancelled' where ref = had.ref and status = 'pending'; end if;
    end if;
  end if;
  if (select count(distinct ref) from event_bookings where regexp_replace(mobile, '\D', '', 'g') = mob and created_at > now() - interval '1 hour') >= 5
     or (select count(distinct ref) from event_bookings where created_at > now() - interval '1 hour') >= 200 then raise exception 'Too many bookings at once. Please call us.'; end if;

  begin select array_agg(distinct x::uuid) into gids from jsonb_array_elements_text(p->'sessions') x; exception when others then raise exception 'Please pick your days again.'; end;
  -- one booking at a time per day, so two families can't both take the last place
  perform 1 from event_groups where id = any(gids) and event_id = e.id order by id for update;
  pay := coalesce((select (value ->> 'stripe_on')::boolean from settings where key = 'stripe'), false);
  select id into fam from families where right(regexp_replace(coalesce(mobile, ''), '\D', '', 'g'), 9) = right(mob, 9) limit 1;
  if fam is null then
    insert into families (parent_first, parent_last, mobile, email, source, status) values (left(trim(p->>'parent_first'), 60), left(trim(coalesce(p->>'parent_last', '')), 60), left(p->>'mobile', 20), left(lower(trim(p->>'email')), 120), left('Event: ' || e.name, 80), 'lead') returning id into fam;
  end if;
  for kid in select * from jsonb_array_elements(p->'kids') loop
    if length(trim(coalesce(kid->>'first', ''))) < 1 then continue; end if;
    age := null;
    if trim(coalesce(kid->>'age', '')) <> '' then
      if trim(kid->>'age') !~ '^\d{1,2}$' or (kid->>'age')::int not between 1 and 18 then raise exception 'Please check % age (1 to 18).', left(trim(kid->>'first'), 60) || '''s'; end if;
      age := (kid->>'age')::int;
    end if;
    select id into sid from students where family_id = fam and lower(first) = lower(trim(kid->>'first')) limit 1;
    if sid is null then insert into students (family_id, first, last, medical, media_ok, status) values (fam, left(trim(kid->>'first'), 60), left(coalesce(nullif(trim(kid->>'last'), ''), trim(coalesce(p->>'parent_last', ''))), 60), left(kid->>'medical', 300), coalesce(kid->>'photo_ok', 'true') <> 'false', 'past') returning id into sid; end if;
    foreach gid in array gids loop
      select * into g from event_groups where id = gid and event_id = e.id;
      if g.id is null then continue; end if;
      if g.date is not null and g.date < syd_today() then raise exception '% has already been. Please pick another day.', g.name; end if;
      if exists (select 1 from event_bookings where group_id = g.id and student_id = sid and status in ('paid','pay_at_studio')) then continue; end if;
      -- an unpaid try for the same child and day is replaced by this one, not charged twice
      update event_bookings set status = 'cancelled' where group_id = g.id and student_id = sid and status = 'pending' and ref <> r;
      if g.capacity is not null then
        select (s->>'left')::int into left_ from jsonb_array_elements(event_public(e.slug)->'sessions') s where s->>'id' = g.id::text;
        if coalesce(left_, 0) < 1 then raise exception '% is full. Please pick another day.', g.name; end if;
      end if;
      insert into event_bookings (ref, booking_key, event_id, group_id, family_id, student_id, parent_first, parent_last, mobile, email, child_first, child_last, child_age, medical, photo_ok, amount, status)
      values (r, k, e.id, g.id, fam, sid, left(trim(p->>'parent_first'), 60), left(trim(coalesce(p->>'parent_last', '')), 60), left(p->>'mobile', 20), left(lower(trim(p->>'email')), 120),
        left(trim(kid->>'first'), 60), left(trim(coalesce(kid->>'last', '')), 60), age, left(kid->>'medical', 300), coalesce(kid->>'photo_ok', 'true') <> 'false', g.fee,
        case when pay and g.fee > 0 then 'pending' else 'pay_at_studio' end);
      if not (pay and g.fee > 0) then insert into event_entries (event_id, group_id, student_id, costume_status) values (e.id, g.id, sid, 'none') on conflict do nothing; end if;
      tot := tot + g.fee; n := n + 1;
    end loop;
  end loop;
  if n = 0 then raise exception 'Those days are already booked.'; end if;
  return jsonb_build_object('ok', true, 'ref', r, 'total', tot, 'count', n, 'pay', pay and tot > 0);
end $$;

-- The payment page for a booking. Two taps at once get the same try and expiry, so Stripe's idempotency key makes them one page.
create or replace function public.checkout_get(p_ref text) returns jsonb language plpgsql security definer set search_path = public as $$
declare c private.event_checkouts; till timestamptz;
begin
  select min(held_until) into till from event_bookings where ref = p_ref and status = 'pending';
  if till is null or till <= now() then return jsonb_build_object('state', 'gone'); end if; -- its places have been given back
  insert into private.event_checkouts (ref) values (p_ref) on conflict (ref) do nothing;
  select * into c from private.event_checkouts where ref = p_ref for update;
  if c.url is not null and c.expires_at > now() + interval '1 minute' then return jsonb_build_object('state', 'open', 'url', c.url); end if;
  if c.url is not null or c.expires_at is null or c.expires_at < now() + interval '31 minutes' then
    if c.tries >= 5 then return jsonb_build_object('state', 'gone'); end if;
    update private.event_checkouts set url = null, session = null, tries = tries + 1, expires_at = date_trunc('second', now()) + interval '33 minutes' where ref = p_ref returning * into c;
  end if;
  return jsonb_build_object('state', 'new', 'try', c.tries, 'expires', extract(epoch from c.expires_at)::bigint);
end $$;
create or replace function public.checkout_put(p_ref text, p_try int, p_session text, p_url text) returns void language sql security definer set search_path = public as $$
  update private.event_checkouts set session = p_session, url = p_url where ref = p_ref and tries = p_try;
  update event_bookings set stripe_session = p_session, held_until = (select expires_at + interval '2 minutes' from private.event_checkouts where ref = p_ref) where ref = p_ref and status = 'pending';
$$;
-- what the page may say after Stripe sends the family back: only what the database knows
create or replace function public.event_booking_status(p_ref text) returns text language sql stable security definer set search_path = public as $$
  select case when bool_or(status = 'pending') then 'pending' when bool_or(status = 'paid') then 'paid' when bool_or(status = 'pay_at_studio') then 'studio' else 'none' end
  from event_bookings where ref = upper(p_ref) and length(p_ref) between 8 and 12
$$;
grant execute on function public.event_booking_status(text) to anon, authenticated;

-- after Stripe confirms payment (the pay function, server only): the amount must match; a second payment becomes a refund to-do
drop function if exists public.event_paid(text, text);
create or replace function public.event_paid(p_ref text, p_session text, p_cents bigint) returns int language plpgsql security definer set search_path = public as $$
declare n int; owed bigint; fid uuid; was text; note text;
begin
  perform 1 from event_bookings where ref = p_ref order by id for update;
  select round(sum(amount) * 100) into owed from event_bookings where ref = p_ref and status = 'pending';
  select family_id, stripe_session into fid, was from event_bookings where ref = p_ref order by (status = 'paid') desc limit 1;
  if owed is not null and owed = p_cents then
    update event_bookings set status = 'paid', paid_at = now(), stripe_session = p_session where ref = p_ref and status = 'pending';
    get diagnostics n = row_count;
    insert into event_entries (event_id, group_id, student_id, costume_status, paid)
      select event_id, group_id, student_id, 'none', true from event_bookings where ref = p_ref and status = 'paid' and student_id is not null
      on conflict (group_id, student_id) do update set paid = true;
    return n;
  end if;
  if exists (select 1 from event_bookings where ref = p_ref and status = 'paid' and stripe_session = p_session) then return 0; end if; -- Stripe telling us again
  note := 'Card payment to check: refund or match booking ' || p_ref || ' ($' || round(p_cents / 100.0, 2) || ' paid, ' || case when owed is null then 'nothing was owing' else '$' || round(owed / 100.0, 2) || ' was owing' end || '). Stripe ' || right(p_session, 12);
  if not exists (select 1 from tasks where title = note) then insert into tasks (title, due, family_id) values (note, syd_today(), fid); end if;
  return 0;
end $$;
do $$ declare f text; begin
  foreach f in array array['event_paid(text,text,bigint)', 'checkout_get(text)', 'checkout_put(text,int,text,text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

-- ---------- 8. tidy-up: internal functions closed, search paths fixed ----------
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
revoke all on function public.can_approve(text), public.is_owner(), public.is_inbox_staff() from public, anon;
grant execute on function public.can_approve(text), public.is_owner(), public.is_inbox_staff() to authenticated;
alter function public.syd_today() set search_path = public; alter function public.rand_token() set search_path = public; alter function public.year_groups(text) set search_path = public;
alter function public.game_items() set search_path = public; alter function public.game_open(jsonb, text, text) set search_path = public; alter function public.efc_style(text) set search_path = public;
