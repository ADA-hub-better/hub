-- The text that tells a family the Sunday check gave them a make-up (30 Dec 2026). Starts OFF: nothing is recorded or sent until an owner approves the
-- wording and switches it on. One text per family per check, however many classes were missed. The hub's daily sweep queues it (site/app.js).
insert into public.automations (key, flow, name, description, channel, audience, mode, subject, body, sort, marketing) values
('makeup_sunday','makeup','Make-up added on Sunday','Sent after the Sunday check gives a family a make-up for a missed class. One text per family, even if they missed a few.','sms','family','off',null,
'Hi {parent}, we''ve added a free make-up for {students} after a missed class. Use it in any class for their age by 31 December. Pick a time in your parent app: {app}',141,false)
on conflict (key) do nothing;
