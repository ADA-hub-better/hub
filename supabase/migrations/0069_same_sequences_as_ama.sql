-- The trial and new-family sequences to match AMA OS, 30 Dec 2026 (Tate). Same steps and days, in Ascendance's words.
-- Everything here starts as Record only and not approved. Nothing sends until an owner approves it and switches it on.
-- 1. After a recommendation: day 7 (email) and day 14 (text) count from the day it was sent, with the family's own joining link.
--    While a recommendation is open they replace the trial's own thank you, day 7 and day 14.
-- 2. A class pass family who missed it gets their own day 14 and monthly words, never "trial class waiting": they paid for a pass that has ended.
-- 3. New families: a workflow with the emails and text AMA sends after joining. Week 1, week 4 and birthdays were here already.
insert into public.automations (key, flow, name, description, channel, audience, subject, body, sort, marketing) values
  ('rec_day7', 'pass', 'Recommendation, day 7: the plan is still here', 'Sent from 10am, 7 days after a recommendation, if they haven''t joined.', 'email', 'family', '{students}''s place at Ascendance Academy', 'Hi {parent},

Thanks for talking with us about classes for {students}. We recommended {plan} as the best fit.

If you''d like to go ahead, it takes about 5 minutes:

{link}

If something''s holding you back (days, times or cost), reply and tell us. There''s often an option that works.

Or call us on {phone}.

The Ascendance team', 33, true),
  ('rec_day14', 'pass', 'Recommendation, day 14: should we keep their place?', 'Sent from 10am, 14 days after a recommendation, if they haven''t joined.', 'sms', 'family', null, 'Hi {parent}, should we keep {students}''s place open? Reply YES and we''ll call you, or NO and we''ll close it off. Ascendance Academy', 34, true),
  ('pass_missed14', 'pass', 'Missed their class pass: day 14', 'Sent 14 days after a class pass family were marked absent from their first class, if they came to nothing else and have not booked again.', 'sms', 'family', null, 'Hi {parent}, {students} missed out on the class pass week at Ascendance Academy. If you''d still like to come along, just reply and we''ll find a time that suits. No pressure at all.', 45, true),
  ('pass_missed_month', 'pass', 'Missed their class pass: monthly', 'Sent 30, 60 and 90 days after a class pass family were marked absent from their first class, if they came to nothing else and have not booked again.', 'sms', 'family', null, 'Hi {parent}, it''s Ascendance Academy. If {students} would still like to try dance, acro or circus, just reply anytime and we''ll find a class that suits.', 46, true)
on conflict (key) do nothing;

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.trial_follow_up(timestamptz)'::regprocedure);
  n := replace(d, 'select ''trial_missed14'', (y.yr).*', 'select case when one then ''trial_missed14'' else ''pass_missed14'' end, (y.yr).*'); if n = d then raise exception 'trial_follow_up: day 14 not found'; end if; d := n;
  n := replace(d, 'select ''trial_missed_month'', (y.yr).*', 'select case when one then ''trial_missed_month'' else ''pass_missed_month'' end, (y.yr).*'); if n = d then raise exception 'trial_follow_up: monthly not found'; end if; d := n;
  -- an open recommendation has its own follow-up
  n := replace(d, 'and came and chase and', 'and came and chase and not exists (select 1 from joins j where j.family_id = (y.yr).family_id and j.why is not null and j.status = ''open'' and (j.created_at at time zone ''Australia/Sydney'')::date >= y.pass_start) and');
  if n = d or (length(n) - length(d)) % 3 <> 0 then raise exception 'trial_follow_up: came not found'; end if;
  execute n;
end $$;

create or replace function public.rec_follow_up(p_now timestamptz default now()) returns int language plpgsql security definer set search_path = public as $$
declare loc timestamp := p_now at time zone 'Australia/Sydney'; t date := loc::date; h int := extract(hour from loc); r record; a automations; hub text; st jsonb := studio_public(); txt text; sub text; k text; v text; n int := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('rec_follow_up')) or h < 10 or h >= 20 or studio_closed(t) then return 0; end if;
  select rtrim(coalesce(nullif((select value ->> 'hub_url' from settings where key = 'ghl'), ''), 'https://hub.ascendance-online.com'), '/') into hub;
  for r in
    with j as (
      select x.*, (x.created_at at time zone 'Australia/Sydney')::date sent from joins x where x.why is not null and x.status = 'open' and x.created_at > p_now - interval '100 days'
    ), w as (
      select j.*, s7, s14 from j cross join lateral (select private.open_from(sent + 7) s7) w1 cross join lateral (select private.open_from(greatest(sent + 14, s7 + 7)) s14) w2
      -- not a family whose trial staff have since closed, or who has a call from staff coming up
      where not exists (select 1 from trials z where z.family_id = j.family_id and (z.follow_up_on >= t or (z.status = 'not_joining' and z.closed_at > j.created_at)))
    ), due as (select 'rec_day7' key, w.* from w where t - s7 between 0 and 2 union all select 'rec_day14', w.* from w where t - s14 between 0 and 2)
    select d.key, d.family_id, 'follow:' || d.key || ':' || d.id related, d.token, f.parent_first pf, f.parent_last pl, f.mobile mob, f.email em,
      array(select distinct split_part(trim(e ->> 'name'), ' ', 1) from jsonb_array_elements(d.kids) e order by 1) names,
      (select case when count(distinct e ->> 'plan') = 1 then min(e ->> 'plan') else string_agg((e ->> 'plan') || ' for ' || split_part(trim(e ->> 'name'), ' ', 1), ' and ' order by o) end from jsonb_array_elements(d.kids) with ordinality q(e, o)) plan
    from due d join families f on f.id = d.family_id and f.erased_at is null
  loop
    select * into a from automations where key = r.key and mode <> 'off'; if a.key is null or exists (select 1 from outbox where related = r.related) then continue; end if;
    if a.channel = 'email' and coalesce(r.em, '') = '' or a.channel = 'sms' and coalesce(r.mob, '') = '' then continue; end if;
    txt := a.body; sub := a.subject;
    for k, v in select * from (values ('parent', r.pf), ('students', case when cardinality(r.names) > 1 then array_to_string(r.names[1:cardinality(r.names) - 1], ', ') || ' and ' || r.names[cardinality(r.names)] else r.names[1] end),
      ('plan', r.plan), ('link', hub || '/join/?t=' || r.token), ('phone', st ->> 'phone'), ('address', st ->> 'address'), ('studio', st ->> 'name')) q(a, b)
    loop txt := replace(txt, '{' || k || '}', coalesce(v, '')); sub := replace(sub, '{' || k || '}', coalesce(v, '')); end loop;
    insert into outbox (automation, family_id, channel, to_name, to_addr, subject, body, status, related)
      values (a.key, r.family_id, a.channel, concat_ws(' ', r.pf, r.pl), case a.channel when 'sms' then r.mob else r.em end, sub, txt, case when a.mode = 'send' then 'queued' else 'recorded' end, r.related) on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.rec_follow_up(timestamptz) from public, anon, authenticated;
