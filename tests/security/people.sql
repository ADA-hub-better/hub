-- Made-up people only.
insert into auth.users (id, email) values
 ('00000000-0000-0000-0000-0000000000a1','owner@example.com'),('00000000-0000-0000-0000-0000000000a2','manager@example.com'),
 ('00000000-0000-0000-0000-0000000000a3','desk@example.com'),('00000000-0000-0000-0000-0000000000a4','teacher@example.com'),
 ('00000000-0000-0000-0000-0000000000a5','stranger@example.com');
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-0000000000a6','newteacher@example.com', null);
insert into public.staff (id, user_id, email, name, role, mobile) values
 ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1','owner@example.com','Test Owner','owner','0400000001'),
 ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a2','manager@example.com','Test Manager','admin','0400000002'),
 ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000a3','desk@example.com','Test Desk','desk','0400000003'),
 ('00000000-0000-0000-0000-0000000000b4','00000000-0000-0000-0000-0000000000a4','teacher@example.com','Test Teacher','teacher','0400000004'),
 ('00000000-0000-0000-0000-0000000000b6',null,'newteacher@example.com','New Teacher','teacher',null);
insert into public.families (id, parent_first, parent_last, email, mobile, status, portal_token) values
 ('00000000-0000-0000-0000-0000000000f1','Ann','Alpha','ann@example.com','0411000001','active',repeat('a',64)),
 ('00000000-0000-0000-0000-0000000000f2','Bob','Beta','bob@example.com','0411000002','active',repeat('b',64));
insert into public.students (id, family_id, first, last, status, school_year) values
 ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000f1','Ava','Alpha','active','3'),
 ('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000f2','Ben','Beta','active','3');
insert into public.holds (id, family_id, student_ids, reason, start_date, end_date, status, taken_by) values
 ('00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000f1','{00000000-0000-0000-0000-0000000000c1}','medical',current_date + 5,current_date + 40,'sent','00000000-0000-0000-0000-0000000000b3'),
 ('00000000-0000-0000-0000-0000000000d2','00000000-0000-0000-0000-0000000000f2','{00000000-0000-0000-0000-0000000000c2}','travel',current_date + 5,current_date + 90,'waiting','00000000-0000-0000-0000-0000000000b3');
insert into public.sign_requests (id, token, kind, record_id, family_id, title, lines, terms) values
 ('00000000-0000-0000-0000-0000000000e1',repeat('c',36),'hold','00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000f1','Hold','[]','Terms');
insert into public.events (id, name, kind, date, end_date, slug, pack, status) values
 ('00000000-0000-0000-0000-0000000000e2','Test Camp','camp',current_date + 20,current_date + 21,'test-camp','live','upcoming');
insert into public.event_groups (id, event_id, name, date, fee, capacity) values
 ('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-0000000000e2','Day 1',current_date + 20,80,2),
 ('00000000-0000-0000-0000-000000000102','00000000-0000-0000-0000-0000000000e2','Day 2',current_date + 21,80,null),
 ('00000000-0000-0000-0000-000000000103','00000000-0000-0000-0000-0000000000e2','Gone',current_date - 3,80,null);
insert into public.msg_threads (id, name, n) values ('t1','Ann Alpha',1);
insert into public.msg_messages (id, conv_id, dir, channel, body, at) values ('m1','t1','in','sms','Private family message',now());
insert into public.audit (action, detail) values ('seed','{}');
