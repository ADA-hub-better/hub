-- After signing: the joining page notices when EFC says their payments are set up, then the family books each child's first class (31 Dec 2026, Tate).
-- The paylink function asks EFC (GET members/{id}/sign-up, state "complete", as AMA OS does) and saves the answer here. Nothing on the page can say it's paid.
-- The first class starts their place in that class, so it is on the roll and holds a spot. Staff still start the membership and add any other classes.
-- Checked by tests/features/pay-link.test.mjs and first-class.test.mjs.
alter table public.joins add column if not exists paid_at timestamptz, add column if not exists firsts jsonb not null default '{}';

/* What the function may ask EFC about: {paid} already known, {member} to look up, or nothing (a link staff typed in can't be followed). */
create or replace function public.pay_link_state(p_token text, p_paid boolean default false) returns jsonb language plpgsql security definer set search_path = public as $$
declare j joins;
begin
  select * into j from joins where token = p_token and length(p_token) >= 12 for update;
  if j.id is null or j.status <> 'signed' then return '{}'; end if;
  if p_paid and j.paid_at is null and j.efc_member is not null then
    update joins set paid_at = now() where id = j.id returning * into j;
    update tasks set title = replace(title, 'They have their EFC payment link: check it went through in EFC', 'Their payments are set up in EFC') where family_id = j.family_id and title like 'Joining form signed (' || j.ref || ')%';
    insert into audit (action, detail) values ('efc_pay_done', jsonb_build_object('join', j.id, 'ref', j.ref));
  end if;
  return jsonb_strip_nulls(jsonb_build_object('paid', j.paid_at is not null, 'member', j.efc_member));
end $$;
revoke all on function public.pay_link_state(text, boolean) from public, anon, authenticated; grant execute on function public.pay_link_state(text, boolean) to service_role;

/* The next open day of every class one child can join: their age, a spot free, not before they start. The ones suggested to them come first. */
create or replace function private.first_options(p_join uuid, p_kid uuid) returns table (class_id uuid, name text, d date, start_time time, end_time time, suggested boolean) language sql stable security definer set search_path = public, private as $$
  with j as (select x.*, greatest(syd_today(), case when x.facts ->> 'start' ~ '^\d{4}-\d\d-\d\d$' then (x.facts ->> 'start')::date end) from_d from joins x where x.id = p_join)
  select distinct on (c.id) c.id, c.name, g.d::date, c.start_time, c.end_time, coalesce(j.facts -> 'cls' -> p_kid::text ? c.id::text, false)
  from j join students s on s.id = p_kid and s.family_id = j.family_id and coalesce(s.school_year, '') <> '' cross join generate_series(j.from_d, j.from_d + 62, interval '1 day') g(d)
  join classes c on c.active and c.age_group <> 'star' and c.day = extract(isodow from g.d)::int - 1 and c.age_group = any(year_groups(s.school_year))
  where not studio_closed(g.d::date) and trial_open(g.d::date, c.start_time) and trial_spots(c.id, g.d::date) > 0
    and not exists (select 1 from enrolments e where e.student_id = s.id and e.class_id = c.id and (e.end_date is null or e.end_date >= g.d::date))
  order by c.id, g.d
$$;
revoke all on function private.first_options(uuid, uuid) from public, anon, authenticated;

create or replace function public.join_first(p_token text) returns jsonb language sql stable security definer set search_path = public, private as $$
  select jsonb_build_object('kids', (select jsonb_agg(jsonb_build_object('id', s.id, 'first', s.first,
      'booked', (select jsonb_build_object('name', c.name, 'd', e.start_date, 'start', to_char(c.start_time, 'HH24:MI')) from enrolments e join classes c on c.id = e.class_id where e.id::text = j.firsts ->> s.id::text),
      'options', case when j.firsts ? s.id::text then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', o.class_id, 'name', o.name, 'd', o.d, 'start', to_char(o.start_time, 'HH24:MI'), 'end', to_char(o.end_time, 'HH24:MI'), 'sug', o.suggested) order by o.suggested desc, o.d, o.start_time, o.name) from first_options(j.id, s.id) o), '[]'::jsonb) end) order by n)
    from jsonb_array_elements(j.kids) with ordinality q(k, n) join students s on s.id::text = k ->> 'student_id' and s.family_id = j.family_id))
  from joins j join families f on f.id = j.family_id and f.erased_at is null where j.token = p_token and length(p_token) >= 12 and j.status = 'signed' and j.paid_at is not null
$$;

create or replace function public.join_first_set(p_token text, p_kid uuid, p_class uuid, p_date date) returns jsonb language plpgsql security definer set search_path = public, private as $$
declare j joins; o record; s students; e uuid;
begin
  perform pg_advisory_xact_lock(hashtext('trial_request')); -- the same queue as free trials, so two families can't take the last spot
  select x.* into j from joins x join families f on f.id = x.family_id and f.erased_at is null where x.token = p_token and length(p_token) >= 12 and x.status = 'signed' and x.paid_at is not null for update of x;
  select x.* into s from students x where x.id = p_kid and x.family_id = j.family_id and exists (select 1 from jsonb_array_elements(j.kids) k where k ->> 'student_id' = p_kid::text);
  if s.id is null then raise exception 'This link isn''t working. Please call us and we will book the class for you.'; end if;
  if j.firsts ? s.id::text then return join_first(p_token); end if; -- booked already, such as in another tab
  select * into o from first_options(j.id, s.id) x where x.class_id = p_class and x.d = p_date;
  if o.class_id is null then raise exception 'That class has just filled up. Please choose another.'; end if;
  insert into enrolments (student_id, class_id, start_date) values (s.id, p_class, p_date) returning id into e;
  update students set status = 'active' where id = s.id and status in ('trial', 'past'); update families set status = 'active' where id = j.family_id and status <> 'active';
  update joins set firsts = firsts || jsonb_build_object(s.id::text, e) where id = j.id;
  insert into tasks (title, family_id) values (left('First class booked online: ' || s.first || ' ' || s.last || ', ' || o.name || ' on ' || to_char(p_date, 'FMDy FMDD Mon') || ' at ' || to_char(o.start_time, 'FMHH12:MIam') || '. Add any other classes when you start the membership.', 300), j.family_id);
  return join_first(p_token);
end $$;
do $$ declare f text; begin foreach f in array array['join_first(text)', 'join_first_set(text, uuid, uuid, date)'] loop
  execute format('revoke all on function public.%s from public; grant execute on function public.%s to anon, authenticated', f, f); end loop; end $$;

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.join_get(text,boolean)'::regprocedure);
  n := replace(d, '''pay_auto'', ', '''paid'', j.paid_at is not null, ''pay_watch'', j.efc_member is not null, ''pay_auto'', '); if n = d then raise exception 'join_get: place not found'; end if; execute n; end $$;
select private.money_views(); -- the columns added above, for the view staff read
