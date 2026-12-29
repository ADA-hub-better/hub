-- Staff sign in with their mobile and a PIN, 29 Dec 2026 (the way AMA OS does it). Email, the emailed link and passkeys still work.
-- The PIN itself is never kept: only a slow, salted hash of it, mixed with a key that lives in the private schema, which nothing outside the database can read.
-- Every try is counted before the PIN is checked. 5 wrong in a row locks that mobile for 15 minutes, 10 for an hour, 15 for 4 hours, then 16 and 24.
-- Checked by tests/security/pin.test.mjs.
create table private.pin_key (k text not null);
insert into private.pin_key values (encode(gen_random_bytes(32), 'hex'));
create table private.staff_pins (staff_id uuid primary key references public.staff(id) on delete cascade, hash text not null, set_at timestamptz not null default now());
create table private.pin_locks (mobile9 text primary key, failed int not null default 0, locked_until timestamptz, go boolean not null default true, at timestamptz not null default now());
create table private.pin_tries (visitor text not null, hour timestamptz not null, n int not null default 1, primary key (visitor, hour)); -- visitor: a scrambled code, never the address itself
create table private.pin_links (hash text primary key, staff_id uuid not null unique references public.staff(id) on delete cascade, expires timestamptz not null);
alter table public.staff alter column email drop not null; -- a mobile and a PIN are enough

create or replace function private.mob9(v text) returns text language sql immutable as $$ select right(regexp_replace(coalesce(v, ''), '\D', '', 'g'), 9) $$;
create or replace function private.pin_mix(p_staff uuid, p_pin text) returns text language sql stable security definer set search_path = private, public, extensions as $$
  select encode(hmac(p_staff::text || ':' || p_pin, (select k from private.pin_key), 'sha256'), 'hex')
$$;

-- ---------- who can look after whose sign-in ----------
-- Owners: anyone. Someone with Staff logins: only a person who can't do more than they can, or they could sign in as them and do it.
create or replace function private.level_of(s public.staff, p_do text) returns int language sql stable security definer set search_path = public as $$
  select case when s.role = 'owner' then 2 else case coalesce((select coalesce(value -> p_do ->> s.id::text, value -> p_do ->> s.role) from settings where key = 'access'),
    case substr(perm_defaults() ->> p_do, array_position(array['admin','desk','teacher'], s.role), 1) when 'w' then 'write' when 'r' then 'read' else 'none' end) when 'write' then 2 when 'read' then 1 else 0 end end
$$;
create or replace function private.can_look_after(p_staff uuid) returns boolean language plpgsql stable security definer set search_path = public, private as $$
declare me staff; them staff;
begin
  select * into me from staff where user_id = auth.uid() and active; if not found then return false; end if;
  if me.role = 'owner' then return true; end if;
  select * into them from staff where id = p_staff;
  return found and can_do('settings.staff', 'write') and them.role not in ('owner', 'admin') and not exists (select 1 from jsonb_object_keys(perm_defaults()) k where level_of(them, k) > level_of(me, k));
end $$;

-- a mobile belongs to one person, and nobody can point someone else's sign-in at themselves
create or replace function public.staff_sign_in_guard() returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if new.active and length(mob9(new.mobile)) = 9 and (tg_op = 'INSERT' or new.mobile is distinct from old.mobile or not old.active)
     and exists (select 1 from staff where active and id <> new.id and mob9(mobile) = mob9(new.mobile)) then raise exception 'Someone else on the staff list already has that mobile.'; end if;
  if tg_op = 'UPDATE' and auth.uid() is not null and not is_owner() then
    if new.user_id is distinct from old.user_id and not (old.user_id is null and new.user_id = auth.uid()) then raise exception 'Only an owner can change whose login this is.'; end if;
    if (new.mobile, new.email) is distinct from (old.mobile, old.email) and new.id is distinct from my_staff_id() and not can_look_after(new.id) then raise exception 'Only an owner can change this person''s mobile or email.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists staff_sign_in_guard on public.staff;
create trigger staff_sign_in_guard before insert or update on public.staff for each row execute function public.staff_sign_in_guard();
create unique index staff_mobile_one on public.staff (right(regexp_replace(mobile, '\D', '', 'g'), 9)) where active and length(regexp_replace(mobile, '\D', '', 'g')) >= 9;

