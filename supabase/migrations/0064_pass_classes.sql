-- Class pass families pick the rest of their week, 30 Dec 2026. After booking (and paying), or from their own private link (/pass/?t=...), they tap the other
-- classes for each child's age in the seven days. Each one holds a spot, shows on that day's roll and goes in the program's GHL calendar.
-- A pick belongs to the website booking until staff book the pass, then to the pass itself.
alter table public.pass_requests add column if not exists plan_token text;
alter table public.trials add column if not exists plan_token text;
create index if not exists pass_requests_plan on public.pass_requests (plan_token) where plan_token is not null;
create index if not exists trials_plan on public.trials (plan_token) where plan_token is not null;

create table public.pass_picks (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.pass_requests(id) on delete cascade,
  trial_id uuid references public.trials(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  date date not null, created_at timestamptz not null default now(),
  check (num_nonnulls(request_id, trial_id) = 1)
);
create unique index pass_picks_once on public.pass_picks (coalesce(trial_id, request_id), class_id, date);
create index pass_picks_day on public.pass_picks (class_id, date);
alter table public.pass_picks enable row level security;
create policy perm_read on public.pass_picks for select to authenticated using ((select public.is_staff())); -- changed only by the functions below
revoke insert, update, delete, truncate on public.pass_picks from anon, authenticated; revoke all on public.pass_picks from anon;

-- each child on a 7-day pass, whether staff have booked it yet or not. on: they can pick. pay: not paid yet. wait: staff are finding a class first.
create view private.pass_kids as
  select t.id key, t.id trial_id, null::uuid request_id, t.plan_token token, s.first, coalesce(nullif(s.school_year, ''), (select r.school_year from public.pass_requests r where r.trial_id = t.id limit 1)) yr,
    t.first_class_id class_id, t.pass_start d, t.pass_end till, t.created_at at, t.status <> 'not_joining' live, case when t.status = 'not_joining' then 'off' when t.pass_end < public.syd_today() then 'over' else 'on' end state
  from public.trials t join public.students s on s.id = t.student_id where t.pass_end > t.pass_start
  union all
  select r.id, null, r.id, r.plan_token, r.child_first, r.school_year, r.class_id, r.start_date, r.start_date + 6, r.created_at, r.status = 'new' and not r.wait and r.start_date is not null and r.pay_status is distinct from 'pending',
    case when r.status <> 'new' then 'off' when r.wait or r.start_date is null then 'wait' when r.pay_status = 'pending' then 'pay' when r.start_date + 6 < public.syd_today() then 'over' else 'on' end
  from public.pass_requests r where r.kind = 'pass' and r.trial_id is null;
revoke all on private.pass_kids from public, anon, authenticated;

-- spots left in a class on a day: extra pass classes and website passes not booked in yet count too
create or replace function public.trial_spots(p_class uuid, p_day date) returns int language sql stable security definer set search_path = public, private as $$
  select c.capacity
    - (select count(distinct e.student_id) from enrolments e join students s on s.id = e.student_id where e.class_id = c.id and e.start_date <= p_day and (e.end_date is null or e.end_date >= p_day) and s.status in ('active', 'cancelling', 'hold'))::int
    - (select count(*) from trials t where t.first_class_id = c.id and t.pass_start = p_day and t.status <> 'not_joining')::int
    - (select count(*) from makeups m where m.booked_class_id = c.id and m.booked_date = p_day and m.status = 'booked')::int
    - (select count(*) from pass_requests r where r.class_id = c.id and r.start_date = p_day and r.status = 'new' and (r.kind = 'one' or (r.trial_id is null and not r.wait and r.pay_status is distinct from 'pending')))::int
    - (select count(*) from pass_picks p join pass_kids k on k.key = coalesce(p.trial_id, p.request_id) where p.class_id = c.id and p.date = p_day and k.live
        and not exists (select 1 from trials t join enrolments e on e.student_id = t.student_id where t.id = p.trial_id and e.class_id = p.class_id and e.start_date <= p_day and (e.end_date is null or e.end_date >= p_day)))::int
  from classes c where c.id = p_class
$$;
-- a make-up can't take a spot a class pass or free trial is holding
do $$ declare d text := pg_get_functiondef('public.portal_makeup_options(text, uuid)'::regprocedure); n text; begin
  n := regexp_replace(d, 'and class_regulars\(c\.id\) \+ \(select count\(\*\) from makeups b where [^)]*\) < c\.capacity', 'and class_regulars(c.id) < c.capacity and trial_spots(c.id, days.d) > 0');
  if n = d then raise exception 'portal_makeup_options: place not found'; end if; execute n; end $$;

-- every class one child can come to on their pass, apart from the first: right age, studio open, not before the first class
create or replace function private.pass_options(p_key uuid) returns table (class_id uuid, name text, d date, start_time time, end_time time, picked boolean, open boolean, clash text) language sql stable security definer set search_path = public, private as $$
  with k as (select x.*, f.name fname, f.age_group fgroup, f.start_time fs, f.end_time fe, x.d + coalesce((f.day - extract(isodow from x.d)::int + 8) % 7, 0) fd from pass_kids x left join classes f on f.id = x.class_id where x.key = p_key),
  o as (select c.id, c.name, g.d::date d, c.start_time s, c.end_time e, exists (select 1 from pass_picks p where coalesce(p.trial_id, p.request_id) = k.key and p.class_id = c.id and p.date = g.d::date) picked, k.fname, k.fd, k.fs, k.fe
    from k cross join generate_series(k.d, k.till, interval '1 day') g(d) join classes c on c.active and c.age_group <> 'star' and c.day = extract(isodow from g.d)::int - 1
    where (case when coalesce(k.yr, '') <> '' then c.age_group = any(year_groups(k.yr)) else c.age_group = k.fgroup end) and not studio_closed(g.d::date)
      and (k.class_id is null or g.d::date > k.fd or (g.d::date = k.fd and c.id <> k.class_id and c.start_time >= k.fs)))
  select o.id, o.name, o.d, o.s, o.e, o.picked, (o.d + o.s) > (now() at time zone 'Australia/Sydney'),
    case when o.picked then null when o.d = o.fd and o.s < o.fe and o.e > o.fs then o.fname else (select x.name from o x where x.picked and x.d = o.d and x.s < o.e and x.e > o.s limit 1) end from o
$$;
revoke all on function private.pass_options(uuid) from public, anon, authenticated;

create or replace function public.pass_week_get(p_token text) returns jsonb language sql stable security definer set search_path = public, private as $$
  select case when count(*) > 0 then jsonb_build_object('studio', studio_public(), 'kids', jsonb_agg(jsonb_build_object('id', k.key, 'first', k.first, 'from', k.d, 'to', k.till, 'state', k.state,
    'start', (select jsonb_build_object('name', c.name, 'd', k.d + ((c.day - extract(isodow from k.d)::int + 8) % 7), 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI')) from classes c where c.id = k.class_id),
    'classes', case when k.state = 'on' then coalesce((select jsonb_agg(jsonb_build_object('id', o.class_id, 'name', o.name, 'd', o.d, 'start', to_char(o.start_time, 'HH24:MI'), 'end', to_char(o.end_time, 'HH24:MI'),
      'on', o.picked, 'open', o.open, 'full', not o.picked and trial_spots(o.class_id, o.d) < 1, 'clash', o.clash) order by o.d, o.start_time, o.name) from pass_options(k.key) o where o.open or o.picked), '[]'::jsonb) else '[]'::jsonb end) order by k.at, k.first, k.key)) end
  from pass_kids k where k.token = p_token and length(p_token) >= 32
$$;

create or replace function public.pass_week_set(p_token text, p_kid uuid, p_class uuid, p_date date, p_on boolean) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare k record; o record;
begin
  perform pg_advisory_xact_lock(hashtext('trial_request')); -- the same queue as the free trial page, so two families can't take the last spot
  select * into k from pass_kids x where x.token = p_token and length(p_token) >= 32 and x.key = p_kid;
  if k.key is null then raise exception 'This link isn''t working any more. Please call us and we will book the class for you.'; end if;
  if k.state <> 'on' then raise exception '%', case k.state when 'pay' then 'Please finish paying for the pass first, then pick your classes.' when 'wait' then 'We are finding a first class for you. You can pick the rest after that.' else 'This class pass has finished.' end; end if;
  select * into o from pass_options(k.key) x where x.class_id = p_class and x.d = p_date;
  if o.class_id is null or not o.open then raise exception 'That class can''t be changed any more. Please choose another.'; end if;
  if p_on and not o.picked then
    if o.clash is not null then raise exception 'That is at the same time as %. Take that one off first.', o.clash; end if;
    if trial_spots(p_class, p_date) < 1 then raise exception '% on % has just filled up. Please choose another.', o.name, to_char(p_date, 'FMDy FMDD Mon'); end if;
    insert into pass_picks (trial_id, request_id, class_id, date) values (k.trial_id, k.request_id, p_class, p_date);
  elsif not p_on then delete from pass_picks where coalesce(trial_id, request_id) = k.key and class_id = p_class and date = p_date; end if;
  return pass_week_get(p_token);
end $$;
do $$ declare f text; begin foreach f in array array['pass_week_get(text)', 'pass_week_set(text, uuid, uuid, date, boolean)'] loop
  execute format('revoke all on function public.%s from public; grant execute on function public.%s to anon, authenticated', f, f); end loop; end $$;

-- a pass staff book gets a link too; brothers and sisters on a pass at the same time share one
create or replace function public.trial_plan_token() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.pass_end > new.pass_start and new.plan_token is null then
    new.plan_token := coalesce((select t.plan_token from trials t where t.family_id = new.family_id and t.id <> new.id and t.plan_token is not null and t.status <> 'not_joining' and t.pass_end >= syd_today() order by t.created_at desc limit 1), rand_token()); end if;
  return new;
end $$;
create trigger trial_plan_token before insert or update of pass_start, pass_end on public.trials for each row execute function public.trial_plan_token();

-- a pass that moves keeps only the classes still inside its seven days
create or replace function private.pass_trim(p_trial uuid) returns void language sql security definer set search_path = public, private as $$
  delete from pass_picks p where p.trial_id = p_trial and (p.date + (select start_time from classes where id = p.class_id)) > (now() at time zone 'Australia/Sydney')
    and not exists (select 1 from pass_options(p_trial) o where o.class_id = p.class_id and o.d = p.date);
  delete from pass_picks p using trials t left join classes f on f.id = t.first_class_id where t.id = p_trial and p.trial_id = t.id and p.date = t.pass_start and exists (select 1 from classes c where c.id = p.class_id and c.start_time < f.end_time and c.end_time > f.start_time)
$$;
create or replace function public.trial_moved() returns trigger language plpgsql security definer set search_path = public, private as $$ begin perform pass_trim(new.id); return null; end $$;
create trigger trial_moved after update of first_class_id, pass_start, pass_end on public.trials for each row execute function public.trial_moved();
-- staff book the website booking: its link and its classes go to the pass
create or replace function public.pass_linked() returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if new.kind = 'pass' then
    update trials set plan_token = coalesce(new.plan_token, plan_token) where id = new.trial_id;
    update pass_picks p set trial_id = new.trial_id, request_id = null where p.request_id = new.id and not exists (select 1 from pass_picks q where q.trial_id = new.trial_id and q.class_id = p.class_id and q.date = p.date);
    perform pass_trim(new.trial_id);
    update outbox set family_id = new.family_id where related = 'pass_pick:' || new.plan_token and family_id is null; end if;
  return null;
end $$;
create trigger pass_linked after update of trial_id on public.pass_requests for each row when (new.trial_id is not null and old.trial_id is distinct from new.trial_id) execute function public.pass_linked();
revoke all on function private.pass_trim(uuid) from public, anon, authenticated;
do $$ declare f text; begin foreach f in array array['trial_plan_token()', 'trial_moved()', 'pass_linked()'] loop execute format('revoke all on function public.%s from public, anon, authenticated', f); end loop; end $$;

-- the booking page gets the link back, except for a full class
do $$ declare d text := pg_get_functiondef('public.pass_request(jsonb)'::regprocedure); n text; begin
  n := replace(d, 'had record;', 'had record; tok text := rand_token();'); if n = d then raise exception 'pass_request: declare not found'; end if; d := n;
  n := replace(d, 'booking_key, amount, pay_status, wait)', 'booking_key, amount, pay_status, wait, plan_token)'); if n = d then raise exception 'pass_request: columns not found'; end if; d := n;
  n := replace(d, 'then price end, pay, is_full);', 'then price end, pay, is_full, tok);'); if n = d then raise exception 'pass_request: values not found'; end if; d := n;
  n := replace(d, 'coalesce(had.paid, false))', 'coalesce(had.paid, false), ''plan'', case when not is_full then (select b.plan_token from pass_requests b where b.booking_key = bk limit 1) end)'); if n = d then raise exception 'pass_request: again not found'; end if; d := n;
  n := replace(d, 'coalesce(pay = ''pending'', false))', 'coalesce(pay = ''pending'', false), ''plan'', case when not is_full then tok end)'); if n = d then raise exception 'pass_request: answer not found'; end if; execute n;
  d := pg_get_functiondef('public.hub_load(date)'::regprocedure);
  n := replace(d, '''waitlist'', (select', '''pass_picks'', (select coalesce(json_agg(x), ''[]'') from pass_picks x),
    ''waitlist'', (select'); if n = d then raise exception 'hub_load: place not found'; end if; execute n;
end $$;
update public.trials set plan_token = rand_token() where pass_end > pass_start and pass_end >= syd_today() and plan_token is null;
update public.pass_requests set plan_token = rand_token() where kind = 'pass' and status = 'new' and plan_token is null;

-- the extra classes go in the GHL calendar as well
do $$ declare d text := pg_get_functiondef('public.ghl_cal_due(integer)'::regprocedure); n text; begin
  n := regexp_replace(d, '(where not exists \(select 1 from pass_requests r where r\.trial_id = t\.id\))\s*\), w as \(', $r$\1
    union all
    select 'p:' || p.id, 'pass', p.class_id, p.date, coalesce(f.parent_first, r.parent_first), coalesce(f.parent_last, r.parent_last), coalesce(f.mobile, r.mobile), coalesce(f.email, r.email), k.first, coalesce(t.family_id, r.family_id), k.yr, k.live and not studio_closed(p.date)
    from pass_picks p join pass_kids k on k.key = coalesce(p.trial_id, p.request_id) left join trials t on t.id = p.trial_id left join families f on f.id = t.family_id left join pass_requests r on r.id = p.request_id
  ), w as ($r$);
  if n = d then raise exception 'ghl_cal_due: place not found'; end if; execute n; end $$;

-- a text with their link: sent the moment the card payment comes in, or when staff book the pass if it wasn't paid online. One per booking. Record only until an owner approves it
insert into public.automations (key, flow, name, description, channel, audience, subject, body, sort, marketing) values
('pass_pick', 'pass', 'Class pass: book your other classes', 'Sent as soon as a class pass is paid for online, or when staff book the pass if it was not.', 'sms', 'family', null,
 'Hi {parent}, {students}''s 7-day class pass is ready! Book in your other trial classes here: {pass_link} Come to as many as you like in the 7 days, and change them any time with the same link.', 12, false) on conflict (key) do nothing;

create or replace function private.pass_text(p_ref text) returns void language plpgsql security definer set search_path = public as $$
declare a automations; r record; hub text; txt text; k text; v text;
begin
  select * into a from automations where key = 'pass_pick' and mode <> 'off'; if a.key is null then return; end if;
  select min(parent_first) pf, min(parent_last) pl, min(mobile) mob, min(email) em, (array_agg(family_id))[1] fam, min(plan_token) tok, array_agg(child_first order by created_at, child_first) kids into r
    from pass_requests where pay_ref = p_ref and kind = 'pass' and pay_status = 'paid' and not wait and status in ('new', 'booked') and plan_token is not null;
  if r.tok is null then return; end if;
  select rtrim(coalesce(nullif((select value ->> 'hub_url' from settings where key = 'ghl'), ''), 'https://hub.ascendance-online.com'), '/') into hub;
  txt := a.body;
  for k, v in select * from (values ('pass_link', hub || '/pass/?t=' || r.tok), ('parent', r.pf), ('students', case when cardinality(r.kids) > 1 then array_to_string(r.kids[1:cardinality(r.kids) - 1], ', ') || ' and ' || r.kids[cardinality(r.kids)] else r.kids[1] end),
    ('studio', studio_public() ->> 'name'), ('phone', studio_public() ->> 'phone')) x(a, b) loop txt := replace(txt, '{' || k || '}', coalesce(v, '')); end loop;
  insert into outbox (automation, family_id, channel, to_name, to_addr, subject, body, status, related)
    values (a.key, r.fam, a.channel, concat_ws(' ', r.pf, r.pl), case a.channel when 'sms' then r.mob else r.em end, a.subject, txt, case when a.mode = 'send' then 'queued' else 'recorded' end, 'pass_pick:' || r.tok) on conflict do nothing;
end $$;
revoke all on function private.pass_text(text) from public, anon, authenticated;
do $$ declare d text := pg_get_functiondef('public.pass_paid(text, text, bigint)'::regprocedure); n text; begin
  n := replace(d, 'get diagnostics n = row_count; return n;', 'get diagnostics n = row_count;
    begin perform private.pass_text(p_ref); exception when others then raise warning ''pass text: %'', sqlerrm; end; -- a text that fails never loses the payment
    return n;'); if n = d then raise exception 'pass_paid: place not found'; end if; execute n; end $$;

-- back from Stripe in another browser: the page can still open their classes, for two hours after paying (after that they use the link we text)
create or replace function public.pass_paid_link(p_ref text) returns text language sql stable security definer set search_path = public as $$
  select min(plan_token) from pass_requests where pay_ref = upper(p_ref) and length(p_ref) = 12 and kind = 'pass' and pay_status = 'paid' and not wait and paid_at > now() - interval '2 hours'
$$;
revoke all on function public.pass_paid_link(text) from public; grant execute on function public.pass_paid_link(text) to anon, authenticated;
