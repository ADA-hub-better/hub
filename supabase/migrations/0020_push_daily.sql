-- Staff phone alerts (web push) and the 1-minute alerts timer.
-- Each staff member's devices: they add and remove their own. The alert keys are made by the push function the first
-- time it runs; the private half lives only in private.vapid and only the service role can read it.

create table if not exists public.push_subs (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
create policy own_read on public.push_subs for select to authenticated using (staff_id = public.my_staff_id());
create policy own_insert on public.push_subs for insert to authenticated with check (staff_id = public.my_staff_id());
create policy own_delete on public.push_subs for delete to authenticated using (staff_id = public.my_staff_id());

-- Saving a device goes through this, so a phone handed from one staff member to another moves to the new person.
create or replace function public.push_save(p_endpoint text, p_p256dh text, p_auth text, p_device text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := public.my_staff_id();
begin
  if me is null then raise exception 'Staff only.'; end if;
  if coalesce(p_endpoint, '') !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'Not a valid device.'; end if;
  insert into public.push_subs (staff_id, endpoint, p256dh, auth, device) values (me, p_endpoint, p_p256dh, p_auth, left(p_device, 80))
  on conflict (endpoint) do update set staff_id = me, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device, created_at = now();
end $$;
revoke all on function public.push_save(text, text, text, text) from public, anon;
grant execute on function public.push_save(text, text, text, text) to authenticated;

create schema if not exists private;
create table if not exists private.vapid (
  id int primary key default 1 check (id = 1),
  public text not null,
  private text not null,
  created_at timestamptz not null default now()
);
revoke all on private.vapid from public, anon, authenticated;

create or replace function public.vapid_get() returns jsonb language sql stable security definer set search_path = private, public as $$
  select jsonb_build_object('public', public, 'private', private) from private.vapid where id = 1
$$;
create or replace function public.vapid_set(p_public text, p_private text) returns void language sql security definer set search_path = private, public as $$
  insert into private.vapid (id, public, private) values (1, p_public, p_private) on conflict (id) do nothing
$$;
revoke all on function public.vapid_get() from public, anon, authenticated;
revoke all on function public.vapid_set(text, text) from public, anon, authenticated;
grant execute on function public.vapid_get() to service_role;
grant execute on function public.vapid_set(text, text) to service_role;

select cron.schedule('hub-push-tick', '* * * * *', $$
  select net.http_post(
    url := 'https://fsnholfgynnksapwqpyx.supabase.co/functions/v1/push',
    headers := jsonb_build_object('content-type', 'application/json'),
    body := jsonb_build_object('cron', (select k from private.cron_key limit 1)),
    timeout_milliseconds := 60000)
$$);
