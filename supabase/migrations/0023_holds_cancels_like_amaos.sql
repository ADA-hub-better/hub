-- Holds and cancellations work the way AMA OS does them:
-- holds: inside the terms (medical, up to the cap) go straight to the family to sign; anything else waits for the owner to approve.
-- Stages: waiting -> sign -> medical certificate -> put on hold in EFC -> restart billing in EFC.
-- cancellations: try the offer first (a save is logged, nothing is sent), notice by email / not yet (they sign, notice starts then) /
-- in person; an early stop needs the owner; then Done in EFC. EFC itself is still changed by hand, as in AMA OS.

-- ---------- holds ----------
alter table public.holds drop constraint if exists holds_status_check;
alter table public.holds drop constraint if exists holds_check;
alter table public.holds alter column start_date drop not null, alter column end_date drop not null;
alter table public.holds add constraint holds_status_check check (status in ('waiting','sent','signed','active','ended','done','declined','makeups','cancelling','withdrawn'));
alter table public.holds add constraint holds_dates_check check (end_date is null or start_date is null or end_date > start_date);
alter table public.holds
  add column if not exists words text,
  add column if not exists staff_note text,
  add column if not exists offered text,
  add column if not exists cert text check (cert in ('received','tofollow')),
  add column if not exists cert_file text,
  add column if not exists meets_terms boolean not null default false,
  add column if not exists exception text,
  add column if not exists next_payment date,
  add column if not exists prior text,
  add column if not exists approved_by text,
  add column if not exists approved_at timestamptz,
  add column if not exists efc_done_at timestamptz,
  add column if not exists efc_done_by text,
  add column if not exists resumed_at timestamptz,
  add column if not exists resumed_by text,
  add column if not exists extends uuid references public.holds(id),
  add column if not exists extended_by uuid references public.holds(id);

-- ---------- cancellations ----------
alter table public.cancellations drop constraint if exists cancellations_status_check;
alter table public.cancellations alter column notice_start drop not null, alter column last_payment drop not null, alter column last_class drop not null;
alter table public.cancellations add constraint cancellations_status_check check (status in ('saved','waiting','awaiting','sent','signed','done','withdrawn'));
alter table public.cancellations
  add column if not exists words text,
  add column if not exists offered text,
  add column if not exists saved_offer text,
  add column if not exists complaint boolean not null default false,
  add column if not exists complaint_outcome text,
  add column if not exists notice_via text check (notice_via in ('yes','no','inperson')),
  add column if not exists wanted_last date,
  add column if not exists short_notice text,
  add column if not exists early boolean not null default false,
  add column if not exists months int,
  add column if not exists approved_by text,
  add column if not exists approved_at timestamptz,
  add column if not exists efc_done_at timestamptz,
  add column if not exists efc_done_by text,
  add column if not exists staff_note text;

