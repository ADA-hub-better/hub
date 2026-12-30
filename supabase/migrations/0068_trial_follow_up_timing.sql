-- Four timing fixes for the free trial and class pass follow-up, 30 Dec 2026. No wording changes, and nothing is approved or switched on.
-- 1. Booked after 5pm for the next day: no "see you tomorrow" minutes after the booking text.
-- 2. While the studio is closed the follow-ups wait, and go once it is open again.
-- 3. A family who already has a member gets no follow-up.
-- 4. A closure added over a booked first class makes a to-do to call the family.

-- the first day from this one that the studio is open
create or replace function private.open_from(p_day date) returns date language sql stable set search_path = public as $$
  select coalesce((select g::date from generate_series(p_day, p_day + 200, interval '1 day') g where not studio_closed(g::date) order by g limit 1), p_day + 200)
$$;
revoke all on function private.open_from(date) from public, anon, authenticated;

create or replace function public.trial_follow_up(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare loc timestamp := p_now at time zone 'Australia/Sydney'; t date := loc::date; h int := extract(hour from loc); r record; a automations; hub text; st jsonb := studio_public(); txt text; sub text; k text; v text; kids text; n int := 0; shut boolean := studio_closed((p_now at time zone 'Australia/Sydney')::date);
begin
  if not pg_try_advisory_xact_lock(hashtext('trial_follow_up')) or h < 8 or h >= 20 then return 0; end if; -- the hours texts go out
  select rtrim(coalesce(nullif((select value ->> 'hub_url' from settings where key = 'ghl'), ''), 'https://hub.ascendance-online.com'), '/') into hub;
  for r in
    with x as (
      select tr.*, s.first, s.status s_status, c.name cls, c.start_time, tr.pass_start + c.start_time starts, tr.pass_start + c.end_time ends, tr.pass_start = tr.pass_end one,
        exists (select 1 from attendance b where b.student_id = tr.student_id and b.status <> 'absent' and b.date between tr.pass_start and tr.pass_end) came,
        exists (select 1 from attendance b where b.student_id = tr.student_id and b.status = 'absent' and b.class_id = tr.first_class_id and b.date = tr.pass_start) absent,
        exists (select 1 from students m where m.family_id = tr.family_id and m.status in ('active', 'hold', 'cancelling')) member
      from trials tr join students s on s.id = tr.student_id left join classes c on c.id = tr.first_class_id where tr.pass_end >= t - 200
    ), y as (select x.*, (x.created_at at time zone 'Australia/Sydney') made, bool_or(came) over (partition by family_id, pass_end) any_came,
        -- no family with a member, and nobody who has joined, been booked in again, or has a call from staff coming up is followed up
        x.status not in ('joined', 'not_joining') and not x.member and coalesce(x.follow_up_on < t, true)
          and not exists (select 1 from trials z where z.family_id = x.family_id and z.id <> x.id and (z.pass_start > x.pass_end or (z.pass_end >= t and z.status in ('booked', 'attended')))) chase from x
    ), z as ( -- the day each follow-up goes: its usual day, or once the studio is open again, keeping the gap from the one before so they never arrive together
      select y yr, y.pass_start, y.pass_end, y.one, y.came, y.any_came, y.absent, y.chase, y.ends, s1, s7, s14, late, m3, m14, m30, m60, m90 from y
        cross join lateral (select private.open_from(pass_end + 1) s1) w1 cross join lateral (select private.open_from(greatest(pass_end + 7, s1 + 6)) s7) w2 cross join lateral (select private.open_from(greatest(pass_end + 14, s7 + 7)) s14) w3
        cross join lateral (select private.open_from(pass_start + 1) + 1 late) w4 cross join lateral (select private.open_from(greatest(pass_start + 3, late + 1)) m3) w5 cross join lateral (select private.open_from(greatest(pass_start + 14, m3 + 11)) m14) w6
        cross join lateral (select private.open_from(greatest(pass_start + 30, m14 + 16)) m30) w7 cross join lateral (select private.open_from(greatest(pass_start + 60, m30 + 30)) m60) w8 cross join lateral (select private.open_from(greatest(pass_start + 90, m60 + 30)) m90) w9
    ), due as (
      -- before the first class: one message for each class, whoever is in it
      select 'trial_booked_email' key, y.*, first_class_id::text || pass_start slot from y where status = 'booked' and starts > loc and made between loc - interval '13 hours' and loc - interval '10 minutes'
      union all select 'trial_day_before', y.*, first_class_id::text || pass_start from y where status = 'booked' and pass_start = t + 1 and h >= 17 and made < t + time '17:00' and not studio_closed(pass_start)
      union all select 'trial_two_hours', y.*, first_class_id::text || pass_start from y where status = 'booked' and starts > loc and starts <= loc + interval '2 hours' and made < starts - interval '1 day' and not studio_closed(pass_start)
      -- afterwards: one message for the family, on days the studio is open
      union all select 'trial_thanks', (y.yr).*, pass_end::text from z y where not shut and one and came and chase and t = s1 and h >= 9
      union all select 'trial_day7', (y.yr).*, pass_end::text from z y where not shut and came and chase and t - s7 between 0 and 2 and h >= 10
      union all select 'trial_day14', (y.yr).*, pass_end::text from z y where not shut and came and chase and t - s14 between 0 and 2 and h >= 10
      union all select 'trial_missed', (y.yr).*, pass_end::text from z y where not shut and absent and not any_came and chase and t between pass_start and late and ends <= loc
      union all select 'trial_missed3', (y.yr).*, pass_end::text from z y where not shut and one and absent and not any_came and chase and t - m3 between 0 and 3 and h >= 10
      union all select 'trial_missed14', (y.yr).*, pass_end::text from z y where not shut and absent and not any_came and chase and t - m14 between 0 and 6 and h >= 10
      union all select 'trial_missed_month', (y.yr).*, pass_end || ':' || m from z y, unnest(array[30, 60, 90], array[m30, m60, m90]) q(m, on_m) where not shut and absent and not any_came and chase and t - on_m between 0 and 4 and h >= 10
      union all select 'trial_cancelled', y.*, pass_end::text from y where not shut and status = 'not_joining' and outcome_note like 'Cancelled%' and t - private.open_from((closed_at at time zone 'Australia/Sydney')::date + 1) between 0 and 5 and (closed_at at time zone 'Australia/Sydney') < coalesce(starts, pass_start + time '23:59')
        and not member and h >= 10 and not exists (select 1 from trials z where z.family_id = y.family_id and z.id <> y.id and (z.pass_start > y.pass_end or (z.pass_end >= t and z.status in ('booked', 'attended'))))
    )
    select d.key, d.family_id, 'follow:' || d.key || ':' || d.family_id || ':' || d.slot related, array_agg(d.first order by d.first) names, array_agg(d.id) ids, min(d.cls) cls, min(d.pass_start) on_day, min(d.start_time) at_time, min(f.parent_first) pf, min(f.parent_last) pl, min(f.mobile) mob, min(f.email) em
    from due d join families f on f.id = d.family_id and f.erased_at is null group by d.key, d.family_id, d.slot
  loop
    select * into a from automations where key = r.key and mode <> 'off'; if a.key is null or exists (select 1 from outbox where related = r.related) then continue; end if;
    if a.channel = 'email' and coalesce(r.em, '') = '' or a.channel = 'sms' and coalesce(r.mob, '') = '' then continue; end if;
    r.names := array(select distinct unnest(r.names) order by 1); kids := case when cardinality(r.names) > 1 then array_to_string(r.names[1:cardinality(r.names) - 1], ', ') || ' and ' || r.names[cardinality(r.names)] else r.names[1] end;
    txt := a.body; sub := a.subject;
    for k, v in select * from (values ('time', replace(to_char(r.at_time, 'FMHH12:MIam'), ':00', '')), ('day_name', to_char(r.on_day, 'FMDay')), ('address', st ->> 'address'), ('phone', st ->> 'phone'), ('studio', st ->> 'name'),
      ('first_class', case when r.cls is null then to_char(r.on_day, 'FMDy FMDD Mon') else r.cls || ', ' || to_char(r.on_day, 'FMDy FMDD Mon') || ' at ' || replace(to_char(r.at_time, 'FMHH12:MIam'), ':00', '') end),
      ('friend_link', hub || coalesce((select '/f/' || min(friend_code) from pass_requests where trial_id = any(r.ids) and friend_code is not null), '/trial/')), ('parent', r.pf), ('students', kids)) q(a, b)
    loop txt := replace(txt, '{' || k || '}', coalesce(v, '')); sub := replace(sub, '{' || k || '}', coalesce(v, '')); end loop;
    insert into outbox (automation, family_id, channel, to_name, to_addr, subject, body, status, related)
      values (a.key, r.family_id, a.channel, concat_ws(' ', r.pf, r.pl), case a.channel when 'sms' then r.mob else r.em end, sub, txt, case when a.mode = 'send' then 'queued' else 'recorded' end, r.related) on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.trial_follow_up(timestamptz) from public, anon, authenticated;

-- a closure added over a first class: the reminders stop by themselves, so somebody needs to tell the family
create or replace function private.closure_trials() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into tasks (title, due, family_id)
    select 'Call ' || trim(f.parent_first || ' ' || coalesce(f.parent_last, '')) || ': the studio is now closed on ' || to_char(tr.pass_start, 'FMDy FMDD Mon') || ', when ' || string_agg(distinct s.first, ' and ') || ' had a first class booked. Find another time and Rebook it.', syd_today(), f.id
    from trials tr join students s on s.id = tr.student_id join families f on f.id = tr.family_id and f.erased_at is null
    where tr.status = 'booked' and tr.pass_start >= syd_today() and studio_closed(tr.pass_start)
      and (tg_op = 'INSERT' or not exists (select 1 from jsonb_array_elements(case when jsonb_typeof(old.value) = 'array' then old.value else '[]'::jsonb end) c where tr.pass_start between (c ->> 'from')::date and (c ->> 'to')::date))
    group by f.id, f.parent_first, f.parent_last, tr.pass_start;
  return null;
end $$;
revoke all on function private.closure_trials() from public, anon, authenticated;
drop trigger if exists closure_trials on public.settings;
create trigger closure_trials after insert or update of value on public.settings for each row when (new.key = 'closures') execute function private.closure_trials();