select cron.schedule('hub-rec-follow-up', '*/5 * * * *', 'select public.rec_follow_up()');

-- the new-family emails run as a workflow, so owners can change the words and the days, or delete a step
insert into public.workflows (id, name, flow, trigger, notes, created_by) values ('a5ce0069-0000-4000-8000-000000000001', 'New families', 'care', 'joined', 'The same steps as AMA OS. Week 1 and week 4 texts are built into the hub.', null) on conflict (id) do nothing;
insert into public.automations (key, flow, name, description, channel, audience, subject, body, sort, marketing, custom, workflow, trigger, trigger_days)
select x.key, 'care', x.name, 'Workflow: New families', x.channel, 'family', x.subject, x.body, x.sort, x.marketing, true, 'a5ce0069-0000-4000-8000-000000000001', 'joined', x.days from (values
  ('wf_new_welcome', 'Welcome to Ascendance', 'email', 'Welcome to Ascendance Academy', 'Hi {parent},

Welcome to Ascendance Academy! {students} is officially enrolled, and we''re really glad to have you with us.

BEFORE THE NEXT CLASS

Uniform: full uniform and the right shoes are needed for every class. You can buy them at the studio.

Arrive a few minutes early so everyone is ready to start on time, and bring a water bottle.

YOUR PARENT APP

See classes, book make-ups and follow progress here: {app}

Can''t make a class? Tap Can''t make it in the app and you can book a make-up.

Questions? Reply to this email or call {phone}.

The Ascendance team', 0, 101, false),
  ('wf_new_day2', 'Day 2: getting into the routine', 'email', 'Getting {students} ready for class', 'Hi {parent},

A few things that make the first weeks easier:

Put a name inside the uniform and shoes, so nothing goes missing.

Tie hair up before you leave home, and pack a water bottle.

Pick the same days each week and make them part of the routine. Coming regularly is what helps {students} improve.

Any questions, just reply.

The Ascendance team', 2, 102, true),
  ('wf_new_day14', 'Day 14: how progress works', 'email', 'Two weeks in: how progress works', 'Hi {parent},

Two weeks in! Here''s how {students} moves forward at Ascendance.

Every style has levels, and every level has a list of skills. When a teacher sees a skill done well, they tick off a star. When all the stars in a level are done, that level is complete.

You can see the stars in your parent app: {app}

Any questions, just reply.

The Ascendance team', 14, 103, true),
  ('wf_new_day35', 'Day 35: how to help at home', 'email', 'How to help {students} at home', 'Hi {parent},

Five weeks in, and the habits are forming. Three things make the biggest difference:

Ask what they worked on. "What was the hardest thing today?" gets a better answer than "How was class?"

Celebrate effort, not just levels. Turning up and trying hard is what earns the next star.

Keep the routine. Same days each week. Busy weeks are when the habit matters most.

Want to talk about how {students} is going? Reply and we''ll set up a chat.

The Ascendance team', 35, 104, true),
  ('wf_new_day90', 'Day 90: a big milestone', 'sms', null, 'Hi {parent}, {students} has finished their first 90 days at Ascendance Academy! That''s a big milestone. Thanks for being part of the Ascendance family. See you in class!', 90, 105, true),
  ('wf_new_rate', 'Yearly membership rate note', 'email', 'Your Ascendance membership: a note about next month', 'Hi {parent},

{students} is nearly a year into classes at Ascendance Academy, and we wanted to give you a heads-up about your yearly membership update.

As set out in your membership terms, your weekly rate increases by 3% every 52 weeks. Nothing changes in how you pay, and your classes stay the same.

If you have any questions, just reply to this email or call us on {phone}.

Thank you for being part of Ascendance.

The Ascendance team', 335, 106, false),
  ('wf_new_year1', 'One year anniversary', 'email', 'Happy one-year anniversary, {students}!', 'Hi {parent},

One year ago, {students} started at Ascendance Academy. That''s a whole year of turning up and working hard, and we''re proud of the progress.

Thank you for trusting us with {students}. We''re looking forward to the year ahead.

The Ascendance team', 365, 107, true)
) x(key, name, channel, subject, body, days, sort, marketing) on conflict (key) do nothing;