-- ---------- setting a PIN ----------
create or replace function private.pin_save(p_staff uuid, p_pin text) returns void language plpgsql security definer set search_path = public, private, extensions as $$
declare mob text;
begin
  select mob9(mobile) into mob from staff where id = p_staff and active; if not found then raise exception 'Their sign-in is switched off.'; end if;
  if length(mob) <> 9 then raise exception 'Add their mobile first. They sign in with it.'; end if;
  if coalesce(p_pin, '') !~ '^(\d{4}|\d{6})$' then raise exception 'Use 4 or 6 digits.'; end if;
  if p_pin ~ '^(\d)\1+$' or strpos('01234567890', p_pin) > 0 or strpos('09876543210', p_pin) > 0 or right(mob, length(p_pin)) = p_pin then raise exception 'That one is too easy to guess. Try another.'; end if;
  insert into staff_pins (staff_id, hash) values (p_staff, crypt(pin_mix(p_staff, p_pin), gen_salt('bf', 10))) on conflict (staff_id) do update set hash = excluded.hash, set_at = now();
  delete from pin_links where staff_id = p_staff; delete from pin_locks where mobile9 = mob;
end $$;
/** Your own, or someone's you look after. */
create or replace function public.pin_set(p_staff uuid, p_pin text) returns void language plpgsql security definer set search_path = public, private as $$
begin
  if not is_staff() or not (p_staff = my_staff_id() or can_look_after(p_staff)) then raise exception 'Only an owner can set this person''s PIN.'; end if;
  perform pin_save(p_staff, p_pin); insert into audit (action, detail, by) values ('pin_set', jsonb_build_object('staff', p_staff), my_staff_id());
end $$;
/** A link for them to choose their own: works once, for 3 days. A new one replaces the last. */
create or replace function public.pin_link(p_staff uuid) returns text language plpgsql security definer set search_path = public, private, extensions as $$
declare t text := encode(gen_random_bytes(24), 'hex');
begin
  if not is_staff() or not can_look_after(p_staff) then raise exception 'Only an owner can make this person a PIN link.'; end if;
  if not exists (select 1 from staff where id = p_staff and active and length(mob9(mobile)) = 9) then raise exception 'Add their mobile first. They sign in with it.'; end if;
  insert into pin_links (hash, staff_id, expires) values (encode(digest(t, 'sha256'), 'hex'), p_staff, now() + interval '3 days') on conflict (staff_id) do update set hash = excluded.hash, expires = excluded.expires;
  insert into audit (action, detail, by) values ('pin_link', jsonb_build_object('staff', p_staff), my_staff_id()); return t;
end $$;
/** The /pin/ page: who the link is for, then the PIN they chose. */
create or replace function public.pin_choose(p_token text, p_pin text default null) returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare who uuid; nm text;
begin
  if length(coalesce(p_token, '')) = 48 then
    select s.id, split_part(trim(s.name), ' ', 1) into who, nm from pin_links l join staff s on s.id = l.staff_id where l.hash = encode(digest(p_token, 'sha256'), 'hex') and l.expires > now() and s.active for update of l; end if;
  if who is null then return jsonb_build_object('ok', false, 'gone', true, 'error', 'This link has been used or has run out. Ask an owner for a new one.'); end if;
  if p_pin is not null then
    begin perform pin_save(who, p_pin); exception when raise_exception then return jsonb_build_object('ok', false, 'error', sqlerrm); end;
    insert into audit (action, detail, by) values ('pin_chosen', jsonb_build_object('staff', who), who);
  end if;
  return jsonb_build_object('ok', true, 'name', nm);
end $$;
/** For the Staff access page: who has a PIN, and whose sign-in this person looks after. Never the PIN or its hash. */
create or replace function public.staff_access() returns jsonb language sql stable security definer set search_path = public, private as $$
  select case when can_do('settings.staff', 'read') then coalesce(jsonb_object_agg(s.id, jsonb_build_object('pin', p.staff_id is not null, 'set_at', p.set_at, 'link', l.expires, 'mine', can_look_after(s.id))), '{}') else '{}' end
  from staff s left join staff_pins p on p.staff_id = s.id left join pin_links l on l.staff_id = s.id and l.expires > now()
$$;

