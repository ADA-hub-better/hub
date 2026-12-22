-- Speed, 22 Dec 2026. Same rules and same answers, asked fewer times.

-- 1. "Is this a staff member?" was worked out again for every row of a list. Inside (select ...) it is worked out once per list.
do $$
declare p record; q text; c text; re constant text := '(?<!SELECT )\m(is_staff|is_admin|my_staff_id)\(\)';
begin
  for p in select * from pg_policies where schemaname = 'public' and (coalesce(qual, '') ~ re or coalesce(with_check, '') ~ re) loop
    q := regexp_replace(p.qual, re, '(select \1())', 'g'); c := regexp_replace(p.with_check, re, '(select \1())', 'g');
    execute format('alter policy %I on public.%I', p.policyname, p.tablename)
      || case when q is null then '' else ' using (' || q || ')' end || case when c is null then '' else ' with check (' || c || ')' end;
  end loop;
end $$;

-- 2. Everything the staff hub needs when it opens, in one request instead of 42. It runs as the person asking (security invoker),
-- so each table's own access rules decide what they get. A new table in the hub's TABLES list goes here too.
create or replace function public.hub_load(p_today date) returns json language sql stable security invoker set search_path = public as $$
  select json_build_object(
    'staff', (select coalesce(json_agg(x), '[]') from staff x),
    'settings', (select coalesce(json_agg(x), '[]') from settings x),
    'age_groups', (select coalesce(json_agg(x), '[]') from age_groups x),
    'programs', (select coalesce(json_agg(x), '[]') from programs x),
    'classes', (select coalesce(json_agg(x), '[]') from classes x),
    'plans', (select coalesce(json_agg(x), '[]') from plans x),
    'families', (select coalesce(json_agg(x), '[]') from families x),
    'students', (select coalesce(json_agg(x), '[]') from students x),
    'memberships', (select coalesce(json_agg(x), '[]') from memberships x),
    'enrolments', (select coalesce(json_agg(x), '[]') from enrolments x),
    'trials', (select coalesce(json_agg(x), '[]') from trials x),
    'holds', (select coalesce(json_agg(x), '[]') from holds x),
    'cancellations', (select coalesce(json_agg(x), '[]') from cancellations x),
    'changes', (select coalesce(json_agg(x), '[]') from changes x),
    'sign_requests', (select coalesce(json_agg(x), '[]') from sign_requests x),
    'skills', (select coalesce(json_agg(x), '[]') from skills x),
    'student_skills', (select coalesce(json_agg(x), '[]') from student_skills x),
    'automations', (select coalesce(json_agg(x), '[]') from automations x),
    'makeups', (select coalesce(json_agg(x), '[]') from makeups x),
    'tasks', (select coalesce(json_agg(x), '[]') from tasks x),
    'notes', (select coalesce(json_agg(x), '[]') from notes x),
    'efc_members', (select coalesce(json_agg(x), '[]') from efc_members x),
    'ghl_contacts', (select coalesce(json_agg(x), '[]') from ghl_contacts x),
    'checkins', (select coalesce(json_agg(x), '[]') from checkins x),
    'events', (select coalesce(json_agg(x), '[]') from events x),
    'event_groups', (select coalesce(json_agg(x), '[]') from event_groups x),
    'event_entries', (select coalesce(json_agg(x), '[]') from event_entries x),
    'incidents', (select coalesce(json_agg(x), '[]') from incidents x),
    'reenrol', (select coalesce(json_agg(x), '[]') from reenrol x),
    'pass_requests', (select coalesce(json_agg(x), '[]') from pass_requests x),
    'waitlist', (select coalesce(json_agg(x), '[]') from waitlist x),
    'referrals', (select coalesce(json_agg(x), '[]') from referrals x),
    'checklist_ticks', (select coalesce(json_agg(x), '[]') from checklist_ticks x where x.date >= p_today - 1),
    'shifts', (select coalesce(json_agg(x), '[]') from shifts x where x.date >= p_today - 42),
    'parties', (select coalesce(json_agg(x), '[]') from parties x),
    'products', (select coalesce(json_agg(x), '[]') from products x),
    'stock_moves', (select coalesce(json_agg(x), '[]') from stock_moves x where x.at >= p_today - 120),
    'time_entries', (select coalesce(json_agg(x), '[]') from time_entries x where x.clock_in >= p_today - 42),
    'workflows', (select coalesce(json_agg(x), '[]') from workflows x),
    'print_requests', (select coalesce(json_agg(x), '[]') from print_requests x),
    'report_cards', (select coalesce(json_agg(x), '[]') from report_cards x),
    'event_bookings', (select coalesce(json_agg(x), '[]') from event_bookings x),
    'attendance', (select coalesce(json_agg(x), '[]') from attendance x where x.date >= p_today - 120),
    'outbox', (select coalesce(json_agg(x), '[]') from (select * from outbox order by created_at desc limit 500) x)
  )
$$;
revoke all on function public.hub_load(date) from public, anon;
grant execute on function public.hub_load(date) to authenticated;

-- 3. The inbox numbers: the same rule as msg_is_unread, written in place, and "who am I" worked out once.
create or replace function public.inbox_counts(p_chan text default '') returns json language sql stable set search_path = public as $$
  select json_build_object(
    'open', count(*) filter (where status = 'open'),
    'unread', count(*) filter (where t.seen_at = 'epoch'::timestamptz or (t.last_in and case when t.seen_at is null then t.unread > 0 else t.seen_at < t.last_at end)),
    'reply', count(*) filter (where status = 'open' and last_in), 'mine', count(*) filter (where status = 'open' and handler = (select public.my_staff_id())),
    'done', count(*) filter (where status = 'done'), 'all', count(*))
  from public.msg_threads t where n > 0 and (p_chan = '' or channels like '%' || p_chan || '%')
$$;
