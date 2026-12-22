-- 22 Dec 2026 (Mark): Texts & emails approvals and Workflows.
-- Nothing goes to families on its own until an owner has approved the wording and switched that message to Send,
-- and an owner has switched sending on. Owners build their own workflows (a trigger, then waits and messages).

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff where user_id = auth.uid() and active and role = 'owner')
$$;

-- workflows people build: a section, a trigger, then steps (each step is an automation row)
create table if not exists public.workflows (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  flow text not null,
  trigger text not null,
  notes text,
  created_by uuid references public.staff(id) default public.my_staff_id(),
  created_at timestamptz not null default now()
);
alter table public.workflows enable row level security;
drop policy if exists staff_read on public.workflows;
drop policy if exists admin_write on public.workflows;
create policy staff_read on public.workflows for select to authenticated using (public.is_staff());
create policy admin_write on public.workflows for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.automations
  add column if not exists custom boolean not null default false,
  add column if not exists workflow uuid references public.workflows(id) on delete set null,
  add column if not exists trigger text,
  add column if not exists trigger_days int not null default 0,
  add column if not exists created_by uuid references public.staff(id),
  add column if not exists created_at timestamptz default now();

-- the rules, checked in the database whoever writes (the timers run as the service role, which has no auth.uid)
create or replace function public.automations_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.approved_at := null; new.approved_by := null;
    if new.mode = 'send' then new.mode := 'off'; end if;
    return new;
  end if;
  -- new wording, channel or timing needs approving again
  if new.body is distinct from old.body or new.subject is distinct from old.subject or new.channel is distinct from old.channel
     or new.trigger is distinct from old.trigger or new.trigger_days is distinct from old.trigger_days then
    new.approved_at := null; new.approved_by := null;
    if new.mode = 'send' then new.mode := 'record'; end if;
  end if;
  if new.approved_at is not null and old.approved_at is distinct from new.approved_at and not public.is_owner() then
    raise exception 'Only an owner can approve a message.';
  end if;
  if new.mode = 'send' and old.mode <> 'send' and not public.is_owner() then
    raise exception 'Only an owner can switch a message to Send.';
  end if;
  if new.mode = 'send' and new.approved_at is null then
    raise exception 'Approve the wording before switching it to Send.';
  end if;
  return new;
end $$;
drop trigger if exists automations_guard on public.automations;
create trigger automations_guard before insert or update on public.automations for each row execute function public.automations_guard();

-- only an owner can switch sending through GHL on
create or replace function public.settings_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.key = 'ghl' and coalesce((new.value ->> 'send_on')::boolean, false)
     and not coalesce((case when tg_op = 'UPDATE' then (old.value ->> 'send_on')::boolean end), false)
     and not public.is_owner() then
    raise exception 'Only an owner can switch sending on.';
  end if;
  return new;
end $$;
drop trigger if exists settings_guard on public.settings;
create trigger settings_guard before insert or update on public.settings for each row execute function public.settings_guard();

-- an automatic message is only ever queued to send when its automation is approved and set to Send; otherwise it is kept on record
create or replace function public.outbox_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'queued' and new.automation is not null
     and not exists (select 1 from automations a where a.key = new.automation and a.mode = 'send' and a.approved_at is not null) then
    new.status := 'recorded';
  end if;
  return new;
end $$;
drop trigger if exists outbox_guard on public.outbox;
create trigger outbox_guard before insert or update of status on public.outbox for each row execute function public.outbox_guard();