-- ---------- signing in: only the staff-pin function calls these ----------
create or replace function public.pin_try(p_mobile text, p_pin text, p_visitor text) returns jsonb language plpgsql security definer set search_path = public, private, extensions as $$
declare mob text := mob9(p_mobile); L pin_locks; n_v int; s staff; h text; good boolean;
begin
  insert into pin_tries as t (visitor, hour) values (p_visitor, date_trunc('hour', now())) on conflict (visitor, hour) do update set n = t.n + 1 returning n into n_v;
  if n_v = 1 then delete from pin_tries where hour < now() - interval '1 day'; delete from pin_locks where at < now() - interval '7 days'; end if;
  if n_v > 60 then return jsonb_build_object('ok', false, 'error', 'Too many tries from here. Wait an hour, or sign in with your email.'); end if;
  if length(mob) <> 9 or coalesce(p_pin, '') !~ '^(\d{4}|\d{6})$' then return jsonb_build_object('ok', false, 'error', 'That mobile and PIN don''t match.'); end if;
  -- counted first, in one step, so many tries at the same moment can't get past the lock
  insert into pin_locks as k (mobile9, failed) values (mob, 1) on conflict (mobile9) do update set go = not coalesce(k.locked_until > now(), false),
    failed = case when k.locked_until > now() then k.failed else k.failed + 1 end,
    locked_until = case when k.locked_until > now() then k.locked_until when (k.failed + 1) % 5 = 0 then now() + make_interval(mins => least(1440, 15 * power(4, least(9, (k.failed + 1) / 5 - 1)))::int) end, at = now()
    returning * into L;
  if L.go then
    select * into s from staff where active and mob9(mobile) = mob limit 1;
    if s.id is not null then select hash into h from staff_pins where staff_id = s.id; end if;
    -- a mobile that isn't on the list takes just as long, so the wait gives nothing away
    good := crypt(pin_mix(coalesce(s.id, '00000000-0000-0000-0000-000000000000'), p_pin), coalesce(h, '$2a$10$CwTycUXWue0Thq9StjUM0uJ8.Hh0h0h0h0h0h0h0h0h0h0h0h0h0h')) = h;
    if good then delete from pin_locks where mobile9 = mob; return jsonb_build_object('ok', true, 'staff', s.id, 'user', s.user_id, 'email', lower(trim(s.email))); end if;
  end if;
  if L.locked_until > now() then return jsonb_build_object('ok', false, 'error', 'Too many wrong tries. Wait ' || case when L.locked_until > now() + interval '90 minutes' then ceil(extract(epoch from L.locked_until - now()) / 3600) || ' hours'
    else ceil(extract(epoch from L.locked_until - now()) / 60) || ' minutes' end || ', or sign in with your email.'); end if;
  return jsonb_build_object('ok', false, 'error', 'That mobile and PIN don''t match.');
end $$;
/** Their first sign-in by PIN: remember which login is theirs. */
create or replace function public.pin_linked(p_staff uuid, p_user uuid) returns boolean language plpgsql security definer set search_path = public as $$
begin update staff set user_id = p_user where id = p_staff and active and (user_id is null or user_id = p_user); return found; end $$;

-- ---------- texts with a PIN link never show it in the Inbox ----------
create or replace function public.pin_link_hide() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'msg_threads' then new.last_body := regexp_replace(new.last_body, '/pin/?#[0-9a-f]*', '/pin/ (private link)', 'g'); else new.body := regexp_replace(new.body, '/pin/?#[0-9a-f]*', '/pin/ (private link)', 'g'); end if;
  return new;
end $$;
create trigger pin_link_hide before insert or update on public.msg_threads for each row execute function public.pin_link_hide();
create trigger pin_link_hide before insert or update on public.msg_messages for each row execute function public.pin_link_hide();

do $$ declare f text; begin
  foreach f in array array['private.mob9(text)', 'private.pin_mix(uuid,text)', 'private.level_of(public.staff,text)', 'private.can_look_after(uuid)', 'private.pin_save(uuid,text)', 'public.staff_sign_in_guard()', 'public.pin_link_hide()', 'public.pin_set(uuid,text)', 'public.pin_link(uuid)',
    'public.pin_choose(text,text)', 'public.staff_access()', 'public.pin_try(text,text,text)', 'public.pin_linked(uuid,uuid)'] loop execute 'revoke all on function ' || f || ' from public, anon, authenticated'; end loop;
end $$;
grant execute on function public.pin_set(uuid, text), public.pin_link(uuid), public.staff_access() to authenticated;
grant execute on function public.pin_choose(text, text) to anon, authenticated;
grant execute on function public.pin_try(text, text, text), public.pin_linked(uuid, uuid) to service_role;
