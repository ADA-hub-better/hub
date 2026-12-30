-- The yearly calendar, 30 Dec 2026: one calendar of the studio's year for staff, and a public page (/calendar/) that follows it.
-- Events stay in public.events and closures stay in settings; calendar_items holds the dates that are neither (watch week, dress-up week, staff days).
-- Nothing is public until someone marks it: calendar_items.is_public, "public": true on a closure, events.show_public, or an event an owner has put live.
-- Checked by tests/features/year-calendar.test.mjs and tests/security/db.test.mjs.

-- ---------- 1. permissions (perm_defaults() has to match PERMS in site/app.js) ----------
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"timetable.view":"rrr"', '"calendar.dates":"wwr", "calendar.public":"w--", "timetable.view":"rrr"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;

-- ---------- 2. dates that aren't events or closures ----------
create table public.calendar_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 120),
  kind text not null default 'studio' check (kind in ('studio', 'watch', 'dress', 'rehearsal', 'deadline', 'school', 'holiday', 'staff', 'theme')), -- theme: "January is the month of ...", dated the 1st
  start_date date not null,
  end_date date,
  start_time time,
  end_time time,
  place text check (length(place) <= 160),
  ages text check (length(ages) <= 80),
  blurb text check (length(blurb) <= 1200),           -- for families
  notes text check (length(notes) <= 1200),           -- for staff: never leaves the hub
  link text check (link ~ '^https://[^\s"<>]+$' and length(link) <= 400),
  photo text check (photo ~ '^[a-z]{2,20}$'),         -- one of the studio's own photos in site/img/trial/
  is_public boolean not null default false,
  cancelled boolean not null default false,
  created_by uuid references public.staff(id) on delete set null,
  updated_by uuid references public.staff(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or (end_date >= start_date and end_date <= start_date + 366)),
  check (end_time is null or start_time is not null),
  check (not (is_public and kind = 'staff')),
  check (kind <> 'theme' or (extract(day from start_date) = 1 and end_date is null))
);
create index on public.calendar_items (start_date);
create unique index calendar_items_theme on public.calendar_items (start_date) where kind = 'theme';

create or replace function public.calendar_items_stamp() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.updated_by := my_staff_id();
    new.created_by := case when tg_op = 'INSERT' then new.updated_by else old.created_by end;
  end if;
  new.created_at := case when tg_op = 'INSERT' then now() else old.created_at end;
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.calendar_items_stamp() from public, anon, authenticated;
create trigger calendar_items_stamp before insert or update on public.calendar_items for each row execute function public.calendar_items_stamp();

-- anything on the public page, before or after the change, also needs calendar.public
alter table public.calendar_items enable row level security;
create policy perm_read on public.calendar_items for select to authenticated using ((select can_do('calendar.dates', 'read')));
create policy perm_insert on public.calendar_items for insert to authenticated with check ((select can_do('calendar.dates', 'write')) and (not is_public or (select can_do('calendar.public', 'write'))));
create policy perm_update on public.calendar_items for update to authenticated using ((select can_do('calendar.dates', 'write')) and (not is_public or (select can_do('calendar.public', 'write'))))
  with check ((select can_do('calendar.dates', 'write')) and (not is_public or (select can_do('calendar.public', 'write'))));
create policy perm_delete on public.calendar_items for delete to authenticated using ((select can_do('calendar.dates', 'write')) and (not is_public or (select can_do('calendar.public', 'write'))));
revoke all on public.calendar_items from anon;
grant select, insert, update, delete on public.calendar_items to authenticated;

-- ---------- 3. closures: putting one on the public page, changing one that is there, or taking it off ----------
create or replace function public.closures_public(v jsonb) returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', c ->> 'name', 'from', c ->> 'from', 'to', c ->> 'to') order by c ->> 'from', c ->> 'to', c ->> 'name'), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end) c where c -> 'public' = 'true'::jsonb
$$;
create or replace function public.settings_closures_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare a jsonb := '[]'; b jsonb := '[]';
begin
  -- the hub saves with an upsert, which arrives here as an insert first: compare with what is saved already
  if tg_op = 'INSERT' then if new.key = 'closures' then a := closures_public((select value from settings where key = 'closures')); end if;
  elsif old.key = 'closures' then a := closures_public(old.value); end if;
  if tg_op <> 'DELETE' and new.key = 'closures' then b := closures_public(new.value); end if;
  if auth.uid() is not null and a is distinct from b and not can_do('calendar.public', 'write') then
    raise exception 'Your permissions don''t include changing the public calendar.'; end if;
  if tg_op = 'DELETE' then return old; end if; return new;
end $$;
revoke all on function public.closures_public(jsonb), public.settings_closures_guard() from public, anon, authenticated;
create trigger settings_closures_guard before insert or update or delete on public.settings for each row execute function public.settings_closures_guard();

-- ---------- 4. events: shown when live, or when someone who may approve events says so (shared with the event planner) ----------
alter table public.events add column if not exists show_public boolean not null default false;
create or replace function public.events_show_public_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.show_public and (tg_op = 'INSERT' or not old.show_public) and not can_do('events.approve', 'write') then
    raise exception 'Your permissions don''t include putting an event on the public calendar.'; end if;
  return new;
end $$;
revoke all on function public.events_show_public_guard() from public, anon, authenticated;
drop trigger if exists events_show_public_guard on public.events;
create trigger events_show_public_guard before insert or update on public.events for each row execute function public.events_show_public_guard();

-- the money permissions (0070) keep a list of the columns staff may read: tell it about the new one
do $$ begin if to_regprocedure('private.money_views()') is not null then perform private.money_views(); end if; end $$;

