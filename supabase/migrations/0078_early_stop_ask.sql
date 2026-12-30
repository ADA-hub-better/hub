-- An early stop asked for before the family's notice arrived was lost: signing started the full notice and no owner was ever asked.
-- Now signing starts the notice and the cancellation waits for an owner's yes or no, the same as when their email had already come in.
-- The only change to sign_submit (0023) is the status set for a cancellation that was waiting to be signed.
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
      update cancellations set status = case when cx.short_notice = 'asked' and cx.wanted_last < d + n then 'awaiting' else 'signed' end,
        notice_start = d, last_payment = d + n,
        last_class = greatest(coalesce(wanted_last, d + n), d + n) where id = cx.id;
    else update cancellations set status = 'signed' where id = r.record_id and status = 'sent';
    end if;
  else update changes set status = 'signed' where id = r.record_id and status = 'sent';
  end if;
  insert into audit (by, action, detail) values (null, 'signed', jsonb_build_object('kind', r.kind, 'record', r.record_id, 'name', r.signed_name));
  return jsonb_build_object('ok', true, 'signed_at', r.signed_at);
end $$;

