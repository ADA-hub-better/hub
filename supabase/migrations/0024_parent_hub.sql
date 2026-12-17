-- The Parent Hub (like AMA OS's Member Hub): each family's private link opens an app with their children's upcoming classes,
-- which they can change themselves: can't make it (a make-up credit is made), swap to another class that week (a make-up),
-- undo, and ask for a permanent class change, a hold or anything else (a task for the desk). Plus progress, attendance, plan.
-- Parents never sign in: every function checks the family's link token and returns or changes only that family's things.

-- which age groups a school year can join (same rule as the hub and the booking page)
create or replace function public.year_groups(y text) returns text[] language sql immutable as $$
  select case when y is null or y = '' then array['open']
    when y = 'Pre' then array['tiny']
    when y in ('K','1','2') then array['shooting','open']
    when y ~ '^\d+$' and y::int <= 5 then array['shining','y3to12','open']
    when y ~ '^\d+$' and y::int <= 8 then array['future','futureall','y3to12','open']
    else array['all','futureall','y3to12','open'] end
$$;

create or replace function public.portal_get(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'parent', f.parent_first, 'family', f.parent_first || ' ' || f.parent_last, 'referral_code', f.referral_code, 'studio', studio_public(),
    'mobile', f.mobile, 'email', f.email, 'today', syd_today(),
    'kids', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'first', s.first, 'last', s.last, 'school_year', s.school_year, 'medical', s.medical, 'media_ok', s.media_ok, 'status', s.status,
      'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'day', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'), 'name', c.name) order by c.day, c.start_time)
        from enrolments e join classes c on c.id = e.class_id where e.student_id = s.id and (e.end_date is null or e.end_date >= syd_today())), '[]'::jsonb),
      'makeups', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'missed', m.missed_date, 'expires', m.expires_on, 'status', m.status,
        'missed_class', (select c.name from classes c where c.id = m.missed_class_id),
        'booked', case when m.booked_class_id is not null then (select c.name || ' ' || to_char(c.start_time, 'FMHH12:MIam') from classes c where c.id = m.booked_class_id) end, 'booked_date', m.booked_date) order by m.expires_on)
        from makeups m where m.student_id = s.id and ((m.status = 'owed' and m.expires_on >= syd_today()) or (m.status = 'booked' and m.booked_date >= syd_today()))), '[]'::jsonb),
      'skills', (select jsonb_build_object('stars', count(*)) from student_skills k where k.student_id = s.id),
      'levels', coalesce((select jsonb_agg(x) from (select sk.discipline, sk.level from skills sk group by sk.discipline, sk.level
        having bool_and(exists (select 1 from student_skills k where k.student_id = s.id and k.skill_id = sk.id))) x), '[]'::jsonb),
      'progress', coalesce((select jsonb_agg(jsonb_build_object('discipline', d.discipline, 'level', d.level, 'sort', d.ms, 'done', d.done, 'total', d.total) order by d.discipline, d.ms)
        from (select sk.discipline, sk.level, min(sk.sort) ms, count(*) total, count(k.skill_id) done from skills sk left join student_skills k on k.skill_id = sk.id and k.student_id = s.id
              group by sk.discipline, sk.level) d
        where d.discipline in (select sk2.discipline from skills sk2 join student_skills k2 on k2.skill_id = sk2.id where k2.student_id = s.id
                               union select p.discipline from enrolments e2 join classes c2 on c2.id = e2.class_id join programs p on p.id = c2.program_id
                               where e2.student_id = s.id and (e2.end_date is null or e2.end_date >= syd_today()))), '[]'::jsonb),
      'recent_skills', coalesce((select jsonb_agg(jsonb_build_object('name', sk.name, 'level', sk.level, 'discipline', sk.discipline, 'on', k.achieved_on) order by k.achieved_on desc)
        from (select * from student_skills k where k.student_id = s.id order by achieved_on desc limit 8) k join skills sk on sk.id = k.skill_id), '[]'::jsonb),
      'att', coalesce((select jsonb_agg(jsonb_build_object('d', a.date, 'n', c.name, 't', to_char(c.start_time, 'HH24:MI'), 's', a.status) order by a.date desc)
        from (select * from attendance a where a.student_id = s.id and a.date between syd_today() - 84 and syd_today() order by a.date desc limit 40) a join classes c on c.id = a.class_id), '[]'::jsonb),
      'plan', (select jsonb_build_object('name', p.name, 'weekly', p.weekly_price, 'since', m.start_date, 'status', m.status) from memberships m join plans p on p.id = m.plan_id
        where m.student_id = s.id and m.status <> 'ended' order by m.start_date desc limit 1),
      'shows', coalesce((select jsonb_agg(jsonb_build_object('event', ev.name, 'date', ev.date, 'venue', ev.venue, 'kind', ev.kind, 'group', g.name, 'costume', g.costume, 'size', en.size, 'fee', g.fee, 'paid', en.paid, 'result', en.result) order by ev.date)
        from event_entries en join events ev on ev.id = en.event_id join event_groups g on g.id = en.group_id where en.student_id = s.id and ev.status <> 'done'), '[]'::jsonb)
    ) order by s.first) from students s where s.family_id = f.id and s.status <> 'past'), '[]'::jsonb),
    'holds', coalesce((select jsonb_agg(jsonb_build_object('ref', h.ref, 'start', h.start_date, 'end', h.end_date)) from holds h
      where h.family_id = f.id and h.status in ('sent','signed','active','ended') and h.end_date >= syd_today()), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'at', t.created_at, 'done', t.done) order by t.created_at desc)
      from (select * from tasks t where t.family_id = f.id and t.title like 'Parent hub:%' and t.created_at > now() - interval '30 days' order by created_at desc limit 6) t), '[]'::jsonb))
  from families f where f.portal_token = p_token and length(p_token) >= 32
