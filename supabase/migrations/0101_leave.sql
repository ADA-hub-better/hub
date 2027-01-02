-- Staff leave, 2 Jan 2027 (Mark). Every staff member applies in the hub; the checks run here, in the database, so a screen can't skip them.
-- Natasha (settings 'leave' -> approver) is the only person who approves. Passing the checks means "ready for approval", never approved.
-- Sick, carer's and other protected leave skip the notice, clash, balance and cover checks. Family and domestic violence leave is never
-- recorded here: staff get a private way to ask Natasha to call them. Balances are only ever read from Deputy, never worked out or written here.
-- Deputy gets each checked request as awaiting approval, then the decision (the deputy function works through deputy_state = 'queued').
-- Checked by tests/features/leave.test.mjs.

-- ---------- permissions: perm_defaults() has to match PERMS in site/app.js ----------
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"problems.handle":"w--"', '"problems.handle":"w--", "leave.request":"www", "leave.manage":"---"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;

-- ---------- settings: who approves, and the rules ----------
insert into public.settings (key, value) select 'leave', jsonb_build_object(
    'approver', (select id from public.staff where lower(email) = 'natasha@ascendanceacademy.com.au' limit 1),
    'notice_days', 28, 'remind_days', 3, 'divisor', 13, 'camp_days', jsonb_build_array(0, 2, 3), 'stale_days', 35,
    'private_phone', '0468 656 863')
  on conflict (key) do nothing;

create or replace function public.leave_approver() returns uuid language sql stable security definer set search_path = public as $$
  select nullif(value ->> 'approver', '')::uuid from settings where key = 'leave' $$;
create or replace function public.is_leave_approver() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_owner() and public.my_staff_id() = public.leave_approver(), false) $$;
revoke all on function public.leave_approver(), public.is_leave_approver() from public, anon;
grant execute on function public.leave_approver(), public.is_leave_approver() to authenticated;

-- only an owner changes the leave settings (who approves, notice, the accrual divisor)
create or replace function public.settings_leave_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.key = 'leave' and not public.is_owner() then raise exception 'Only an owner can change the leave settings.'; end if;
  return new;
end $$;
revoke all on function public.settings_leave_guard() from public, anon;
create trigger settings_leave_guard before insert or update on public.settings for each row execute function public.settings_leave_guard();

