-- Opening / closing checklists (the items live in settings 'checklists'; ticks are per day),
-- and the keep-in-touch texts. Every new text starts as Record only.

create table if not exists public.checklist_ticks (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  list text not null check (list in ('open','close')),
  item text not null,
  by uuid references public.staff(id) on delete set null,
  at timestamptz not null default now(),
  unique (date, list, item)
);
create index if not exists checklist_ticks_date on public.checklist_ticks (date);
alter table public.checklist_ticks enable row level security;
drop policy if exists staff_all on public.checklist_ticks;
create policy staff_all on public.checklist_ticks for all to authenticated using (public.is_staff()) with check (public.is_staff());

insert into public.automations (key, flow, name, description, channel, audience, subject, body, sort) values
('miss_you','care','We miss you','Sent when a student has missed 2 weeks of class (not on a hold).','sms','family',null,
'Hi {parent}, we have missed {students} in class the last couple of weeks! Everything OK? If the times aren''t working any more, just reply and we can find a better class.',300),
('new_week1','care','New family: week 1','Sent one week after a new family starts.','sms','family',null,
'Hi {parent}, it''s the team at Ascendance. How was {students}''s first week? Any questions about classes, uniform or anything else, just reply here. Your parent app: {app}',310),
('new_week4','care','New family: week 4','Sent four weeks after a new family starts.','sms','family',null,
'Hi {parent}, {students} has been with us a month now! We would love to hear how it is going. Want to try another style? Members can come to any class for their age.',320),
('birthday','care','Happy birthday','Sent on a student''s birthday.','sms','family',null,
'Happy birthday {students}! Have the best day. From everyone at Ascendance Academy.',330),
('level_complete','care','Level complete','Sent when a student earns every star in a level.','sms','family',null,
'Hi {parent}, big news: {students} has finished {level} in {discipline}! Every skill done. We are so proud. See their stars in your parent app: {app}',340),
('reenrol_chase','parents','Re-enrolment reminder','Sent 5 days after the re-enrolment link if there is no answer yet.','sms','family',null,
'Hi {parent}, just a reminder to lock in {students}''s {round} spot at Ascendance. It takes 30 seconds: {link}',215)
on conflict (key) do nothing;

update public.automations set body = body || ' Book it in your parent app: {app}' where key = 'makeup_owed' and approved_at is null and body not like '%{app}%';