-- ---------- public signing page ----------
create or replace function public.sign_get(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('title', r.title, 'lines', r.lines, 'terms', r.terms, 'status', r.status, 'kind', r.kind,
    'signed_name', r.signed_name, 'signed_at', r.signed_at, 'ref', coalesce(h.ref, c.ref, m.ref),
    'rstatus', coalesce(h.status, c.status, m.status),
    'cert', case when r.kind = 'hold' and h.reason = 'medical' then coalesce(h.cert, 'received') end,
    'parent', f.parent_first || ' ' || f.parent_last, 'first', f.parent_first,
    'studio', (select value from settings where key = 'studio'))
  from sign_requests r join families f on f.id = r.family_id
  left join holds h on r.kind = 'hold' and h.id = r.record_id
  left join cancellations c on r.kind = 'cancel' and c.id = r.record_id
  left join changes m on r.kind = 'change' and m.id = r.record_id
  where r.token = p_token and length(p_token) >= 24
$$;

create or replace function public.sign_submit(p_token text, p_name text, p_signature text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r sign_requests; rs text; n int; d date := (now() at time zone 'Australia/Sydney')::date; cx cancellations;
begin
  if length(coalesce(trim(p_name),'')) < 3 or coalesce(p_signature,'') not like 'data:image/png;base64,%' or length(p_signature) > 400000 then
    raise exception 'name and signature needed';
  end if;
  select * into r from sign_requests where token = p_token and length(p_token) >= 24;
  if not found then raise exception 'this link is not working'; end if;
  if r.kind = 'hold' then select status into rs from holds where id = r.record_id;
    if rs = 'waiting' then raise exception 'This hold is still being approved. We will email you as soon as it is ready to sign.'; end if;
    if rs in ('declined','cancelling','withdrawn','makeups') then raise exception 'This hold is no longer going ahead, so there is nothing to sign.'; end if;
  elsif r.kind = 'cancel' then select status into rs from cancellations where id = r.record_id;
    if rs in ('withdrawn','saved') then raise exception 'This cancellation has been withdrawn, so there is nothing to sign.'; end if;
  end if;
  update sign_requests set status = 'signed', signed_name = trim(p_name), signature = p_signature, signed_at = now()
   where id = r.id and status = 'open' returning * into r;
  if not found then raise exception 'this link has already been used or is no longer valid'; end if;
  if r.kind = 'hold' then update holds set status = 'signed' where id = r.record_id and status = 'sent';
  elsif r.kind = 'cancel' then
    select * into cx from cancellations where id = r.record_id;
    if cx.status = 'waiting' then
      -- notice starts the day they sign
      n := coalesce(nullif((select value->>'notice_days' from settings where key = 'studio'), '')::int, 30);
      update cancellations set status = 'signed', notice_start = d, last_payment = d + n,
        last_class = greatest(coalesce(wanted_last, d + n), d + n) where id = cx.id;
    else update cancellations set status = 'signed' where id = r.record_id and status = 'sent';
    end if;
  else update changes set status = 'signed' where id = r.record_id and status = 'sent';
  end if;
  insert into audit (by, action, detail) values (null, 'signed', jsonb_build_object('kind', r.kind, 'record', r.record_id, 'name', r.signed_name));
  return jsonb_build_object('ok', true, 'signed_at', r.signed_at);
end $$;

-- the family uploads the medical certificate on the signing page (a photo, shrunk in the browser, or a small PDF)
create or replace function public.sign_cert(p_token text, p_file text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r sign_requests;
begin
  if coalesce(p_file,'') !~ '^data:(image/jpeg|image/png|application/pdf);base64,' or length(p_file) > 3000000 then
    raise exception 'Please choose a photo or a PDF under 2 MB.';
  end if;
  select * into r from sign_requests where token = p_token and length(p_token) >= 24 and kind = 'hold' and status in ('open','signed');
  if not found then raise exception 'this link is not working'; end if;
  update holds set cert_file = p_file, cert = 'received' where id = r.record_id and reason = 'medical';
  insert into audit (by, action, detail) values (null, 'cert_uploaded', jsonb_build_object('record', r.record_id));
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.sign_get(text), public.sign_submit(text,text,text), public.sign_cert(text,text) from public;
grant execute on function public.sign_get(text), public.sign_submit(text,text,text), public.sign_cert(text,text) to anon, authenticated;

-- ---------- messages (all start as record only, like every other flow) ----------
update public.automations set body = 'Dear {parent},

Thank you for speaking with {staff} about pausing {students}''s membership at Ascendance Academy.

{care_line}

Please open the link below to check the details and sign the hold agreement. It takes about a minute.

{link}

Hold starts: {start}
Hold ends and billing restarts: {back}
{cert_line}
Once you have signed, we will email you a copy for your records.

If any of these details are incorrect, please reply to this email or call us on {phone}.

Kind regards,
Ascendance Academy' where key = 'hold_sign';

update public.automations set body = 'Hi {parent},

Thanks for talking with {staff} about {students} finishing up at Ascendance Academy.

Please open the link below to check the details, agree to the dates and sign. It takes about a minute.

{link}

{notice_line}

Once you have signed, we will email you a copy for your records.

If anything isn''t right, just reply to this email or call us on {phone}.

Thank you for dancing with us,
Ascendance Academy' where key = 'cancel_sign';

update public.automations set body = 'Hi {parent}, it''s the team at Ascendance. {start_line} Please let us know if there''s anything we can do.',
  description = 'Sent on the day the hold starts (not for extensions).' where key = 'hold_start';

insert into public.automations (key, flow, name, description, channel, audience, subject, body, sort) values
('hold_ask','hold','Staff: hold needs approval','Tells the owner when a hold is outside the terms and needs a yes or no.','sms','staff',null,
'Ascendance hold {ref}
{parent} ({students})
{weeks} weeks, {start_short} to {back_short}
Outside terms: {exception}
"{words}"
Taken by {staff}
Approve or decline it in the hub: Holds & cancels.',42),
('hold_remind','hold','Hold: signing reminder','Sent once, 3 days after the signing link if it is still not signed.','email','family','Reminder: please sign your Ascendance membership hold ({ref})',
'Dear {parent},

Just a reminder to sign the hold agreement for {students}. It takes about a minute.

{link}

Hold starts: {start}
Hold ends and billing restarts: {back}

If anything isn''t right, reply to this email or call us on {phone}.

Kind regards,
Ascendance Academy',45),
('hold_staff_signed','hold','Staff: hold signed','Tells the owner when a family signs, so it is put on in EFC.','sms','staff',null,
'Ascendance: {parent} signed the hold agreement ({ref}), {start_short} to {back_short}. It is on Holds to action in the hub to put on in EFC.',47),
('hold_mid','hold','Hold: half-way text','Sent half-way through holds of 4 weeks or more.','sms','family',null,
'Hi {parent}, just checking in from Ascendance. How {is_are} {students} going? We''re looking forward to having them back on {back}. If they need a little longer, just reply here and we''ll sort it.',65),
('cancel_ask','cancel','Staff: early stop needs a yes or no','Tells the owner when a family wants to stop before the notice is up.','sms','staff',null,
'Ascendance cancellation needs a yes/no: {ref} {parent} ({students}). Wants last class {wanted} but the notice runs to {last_payment}. Reason: {reason}. Offered: {offered} - declined. Taken by {staff}. Decide in the hub: Holds & cancels.',115),
('cancel_earlystop','cancel','Cancellation: early stop approved email','Sent when the owner lets a family stop before the notice is up.','email','family','Updated cancellation dates - Ascendance reference {ref}',
'Hi {parent},

Further to your cancellation notice, we have approved your request for {students} to finish at Ascendance Academy before the end of the notice period. Your updated dates are:

- Last class: {last_class}
- Final payment: {last_payment}

These dates replace those in your earlier confirmation.

If anything isn''t right, reply to this email or call us on {phone}.

Thank you for dancing with us,
Ascendance Academy',95),
('cancel_early','cancel','Staff: early leaver','Tells the owner when a family cancels within 3 months of joining.','sms','staff',null,
'Ascendance early leaver: {ref} {parent} ({students}) is cancelling after {months} months. Reason: {reason}. "{words}" Please call them in the next 48 hours: {mobile}. Taken by {staff}.',121),
('cancel_complaint','cancel','Staff: complaint with a cancellation','Tells the owner when a family is cancelling because they are unhappy.','sms','staff',null,
'Ascendance complaint with a cancellation: {ref} {parent} ({students}). "{words}" Taken by {staff}. Please call them: {mobile}.',122),
('cancel_checkin','cancel','Cancellation: check-in text','Sent 10 days after the notice starts, with the offer for their reason.','sms','family',null,
'Hi {parent}, just a note from Ascendance. {students} {is_are} welcome in class until {last_class}. {offer} No pressure at all, just reply here if that would help.',98),
('cancel_wb60','cancel','Cancellation: come back (2 months)','Sent 60 days after the last class (not for complaints or families who came back).','sms','family',null,
'Hi {parent}, it''s Ascendance. {lead} {students}''s first class back is on us, so just reply here and we''ll book it in.',112),
('cancel_wb180','cancel','Cancellation: come back (6 months)','Sent 180 days after the last class (not for complaints or families who came back).','sms','family',null,
'Hi {parent}, it''s been a while since we''ve seen {students} at Ascendance. {lead} Their first class back is on us, so just reply here and we will book it in.',113)
on conflict (key) do nothing;
