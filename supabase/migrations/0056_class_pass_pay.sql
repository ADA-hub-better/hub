-- The class pass page (/book/) works like the free trial page and takes payment, 30 Dec 2026. Up to three children in one booking, and it asks
-- about photos and marketing (0055 puts a "no" on the opt-out list when staff book it). The price per child is a setting only an owner can
-- change (Settings, Payments). With card payments on, the family pays on Stripe's own page; with them off, at the studio; with no price set,
-- nothing about money shows. A full class is not charged for. A page still open on the old form sends one child_first: that still works.
alter table public.pass_requests add column if not exists pay_ref text, add column if not exists booking_key text, add column if not exists amount numeric(8,2) check (amount >= 0),
  add column if not exists pay_status text check (pay_status in ('pending', 'paid', 'studio')), add column if not exists paid_at timestamptz, add column if not exists stripe_session text,
  add column if not exists wait boolean not null default false; -- asked for a class that was full
create index if not exists pass_requests_pay_ref on public.pass_requests (pay_ref) where pay_ref is not null;
create index if not exists pass_requests_key on public.pass_requests (booking_key) where booking_key is not null;

-- what was charged and paid comes only from the booking page and Stripe: nobody signed in to the hub can type it
create or replace function public.pass_pay_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (case when tg_op = 'INSERT' then row(new.pay_ref, new.amount, new.pay_status, new.paid_at, new.stripe_session) is distinct from row(null::text, null::numeric, null::text, null::timestamptz, null::text)
    else row(new.pay_ref, new.amount, new.pay_status, new.paid_at, new.stripe_session) is distinct from row(old.pay_ref, old.amount, old.pay_status, old.paid_at, old.stripe_session) end) then
    raise exception 'Card payments are recorded by Stripe and cannot be changed here.'; end if;
  return new;
end $$;
create trigger pass_pay_guard before insert or update on public.pass_requests for each row execute function public.pass_pay_guard();

create or replace function public.settings_stripe_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.key in ('stripe', 'pass') and not public.is_owner() then raise exception 'Only an owner can change card payments.'; end if;
  if new.key = 'pass' and coalesce(new.value->>'price', '0') !~ '^\d{1,3}(\.\d{1,2})?$' then raise exception 'The class pass price must be between $0 and $999.99.'; end if;
  return new;
end $$;
create or replace function public.pass_price() returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(value->>'price', '')::numeric from settings where key = 'pass'), 0) $$;
revoke all on function public.pass_price() from public, anon, authenticated;

create or replace function public.public_classes() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('studio', studio_public(),
    'pass', jsonb_build_object('price', pass_price(), 'pay', coalesce((select (value ->> 'stripe_on')::boolean from settings where key = 'stripe'), false)),
    'closed', coalesce((select jsonb_agg(d::date order by d) from generate_series(syd_today(), syd_today() + 126, interval '1 day') d where studio_closed(d::date)), '[]'::jsonb),
    'classes', coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'day', c.day, 'start', to_char(c.start_time, 'HH24:MI'), 'end', to_char(c.end_time, 'HH24:MI'),
    'age_group', c.age_group, 'group', a.name, 'label', a.label, 'style', p.discipline,
    'full', class_regulars(c.id) >= c.capacity) order by c.day, c.start_time), '[]'::jsonb))
  from classes c left join age_groups a on a.id = c.age_group left join programs p on p.id = c.program_id
  where c.active and c.age_group <> 'star'
$$;

