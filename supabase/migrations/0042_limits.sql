-- 23 Dec 2026: daily limits, so a mistake or a stolen login can't run up a bill. Every paid text, single email and use of Claude is
-- claimed here first, one at a time, so two at the same moment can't both take the last one. The numbers live in private.limits().
create or replace function private.limits() returns jsonb language sql immutable as $$ select '{
  "text_person": 40, "text_total": 100, "text_same": 3,
  "email_total": 500, "family_email_total": 1000,
  "claude_person": 30, "claude_total": 100, "claude_at_once": 2, "claude_usd": 3,
  "photo_hour": 300 }'::jsonb $$;

create table private.usage (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('text', 'email', 'claude')),
  staff_id uuid, auto boolean not null default false,
  to_key text,                              -- the number a text went to, only to count repeats: cleared after 2 days
  usd numeric not null default 0,           -- Claude: the most it could cost until it answers, then what it did cost
  state text not null default 'running' check (state in ('running', 'done', 'void')),
  at timestamptz not null default now());
create index usage_kind_at on private.usage (kind, at);
create index usage_to on private.usage (at) where to_key is not null;

create or replace function private.syd_day() returns timestamptz language sql stable as $$
  select date_trunc('day', now() at time zone 'Australia/Sydney') at time zone 'Australia/Sydney' $$;

create or replace function public.usage_claim(p_kind text, p_staff uuid, p_auto boolean default false, p_to text default null, p_usd numeric default 0)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare L jsonb := private.limits(); d timestamptz := private.syd_day(); off jsonb; n_all int; n_me int; n_same int; n_now int; spent numeric; why text; new_id bigint;
  again constant text := ' It starts again at midnight.';
begin
  if not p_auto and p_staff is null then return jsonb_build_object('ok', false, 'error', 'Sign in again, then try that once more.'); end if;
  perform pg_advisory_xact_lock(hashtext('usage_' || p_kind));
  select value into off from settings where key = 'limits';
  select count(*), count(*) filter (where staff_id = p_staff and not auto), count(*) filter (where to_key = p_to and auto = p_auto), coalesce(sum(usd), 0)
    into n_all, n_me, n_same, spent from private.usage where kind = p_kind and at >= d and state <> 'void';
  if p_kind = 'text' then
    why := case
      when not p_auto and coalesce((off ->> 'texts_off')::boolean, false) then 'Texts from the hub are switched off. An owner can switch them on in Settings, Daily limits.'
      when n_all >= (L ->> 'text_total')::int then 'The hub has sent ' || n_all || ' texts today, which is the daily limit.' || again
      when not p_auto and n_me >= (L ->> 'text_person')::int then 'You''ve sent ' || n_me || ' texts today, which is the daily limit for one person.' || again
      when n_same >= (L ->> 'text_same')::int then 'This number has already had ' || n_same || ' texts from the hub today, which is the daily limit. Call or email them instead.' end;
  elsif p_kind = 'email' then
    why := case when n_all >= (L ->> 'email_total')::int then 'The hub has sent ' || n_all || ' single emails today, which is the daily limit.' || again end;
  else
    -- one that never came back stops counting as "at once" after 3 minutes; its cost still counts
    select count(*) into n_now from private.usage where kind = 'claude' and state = 'running' and at > now() - interval '3 minutes';
    why := case
      when coalesce((off ->> 'claude_off')::boolean, false) then 'Claude is switched off. An owner can switch it on in Settings, Daily limits.'
      when n_all >= (L ->> 'claude_total')::int then 'Claude has been used ' || n_all || ' times today, which is the daily limit.' || again
      when n_me >= (L ->> 'claude_person')::int then 'You''ve used Claude ' || n_me || ' times today, which is the daily limit for one person.' || again
      when spent + p_usd > (L ->> 'claude_usd')::numeric then 'Claude has reached today''s spending limit.' || again
      when n_now >= (L ->> 'claude_at_once')::int then 'Claude is busy with ' || n_now || ' other requests. Try again in a minute.' end;
  end if;
  if why is not null then return jsonb_build_object('ok', false, 'limit', true, 'error', why); end if;
  update private.usage set to_key = null where to_key is not null and at < now() - interval '2 days';
  delete from private.usage where kind = p_kind and at < now() - interval '90 days';
  insert into private.usage (kind, staff_id, auto, to_key, usd) values (p_kind, p_staff, p_auto, p_to, p_usd) returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;

