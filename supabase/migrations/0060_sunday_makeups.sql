-- Sunday make-up check (30 Dec 2026): EFC check-ins say who came, never who missed, so nobody got a make-up unless staff tapped Away.
-- Every Sunday evening, each child who missed a regular class gets the same free make-up as Away gives (until 31 December that year).
--  * Left out: closed days, children on hold, and classes with no roll at all (nobody marked in: we can't tell who came). Those go in one to-do.
--  * It looks back two weeks, so late check-ins put things right: a make-up it gave is taken back if the child turns out to have come.
--  * Coming to another class uses a make-up: the booked one, else the oldest owed from before that day or the same week.
-- Safe to run again: a class never gives a child two make-ups.
alter table public.makeups add column if not exists source text not null default 'hub'; -- 'sunday' when this check gave it

create or replace function public.makeups_check() returns jsonb language plpgsql security definer set search_path = public as $$
declare t date := syd_today(); clock time := (now() at time zone 'Australia/Sydney')::time; a record; mid uuid; back int; given int; used int := 0; n int; blank text;
begin
  perform pg_advisory_xact_lock(hashtext('makeups_check'));
  delete from makeups m using attendance x where m.source = 'sunday' and m.status = 'owed' and m.missed_date > t - 14
    and x.student_id = m.student_id and x.class_id = m.missed_class_id and x.date = m.missed_date and x.status <> 'absent';
  get diagnostics back = row_count;

  create temp table due on commit drop as
    select s.id sid, c.id cid, g.d, exists (select 1 from attendance x where x.class_id = c.id and x.date = g.d and (x.status <> 'absent' or x.source <> 'parent')) taken
    from (select d::date d from generate_series(t - 13, t, interval '1 day') d) g
    join classes c on c.active and c.day = extract(isodow from g.d)::int - 1 and (g.d < t or c.end_time <= clock)
    join enrolments e on e.class_id = c.id and e.start_date <= g.d and (e.end_date is null or e.end_date >= g.d)
    join students s on s.id = e.student_id and s.status in ('active', 'cancelling', 'hold')
    where not studio_closed(g.d)
      and not exists (select 1 from holds h where s.id = any(h.student_ids) and h.status in ('sent', 'signed', 'active', 'ended', 'done') and h.start_date <= g.d and h.end_date > g.d)
      and not exists (select 1 from attendance x where x.student_id = s.id and x.class_id = c.id and x.date = g.d and x.status <> 'absent')
      and not exists (select 1 from makeups m where m.student_id = s.id and m.missed_class_id = c.id and m.missed_date = g.d);

  insert into makeups (student_id, missed_class_id, missed_date, expires_on, status, source)
    select distinct sid, cid, d, make_date(extract(year from d)::int, 12, 31), 'owed', 'sunday' from due
    where taken and make_date(extract(year from d)::int, 12, 31) >= t;
  get diagnostics given = row_count;

  -- booked make-ups they came to (EFC check-ins don't tick these off)
  update makeups m set status = 'used' from attendance x where m.status = 'booked' and m.booked_date between t - 13 and t
    and x.student_id = m.student_id and x.class_id = m.booked_class_id and x.date = m.booked_date and x.status <> 'absent';
  get diagnostics used = row_count;
  -- came to another class without booking
  for a in select x.student_id, x.class_id, x.date from attendance x where x.status = 'makeup' and x.date between t - 13 and t
      and not exists (select 1 from makeups m where m.student_id = x.student_id and m.booked_class_id = x.class_id and m.booked_date = x.date) order by x.date loop
    select id into mid from makeups m where m.student_id = a.student_id and m.status = 'owed' and m.expires_on >= a.date
      and (m.missed_date <= a.date or date_trunc('week', m.missed_date) = date_trunc('week', a.date)) order by m.missed_date, m.id limit 1;
    if found then update makeups set status = 'used', booked_class_id = a.class_id, booked_date = a.date where id = mid; used := used + 1; end if;
  end loop;

  select count(*), string_agg(x, ', ' order by d, st) into n, blank from (
    select distinct due.d, c.start_time st, c.id, c.name || ' ' || to_char(due.d, 'Dy FMDD Mon') || ' ' || to_char(c.start_time, 'FMHH12:MIam') x
    from due join classes c on c.id = due.cid where not due.taken and due.d > t - 7) q;
  if n > 0 then
    blank := 'Make-ups: nobody was marked in for ' || blank || '. Mark the roll and the next Sunday check gives any make-ups.';
    if not exists (select 1 from tasks where title = blank) then insert into tasks (title, due) values (blank, t); end if;
  end if;
  drop table due;
  insert into audit (by, action, detail) values (null, 'makeups_sunday', jsonb_build_object('given', given, 'used', used, 'taken_back', back, 'no_roll', n));
  return jsonb_build_object('given', given, 'used', used, 'taken_back', back, 'no_roll', n);
end $$;
revoke all on function public.makeups_check() from public, anon, authenticated;

-- Sunday 08:17 UTC: 6:17pm in Sydney, 7:17pm in daylight saving
select cron.schedule('hub-sunday-makeups', '17 8 * * 0', 'select public.makeups_check()');