$$;

-- every class coming up for the family's children (regular classes and booked make-ups), with what can still be changed
create or replace function public.portal_sessions(p_token text, p_days int default 28) returns jsonb language sql stable security definer set search_path = public as $$
  with f as (select id from families where portal_token = p_token and length(p_token) >= 32),
  kid as (select s.* from students s join f on s.family_id = f.id where s.status <> 'past'),
  days as (select d::date as d from generate_series(syd_today(), syd_today() + least(greatest(coalesce(p_days, 28), 1), 63), interval '1 day') d),
  nowt as (select (now() at time zone 'Australia/Sydney')::time as t),
  reg as (
    select k.id sid, k.first, c.id cid, c.name, c.start_time, c.end_time, days.d
    from kid k join enrolments e on e.student_id = k.id join classes c on c.id = e.class_id and c.active
    join days on c.day = extract(isodow from days.d)::int - 1 and e.start_date <= days.d and (e.end_date is null or e.end_date >= days.d)
    where not exists (select 1 from holds h where k.id = any(h.student_ids) and h.status in ('sent','signed','active','ended') and h.start_date <= days.d and h.end_date > days.d)),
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

-- "Can't make it": marks them away for that class and gives a make-up credit (the hub's own rule), and tells the desk in a note
create or replace function public.portal_away(p_token text, p_student uuid, p_class uuid, p_date date, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
declare fid uuid; kid students; c classes; mid uuid; wk int; ex attendance;
begin
  select f.id into fid from families f join students s on s.family_id = f.id where f.portal_token = p_token and length(p_token) >= 32 and s.id = p_student and s.status <> 'past';
  if fid is null then raise exception 'Link not valid.'; end if;
  if not exists (select 1 from jsonb_array_elements(portal_sessions(p_token, 63)) x where x->>'kind' = 'regular' and (x->>'student_id')::uuid = p_student
                 and (x->>'class_id')::uuid = p_class and (x->>'date')::date = p_date and not (x->>'locked')::boolean) then
    raise exception 'This class can no longer be changed online. Please call us.'; end if;
  select * into kid from students where id = p_student; select * into c from classes where id = p_class;
  select * into ex from attendance where student_id = p_student and class_id = p_class and date = p_date;
  if ex.id is not null and ex.status <> 'absent' then raise exception '% is already marked in for this class.', kid.first; end if;
  if ex.id is null then insert into attendance (student_id, class_id, date, status, source) values (p_student, p_class, p_date, 'absent', 'parent'); end if;
  select id into mid from makeups where student_id = p_student and missed_class_id = p_class and missed_date = p_date order by created_at desc limit 1;
  if mid is null then
    wk := coalesce(nullif((select value->>'makeup_weeks' from settings where key = 'studio'), '')::int, 8);
    insert into makeups (student_id, missed_class_id, missed_date, expires_on, status) values (p_student, p_class, p_date, p_date + wk * 7, 'owed') returning id into mid;
  end if;
  insert into notes (family_id, body) values (fid, kid.first || ' can''t make ' || c.name || ' on ' || to_char(p_date, 'Dy FMDD Mon') || ' (parent hub)' || coalesce(': ' || nullif(left(trim(coalesce(p_note, '')), 200), ''), '.'));
  return jsonb_build_object('ok', true, 'makeup', mid);
end $$;

-- undo "can't make it" (only while the make-up credit hasn't been booked or used)
create or replace function public.portal_away_undo(p_token text, p_student uuid, p_class uuid, p_date date) returns jsonb language plpgsql security definer set search_path = public as $$
declare fid uuid; c classes;
begin
  select f.id into fid from families f join students s on s.family_id = f.id where f.portal_token = p_token and length(p_token) >= 32 and s.id = p_student;
  if fid is null then raise exception 'Link not valid.'; end if;
  select * into c from classes where id = p_class;
  if p_date < syd_today() or (p_date = syd_today() and c.start_time <= (now() at time zone 'Australia/Sydney')::time) then raise exception 'This class can no longer be changed online. Please call us.'; end if;
  if exists (select 1 from makeups where student_id = p_student and missed_class_id = p_class and missed_date = p_date and status <> 'owed') then
    raise exception 'The make-up for this class is booked. Cancel that make-up first.'; end if;
  delete from attendance where student_id = p_student and class_id = p_class and date = p_date and status = 'absent' and source = 'parent';
  if not found then raise exception 'The studio changed this one. Please call us.'; end if;
  delete from makeups where student_id = p_student and missed_class_id = p_class and missed_date = p_date and status = 'owed';
  insert into notes (family_id, body) values (fid, (select first from students where id = p_student) || ' can make ' || c.name || ' on ' || to_char(p_date, 'Dy FMDD Mon') || ' after all (parent hub).');
  return jsonb_build_object('ok', true);
end $$;

-- classes a child could move to or add (their age, not already in it), with whether there's room
create or replace function public.portal_class_options(p_token text, p_student uuid) returns jsonb language sql stable security definer set search_path = public as $$
  with s as (select s.* from students s join families f on f.id = s.family_id where f.portal_token = p_token and length(p_token) >= 32 and s.id = p_student),
  cur as (select e.class_id, c.age_group from enrolments e join classes c on c.id = e.class_id, s where e.student_id = s.id and (e.end_date is null or e.end_date >= syd_today())),
  grp as (select age_group from cur union select unnest(year_groups((select school_year from s))) where not exists (select 1 from cur))
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'day', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'), 'name', c.name,
      'full', class_regulars(c.id) >= c.capacity) order by c.day, c.start_time), '[]'::jsonb)
  from classes c where exists (select 1 from s) and c.active and c.age_group in (select age_group from grp) and c.id not in (select class_id from cur)
