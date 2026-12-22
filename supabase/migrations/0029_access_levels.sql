-- 22 Dec 2026 (Mark): access levels by role. Owners change them in Settings → Access levels (settings key 'access').
-- Checked here too, whatever the screen shows.

-- may this person make the final call in an area? Owners always; anyone else only if the owners gave their role Approve.
create or replace function public.can_approve(p_area text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff s where s.user_id = auth.uid() and s.active
    and (s.role = 'owner' or coalesce((select value -> p_area ->> s.role from settings where key = 'access'), 'none') = 'approve'))
$$;

-- only owners change roles, add or edit an owner, or change the access grid (a manager can't promote themselves)
create or replace function public.staff_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_owner() then return new; end if;
  if tg_op = 'INSERT' and new.role = 'owner' then raise exception 'Only an owner can add an owner.'; end if;
  if tg_op = 'UPDATE' and (new.role is distinct from old.role or old.role = 'owner') then
    -- linking your own login on first sign-in is fine; anything else that touches a role or an owner is not
    if not (old.user_id is null and new.user_id = auth.uid() and new.role = old.role) then raise exception 'Only an owner can change roles or owners.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists staff_guard on public.staff;
create trigger staff_guard before insert or update on public.staff for each row execute function public.staff_guard();

create or replace function public.settings_access_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.key = 'access' and not public.is_owner() then raise exception 'Only an owner can change access levels.'; end if;
  return new;
end $$;
drop trigger if exists settings_access_guard on public.settings;
create trigger settings_access_guard before insert or update on public.settings for each row execute function public.settings_access_guard();

-- a hold waiting on the owner, and an early stop waiting on the owner, are decided only by someone who can approve
create or replace function public.holds_decide_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and old.status = 'waiting' and new.status not in ('waiting', 'withdrawn') and not public.can_approve('memberships') then
    raise exception 'Only an owner can approve or decline this hold.';
  end if;
  return new;
end $$;
drop trigger if exists holds_decide_guard on public.holds;
create trigger holds_decide_guard before update on public.holds for each row execute function public.holds_decide_guard();

create or replace function public.cx_decide_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and old.status = 'awaiting' and new.status not in ('awaiting', 'withdrawn') and not public.can_approve('memberships') then
    raise exception 'Only an owner can decide this.';
  end if;
  return new;
end $$;
drop trigger if exists cx_decide_guard on public.cancellations;
create trigger cx_decide_guard before update on public.cancellations for each row execute function public.cx_decide_guard();
