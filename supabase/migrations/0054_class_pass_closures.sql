-- The public 7-day class pass page (/book/) skips closed days, 29 Dec 2026: the timetable it loads now says when the studio is closed over
-- the next 18 weeks (dates only). Everything else is as before.
create or replace function public.public_classes() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('studio', studio_public(),
    'closed', coalesce((select jsonb_agg(d::date order by d) from generate_series(syd_today(), syd_today() + 126, interval '1 day') d where studio_closed(d::date)), '[]'::jsonb),
    'classes', coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'day', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'),
    'age_group', c.age_group, 'group', a.name, 'label', a.label, 'style', p.discipline,
    'full', class_regulars(c.id) >= c.capacity) order by c.day, c.start_time), '[]'::jsonb))
  from classes c left join age_groups a on a.id = c.age_group left join programs p on p.id = c.program_id
  where c.active and c.age_group <> 'star'
$$;
