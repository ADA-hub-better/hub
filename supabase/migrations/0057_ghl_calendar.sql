-- Free trials and class passes go into the studio's GHL calendar, 30 Dec 2026. Staff choose a calendar for each in Settings, GHL (saved with the other
-- GHL settings as cal_one and cal_pass); with none chosen nothing is booked. The 2-minute GHL timer asks what is due here and does it. A free trial goes in as soon as it
-- is booked. A class pass goes in once its payment is in, or as soon as it is booked when it isn't paid online or staff book it. A pass for a full class waits until staff book it.
alter table public.pass_requests add column if not exists trial_id uuid references public.trials(id) on delete set null;
create index if not exists pass_requests_trial on public.pass_requests (trial_id) where trial_id is not null;

create table private.ghl_events (
  key text primary key, -- r:<website booking> or t:<booking made by staff>
  event_id text, contact_id text, class_id uuid, start_at timestamptz, state text not null default 'new' check (state in ('new', 'on', 'off')),
  tries int not null default 0, next_at timestamptz not null default now(), error text, updated_at timestamptz not null default now()
);

create or replace function public.ghl_cal_due(p_limit int default 8) returns jsonb language sql stable security definer set search_path = public, private as $$
  with cal as (select nullif(value->>'cal_one', '') one, nullif(value->>'cal_pass', '') pass from settings where key = 'ghl'),
  want as (
    select 'r:' || r.id as key, r.kind, coalesce(t.first_class_id, r.class_id) class_id, coalesce(t.pass_start, r.start_date) d, r.parent_first, r.parent_last, r.mobile, r.email, r.child_first child, r.family_id,
      case when t.id is not null then t.status <> 'not_joining' else r.status = 'new' and not r.wait and r.pay_status is distinct from 'pending' end live
    from pass_requests r left join trials t on t.id = r.trial_id
    union all
    select 't:' || t.id, case when t.pass_end = t.pass_start then 'one' else 'pass' end, t.first_class_id, t.pass_start, f.parent_first, f.parent_last, f.mobile, f.email, s.first, t.family_id, t.status <> 'not_joining'
    from trials t join families f on f.id = t.family_id join students s on s.id = t.student_id where not exists (select 1 from pass_requests r where r.trial_id = t.id)
  ), w as (
    select x.*, c.name cls, z.day + c.start_time as at_local, (z.day + c.start_time) at time zone 'Australia/Sydney' as start_at, (z.day + c.end_time) at time zone 'Australia/Sydney' as end_at,
      case x.kind when 'one' then cal.one else cal.pass end cal
    from want x join classes c on c.id = x.class_id cross join cal cross join lateral (select x.d + ((c.day - extract(isodow from x.d)::int + 8) % 7) as day) z where x.d >= syd_today()
  ), due as (
    select w.key, case when e.event_id is null then 'add' else 'move' end act, w.start_at, w.end_at, w.class_id, w.cal, w.kind, w.cls, w.child, w.parent_first, w.parent_last, w.mobile, w.email, w.family_id, e.event_id, e.contact_id, coalesce(e.tries, 0) tries,
      to_char(w.at_local, 'FMDy FMDD Mon, FMHH12:MIam') when_text
    from w left join ghl_events e on e.key = w.key
    where w.live and w.start_at > now() and (e.key is null or (e.tries < 5 and e.next_at <= now()))
      and ((e.event_id is null and w.cal is not null) or (e.event_id is not null and (e.state = 'off' or e.start_at is distinct from w.start_at or e.class_id is distinct from w.class_id)))
    union all
    select e.key, case when x.key is null then 'remove' else 'cancel' end, e.start_at, null, e.class_id, null, x.kind, c.name, x.child, null, null, null, null, x.family_id, e.event_id, e.contact_id, e.tries,
      to_char(e.start_at at time zone 'Australia/Sydney', 'FMDy FMDD Mon, FMHH12:MIam')
    from ghl_events e left join want x on x.key = e.key left join classes c on c.id = e.class_id
    where e.event_id is not null and e.state = 'on' and e.start_at > now() and not coalesce(x.live, false) and e.tries < 5 and e.next_at <= now()
  )
  select coalesce(jsonb_agg(d), '[]'::jsonb) from (select * from due order by start_at limit p_limit) d
$$;
-- before asking GHL: counts the try, so a run that dies is retried later and never for ever (10, 20, 30... minutes apart, five tries)
create or replace function public.ghl_cal_try(p_key text) returns void language sql security definer set search_path = public, private as $$
  insert into ghl_events (key, tries, next_at) values (p_key, 1, now() + interval '10 minutes')
  on conflict (key) do update set tries = ghl_events.tries + 1, next_at = now() + (ghl_events.tries + 1) * interval '10 minutes', updated_at = now()
$$;
create or replace function public.ghl_cal_done(p_key text, p_state text, p_event text, p_contact text, p_start timestamptz, p_class uuid) returns void language sql security definer set search_path = public, private as $$
  update ghl_events set state = p_state, event_id = p_event, contact_id = p_contact, start_at = p_start, class_id = p_class, tries = 0, next_at = now(), error = null, updated_at = now() where key = p_key
$$;
-- after the fifth try staff get a to-do, so a booking never goes missing quietly
create or replace function public.ghl_cal_failed(p_key text, p_error text, p_todo text, p_family uuid) returns void language plpgsql security definer set search_path = public, private as $$
declare n int;
begin
  update ghl_events set error = left(p_error, 300), updated_at = now() where key = p_key returning tries into n;
  if n >= 5 then insert into tasks (title, due, family_id) values (left(p_todo, 300), syd_today(), p_family); end if;
end $$;
do $$ declare f text; begin foreach f in array array['ghl_cal_due(int)', 'ghl_cal_try(text)', 'ghl_cal_done(text, text, text, text, timestamptz, uuid)', 'ghl_cal_failed(text, text, text, uuid)'] loop
  execute format('revoke all on function public.%s from public, anon, authenticated; grant execute on function public.%s to service_role', f, f); end loop; end $$;
