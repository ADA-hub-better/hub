-- Public Book a trial page (/trial/), 29 Dec 2026: parents pick a class, day and time for a free trial of one class. It arrives under
-- Class passes, From the website, marked as a free trial, and staff confirm it. Up to three children in one go.
alter table public.pass_requests add column if not exists kind text not null default 'pass' check (kind in ('pass', 'one'));

-- Spots left in one class on one day: regulars (someone on hold still counts), trials, make-ups, and website trials waiting to be confirmed.
create or replace function public.trial_spots(p_class uuid, p_day date) returns int language sql stable security definer set search_path = public as $$
  select c.capacity
    - (select count(distinct e.student_id) from enrolments e join students s on s.id = e.student_id where e.class_id = c.id and e.start_date <= p_day and (e.end_date is null or e.end_date >= p_day) and s.status in ('active', 'cancelling', 'hold'))::int
    - (select count(*) from trials t where t.first_class_id = c.id and t.pass_start = p_day and t.status <> 'not_joining')::int
    - (select count(*) from makeups m where m.booked_class_id = c.id and m.booked_date = p_day and m.status = 'booked')::int
    - (select count(*) from pass_requests r where r.class_id = c.id and r.start_date = p_day and r.kind = 'one' and r.status = 'new')::int
  from classes c where c.id = p_class
$$;
revoke all on function public.trial_spots(uuid, date) from public, anon, authenticated;

-- Four weeks of days the studio is open (a break makes it look further ahead, up to nine weeks). A class stops taking website trials two hours before it starts.
create or replace function public.trial_days() returns setof date language sql stable security definer set search_path = public as $$
  select d::date from generate_series(syd_today(), syd_today() + 62, interval '1 day') d where not studio_closed(d::date) order by d limit 28
$$;
revoke all on function public.trial_days() from public, anon, authenticated;
create or replace function public.trial_open(p_day date, p_start time) returns boolean language sql stable set search_path = public as $$
  select (p_day + p_start) > (now() at time zone 'Australia/Sydney') + interval '2 hours'
$$;
revoke all on function public.trial_open(date, time) from public, anon, authenticated;

-- What the page shows: the classes, their days, and only whether each is full (never who or how many).
create or replace function public.trial_times() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('studio', studio_public(),
    'back', case when studio_closed(syd_today()) then (select min(d) from trial_days() d) end,
    'classes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'), 'age_group', c.age_group,
      'days', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'full', trial_spots(c.id, d) < 1) order by d), '[]'::jsonb) from trial_days() d where extract(isodow from d)::int - 1 = c.day and trial_open(d, c.start_time)))
      order by c.name, c.start_time) from classes c where c.active and c.age_group <> 'star'), '[]'::jsonb))
$$;
revoke all on function public.trial_times() from public; grant execute on function public.trial_times() to anon, authenticated;

create or replace function public.trial_request(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare mob text := regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'); k jsonb; c classes; cid uuid; d date; n int; ref uuid; ok_at timestamptz;
begin
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true); end if; -- spam trap
  if length(trim(coalesce(p->>'parent_first', ''))) < 1 or length(trim(coalesce(p->>'parent_last', ''))) < 1 or length(mob) not between 9 and 15 then raise exception 'Please fill in your name and mobile.'; end if;
  if jsonb_typeof(p->'kids') is distinct from 'array' then raise exception 'Please add your child and choose a class.'; end if;
  n := jsonb_array_length(p->'kids'); if n not between 1 and 3 then raise exception 'Please book one to three children at a time.'; end if;
  if not p ? 'consent' then raise exception 'Please tick the box to say you are the parent or guardian and agree to our privacy page.'; end if;
  ok_at := consent_check(p);
  if sent_before('trial', p->>'key') then return jsonb_build_object('ok', true, 'again', true); end if;
  perform pg_advisory_xact_lock(hashtext('trial_request')); -- one at a time, so two families can't take the last spot
  if (select count(*) from pass_requests where right(regexp_replace(mobile, '\D', '', 'g'), 9) = right(mob, 9) and created_at > now() - interval '1 day') + n > 6
     or (select count(*) from pass_requests where created_at > now() - interval '1 hour') >= 40 then raise exception 'We have your request already. We will be in touch soon.'; end if;
  select id into ref from families where referral_code = upper(trim(coalesce(p->>'ref', ''))) and coalesce(p->>'ref', '') <> '';
  for k in select * from jsonb_array_elements(p->'kids') loop
    if length(trim(coalesce(k->>'first', ''))) < 1 or coalesce(k->>'year', '') !~ '^(Pre|K|[1-9]|1[0-2])$' then raise exception 'Please add each child''s name and school year.'; end if;
    begin cid := nullif(k->>'class_id', '')::uuid; d := nullif(k->>'date', '')::date; exception when others then cid := null; d := null; end;
    c := null; select * into c from classes where id = cid and active and age_group <> 'star';
    if c.id is null or d is null or not (c.age_group = any(year_groups(k->>'year'))) or c.day <> extract(isodow from d)::int - 1
       or not exists (select 1 from trial_days() x where x = d) or not trial_open(d, c.start_time) then raise exception 'That class time is no longer open for trials. Please choose another.'; end if;
    if trial_spots(c.id, d) < 1 then raise exception '% on % has just filled up. Please choose another time.', c.name, to_char(d, 'FMDy FMDD Mon'); end if;
    insert into pass_requests (kind, parent_first, parent_last, mobile, email, child_first, child_last, school_year, medical, class_id, start_date, source, ref_code, referrer_family_id, note, status, consent_at, consent_v, utm)
    values ('one', left(trim(p->>'parent_first'), 60), left(trim(p->>'parent_last'), 60), left(trim(p->>'mobile'), 20), nullif(left(lower(trim(p->>'email')), 120), ''),
      left(trim(k->>'first'), 60), nullif(left(trim(k->>'last'), 60), ''), k->>'year', nullif(left(trim(k->>'medical'), 300), ''), c.id, d, nullif(left(p->>'source', 40), ''), nullif(left(upper(p->>'ref'), 12), ''), ref,
      nullif(left(trim(p->>'note'), 500), ''), 'new', ok_at, left(p->>'consent_v', 20), utm_line(p));
  end loop;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.trial_request(jsonb) from public; grant execute on function public.trial_request(jsonb) to anon, authenticated;