$$;

-- a request for the desk (move class, add a class, a break, stopping, anything else): a task in the hub, which alerts staff phones
create or replace function public.portal_request(p_token text, p_kind text, p_student uuid, p_class uuid, p_from date, p_text text) returns jsonb language plpgsql security definer set search_path = public as $$
declare f families; kid students; c classes; t text; cur text;
begin
  select * into f from families where portal_token = p_token and length(p_token) >= 32;
  if f.id is null then raise exception 'Link not valid.'; end if;
  if p_student is not null then select * into kid from students where id = p_student and family_id = f.id; if kid.id is null then raise exception 'Link not valid.'; end if; end if;
  if p_class is not null then select * into c from classes where id = p_class and active; end if;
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

-- parents can keep their contact details up to date
create or replace function public.portal_contact(p_token text, p_mobile text, p_email text) returns jsonb language plpgsql security definer set search_path = public as $$
declare f families;
begin
  select * into f from families where portal_token = p_token and length(p_token) >= 32;
  if f.id is null then raise exception 'Link not valid.'; end if;
  if length(regexp_replace(coalesce(p_mobile, ''), '\D', '', 'g')) < 9 then raise exception 'Please check the mobile number.'; end if;
  if coalesce(p_email, '') <> '' and p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please check the email address.'; end if;
  update families set mobile = left(trim(p_mobile), 30), email = nullif(left(trim(p_email), 200), '') where id = f.id;
  insert into notes (family_id, body) values (f.id, 'Parent updated their contact details in the parent hub (was ' || coalesce(f.mobile, '-') || ', ' || coalesce(f.email, '-') || ').');
  return jsonb_build_object('ok', true);
end $$;

do $$ declare fn text; begin
  foreach fn in array array['portal_get(text)','portal_sessions(text,int)','portal_away(text,uuid,uuid,date,text)','portal_away_undo(text,uuid,uuid,date)',
    'portal_class_options(text,uuid)','portal_request(text,text,uuid,uuid,date,text)','portal_contact(text,text,text)'] loop
    execute 'revoke all on function public.' || fn || ' from public';
    execute 'grant execute on function public.' || fn || ' to anon, authenticated';
  end loop;
end $$;
