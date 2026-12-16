-- Ascendance Hub: message templates (all start as "record only": nothing is sent until the owner approves and switches a flow on)
-- Placeholders: {parent} {students} {studio} {phone} {ref} {link} {start} {end} {back} {notice_start} {last_payment}
--               {last_class} {plan} {effective} {pass_start} {pass_end} {first_class} {reason} {staff}
insert into public.automations (key, flow, name, description, channel, audience, subject, body, sort) values
('pass_welcome','pass','Class pass booked','Sent when a 7-day Unlimited Class Pass is booked.','sms','family',null,
'Hi {parent}, welcome to Ascendance Academy! {students}''s 7-day Unlimited Class Pass runs {pass_start} to {pass_end}. First class: {first_class}. Wear comfy sports clothes with hair tied up; we supply all equipment. Any questions, just reply here.',10),
('pass_midway','pass','Class pass check-in','Sent on day 4 of the class pass.','sms','family',null,
'Hi {parent}, it''s the team at Ascendance. How is {students} enjoying the classes so far? The pass runs until {pass_end}, so there is still time to try another style. Just reply if you''d like a hand picking one.',20),
('pass_end','pass','Class pass finished','Sent the day after the pass ends if they have not joined.','sms','family',null,
'Hi {parent}, thank you for coming in to Ascendance this week. We loved having {students} in class. If you''d like to keep going, memberships start from $35 a week and include everything. Just reply here and we''ll set it up.',30),
('hold_sign','hold','Hold: sign link email','Sent when a hold is taken.','email','family','Please sign your Ascendance membership hold ({ref})',
'Dear {parent},

Thank you for speaking with {staff} about pausing {students}''s membership at Ascendance Academy.

We look forward to welcoming {students} back on {back}.

Please open the link below to check the details and sign the hold agreement. It takes about a minute.

{link}

Hold starts: {start}
Hold ends and billing restarts: {back}

Once you have signed, we will email you a copy for your records.

If any of these details are incorrect, please reply to this email or call us on {phone}.

Kind regards,
Ascendance Academy',40),
('hold_signed','hold','Hold: signed copy email','Sent when the family signs.','email','family','Your signed Ascendance membership hold ({ref})',
'Dear {parent},

Thank you for signing. This email confirms the hold on {students}''s membership at Ascendance Academy.

Hold starts: {start}
Hold ends and billing restarts: {back}

If any of these details are incorrect, please reply to this email or call us on {phone}.

Kind regards,
Ascendance Academy',50),
('hold_start','hold','Hold: first day text','Sent on the day the hold starts.','sms','family',null,
'Hi {parent}, it''s the team at Ascendance. {students}''s hold starts today. Their spot is saved and we look forward to having them back on {back}. Let us know if there''s anything we can do.',60),
('hold_back','hold','Hold: back-soon text','Sent 5 days before the hold ends.','sms','family',null,
'Hi {parent}, {students} is due back at Ascendance from {back} and the class can''t wait to see them. Payments restart from that date, as agreed. If they need more time, please reply here before then.',70),
('cancel_sign','cancel','Cancellation: sign link email','Sent when a cancellation is taken.','email','family','Please confirm your Ascendance cancellation ({ref})',
'Hi {parent},

Thanks for talking with {staff} about {students} finishing up at Ascendance Academy.

Please open the link below to check the details, agree to the dates and sign. It takes about a minute.

{link}

Your 1 month''s notice started on {notice_start}, so payments continue until {last_payment}. {students} is welcome in class until {last_class}.

Once you have signed, we will email you a copy for your records.

If anything isn''t right, just reply to this email or call us on {phone}.

Thank you for dancing with us,
Ascendance Academy',80),
('cancel_signed','cancel','Cancellation: signed copy email','Sent when the family signs.','email','family','Your signed Ascendance cancellation ({ref})',
'Hi {parent},

Thank you for signing. This email confirms the cancellation notice for {students} at Ascendance Academy.

Notice started: {notice_start}
Payments continue until: {last_payment}
Last class: {last_class}

If anything isn''t right, reply to this email or call us on {phone}.

Thank you for dancing with us,
Ascendance Academy',90),
('cancel_sendoff','cancel','Cancellation: send-off text','Sent 2 days before the last class.','sms','family',null,
'Hi {parent}, {students}''s last class at Ascendance is on {last_class}. We''d love to give them a proper send-off, so we hope to see them there.',100),
('cancel_survey','cancel','Cancellation: exit survey text','Sent the day after the last class.','sms','family',null,
'Hi {parent}, thank you for being part of Ascendance Academy. How would you rate {students}''s time with us, from 1 to 5? And is there one thing we could have done better? Just reply here.',110),
('cancel_staff','cancel','Staff: cancellation taken','Tells the owner when a cancellation is taken.','sms','staff',null,
'Ascendance: {ref} {parent} ({students}) is cancelling. Reason: {reason}. Last class {last_class}. Taken by {staff}.',120),
('change_sign','change','Membership change: sign link text','Sent when a membership change is set up.','sms','family',null,
'Hi {parent}, here''s your Ascendance membership change to sign: {link} It confirms {students}''s move to {plan} from {effective}. Any questions, just reply here. Ascendance Academy',130),
('makeup_owed','makeup','Make-up reminder','Sent the day after a missed class.','sms','family',null,
'Hi {parent}, we missed {students} in class yesterday. No stress: you can catch up in any class for their age group in the coming weeks at no extra cost. Just check in when you arrive.',140);

-- Starter skills list for the level pathway. Replace with the studio's own pathway in Settings.
insert into public.skills (discipline, level, name, sort) values
('acro','Level 1','Forward roll',1),('acro','Level 1','Bridge from the floor',2),('acro','Level 1','Cartwheel',3),('acro','Level 1','Headstand (3 sec)',4),
('acro','Level 2','Handstand (3 sec)',5),('acro','Level 2','Bridge kick-over',6),('acro','Level 2','Round-off',7),('acro','Level 2','Backward roll',8),
('acro','Level 3','Front walkover',9),('acro','Level 3','Back walkover',10),('acro','Level 3','Aerial',11),('acro','Level 3','Front handspring',12),
('circus','Level 1','3-ball juggle cascade',13),('circus','Level 1','Waist hula hoop (30 sec)',14),('circus','Level 1','Silks: basic climb',15),('circus','Level 1','Lyra: mount and seat',16),
('circus','Level 2','Silks: foot lock',17),('circus','Level 2','Lyra: mermaid',18),('circus','Level 2','Hoop: multi-hoop',19),('circus','Level 2','Silks: inversion',20),
('dance','Level 1','Turn-out and positions of the feet',21),('dance','Level 1','Chassé',22),('dance','Level 1','Single pirouette',23),('dance','Level 1','Shuffle and flap (tap)',24),
('dance','Level 2','Grand jeté',25),('dance','Level 2','Double pirouette',26),('dance','Level 2','Leap with split',27),('dance','Level 2','Learn and perform a full routine',28),
('tiny','Stars','Listens and follows a 2-step instruction',29),('tiny','Stars','Balances on one foot (5 sec)',30),('tiny','Stars','Forward roll with help',31),('tiny','Stars','Takes turns and waits in line',32);
