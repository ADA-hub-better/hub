-- 22 Dec 2026 (Mark): studio closures (breaks, public holidays). Kept in settings ('closures': a list of from/to/name) and set in
-- Settings → Studio. On closed days the parent app shows no classes and make-ups can't be booked into them.
create or replace function public.studio_closed(p_day date) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from settings s, jsonb_array_elements(case when jsonb_typeof(s.value) = 'array' then s.value else '[]'::jsonb end) c
    where s.key = 'closures' and p_day between (c->>'from')::date and (c->>'to')::date)
$$;
grant execute on function public.studio_closed(date) to anon, authenticated;

create or replace function public.portal_sessions(p_token text, p_days int default 28) returns jsonb language sql stable security definer set search_path = public as $$
  with f as (select id from families where portal_token = p_token and length(p_token) >= 32),
  kid as (select s.* from students s join f on s.family_id = f.id where s.status <> 'past'),
  days as (select d::date as d from generate_series(syd_today(), syd_today() + least(greatest(coalesce(p_days, 28), 1), 63), interval '1 day') d),
  nowt as (select (now() at time zone 'Australia/Sydney')::time as t),
  reg as (
    select k.id sid, k.first, c.id cid, c.name, c.start_time, c.end_time, days.d
    from kid k join enrolments e on e.student_id = k.id join classes c on c.id = e.class_id and c.active
    join days on c.day = extract(isodow from days.d)::int - 1 and e.start_date <= days.d and (e.end_date is null or e.end_date >= days.d)
    where not public.studio_closed(days.d)
      and not exists (select 1 from holds h where k.id = any(h.student_ids) and h.status in ('sent','signed','active','ended') and h.start_date <= days.d and h.end_date > days.d)),
  rows as (
    select jsonb_build_object('kind', 'regular', 'student_id', r.sid, 'first', r.first, 'class_id', r.cid, 'name', r.name, 'start', to_char(r.start_time, 'HH24:MI'), 'end', to_char(r.end_time, 'HH24:MI'), 'date', r.d,
      'away', coalesce(a.status = 'absent', false), 'here', coalesce(a.status in ('present','makeup','trial'), false), 'by_parent', coalesce(a.source = 'parent', false),
      'makeup', (select jsonb_build_object('id', m.id, 'status', m.status, 'booked_date', m.booked_date,
          'booked', (select c2.name || ' ' || to_char(c2.start_time, 'FMHH12:MIam') from classes c2 where c2.id = m.booked_class_id))
        from makeups m where m.student_id = r.sid and m.missed_class_id = r.cid and m.missed_date = r.d order by m.created_at desc limit 1),
      'locked', r.d < syd_today() or (r.d = syd_today() and r.start_time <= (select t from nowt))) as x
    from reg r left join attendance a on a.student_id = r.sid and a.class_id = r.cid and a.date = r.d
    union all
    select jsonb_build_object('kind', 'makeup', 'student_id', k.id, 'first', k.first, 'class_id', c.id, 'name', c.name, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'),
      'date', m.booked_date, 'makeup_id', m.id, 'locked', m.booked_date <= syd_today()) as x
    from makeups m join kid k on k.id = m.student_id join classes c on c.id = m.booked_class_id
    where m.status = 'booked' and m.booked_date >= syd_today() and m.booked_date <= syd_today() + 63)
  select coalesce(jsonb_agg(x order by x->>'date', x->>'start', x->>'first'), '[]'::jsonb) from rows
$$;

create or replace function public.portal_makeup_options(p_token text, p_makeup uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with m as (select m.* from makeups m join students s on s.id = m.student_id join families f on f.id = s.family_id
             where f.portal_token = p_token and length(p_token) >= 32 and m.id = p_makeup and m.status = 'owed'),
  grp as (select distinct c.age_group from enrolments e join classes c on c.id = e.class_id, m where e.student_id = m.student_id),
  days as (select d::date as d from generate_series(syd_today() + 1, least(syd_today() + 21
    + (select count(*)::int from generate_series(syd_today() + 1, syd_today() + 60, interval '1 day') g where public.studio_closed(g::date)), (select expires_on from m)), interval '1 day') d)
  select coalesce(jsonb_agg(jsonb_build_object('class_id', c.id, 'date', days.d, 'name', c.name, 'start', to_char(c.start_time, 'HH24:MI')) order by days.d, c.start_time), '[]'::jsonb)
  from days join classes c on c.day = extract(isodow from days.d)::int - 1 and c.active and c.age_group in (select age_group from grp)
  where exists (select 1 from m) and not public.studio_closed(days.d)
    and class_regulars(c.id) + (select count(*) from makeups b where b.booked_class_id = c.id and b.booked_date = days.d and b.status = 'booked') < c.capacity
    and not exists (select 1 from enrolments e, m where e.student_id = m.student_id and e.class_id = c.id and (e.end_date is null or e.end_date >= days.d))
$$;