-- how it went. Not sent (or Claude refused the request): it doesn't count. No clear answer: it still counts, in case it did go.
create or replace function public.usage_done(p_id bigint, p_ok boolean, p_usd numeric default null) returns void language sql security definer set search_path = public, private as $$
  update private.usage set state = case when p_ok then 'done' else 'void' end, usd = coalesce(p_usd, usd) where id = p_id and state = 'running' $$;

-- the owner's screen
create or replace function public.usage_today() returns jsonb language plpgsql stable security definer set search_path = public, private as $$
declare d timestamptz := private.syd_day();
begin
  if not public.is_owner() then raise exception 'Owners only.'; end if;
  return jsonb_build_object('limits', private.limits(),
    'text', (select count(*) from private.usage where kind = 'text' and at >= d and state <> 'void'),
    'email', (select count(*) from private.usage where kind = 'email' and at >= d and state <> 'void'),
    'claude', (select count(*) from private.usage where kind = 'claude' and at >= d and state <> 'void'),
    'claude_usd', (select round(coalesce(sum(usd), 0), 2) from private.usage where kind = 'claude' and at >= d and state <> 'void'),
    'family_email', (select count(*) from mail_items where status = 'sent' and sent_at > now() - interval '24 hours'),
    'people', (select coalesce(jsonb_agg(x order by x.texts desc, x.claude desc), '[]') from (
      select coalesce(s.name, case when u.auto then 'Automatic' else 'Someone who has left' end) as name, count(*) filter (where kind = 'text') as texts, count(*) filter (where kind = 'claude') as claude
      from private.usage u left join staff s on s.id = u.staff_id where u.at >= d and u.state <> 'void' and u.kind in ('text', 'claude') group by 1) x));
end $$;

-- the off switches: only an owner can touch them, and removing the row doesn't count as a way round
create or replace function public.settings_limits_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_owner() and ((tg_op <> 'INSERT' and old.key = 'limits') or (tg_op <> 'DELETE' and new.key = 'limits')) then
    raise exception 'Only an owner can change the off switches.';
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists settings_limits_guard on public.settings;
create trigger settings_limits_guard before insert or update or delete on public.settings for each row execute function public.settings_limits_guard();

-- ---------- event photos: the folder is private now. The "art" function hands photos out, and counts how many each visitor loads ----------
create table private.photo_loads (visitor text not null, hour timestamptz not null, n int not null default 1, primary key (visitor, hour)); -- visitor: a scrambled code, never the address itself
create or replace function public.photo_claim(p_visitor text) returns boolean language plpgsql security definer set search_path = public, private as $$
declare k int;
begin
  insert into private.photo_loads as l (visitor, hour) values (p_visitor, date_trunc('hour', now())) on conflict (visitor, hour) do update set n = l.n + 1 returning l.n into k;
  if k = 1 then delete from private.photo_loads where hour < now() - interval '1 day'; end if;
  return k <= (private.limits() ->> 'photo_hour')::int;
end $$;

update storage.buckets set public = false, file_size_limit = 512000 where id = 'event-art'; -- 500 KB each (was 5 MB)
update public.events set details = replace(details::text, '/storage/v1/object/public/event-art/', '/functions/v1/art/')::jsonb where details::text like '%/storage/v1/object/public/event-art/%';
update public.mail_jobs set html = replace(html, '/storage/v1/object/public/event-art/', '/functions/v1/art/'), design = replace(design::text, '/storage/v1/object/public/event-art/', '/functions/v1/art/')::jsonb
  where html like '%/storage/v1/object/public/event-art/%' or design::text like '%/storage/v1/object/public/event-art/%';

do $$ declare f text; begin
  foreach f in array array['usage_claim(text,uuid,boolean,text,numeric)', 'usage_done(bigint,boolean,numeric)', 'photo_claim(text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop; end $$;
revoke all on function public.usage_today() from public, anon; grant execute on function public.usage_today() to authenticated;
revoke all on function public.settings_limits_guard() from public, anon, authenticated;