create or replace function public.pass_request(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare mob text := regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'); ref uuid; cid uuid; sd date; ok_at timestamptz; ks jsonb; k jsonb; n int; is_full boolean := false; price numeric := pass_price(); pay text; r text; bk text := nullif(left(coalesce(p->>'key', ''), 64), ''); had record;
begin
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true); end if; -- spam trap
  ks := case when p ? 'kids' then p->'kids' else jsonb_build_array(jsonb_build_object('first', p->>'child_first', 'last', p->>'child_last', 'year', p->>'school_year', 'medical', p->>'medical', 'class_id', p->>'class_id', 'date', p->>'start_date')) end;
  if jsonb_typeof(ks) is distinct from 'array' then raise exception 'Please add your child.'; end if;
  n := jsonb_array_length(ks); if n not between 1 and 3 then raise exception 'Please book one to three children at a time.'; end if;
  if length(trim(coalesce(p->>'parent_first', ''))) < 1 or length(mob) < 9 or exists (select 1 from jsonb_array_elements(ks) x where length(trim(coalesce(x->>'first', ''))) < 1) then
    raise exception 'Please fill in your name, mobile and your child''s name.'; end if;
  if p ? 'kids' and not p ? 'consent' then raise exception 'Please tick the box to say you are the parent or guardian and agree to our privacy page.'; end if;
  ok_at := consent_check(p);
  for k in select * from jsonb_array_elements(ks) loop
    begin cid := nullif(k->>'class_id', '')::uuid; exception when others then cid := null; end;
    if exists (select 1 from classes where id = cid and active and class_regulars(id) >= capacity) then is_full := true; end if;
  end loop;
  if sent_before('pass', p->>'key') then
    select b.pay_ref ref, sum(b.amount) total, bool_or(b.pay_status = 'pending') owing, bool_or(b.pay_status = 'paid') paid into had from pass_requests b where b.booking_key = bk and b.pay_ref is not null group by b.pay_ref limit 1;
    return jsonb_build_object('ok', true, 'again', true, 'full', is_full, 'ref', had.ref, 'total', coalesce(had.total, 0), 'pay', coalesce(had.owing, false), 'paid', coalesce(had.paid, false)); end if;
  -- they agreed to the price on the page: if it has changed since they opened it, they see the new one first
  if p ? 'price' and coalesce(p->>'price', '') <> '' and round((p->>'price')::numeric, 2) <> round(price, 2) then raise exception 'The price has changed since you opened this page. Please check it and book again.'; end if;
  if price > 0 and not is_full then
    pay := case when p ? 'kids' and p->>'email' ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and coalesce((select (value ->> 'stripe_on')::boolean from settings where key = 'stripe'), false) then 'pending' else 'studio' end;
    r := 'P' || upper(left(replace(gen_random_uuid()::text, '-', ''), 11)); end if; -- 12 long: event bookings have shorter ones
  if (select count(*) from pass_requests where right(regexp_replace(mobile, '\D', '', 'g'), 9) = right(mob, 9) and created_at > now() - interval '1 day') + n > 6
     or (select count(*) from pass_requests where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'We have your request already. We will be in touch soon.'; end if;
  select id into ref from families where referral_code = upper(trim(coalesce(p->>'ref', ''))) and coalesce(p->>'ref', '') <> '';
  for k in select * from jsonb_array_elements(ks) loop
    begin cid := nullif(k->>'class_id', '')::uuid; exception when others then cid := null; end;
    if not exists (select 1 from classes where id = cid and active) then cid := null; end if;
    begin sd := nullif(k->>'date', '')::date; exception when others then sd := null; end;
    -- an unpaid try for the same child is replaced by this one, so staff see one booking
    update pass_requests set status = 'declined' where pay_status = 'pending' and status = 'new' and right(regexp_replace(mobile, '\D', '', 'g'), 9) = right(mob, 9) and lower(child_first) = lower(trim(k->>'first')) and created_at > now() - interval '1 day' and pay_ref is distinct from r;
    if sd < syd_today() or sd > syd_today() + 121 then sd := null; end if;
    insert into pass_requests (parent_first, parent_last, mobile, email, child_first, child_last, school_year, medical, class_id, start_date, source, ref_code, referrer_family_id, note, status, consent_at, consent_v, utm, photo_ok, marketing_ok, pay_ref, booking_key, amount, pay_status, wait)
    values (left(trim(p->>'parent_first'), 60), left(trim(p->>'parent_last'), 60), left(trim(p->>'mobile'), 20), left(lower(trim(p->>'email')), 120),
      left(trim(k->>'first'), 60), left(trim(k->>'last'), 60), left(k->>'year', 4), left(k->>'medical', 300),
      cid, sd, left(p->>'source', 40), left(upper(p->>'ref'), 12), ref, left(p->>'note', 500), 'new', ok_at, case when ok_at is not null then left(p->>'consent_v', 20) end, utm_line(p),
      case p->>'photo_ok' when 'true' then true when 'false' then false end, case p->>'marketing_ok' when 'true' then true when 'false' then false end, r, bk, case when r is not null then price end, pay, is_full);
  end loop;
  return jsonb_build_object('ok', true, 'full', is_full, 'ref', r, 'total', case when r is not null then price * n else 0 end, 'pay', coalesce(pay = 'pending', false));
end $$;

-- The payment page: the same single-page-per-booking rule as events (0038), now for class passes too. A pass holds no place, so it can be paid for a week.
create or replace function public.checkout_get(p_ref text) returns jsonb language plpgsql security definer set search_path = public as $$
declare c private.event_checkouts; till timestamptz;
begin
  if p_ref ~ '^P[0-9A-F]{11}$' then select min(created_at) + interval '7 days' into till from pass_requests where pay_ref = p_ref and pay_status = 'pending' and status <> 'declined';
  else select min(held_until) into till from event_bookings where ref = p_ref and status = 'pending'; end if;
  if till is null or till <= now() then return jsonb_build_object('state', 'gone'); end if; -- its places have been given back
  insert into private.event_checkouts (ref) values (p_ref) on conflict (ref) do nothing;
  select * into c from private.event_checkouts where ref = p_ref for update;
  if c.url is not null and c.expires_at > now() + interval '1 minute' then return jsonb_build_object('state', 'open', 'url', c.url); end if;
  if c.url is not null or c.expires_at is null or c.expires_at < now() + interval '31 minutes' then
    if c.tries >= 5 then return jsonb_build_object('state', 'gone'); end if;
    update private.event_checkouts set url = null, session = null, tries = tries + 1, expires_at = date_trunc('second', now()) + interval '33 minutes' where ref = p_ref returning * into c;
  end if;
  return jsonb_build_object('state', 'new', 'try', c.tries, 'expires', extract(epoch from c.expires_at)::bigint);
end $$;

-- after Stripe confirms payment (the pay function, server only): the amount must match; anything else becomes a to-do for staff
create or replace function public.pass_paid(p_ref text, p_session text, p_cents bigint) returns int language plpgsql security definer set search_path = public as $$
declare n int; owed bigint; fid uuid; note text;
begin
  perform 1 from pass_requests where pay_ref = p_ref order by id for update;
  select round(sum(amount) * 100) into owed from pass_requests where pay_ref = p_ref and pay_status = 'pending';
  select family_id into fid from pass_requests where pay_ref = p_ref limit 1;
  if owed is not null and owed = p_cents then
    update pass_requests set pay_status = 'paid', paid_at = now(), stripe_session = p_session, status = case when status = 'declined' then 'new' else status end where pay_ref = p_ref and pay_status = 'pending';
    get diagnostics n = row_count; return n;
  end if;
  if exists (select 1 from pass_requests where pay_ref = p_ref and pay_status = 'paid' and stripe_session = p_session) then return 0; end if; -- Stripe telling us again
  note := 'Card payment to check: refund or match class pass ' || p_ref || ' ($' || round(p_cents / 100.0, 2) || ' paid, ' || case when owed is null then 'nothing was owing' else '$' || round(owed / 100.0, 2) || ' was owing' end || '). Stripe ' || right(p_session, 12);
  if not exists (select 1 from tasks where title = note) then insert into tasks (title, due, family_id) values (note, syd_today(), fid); end if;
  return 0;
end $$;
revoke all on function public.pass_paid(text, text, bigint) from public, anon, authenticated; grant execute on function public.pass_paid(text, text, bigint) to service_role;
-- what the page may say after Stripe sends the family back: only what the database knows
create or replace function public.pass_pay_status(p_ref text) returns text language sql stable security definer set search_path = public as $$
  select case when bool_or(pay_status = 'paid') then 'paid' when bool_or(pay_status = 'pending') then 'pending' else 'none' end from pass_requests where pay_ref = upper(p_ref) and length(p_ref) = 12
$$;
revoke all on function public.pass_pay_status(text) from public; grant execute on function public.pass_pay_status(text) to anon, authenticated;
