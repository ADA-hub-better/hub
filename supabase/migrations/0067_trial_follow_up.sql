-- The follow-up for free trials and class passes, 30 Dec 2026: the same steps AMA OS sends for its trials, in Ascendance's words.
-- Booked: an email with the booking text, a reminder from 5pm the day before, another 2 hours before. Came: thank you, day 7, day 14.
-- Missed: that day, day 3, day 14, then day 30, 60 and 90. Cancelled: the next day. All start as Record only, like every message here.
-- "Missed" needs staff to mark them absent on the roll, so a family who came is never told we missed them.
insert into public.automations (key, flow, name, description, channel, audience, subject, body, sort, marketing) values
  ('trial_booked_email', 'pass', 'Booked: what to expect', 'Sent with the booking text, for free trials and class passes, if we have an email.', 'email', 'family', 'You''re booked: {students}''s first class on {day_name}', 'Hi {parent},

We''re looking forward to meeting {students} at Ascendance Academy, {address}.

First class: {first_class}

BEFORE YOU COME

Arrive 10 minutes early so we can say hello and show you around.

Wear comfy sports clothes with hair tied up. We supply all the equipment.

Bring a water bottle.

After class, tell us how it went and we''ll help you find the classes that suit best. No pressure to decide on the day.

BRING A FRIEND

Dance is better with a friend. Send them this link to book a free trial too: {friend_link}

Need to change the time? Just reply to this email or call {phone}.

The Ascendance team', 6, false),
  ('trial_day_before', 'pass', 'Reminder: the day before', 'Sent from 5pm the day before their first class.', 'sms', 'family', null, 'Hi {parent}, see you tomorrow at {time} for {students}''s first class at Ascendance Academy, {address}. Comfy sports clothes, hair tied up and a water bottle is all they need.', 7, false),
  ('trial_two_hours', 'pass', 'Reminder: 2 hours before', 'Sent 2 hours before their first class, if it was booked more than a day ahead.', 'sms', 'family', null, 'Hi {parent}, looking forward to meeting {students} at {time} today. Please arrive 10 minutes early so we can say hello. Ascendance Academy', 8, false),
  ('trial_thanks', 'pass', 'Free trial: thank you for coming', 'Sent from 9am the day after a free trial they came to.', 'sms', 'family', null, 'Hi {parent}, it was great having {students} in class yesterday! Any questions about classes or memberships, just reply here. Ascendance Academy', 13, true),
  ('trial_day7', 'pass', 'Day 7: their place is still here', 'Sent from 10am, 7 days after the free trial or class pass ends, if they came and haven''t joined.', 'email', 'family', '{students}''s place at Ascendance Academy', 'Hi {parent},

Thanks again for bringing {students} to try our classes.

If you''d like to keep going, just reply to this email and we''ll set it up for you.

If something''s holding you back (days, times or cost), reply and tell us. There''s often an option that works.

Or call us on {phone}.

The Ascendance team', 31, true),
  ('trial_day14', 'pass', 'Day 14: should we keep their place?', 'Sent from 10am, 14 days after the free trial or class pass ends, if they came and haven''t joined.', 'sms', 'family', null, 'Hi {parent}, should we keep {students}''s place open? Reply YES and we''ll call you, or NO and we''ll close it off. Ascendance Academy', 32, true),
  ('trial_missed', 'pass', 'Missed it: sorry we missed you', 'Sent once the class is over and staff have marked them absent on the roll.', 'sms', 'family', null, 'Hi {parent}, sorry we missed {students} at Ascendance Academy. No problem at all. Would you like to book another time? Just reply here and we''ll find a class that suits.', 40, true),
  ('trial_missed3', 'pass', 'Missed it: day 3', 'Sent 3 days after a class they were marked absent from, if they have not booked again.', 'sms', 'family', null, 'Hi {parent}, just checking in after {students}''s missed class at Ascendance. We''d love to see {students} in the studio. Would you like another time? Just reply here and we''ll book one in.', 41, true),
  ('trial_missed14', 'pass', 'Missed it: day 14', 'Sent 14 days after a class they were marked absent from, if they have not booked again.', 'sms', 'family', null, 'Hi {parent}, we still have a trial class waiting for {students} at Ascendance Academy. If you''d like to give it another go, just reply and we''ll find a class that suits. No pressure at all.', 42, true),
  ('trial_missed_month', 'pass', 'Missed it: monthly', 'Sent 30, 60 and 90 days after a class they were marked absent from, if they have not booked again.', 'sms', 'family', null, 'Hi {parent}, it''s Ascendance Academy. If {students} would still like to try dance, acro or circus, the trial class is still waiting. Reply anytime and we''ll book a class that suits.', 43, true),
  ('trial_cancelled', 'pass', 'Cancelled: find another time', 'Sent the day after staff mark a coming trial or class pass as cancelled.', 'sms', 'family', null, 'Hi {parent}, we saw {students}''s first class at Ascendance Academy was cancelled. No problem at all. Would you like to book another time? Just reply here and we''ll find a class that suits.', 44, true)
on conflict (key) do nothing;

-- when staff closed a trial, so the "cancelled" text goes the next day
alter table public.trials add column if not exists closed_at timestamptz;
create or replace function private.trial_closed() returns trigger language plpgsql set search_path = public as $$
begin new.closed_at := case when new.status <> 'not_joining' then null when old.status = 'not_joining' then old.closed_at else now() end; return new; end $$;
revoke all on function private.trial_closed() from public, anon, authenticated;
drop trigger if exists trial_closed on public.trials;
create trigger trial_closed before update of status on public.trials for each row execute function private.trial_closed();

create or replace function public.trial_follow_up(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare loc timestamp := p_now at time zone 'Australia/Sydney'; t date := loc::date; h int := extract(hour from loc); r record; a automations; hub text; st jsonb := studio_public(); txt text; sub text; k text; v text; kids text; n int := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('trial_follow_up')) or h < 8 or h >= 20 then return 0; end if; -- the hours texts go out
  select rtrim(coalesce(nullif((select value ->> 'hub_url' from settings where key = 'ghl'), ''), 'https://hub.ascendance-online.com'), '/') into hub;
  for r in
    with x as (
      select tr.*, s.first, s.status s_status, c.name cls, c.start_time, tr.pass_start + c.start_time starts, tr.pass_start + c.end_time ends, tr.pass_start = tr.pass_end one,
        exists (select 1 from attendance b where b.student_id = tr.student_id and b.status <> 'absent' and b.date between tr.pass_start and tr.pass_end) came,
        exists (select 1 from attendance b where b.student_id = tr.student_id and b.status = 'absent' and b.class_id = tr.first_class_id and b.date = tr.pass_start) absent
      from trials tr join students s on s.id = tr.student_id left join classes c on c.id = tr.first_class_id where tr.pass_end >= t - 100
    ), y as (select x.*, (x.created_at at time zone 'Australia/Sydney') made, bool_or(came) over (partition by family_id, pass_end) any_came,
        -- nobody who has joined, been booked in again, or has a call from staff coming up is followed up
        x.status not in ('joined', 'not_joining') and x.s_status not in ('active', 'hold', 'cancelling') and coalesce(x.follow_up_on < t, true)
          and not exists (select 1 from trials z where z.family_id = x.family_id and z.id <> x.id and (z.pass_start > x.pass_end or (z.pass_end >= t and z.status in ('booked', 'attended')))) chase from x
    ), due as (
      -- before the first class: one message for each class, whoever is in it
      select 'trial_booked_email' key, y.*, first_class_id::text || pass_start slot from y where status = 'booked' and starts > loc and made between loc - interval '13 hours' and loc - interval '10 minutes'
      union all select 'trial_day_before', y.*, first_class_id::text || pass_start from y where status = 'booked' and pass_start = t + 1 and h >= 17 and not studio_closed(pass_start)
      union all select 'trial_two_hours', y.*, first_class_id::text || pass_start from y where status = 'booked' and starts > loc and starts <= loc + interval '2 hours' and made < starts - interval '1 day' and not studio_closed(pass_start)
      -- afterwards: one message for the family
      union all select 'trial_thanks', y.*, pass_end::text from y where one and came and chase and pass_end = t - 1 and h >= 9
      union all select 'trial_day7', y.*, pass_end::text from y where came and chase and t - pass_end between 7 and 9 and h >= 10
      union all select 'trial_day14', y.*, pass_end::text from y where came and chase and t - pass_end between 14 and 16 and h >= 10
      union all select 'trial_missed', y.*, pass_end::text from y where absent and not any_came and chase and t - pass_start between 0 and 2 and ends <= loc
      union all select 'trial_missed3', y.*, pass_end::text from y where absent and not any_came and chase and t - pass_start between 3 and 6 and pass_end < t and h >= 10
      union all select 'trial_missed14', y.*, pass_end::text from y where absent and not any_came and chase and t - pass_start between 14 and 20 and h >= 10
      union all select 'trial_missed_month', y.*, pass_end || ':' || m from y, unnest(array[30, 60, 90]) m where absent and not any_came and chase and t - pass_start between m and m + 4 and h >= 10
      union all select 'trial_cancelled', y.*, pass_end::text from y where status = 'not_joining' and outcome_note like 'Cancelled%' and (closed_at at time zone 'Australia/Sydney')::date between t - 6 and t - 1 and (closed_at at time zone 'Australia/Sydney') < coalesce(starts, pass_start + time '23:59')
        and s_status not in ('active', 'hold', 'cancelling') and h >= 10 and not exists (select 1 from trials z where z.family_id = y.family_id and z.id <> y.id and (z.pass_start > y.pass_end or (z.pass_end >= t and z.status in ('booked', 'attended'))))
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
select cron.schedule('hub-trial-follow-up', '*/5 * * * *', 'select public.trial_follow_up()');