-- ---------- 5. the public page ----------
-- Only these fields, only for what is marked. It is asked every few seconds with the last rev it saw, and answers with just the rev when nothing changed.
create or replace function public.calendar_public(p_rev text default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare y0 date := date_trunc('year', syd_today())::date; list jsonb; r text;
begin
  with x as (
    select 'i-' || i.id id, i.kind, i.title, i.start_date f, coalesce(i.end_date, i.start_date) t, null::jsonb days, to_char(i.start_time, 'HH24:MI') s, to_char(i.end_time, 'HH24:MI') e,
      null::text times, i.place, i.ages, i.blurb, i.link url, false book, false "full", i.cancelled,
      i.photo, null::text price, null::int "left", null::text includes, null::text bring
    from calendar_items i where i.is_public
    union all
    select 'e-' || v.id, v.kind, v.name, least(v.date, g.lo), greatest(coalesce(v.end_date, v.date), g.hi), g.days, case when g.n = 1 then g.s end, case when g.n = 1 then g.e end,
      v.details ->> 'times', v.venue, v.details ->> 'ages', coalesce(case when o.live then nullif(v.details ->> 'about', '') end, v.details ->> 'tagline'), case when o.live then '/e/?s=' || v.slug end, o.live, o.live and coalesce(p.full, false), false,
      case when v.details ->> 'cover' ~ '^https://[^\s"<>]+$' then v.details ->> 'cover' end,
      -- the rest is what its booking page already says, so only once that is live
      case when o.live then v.details ->> 'price_note' end, case when o.live and p.free between 1 and 5 then p.free end, case when o.live then v.details ->> 'includes' end, case when o.live then v.details ->> 'bring' end
    from events v left join lateral (select min(date) lo, max(date) hi, jsonb_agg(distinct date) filter (where date is not null) days, count(distinct (start_time, end_time)) filter (where start_time is not null) n,
        to_char(min(start_time), 'HH24:MI') s, to_char(max(end_time), 'HH24:MI') e from event_groups where event_id = v.id) g on true
      cross join lateral (select v.pack = 'live' and v.slug is not null live) o
      -- places left over the days still to come; no number when any day has no limit
      left join lateral (select bool_and(coalesce((q ->> 'left')::int, 1) < 1) "full", case when bool_and(q ->> 'left' is not null) then sum((q ->> 'left')::int)::int end free from jsonb_array_elements(event_public(v.slug) -> 'sessions') q where o.live) p on true
    where v.show_public or v.pack = 'live'
    union all
    select 'c-' || (c ->> 'from') || '-' || (c ->> 'to'), 'closed', c ->> 'name', (c ->> 'from')::date, (c ->> 'to')::date, null, null, null, null, null, null, null, null, false, false, false, null, null, null, null, null
    from settings z, jsonb_array_elements(closures_public(z.value)) c where z.key = 'closures')
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', id, 'kind', kind, 'title', title, 'from', f, 'to', t, 'days', days, 'start', s, 'end', e, 'times', times, 'place', place, 'ages', ages, 'blurb', blurb, 'url', url,
      'book', nullif(book, false), 'full', nullif("full", false), 'cancelled', nullif(cancelled, false), 'photo', photo, 'price', price, 'left', "left", 'includes', includes, 'bring', bring)) order by f, t, title), '[]'::jsonb)
    into list from (select * from x where f is not null and t >= y0 and f < y0 + interval '3 years' order by f, t, title limit 600) k;
  r := md5(list::text || syd_today()::text);
  if r = p_rev then return jsonb_build_object('rev', r); end if;
  return jsonb_build_object('rev', r, 'today', syd_today(), 'studio', studio_public(), 'items', list);
end $$;
revoke all on function public.calendar_public(text) from public;
grant execute on function public.calendar_public(text) to anon, authenticated;

-- ---------- 6. 2027 to start with: NSW public school holidays and public holidays. Staff only until someone shows them to families. ----------
-- From education.nsw.gov.au/schooling/calendars/2027 and nsw.gov.au/about-nsw/public-holidays, read 30 Dec 2026.
insert into public.calendar_items (title, kind, start_date, end_date, blurb) values
  ('Summer school holidays', 'school', '2026-12-18', '2027-01-27', 'NSW public schools. Students go back on Wednesday 3 February.'),
  ('Autumn school holidays', 'school', '2027-04-12', '2027-04-23', 'NSW public schools. Students go back on Thursday 29 April.'),
  ('Winter school holidays', 'school', '2027-07-05', '2027-07-16', 'NSW public schools. Students go back on Tuesday 20 July.'),
  ('Spring school holidays', 'school', '2027-09-27', '2027-10-08', 'NSW public schools. Students go back on Monday 11 October.'),
  ('Summer school holidays', 'school', '2027-12-21', '2028-01-28', 'NSW public schools.'),
  ('New Year''s Day', 'holiday', '2027-01-01', null, null), ('Australia Day', 'holiday', '2027-01-26', null, null),
  ('Good Friday', 'holiday', '2027-03-26', null, null), ('Easter Saturday', 'holiday', '2027-03-27', null, null), ('Easter Sunday', 'holiday', '2027-03-28', null, null), ('Easter Monday', 'holiday', '2027-03-29', null, null),
  ('Anzac Day', 'holiday', '2027-04-25', null, null), ('Anzac Day public holiday', 'holiday', '2027-04-26', null, null),
  ('King''s Birthday', 'holiday', '2027-06-14', null, null), ('Labour Day', 'holiday', '2027-10-04', null, null),
  ('Christmas Day', 'holiday', '2027-12-25', null, null), ('Boxing Day', 'holiday', '2027-12-26', null, null),
  ('Christmas Day public holiday', 'holiday', '2027-12-27', null, null), ('Boxing Day public holiday', 'holiday', '2027-12-28', null, null);
