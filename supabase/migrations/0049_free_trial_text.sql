-- Free trial of one class, 29 Dec 2026: its own confirmation text, because the class pass one says they have 7 days.
-- Starts as Record only like the others: nothing is sent until an owner approves it. A free trial is a row in trials that starts and ends the same day.
insert into public.automations (key, flow, name, description, channel, audience, subject, body, sort, marketing) values
('trial_welcome','pass','Free trial booked','Sent when a free trial of one class is booked.','sms','family',null,
'Hi {parent}, we have a free trial booked for {students} at Ascendance Academy: {first_class}. Wear comfy sports clothes with hair tied up and bring a water bottle; we supply all equipment. Any questions, or if you can''t make it, just reply here.',5,false)
on conflict (key) do nothing;