-- ---------- 1. each person's employment: kept apart from the staff table, which every staff member can read ----------
create table public.staff_employment (
  staff_id uuid primary key references public.staff(id) on delete cascade,
  basis text not null default 'casual' check (basis in ('full_time', 'part_time', 'casual')),
  dob date check (dob > '1930-01-01' and dob < '2020-01-01'),
  leave_group text not null default 'teacher' check (leave_group in ('manager', 'teacher', 'other')),
  -- the agreed days: [{"day":0,"start":"09:00","end":"15:00","break":30}], day 0 = Monday
  pattern jsonb not null default '[]' check (jsonb_typeof(pattern) = 'array' and jsonb_array_length(pattern) <= 14),
  agreed_on date,               -- when the written agreement for these days was signed
  deputy_rules jsonb not null default '{}',
  updated_by uuid references public.staff(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.staff_employment enable row level security;
create policy perm_read on public.staff_employment for select to authenticated
  using ((select can_do('leave.manage', 'read')) or (select is_leave_approver()) or ((select is_staff()) and staff_id = (select my_staff_id())));
create policy perm_insert on public.staff_employment for insert to authenticated with check ((select can_do('leave.manage', 'write')));
create policy perm_update on public.staff_employment for update to authenticated using ((select can_do('leave.manage', 'write'))) with check ((select can_do('leave.manage', 'write')));
revoke all on public.staff_employment from anon;
grant select, insert, update on public.staff_employment to authenticated;

create or replace function public.staff_employment_stamp() returns trigger language plpgsql security definer set search_path = public as $$
declare x jsonb;
begin
  for x in select * from jsonb_array_elements(new.pattern) loop
    if not (x ? 'day' and (x ->> 'day') ~ '^[0-6]$' and (x ->> 'start') ~ '^\d\d:\d\d$' and (x ->> 'end') ~ '^\d\d:\d\d$' and (x ->> 'start') < (x ->> 'end')
            and coalesce((x ->> 'break')::int, 0) between 0 and 120) then
      raise exception 'Each agreed day needs a day, a start and a finish time, with the finish after the start.'; end if;
  end loop;
  new.updated_at := now(); new.updated_by := coalesce(public.my_staff_id(), new.updated_by);
  return new;
end $$;
revoke all on function public.staff_employment_stamp() from public, anon, authenticated;
create trigger staff_employment_stamp before insert or update on public.staff_employment for each row execute function public.staff_employment_stamp();

-- ---------- 2. balances, as Deputy Payroll has them after each locked pay run. Only the deputy function (service role) writes ----------
create table public.leave_balances (
  staff_id uuid not null references public.staff(id) on delete cascade,
  kind text not null check (kind in ('annual', 'personal', 'lsl')),
  hours numeric(9,3) not null,
  as_of date,                   -- the pay run the balance comes from
  pulled_at timestamptz not null default now(),
  primary key (staff_id, kind)
);
alter table public.leave_balances enable row level security;
create policy perm_read on public.leave_balances for select to authenticated
  using ((select can_do('leave.manage', 'read')) or (select is_leave_approver()) or ((select is_staff()) and staff_id = (select my_staff_id())));
revoke all on public.leave_balances from anon, authenticated;
grant select on public.leave_balances to authenticated;

-- ---------- 3. key studio dates: a leave request over one of these is flagged (never refused). Editable in the yearly calendar ----------
alter table public.calendar_items add column if not exists leave_check boolean not null default false;
insert into public.calendar_items (title, kind, start_date, end_date, notes, leave_check) values
  ('Staff Training Weekend', 'staff', '2027-01-16', '2027-01-17', 'Leave over these dates is flagged for a closer look.', true),
  ('Grading Prep Session', 'staff', '2027-02-06', null, null, true), ('Grading Prep Session', 'staff', '2027-04-03', null, null, true),
  ('Grading Prep Session', 'staff', '2027-05-15', null, null, true), ('Grading Prep Session', 'staff', '2027-06-26', null, null, true),
  ('Grading Prep Session', 'staff', '2027-08-07', null, null, true), ('Grading Prep Session', 'staff', '2027-09-18', null, null, true),
  ('Grading', 'staff', '2027-03-06', null, null, true), ('Grading', 'staff', '2027-05-01', null, null, true), ('Grading', 'staff', '2027-06-19', null, null, true),
  ('Grading', 'staff', '2027-07-31', null, null, true), ('Grading', 'staff', '2027-09-11', null, null, true), ('Grading', 'staff', '2027-10-23', null, null, true),
  ('Demo Day', 'staff', '2027-05-29', null, null, true), ('Demo Day', 'staff', '2027-12-11', null, null, true);
-- holiday camps: Monday, Wednesday and Thursday (settings leave -> camp_days) in every NSW school holiday period
update public.calendar_items set leave_check = true where kind = 'school';

-- ---------- 4. leave requests ----------
create table public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('LV-' || upper(substr(md5(gen_random_uuid()::text), 1, 6))),
  staff_id uuid not null references public.staff(id) on delete cascade,
  kind text not null check (kind in ('annual', 'unpaid', 'personal', 'carers', 'compassionate', 'parental', 'community')),
  first_day date not null,
  last_day date not null,
  part_from time, part_to time,                               -- part of one day
  note text check (length(note) <= 2000),
  cover text check (length(cover) <= 1000),
  cover_tried boolean not null default false,                 -- tried, and couldn't find anyone
  choice text check (choice in ('unpaid_rest', 'advance')),  -- not enough annual leave: the rest unpaid, or in advance
  reasons jsonb not null default '{}',                        -- the person's reason for each flag they submitted with
  checks jsonb not null default '[]',                         -- the check results when it was sent
  hours numeric(8,2), unpaid_hours numeric(8,2), advance_hours numeric(8,2),
  balance numeric(9,3), balance_as_of date, projected numeric(9,3),
  flags text[] not null default '{}',
  status text not null default 'ready' check (status in ('ready', 'question', 'agreement', 'approved', 'declined', 'cancelled')),
  question text check (length(question) <= 2000), answer text check (length(answer) <= 2000),
  decided_by uuid references public.staff(id) on delete set null, decided_at timestamptz,
  decline_reason text check (length(decline_reason) <= 2000),
  agreement jsonb,                                            -- leave in advance: text, hours, and each signature with its time
  guardian_token text unique,
  cert text check (cert ~ '^leave/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'), -- a medical certificate, added later, in the private 'leave' folder
  deputy_id bigint, deputy_state text not null default 'queued' check (deputy_state in ('none', 'queued', 'sent', 'error')),
  deputy_error text, deputy_at timestamptz,
  notified_at timestamptz, reminded_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (last_day >= first_day and last_day <= first_day + 366),
  check ((part_from is null) = (part_to is null) and (part_from is null or (first_day = last_day and part_from < part_to)))
);
create index leave_requests_days on public.leave_requests (first_day, last_day);
create index leave_requests_staff on public.leave_requests (staff_id);
alter table public.leave_requests enable row level security;
-- the person and Natasha only; everyone else sees "Away" through leave_away(), without the type or reason
create policy perm_read on public.leave_requests for select to authenticated
  using ((select is_leave_approver()) or ((select is_staff()) and staff_id = (select my_staff_id())));
revoke all on public.leave_requests from anon, authenticated;
grant select on public.leave_requests to authenticated;  -- every change goes through the functions below

-- every request, check, decision and change, kept
create table public.leave_history (
  id bigint generated always as identity primary key,
  request_id uuid references public.leave_requests(id) on delete cascade,
  staff_id uuid references public.staff(id) on delete cascade,
  at timestamptz not null default now(),
  by uuid references public.staff(id) on delete set null,
  action text not null,
  detail jsonb
);
alter table public.leave_history enable row level security;
create policy perm_read on public.leave_history for select to authenticated
  using ((select is_leave_approver()) or ((select is_staff()) and staff_id = (select my_staff_id()) and action not like 'private%'));
revoke all on public.leave_history from anon, authenticated;
grant select on public.leave_history to authenticated;

-- ---------- 5. each staff member's record and communication: outcomes in writing, questions, messages ----------
create table public.staff_messages (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  kind text not null default 'message' check (kind in ('leave', 'message', 'private')),
  title text not null check (length(title) between 1 and 200),
  body text check (length(body) <= 4000),
  request_id uuid references public.leave_requests(id) on delete set null,
  from_staff uuid references public.staff(id) on delete set null default public.my_staff_id(),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index staff_messages_staff on public.staff_messages (staff_id, created_at desc);
alter table public.staff_messages enable row level security;
-- a 'private' one is a request for Natasha to call: only she sees it
create policy perm_read on public.staff_messages for select to authenticated
  using ((select is_leave_approver()) or (kind <> 'private' and ((select can_do('leave.manage', 'read')) or ((select is_staff()) and staff_id = (select my_staff_id())))));
create policy perm_insert on public.staff_messages for insert to authenticated
  with check (kind = 'message' and from_staff = (select my_staff_id()) and ((select can_do('leave.manage', 'write')) or (select is_leave_approver())));
-- the person marks their own as read, and nothing else
create policy perm_update on public.staff_messages for update to authenticated using ((select is_staff()) and staff_id = (select my_staff_id())) with check ((select is_staff()) and staff_id = (select my_staff_id()));
create or replace function public.staff_messages_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and tg_op = 'UPDATE' and (to_jsonb(new) - 'read_at') is distinct from (to_jsonb(old) - 'read_at') then raise exception 'A message can''t be changed once it is sent.'; end if;
  return new;
end $$;
revoke all on function public.staff_messages_guard() from public, anon, authenticated;
create trigger staff_messages_guard before update on public.staff_messages for each row execute function public.staff_messages_guard();
revoke all on public.staff_messages from anon;
grant select, insert, update on public.staff_messages to authenticated;

-- ---------- 6. casuals' unavailable dates (also for anyone who isn't available but isn't taking leave). Each goes to Deputy ----------
create table public.staff_unavailable (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade default public.my_staff_id(),
  first_day date not null, last_day date not null,
  part_from time, part_to time,
  note text check (length(note) <= 500),
  cancelled boolean not null default false,
  deputy_id bigint, deputy_state text not null default 'queued' check (deputy_state in ('queued', 'sent', 'error')), deputy_error text, deputy_at timestamptz,
  created_at timestamptz not null default now(),
  check (last_day >= first_day and last_day <= first_day + 366),
  check ((part_from is null) = (part_to is null) and (part_from is null or (first_day = last_day and part_from < part_to)))
);
alter table public.staff_unavailable enable row level security;
create policy perm_read on public.staff_unavailable for select to authenticated
  using ((select is_leave_approver()) or (select can_do('leave.manage', 'read')) or (select can_any('roster.shifts:write', 'roster.submit:write', 'roster.review:write')) or ((select is_staff()) and staff_id = (select my_staff_id())));
create policy perm_insert on public.staff_unavailable for insert to authenticated
  with check ((select can_do('leave.request', 'write')) and staff_id = (select my_staff_id()) and first_day >= syd_today() and deputy_state = 'queued' and deputy_id is null and not cancelled);
-- the person takes one back (cancelled); the rest is for the deputy function
create policy perm_update on public.staff_unavailable for update to authenticated
  using ((select is_staff()) and staff_id = (select my_staff_id()) and not cancelled) with check ((select is_staff()) and staff_id = (select my_staff_id()));
create or replace function public.staff_unavailable_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if (to_jsonb(new) - '{cancelled,deputy_state}'::text[]) is distinct from (to_jsonb(old) - '{cancelled,deputy_state}'::text[]) or not new.cancelled then
    raise exception 'Unavailable dates can only be taken back. Add new ones instead.'; end if;
  new.deputy_state := 'queued';
  return new;
end $$;
revoke all on function public.staff_unavailable_guard() from public, anon, authenticated;
create trigger staff_unavailable_guard before update on public.staff_unavailable for each row execute function public.staff_unavailable_guard();
revoke all on public.staff_unavailable from anon;
grant select, insert, update on public.staff_unavailable to authenticated;

-- ---------- 7. the checks ----------
create or replace function private.leave_protected(k text) returns boolean language sql immutable as $$ select k in ('personal', 'carers', 'compassionate', 'parental', 'community') $$;

/* Hours for one person on one day: their agreed times, or the part of them inside [p_from, p_to]. Public holidays count as not worked. */
create or replace function private.leave_day_hours(p_pattern jsonb, p_day date, p_from time default null, p_to time default null) returns numeric language sql stable set search_path = public as $$
  select coalesce(sum(greatest(0, extract(epoch from (least((x ->> 'end')::time, coalesce(p_to, '23:59')) - greatest((x ->> 'start')::time, coalesce(p_from, '00:00')))) / 3600
      - case when p_from is null then coalesce((x ->> 'break')::int, 0) / 60.0 else 0 end)), 0)
  from jsonb_array_elements(p_pattern) x
  where (x ->> 'day')::int = extract(isodow from p_day)::int - 1
    and not exists (select 1 from calendar_items h where h.kind = 'holiday' and not h.cancelled and p_day between h.start_date and coalesce(h.end_date, h.start_date))
$$;

/* Ordinary hours between two dates (inclusive), leaving out days of approved unpaid leave, for the annual leave that accrues meanwhile. */
create or replace function private.leave_ordinary(p_staff uuid, p_pattern jsonb, p_from date, p_to date) returns numeric language sql stable set search_path = public, private as $$
  select coalesce(sum(case when exists (select 1 from jsonb_array_elements(p_pattern) x where (x ->> 'day')::int = extract(isodow from d)::int - 1)
      and not exists (select 1 from leave_requests u where u.staff_id = p_staff and u.kind = 'unpaid' and u.status = 'approved' and d::date between u.first_day and u.last_day)
    then (select coalesce(sum(greatest(0, extract(epoch from ((x ->> 'end')::time - (x ->> 'start')::time)) / 3600 - coalesce((x ->> 'break')::int, 0) / 60.0)), 0)
          from jsonb_array_elements(p_pattern) x where (x ->> 'day')::int = extract(isodow from d)::int - 1) else 0 end), 0)
  from generate_series(p_from, p_to, interval '1 day') d where p_from <= p_to
$$;

/* Every check, in order. p: kind, first_day, last_day, part_from, part_to, cover, cover_tried, understood, choice, reasons {key: text}, skip (a request's own id).
   Each item: {key, state: pass | fix | flag | choose | unknown, text, reason_needed}. ok = nothing to fix, every choice made, every flag given a reason. */
create or replace function private.leave_eval(p_staff uuid, p jsonb) returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare
  s jsonb := coalesce((select value from settings where key = 'leave'), '{}'); emp staff_employment; k text := p ->> 'kind';
  d1 date; d2 date; pf time; pt time; prot boolean; items jsonb := '[]'; hrs numeric := 0; d date; bal leave_balances; proj numeric; pending numeric;
  short numeric := 0; n int; txt text; dates text; today date := syd_today(); reasons jsonb := coalesce(p -> 'reasons', '{}'); shifts_n int := 0; grp text; other text;
  add_item jsonb; ok boolean := true; stale boolean;
begin
  begin d1 := (p ->> 'first_day')::date; d2 := coalesce(nullif(p ->> 'last_day', '')::date, d1); pf := nullif(p ->> 'part_from', '')::time; pt := nullif(p ->> 'part_to', '')::time;
  exception when others then d1 := null; end;
  select * into emp from staff_employment where staff_id = p_staff;
  prot := private.leave_protected(k);

  -- 1. details complete
  txt := case
    when emp.staff_id is not null and emp.basis = 'casual' then 'casual'
    when k is null or k not in ('annual', 'unpaid', 'personal', 'carers', 'compassionate', 'parental', 'community') then 'Choose the type of leave.'
    when d1 is null then 'Add your first day.'
    when d2 < d1 then 'Your last day is before your first day.'
    when d2 > d1 + 366 then 'A request can cover up to a year.'
    when (pf is null) <> (pt is null) or (pf is not null and (d1 <> d2 or pf >= pt)) then 'For part of a day, pick one day and a start time before the finish time.'
    when not prot and d1 < today then 'Planned leave has to start today or later.'
    when prot and d1 < today - 60 then 'That is more than 60 days ago. Please talk to Natasha.'
    when not prot and coalesce((p ->> 'understood')::boolean, false) is not true then 'Tick the box to say you understand it isn''t approved until you get Natasha''s approval in writing.'
    when emp.staff_id is null or jsonb_array_length(emp.pattern) = 0 then case when prot then null else 'Your agreed days and times aren''t in the hub yet, so the hours can''t be worked out. Natasha has been asked to add them.' end
  end;
  if txt = 'casual' then
    return jsonb_build_object('ok', false, 'casual', true, 'items', jsonb_build_array(jsonb_build_object('key', 'details', 'state', 'fix',
      'text', 'As a casual you don''t have paid leave. Use the unavailable dates form instead, and Natasha will see it on the roster.')));
  end if;
  items := items || jsonb_build_object('key', 'details', 'state', case when txt is null then 'pass' else 'fix' end, 'text', coalesce(txt, 'All the details are there.'));
  if txt is not null then return jsonb_build_object('ok', false, 'items', items); end if;

  -- 2. the right hours: only their agreed days, at their real length, without public holidays
  if emp.staff_id is not null then
    for d in select x::date from generate_series(d1, d2, interval '1 day') x loop hrs := hrs + private.leave_day_hours(emp.pattern, d, pf, pt); end loop;
  end if;
  if prot and hrs = 0 then -- sick on a day outside their agreed days, such as an extra shift: the rostered hours that day, or Natasha confirms them
    select coalesce(sum(extract(epoch from (least(sh.end_time, coalesce(pt, '23:59')) - greatest(sh.start_time, coalesce(pf, '00:00')))) / 3600), 0) into hrs
      from shifts sh where sh.staff_id = p_staff and sh.date between d1 and d2 and sh.status in ('approved', 'published') and not coalesce(sh.removing, false) and (pf is null or (sh.start_time < pt and pf < sh.end_time));
  end if;
  hrs := round(hrs, 2);
  if prot and hrs = 0 then
    items := items || jsonb_build_object('key', 'hours', 'state', 'unknown', 'text', 'These aren''t your usual days and you weren''t rostered, so Natasha will confirm the hours.');
  elsif emp.staff_id is null or jsonb_array_length(emp.pattern) = 0 then
    items := items || jsonb_build_object('key', 'hours', 'state', 'unknown', 'text', 'Your agreed days aren''t in the hub yet, so Natasha will confirm the hours.');
  elsif hrs = 0 then
    items := items || jsonb_build_object('key', 'hours', 'state', 'fix', 'text', 'None of these days are days you normally work, so there''s no leave to take. If you won''t be available, use the unavailable dates form.');
    return jsonb_build_object('ok', false, 'items', items, 'hours', 0);
  else
    items := items || jsonb_build_object('key', 'hours', 'state', 'pass', 'text', trim_scale(hrs) || ' hours, counting only the days you normally work.');
  end if;

  -- 3. enough annual leave by the start date (read from Deputy, never guessed)
  if not prot then
    select * into bal from leave_balances where staff_id = p_staff and kind = 'annual';
    stale := bal.staff_id is null or bal.as_of is null or bal.as_of < today - coalesce((s ->> 'stale_days')::int, 35);
    if stale then
      items := items || jsonb_build_object('key', 'balance', 'state', 'unknown', 'text', case when bal.staff_id is null then 'Your leave balance hasn''t come through from Deputy yet, so it can''t be checked. Natasha will check it.'
        else 'Your leave balance was last updated ' || to_char(bal.as_of, 'FMDD FMMonth') || ', which may be out of date. Natasha will check it.' end);
    else
      select coalesce(sum(r.hours), 0) into pending from leave_requests r where r.staff_id = p_staff and r.kind = 'annual' and r.status in ('approved', 'agreement') and r.last_day > bal.as_of and r.id::text is distinct from p ->> 'skip';
      proj := round(bal.hours + private.leave_ordinary(p_staff, emp.pattern, bal.as_of + 1, d1 - 1) / coalesce((s ->> 'divisor')::numeric, 13) - pending, 2);
      if k = 'annual' then
        short := greatest(0, round(hrs - proj, 2));
        if short = 0 then
          items := items || jsonb_build_object('key', 'balance', 'state', 'pass', 'text', 'You''ll have about ' || trim_scale(proj) || ' hours of annual leave by then, and this needs ' || trim_scale(hrs) || '.');
        elsif p ->> 'choice' in ('unpaid_rest', 'advance') then
          items := items || jsonb_build_object('key', 'balance', 'state', 'flag', 'text', 'You''ll have about ' || trim_scale(proj) || ' hours by then and this needs ' || trim_scale(hrs) || '. You''ve asked for the other ' || trim_scale(short) || ' hours ' || case p ->> 'choice' when 'advance' then 'as leave in advance.' else 'unpaid.' end);
        else
          items := items || jsonb_build_object('key', 'balance', 'state', 'choose', 'text', 'You''ll have about ' || trim_scale(proj) || ' hours of annual leave by then, and this request needs ' || trim_scale(hrs) || '. You can shorten your dates, ask for the remaining ' || trim_scale(short) || ' hours unpaid, or ask for leave in advance.');
          ok := false;
        end if;
      end if;
    end if;
  end if;

  -- 4. annual leave first
  if k = 'unpaid' and proj is not null and proj >= 1 then
    if coalesce(reasons ->> 'annual_first', '') = '' then ok := false; end if;
    items := items || jsonb_build_object('key', 'annual_first', 'state', 'flag', 'reason_needed', true,
      'text', 'You''ll have about ' || trim_scale(proj) || ' hours of annual leave by then. We ask that annual leave is used first. You can switch this to annual leave, or keep it unpaid and tell us why.');
  end if;

  if not prot then
    -- 5. notice
    if d1 < today + coalesce((s ->> 'notice_days')::int, 28) then
      if coalesce(reasons ->> 'notice', '') = '' then ok := false; end if;
      items := items || jsonb_build_object('key', 'notice', 'state', 'flag', 'reason_needed', true, 'text', 'This is less than 4 weeks away. You can change the dates, or send it with a reason.');
    else items := items || jsonb_build_object('key', 'notice', 'state', 'pass', 'text', 'More than 4 weeks'' notice.'); end if;

    -- 6. clashes: key studio dates (camps are the set weekdays in school holidays), and others away
    select string_agg(distinct x, ', ') into dates from (
      select c.title || ' ' || to_char(g::date, 'FMDy FMDD FMMon') x from calendar_items c, generate_series(greatest(c.start_date, d1), least(coalesce(c.end_date, c.start_date), d2), interval '1 day') g
      where c.leave_check and not c.cancelled and c.start_date <= d2 and coalesce(c.end_date, c.start_date) >= d1
        and (c.kind <> 'school' or (s -> 'camp_days') @> to_jsonb(extract(isodow from g)::int - 1))
        and private.leave_day_hours(emp.pattern, g::date, pf, pt) > 0) q;
    select coalesce(leave_group, 'teacher') into grp from staff_employment where staff_id = p_staff;
    select string_agg(distinct to_char(g::date, 'FMDy FMDD FMMon'), ', ' order by to_char(g::date, 'FMDy FMDD FMMon')) into other
      from leave_requests r join staff_employment e on e.staff_id = r.staff_id, generate_series(greatest(r.first_day, d1), least(r.last_day, d2), interval '1 day') g
      where r.staff_id <> p_staff and r.status in ('ready', 'question', 'agreement', 'approved') and r.first_day <= d2 and r.last_day >= d1
        and e.leave_group = grp and grp in ('manager', 'teacher') and not private.leave_protected(r.kind) and r.id::text is distinct from p ->> 'skip';
    if dates is not null then
      if coalesce(reasons ->> 'clash', '') = '' then ok := false; end if;
      items := items || jsonb_build_object('key', 'clash', 'state', 'flag', 'reason_needed', true, 'text', 'This includes ' || dates || '. You can change your dates, or send it with a reason.');
    end if;
    if other is not null then
      if coalesce(reasons ->> 'away', '') = '' then ok := false; end if;
      items := items || jsonb_build_object('key', 'away', 'state', 'flag', 'reason_needed', true,
        'text', case grp when 'manager' then 'The other studio manager is already away or has asked for ' || other || '. Only one manager can be away at a time, so please choose other dates, or send it with a reason.'
                           else 'Another teacher is already away or has asked for ' || other || '. Only one teacher can be away at a time, so please choose other dates, or send it with a reason.' end);
    end if;
    if dates is null and other is null then items := items || jsonb_build_object('key', 'clash', 'state', 'pass', 'text', 'No clashes with key studio dates or other leave.'); end if;

    -- 7. cover for any rostered shifts
    select count(*) into shifts_n from shifts sh where sh.staff_id = p_staff and sh.date between d1 and d2 and sh.status in ('approved', 'published') and not coalesce(sh.removing, false)
      and (pf is null or (sh.start_time < pt and pf < sh.end_time));
    if shifts_n = 0 then items := items || jsonb_build_object('key', 'cover', 'state', 'pass', 'text', 'No rostered shifts in these dates yet.');
    elsif coalesce(btrim(p ->> 'cover'), '') <> '' then items := items || jsonb_build_object('key', 'cover', 'state', 'pass', 'text', shifts_n || ' shift' || case when shifts_n = 1 then '' else 's' end || ' affected, with a cover plan.');
    elsif coalesce((p ->> 'cover_tried')::boolean, false) then items := items || jsonb_build_object('key', 'cover', 'state', 'flag', 'text', shifts_n || ' shift' || case when shifts_n = 1 then '' else 's' end || ' affected. You tried and couldn''t find cover.');
    else ok := false; items := items || jsonb_build_object('key', 'cover', 'state', 'fix', 'text', 'You''re rostered on ' || shifts_n || ' shift' || case when shifts_n = 1 then '' else 's' end || ' in these dates. Suggest who could cover, or tick that you tried and couldn''t find anyone.');
    end if;
  else
    -- protected leave: no notice, clash, balance or cover checks. If it leaves no manager available, Natasha is told.
    select leave_group into grp from staff_employment where staff_id = p_staff;
    if grp = 'manager' and exists (select 1 from leave_requests r join staff_employment e on e.staff_id = r.staff_id where r.staff_id <> p_staff and e.leave_group = 'manager'
        and r.status in ('approved', 'agreement') and r.first_day <= d2 and r.last_day >= d1) then
      items := items || jsonb_build_object('key', 'no_manager', 'state', 'flag', 'text', 'The other studio manager is also away then. Natasha will be told.');
    end if;
  end if;

  ok := ok and not exists (select 1 from jsonb_array_elements(items) i where i ->> 'state' = 'fix');
  return jsonb_build_object('ok', ok, 'items', items, 'hours', case when (emp.staff_id is null or jsonb_array_length(emp.pattern) = 0) and hrs = 0 then null when prot and hrs = 0 then null else hrs end,
    'balance', bal.hours, 'balance_as_of', bal.as_of, 'projected', proj, 'short', short, 'shifts', shifts_n, 'protected', prot,
    'flags', coalesce((select jsonb_agg(i ->> 'key') from jsonb_array_elements(items) i where i ->> 'state' in ('flag', 'unknown')), '[]'));
end $$;
revoke all on function private.leave_protected(text), private.leave_day_hours(jsonb, date, time, time), private.leave_ordinary(uuid, jsonb, date, date), private.leave_eval(uuid, jsonb) from public, anon, authenticated;

-- ---------- 8. what staff call ----------
create or replace function private.leave_log(p_req uuid, p_staff uuid, p_action text, p_detail jsonb default null) returns void language sql security definer set search_path = public as $$
  insert into leave_history (request_id, staff_id, by, action, detail) values (p_req, p_staff, my_staff_id(), p_action, p_detail) $$;
create or replace function private.leave_note(p_staff uuid, p_req uuid, p_title text, p_body text) returns void language sql security definer set search_path = public as $$
  insert into staff_messages (staff_id, kind, title, body, request_id, from_staff) values (p_staff, 'leave', left(p_title, 200), left(p_body, 4000), p_req, my_staff_id()) $$;
revoke all on function private.leave_log(uuid, uuid, text, jsonb), private.leave_note(uuid, uuid, text, text) from public, anon, authenticated;

/* Run the checks without saving anything, so the form can show each one as they fill it in. */
create or replace function public.leave_check(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public, private as $$
begin
  if not can_do('leave.request', 'write') then raise exception 'Your access doesn''t include asking for leave.'; end if;
  return private.leave_eval(my_staff_id(), p);
end $$;

/* Send a request. It is only saved once nothing needs fixing, so Natasha only ever sees complete, checked requests. */
create or replace function public.leave_submit(p jsonb) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare me uuid := my_staff_id(); r jsonb; id uuid; rf text; k text := p ->> 'kind'; adv numeric; dob date;
begin
  if not can_do('leave.request', 'write') then raise exception 'Your access doesn''t include asking for leave.'; end if;
  r := private.leave_eval(me, p);
  if not (r ->> 'ok')::boolean then return r; end if;
  if (select count(*) from leave_requests where staff_id = me and created_at > now() - interval '1 hour') >= 10 then raise exception 'That''s a lot of requests at once. Please talk to Natasha.'; end if;
  adv := case when p ->> 'choice' = 'advance' and k = 'annual' then (r ->> 'short')::numeric end;
  insert into leave_requests (staff_id, kind, first_day, last_day, part_from, part_to, note, cover, cover_tried, choice, reasons, checks, hours, unpaid_hours, advance_hours, balance, balance_as_of, projected, flags, status, deputy_state)
  values (me, k, (p ->> 'first_day')::date, coalesce(nullif(p ->> 'last_day', '')::date, (p ->> 'first_day')::date), nullif(p ->> 'part_from', '')::time, nullif(p ->> 'part_to', '')::time,
    left(p ->> 'note', 2000), left(p ->> 'cover', 1000), coalesce((p ->> 'cover_tried')::boolean, false), case when k = 'annual' and (r ->> 'short')::numeric > 0 then p ->> 'choice' end,
    coalesce((select jsonb_object_agg(key, left(value #>> '{}', 500)) from jsonb_each(coalesce(p -> 'reasons', '{}')) where key in ('annual_first', 'notice', 'clash', 'away') and coalesce(value #>> '{}', '') <> ''), '{}'),
    r -> 'items', (r ->> 'hours')::numeric, case when p ->> 'choice' = 'unpaid_rest' and k = 'annual' then (r ->> 'short')::numeric end, adv,
    (r ->> 'balance')::numeric, (r ->> 'balance_as_of')::date, (r ->> 'projected')::numeric, array(select jsonb_array_elements_text(r -> 'flags')), 'ready', 'queued')
  returning leave_requests.id, ref into id, rf;
  perform private.leave_log(id, me, 'sent', jsonb_build_object('checks', r -> 'items'));
  perform private.leave_note(me, id, 'Leave request ' || rf || ' sent',
    case when private.leave_protected(k) then 'Thanks for letting us know. Natasha has it. If you have a certificate, you can add it to the request any time.'
         else 'This meets our leave rules and has gone to Natasha for approval. It isn''t approved until you hear from her in writing.' end);
  return r || jsonb_build_object('id', id, 'ref', rf, 'saved', true);
end $$;

/* The person answers Natasha's question, changes their cover plan, or takes back a request (approved ones too). */
create or replace function public.leave_answer(p_id uuid, p_answer text) returns void language plpgsql security definer set search_path = public, private as $$
declare r leave_requests;
begin
  select * into r from leave_requests where id = p_id and staff_id = my_staff_id() for update;
  if r.id is null or r.status <> 'question' then raise exception 'There''s no question waiting on this request.'; end if;
  if coalesce(btrim(p_answer), '') = '' then raise exception 'Write your answer first.'; end if;
  update leave_requests set answer = left(p_answer, 2000), status = 'ready', notified_at = null, updated_at = now() where id = p_id;
  perform private.leave_log(p_id, r.staff_id, 'answered', jsonb_build_object('answer', left(p_answer, 2000)));
end $$;

create or replace function public.leave_cancel(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare r leave_requests;
begin
  select * into r from leave_requests where id = p_id for update;
  if r.id is null or not (r.staff_id = my_staff_id() or is_leave_approver()) then raise exception 'Request not found.'; end if;
  if r.status in ('declined', 'cancelled') then raise exception 'This request is already closed.'; end if;
  update leave_requests set status = 'cancelled', deputy_state = case when r.deputy_id is null and r.deputy_state <> 'sent' then 'none' else 'queued' end, updated_at = now() where id = p_id;
  perform private.leave_log(p_id, r.staff_id, 'cancelled', jsonb_build_object('was', r.status));
  perform private.leave_note(r.staff_id, p_id, 'Leave request ' || r.ref || ' cancelled', 'This request has been cancelled' || case when r.status = 'approved' then ', so you''re back on the roster for those days.' else '.' end);
end $$;

/* A medical certificate added after the event (sick or carer's leave), in the private 'leave' folder. */
create or replace function public.leave_add_cert(p_id uuid, p_path text) returns void language plpgsql security definer set search_path = public, private as $$
declare r leave_requests;
begin
  select * into r from leave_requests where id = p_id and staff_id = my_staff_id();
  if r.id is null then raise exception 'Request not found.'; end if;
  if p_path !~ ('^leave/' || r.staff_id || '/[A-Za-z0-9._-]{1,80}$') then raise exception 'That file is in the wrong place.'; end if;
  update leave_requests set cert = p_path, updated_at = now() where id = p_id;
  perform private.leave_log(p_id, r.staff_id, 'certificate');
end $$;

/* Family and domestic violence leave: nothing about it is collected. Natasha gets a private note to call this person, seen by her only. */
create or replace function public.leave_private_contact() returns text language plpgsql security definer set search_path = public, private as $$
declare me uuid := my_staff_id();
begin
  if me is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from staff_messages where staff_id = me and kind = 'private' and created_at > now() - interval '10 minutes') then return coalesce((select value ->> 'private_phone' from settings where key = 'leave'), ''); end if;
  insert into staff_messages (staff_id, kind, title, body, from_staff) values (me, 'private', 'Please call ' || (select name from staff where id = me) || ' privately', 'They asked to talk to you privately about leave. Nothing else was recorded.', me);
  insert into leave_history (staff_id, by, action) values (me, me, 'private_contact');
  return coalesce((select value ->> 'private_phone' from settings where key = 'leave'), '');
end $$;

-- ---------- 9. Natasha decides ----------
/* approve | decline (reason needed) | question. Leave in advance is approved only once the agreement is signed by both (and a guardian under 18). */
create or replace function public.leave_decide(p_id uuid, p_decision text, p_text text default null) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare r leave_requests; e staff_employment; minor boolean; txt text; ag jsonb;
begin
  if not is_leave_approver() then raise exception 'Only Natasha approves leave.'; end if;
  select * into r from leave_requests where id = p_id for update;
  if r.id is null then raise exception 'Request not found.'; end if;
  if r.status not in ('ready', 'question') then raise exception 'This request has already been decided.'; end if;
  select * into e from staff_employment where staff_id = r.staff_id;
  if p_decision = 'question' then
    if coalesce(btrim(p_text), '') = '' then raise exception 'Write your question first.'; end if;
    update leave_requests set status = 'question', question = left(p_text, 2000), answer = null, updated_at = now() where id = p_id;
    perform private.leave_log(p_id, r.staff_id, 'question', jsonb_build_object('question', left(p_text, 2000)));
    perform private.leave_note(r.staff_id, p_id, 'Natasha has a question about ' || r.ref, left(p_text, 2000));
    return jsonb_build_object('status', 'question');
  elsif p_decision = 'decline' then
    if coalesce(btrim(p_text), '') = '' then raise exception 'Give a reason for declining.'; end if;
    update leave_requests set status = 'declined', decline_reason = left(p_text, 2000), decided_by = my_staff_id(), decided_at = now(), deputy_state = 'queued', updated_at = now() where id = p_id;
    perform private.leave_log(p_id, r.staff_id, 'declined', jsonb_build_object('reason', left(p_text, 2000)));
    perform private.leave_note(r.staff_id, p_id, 'Leave request ' || r.ref || ' declined', 'Natasha has declined this request: ' || left(p_text, 2000));
    return jsonb_build_object('status', 'declined');
  elsif p_decision = 'approve' then
    if r.advance_hours > 0 then
      minor := e.dob is not null and e.dob > (r.first_day - interval '18 years')::date;
      txt := format('Leave in advance agreement (Fitness Industry Award 2020, clause 21.4). %s will take %s hours of paid annual leave in advance, starting %s. '
        'If their employment ends before they have earned the leave taken in advance, the amount not yet earned will be deducted from their final pay.',
        (select name from staff where id = r.staff_id), trim_scale(r.advance_hours), to_char(r.first_day, 'FMDD FMMonth YYYY'));
      ag := jsonb_build_object('text', txt, 'hours', r.advance_hours, 'start', r.first_day, 'needs_guardian', minor, 'staff_signed', null, 'owner_signed', now(), 'owner', my_staff_id(), 'guardian_signed', null, 'guardian_name', null);
      update leave_requests set status = 'agreement', agreement = ag, guardian_token = case when minor then rand_token() end, decided_by = my_staff_id(), decided_at = now(), updated_at = now() where id = p_id;
      perform private.leave_log(p_id, r.staff_id, 'agreement', ag);
      perform private.leave_note(r.staff_id, p_id, 'Leave in advance: please sign the agreement for ' || r.ref,
        'Natasha has agreed to ' || trim_scale(r.advance_hours) || ' hours of leave in advance. It is approved once you' || case when minor then ' and your parent or guardian' else '' end || ' sign the agreement in the hub.');
      return jsonb_build_object('status', 'agreement', 'needs_guardian', minor);
    end if;
    update leave_requests set status = 'approved', decided_by = my_staff_id(), decided_at = now(), deputy_state = 'queued', updated_at = now() where id = p_id;
    perform private.leave_log(p_id, r.staff_id, 'approved');
    perform private.leave_note(r.staff_id, p_id, 'Leave request ' || r.ref || ' approved',
      'Natasha has approved your ' || replace(r.kind, '_', ' ') || ' leave from ' || to_char(r.first_day, 'FMDy FMDD FMMonth') || ' to ' || to_char(r.last_day, 'FMDy FMDD FMMonth') || coalesce(' (' || trim_scale(r.hours) || ' hours)', '') || '.');
    return jsonb_build_object('status', 'approved');
  end if;
  raise exception 'Approve, decline or ask a question.';
end $$;

/* Signing a leave in advance agreement: the person in the hub, a parent or guardian through their link. Approved once everyone has signed. */
create or replace function private.leave_agreement_done(p_id uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare r leave_requests;
begin
  select * into r from leave_requests where id = p_id;
  if r.status = 'agreement' and r.agreement ->> 'staff_signed' is not null and r.agreement ->> 'owner_signed' is not null and (not (r.agreement ->> 'needs_guardian')::boolean or r.agreement ->> 'guardian_signed' is not null) then
    update leave_requests set status = 'approved', guardian_token = null, deputy_state = 'queued', updated_at = now() where id = p_id;
    perform private.leave_log(p_id, r.staff_id, 'approved', jsonb_build_object('signed', true));
    insert into staff_messages (staff_id, kind, title, body, request_id, from_staff) values (r.staff_id, 'leave', 'Leave request ' || r.ref || ' approved',
      'Your leave in advance agreement is signed and your leave from ' || to_char(r.first_day, 'FMDy FMDD FMMonth') || ' is approved. The signed copy is kept with your records.', p_id, r.decided_by);
  end if;
end $$;
revoke all on function private.leave_agreement_done(uuid) from public, anon, authenticated;
create or replace function public.leave_sign(p_id uuid, p_name text) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare r leave_requests;
begin
  select * into r from leave_requests where id = p_id and staff_id = my_staff_id() for update;
  if r.id is null or r.status <> 'agreement' then raise exception 'There''s no agreement waiting for you to sign.'; end if;
  if lower(btrim(p_name)) <> lower(btrim((select name from staff where id = r.staff_id))) then raise exception 'Type your full name as it is in the hub to sign.'; end if;
  update leave_requests set agreement = agreement || jsonb_build_object('staff_signed', now(), 'staff_name', btrim(p_name)) where id = p_id;
  perform private.leave_log(p_id, r.staff_id, 'signed');
  perform private.leave_agreement_done(p_id);
  return jsonb_build_object('status', (select status from leave_requests where id = p_id), 'guardian_link', case when (r.agreement ->> 'needs_guardian')::boolean then r.guardian_token end);
end $$;
create or replace function public.leave_guardian_get(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('text', r.agreement ->> 'text', 'staff', (select split_part(name, ' ', 1) from staff where id = r.staff_id), 'signed', r.agreement ->> 'guardian_signed' is not null)
  from leave_requests r where r.guardian_token = p_token and length(p_token) = 64 and r.status = 'agreement' $$;
create or replace function public.leave_guardian_sign(p_token text, p_name text) returns boolean language plpgsql security definer set search_path = public, private as $$
declare r leave_requests;
begin
  select * into r from leave_requests where guardian_token = p_token and length(p_token) = 64 and status = 'agreement' for update;
  if r.id is null then raise exception 'This link has already been used or has expired.'; end if;
  if length(btrim(coalesce(p_name, ''))) < 3 then raise exception 'Type your full name to sign.'; end if;
  update leave_requests set agreement = agreement || jsonb_build_object('guardian_signed', now(), 'guardian_name', left(btrim(p_name), 120)) where id = r.id;
  insert into leave_history (request_id, staff_id, action, detail) values (r.id, r.staff_id, 'guardian_signed', jsonb_build_object('name', left(btrim(p_name), 120)));
  perform private.leave_agreement_done(r.id);
  return true;
end $$;

-- ---------- 10. the management calendar: each manager's working days, and everyone's time away as "Away" only ----------
create or replace function public.leave_away(p_from date, p_to date) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := my_staff_id(); mine text;
begin
  select leave_group into mine from staff_employment where staff_id = me;
  if not (is_leave_approver() or mine = 'manager') then raise exception 'The management calendar is for Natasha and the studio managers.'; end if;
  if p_to < p_from or p_to > p_from + 400 then raise exception 'Pick up to a year.'; end if;
  return jsonb_build_object(
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'me', s.id = me, 'days', (select coalesce(jsonb_agg(distinct (x ->> 'day')::int), '[]') from jsonb_array_elements(e.pattern) x)) order by s.name)
      from staff s join staff_employment e on e.staff_id = s.id where e.leave_group = 'manager' and s.active), '[]'),
    'away', coalesce((select jsonb_agg(jsonb_build_object('staff_id', r.staff_id, 'from', greatest(r.first_day, p_from), 'to', least(r.last_day, p_to),
        'confirmed', r.status = 'approved', 'part', r.part_from is not null) order by r.first_day)
      from leave_requests r join staff_employment e on e.staff_id = r.staff_id where e.leave_group = 'manager' and r.status in ('ready', 'question', 'agreement', 'approved') and r.first_day <= p_to and r.last_day >= p_from), '[]'),
    'dates', coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'from', c.start_date, 'to', coalesce(c.end_date, c.start_date), 'kind', c.kind) order by c.start_date)
      from calendar_items c where c.leave_check and not c.cancelled and c.start_date <= p_to and coalesce(c.end_date, c.start_date) >= p_from), '[]'));
end $$;

revoke all on function public.leave_check(jsonb), public.leave_submit(jsonb), public.leave_answer(uuid, text), public.leave_cancel(uuid), public.leave_add_cert(uuid, text),
  public.leave_private_contact(), public.leave_decide(uuid, text, text), public.leave_sign(uuid, text), public.leave_away(date, date), public.leave_guardian_get(text), public.leave_guardian_sign(text, text) from public, anon;
grant execute on function public.leave_check(jsonb), public.leave_submit(jsonb), public.leave_answer(uuid, text), public.leave_cancel(uuid), public.leave_add_cert(uuid, text),
  public.leave_private_contact(), public.leave_decide(uuid, text, text), public.leave_sign(uuid, text), public.leave_away(date, date) to authenticated;
grant execute on function public.leave_guardian_get(text), public.leave_guardian_sign(text, text) to anon, authenticated;

-- ---------- 11. certificates: a private folder, each person only their own, Natasha all ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('leave', 'leave', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
  on conflict (id) do nothing;
create policy leave_own_insert on storage.objects for insert to authenticated with check (bucket_id = 'leave' and (storage.foldername(name))[1] = (select my_staff_id())::text);
create policy leave_read on storage.objects for select to authenticated using (bucket_id = 'leave' and ((storage.foldername(name))[1] = (select my_staff_id())::text or (select is_leave_approver())));
