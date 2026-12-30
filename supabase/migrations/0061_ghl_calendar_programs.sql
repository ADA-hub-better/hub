-- Each program has its own GHL calendar (Tiny Stars Trial Class, Shooting Stars Trial Class...), 30 Dec 2026. Settings, GHL keeps them as cals: {tiny, shooting, shining, future, all};
-- cal_one and cal_pass (0057) are no longer used. Free trials and class passes both go in the program's calendar: the title says which it is.
-- A class for several programs goes by the child's school year; with no year, the youngest program in that class.
create or replace function public.ghl_cal_program(p_group text, p_year text) returns text language sql immutable set search_path = public as $$
  select case when p_group not in ('futureall', 'y3to12', 'open') then p_group
    when p_year = 'Pre' then 'tiny' when p_year in ('K', '1', '2') then 'shooting' when p_year in ('3', '4', '5') then 'shining' when p_year in ('6', '7', '8') then 'future' when p_year in ('9', '10', '11', '12') then 'all'
    else case p_group when 'futureall' then 'future' when 'y3to12' then 'shining' else 'shooting' end end
$$;
revoke all on function public.ghl_cal_program(text, text) from public, anon, authenticated; grant execute on function public.ghl_cal_program(text, text) to service_role;

create or replace function public.ghl_cal_due(p_limit int default 8) returns jsonb language sql stable security definer set search_path = public, private as $$
  with cal as (select value->'cals' m from settings where key = 'ghl'),
  want as (
    select 'r:' || r.id as key, r.kind, coalesce(t.first_class_id, r.class_id) class_id, coalesce(t.pass_start, r.start_date) d, r.parent_first, r.parent_last, r.mobile, r.email, r.child_first child, r.family_id, coalesce(s.school_year, r.school_year) yr,
      case when t.id is not null then t.status <> 'not_joining' else r.status = 'new' and not r.wait and r.pay_status is distinct from 'pending' end live
    from pass_requests r left join trials t on t.id = r.trial_id left join students s on s.id = t.student_id
    union all
    select 't:' || t.id, case when t.pass_end = t.pass_start then 'one' else 'pass' end, t.first_class_id, t.pass_start, f.parent_first, f.parent_last, f.mobile, f.email, s.first, t.family_id, s.school_year, t.status <> 'not_joining'
    from trials t join families f on f.id = t.family_id join students s on s.id = t.student_id where not exists (select 1 from pass_requests r where r.trial_id = t.id)
  ), w as (
    select x.*, c.name cls, z.day + c.start_time as at_local, (z.day + c.start_time) at time zone 'Australia/Sydney' as start_at, (z.day + c.end_time) at time zone 'Australia/Sydney' as end_at,
      nullif(cal.m->>ghl_cal_program(c.age_group, x.yr), '') cal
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
