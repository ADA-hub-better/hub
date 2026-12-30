-- Build the event first, then it can be approved, 31 Dec 2026 (Tate).
--  1. An event made by someone who can't approve events is not approved yet, whatever kind it is (shows and exams too). They build it, then send it.
--  2. Whoever can approve says yes, or sends it back with what to change. The person who built it is told either way, as a to-do.
--  3. A short request from a teacher (0076) becomes a yes when the event built from it is approved.
-- Events that are there already keep the state they have. Nothing here texts or emails anyone. Needs 0076. Safe to run twice.
-- pack: none = approved, no online bookings · draft = being built · review = waiting for approval · live = bookings open · closed

alter table public.events add column if not exists made_by uuid references public.staff(id) on delete set null,
  add column if not exists back_note text check (length(back_note) <= 1000);

create or replace function public.events_pack_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  if auth.uid() is null then return new; end if;
  ok := can_do('events.approve', 'write');
  if new.pack = 'live' and (tg_op = 'INSERT' or old.pack is distinct from 'live') and not ok then
    raise exception 'Only an owner can approve an event and put it live.';
  end if;
  -- closing bookings, or opening them again, is the same decision
  if tg_op = 'UPDATE' and old.pack = 'live' and new.pack is distinct from 'live' and not ok then raise exception 'Your permissions don''t include closing an event''s bookings.'; end if;
  if tg_op = 'INSERT' then
    new.made_by := my_staff_id(); new.back_note := null;
    if not ok and coalesce(new.pack, 'none') not in ('draft', 'review') then new.pack := 'draft'; end if;
  else
    new.made_by := old.made_by;
    if not ok then
      new.back_note := old.back_note;
      if new.pack is distinct from old.pack and not (old.pack in ('draft', 'review') and coalesce(new.pack, '') in ('draft', 'review')) then raise exception 'Only someone who can approve events can do that.'; end if;
    end if;
  end if;
  if new.pack is distinct from 'draft' then new.back_note := null; end if; -- sent again, or approved
  return new;
end $$;
revoke all on function public.events_pack_guard() from public, anon, authenticated;

-- it's a yes: tell whoever built it, and whoever asked for it
create or replace function public.events_approved() returns trigger language plpgsql security definer set search_path = public as $$
declare me uuid := my_staff_id(); i ideas;
begin
  if auth.uid() is null then return new; end if;
  if new.made_by is not null and new.made_by is distinct from me then
    insert into tasks (title, due, assigned_to, created_by) values (left('Approved: ' || new.name || case when new.pack = 'live' then '. Bookings are open' else '' end, 300), syd_today(), new.made_by, me);
  end if;
  for i in select * from ideas where event_id = new.id and kind = 'event' and status in ('sent', 'question') for update loop perform idea_yes(i.id, null, i.asked_by is distinct from new.made_by); end loop;
  return new;
end $$;
revoke all on function public.events_approved() from public, anon, authenticated;
drop trigger if exists events_approved on public.events;
create trigger events_approved after update of pack on public.events for each row when (old.pack in ('draft', 'review') and new.pack in ('none', 'live')) execute function public.events_approved();

create or replace function public.event_send_back(p_event uuid, p_text text) returns void language plpgsql security definer set search_path = public as $$
declare e events; me uuid := my_staff_id(); t text := nullif(trim(p_text), '');
begin
  if not can_do('events.approve', 'write') then raise exception 'Your permissions don''t include approving events.'; end if;
  if t is null then raise exception 'Say what to change, so they know.'; end if;
  if length(t) > 1000 then raise exception 'That is too long. Keep it under 1,000 letters.'; end if;
  select * into e from events where id = p_event for update;
  if e.id is null then raise exception 'That event isn''t there any more.'; end if;
  if e.pack is distinct from 'review' then raise exception 'It isn''t waiting for approval now. Refresh to see it.'; end if;
  update events set pack = 'draft', back_note = t where id = e.id;
  if e.made_by is not null and e.made_by is distinct from me then
    insert into tasks (title, due, assigned_to, created_by) values (left('Change ' || e.name || ', then send it again: ' || t, 300), syd_today(), e.made_by, me);
  end if;
  insert into audit (action, detail) values ('event_sent_back', jsonb_build_object('id', e.id, 'name', e.name, 'by', me));
end $$;
revoke all on function public.event_send_back(uuid, text) from public, anon;
grant execute on function public.event_send_back(uuid, text) to authenticated;

do $$ begin if to_regprocedure('private.money_views()') is not null then perform private.money_views(); end if; end $$;
