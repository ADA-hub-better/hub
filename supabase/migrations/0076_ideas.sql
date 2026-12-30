-- Ideas, 31 Dec 2026 (Tate): a teacher asks to run an event or teach a new routine, and an owner says yes, no, or asks a question.
-- Two permissions: ideas.ask (send one, and see your own) and ideas.approve (see them all and answer).
-- Everything is written by the functions below, so nobody can say yes to their own request or change what somebody else asked for.
-- Nothing here texts or emails anyone. Checked by tests/features/ideas.test.mjs. Safe to run twice.

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('event', 'routine')),
  title text not null check (length(trim(title)) between 1 and 80),
  about text not null check (length(trim(about)) between 1 and 2000),
  needs text check (length(needs) <= 1000),
  data jsonb not null default '{}',          -- the days, times, ages… of an event; the class, song and show of a routine
  status text not null default 'sent' check (status in ('sent', 'question', 'yes', 'no', 'withdrawn')),
  talk jsonb not null default '[]',          -- questions and answers, oldest first: {by, at, what, text}
  asked_by uuid not null references public.staff(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  decided_by uuid references public.staff(id) on delete set null, decided_at timestamptz,
  event_id uuid references public.events(id) on delete set null  -- the event it became, or the show the routine was added to
);
create index if not exists ideas_asked on public.ideas (asked_by);
alter table public.ideas enable row level security;
revoke all on public.ideas from anon, authenticated;
grant select on public.ideas to authenticated;
drop policy if exists perm_read on public.ideas;
create policy perm_read on public.ideas for select to authenticated using (
  (select can_do('ideas.approve', 'write')) or (asked_by = (select my_staff_id()) and (select can_do('ideas.ask', 'write'))));

-- the two permissions. perm_defaults() has to match PERMS in site/app.js
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  if d not like '%"ideas.ask"%' then
    n := replace(d, '"events.list":', '"ideas.ask":"www", "ideas.approve":"---", "events.list":'); if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end if;
  -- asking to run something has nothing to do with families, so it doesn't open their names (0070)
  d := pg_get_functiondef('public.sees_people(boolean)'::regprocedure);
  if d not like '%''ideas''%' then
    n := replace(d, '(''today'', ''learn'',', '(''today'', ''learn'', ''ideas'','); if n = d then raise exception 'sees_people: place not found'; end if; execute n; end if;
end $$;
-- anyone whose own permissions were all switched off keeps this one off too, until an owner gives it to them
update public.settings set value = value || jsonb_build_object(
  'ideas.ask', coalesce(value -> 'ideas.ask', '{}') || o.ids, 'ideas.approve', coalesce(value -> 'ideas.approve', '{}') || o.ids)
from (select jsonb_object_agg(sid, 'none') ids from (
  select p.key sid from public.settings s, jsonb_each(s.value) a, jsonb_each_text(case when jsonb_typeof(a.value) = 'object' then a.value else '{}' end) p
  where s.key = 'access' and a.key not like 'ideas.%' and p.value = 'none' and exists (select 1 from public.staff t where t.id::text = p.key) group by p.key having count(*) >= 40) x) o
where key = 'access' and o.ids is not null and not value ? 'ideas.ask';

-- ---------- the teacher's side ----------
-- Sends a new one, or changes one that hasn't been answered. p.id is made on the phone, so a send that is tried twice is still one request.
create or replace function public.idea_send(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := my_staff_id(); i ideas; k text := p ->> 'kind'; d jsonb := '{}'; x jsonb := coalesce(p -> 'data', '{}'); a date; b date; c classes; note text := nullif(trim(p ->> 'note'), ''); v_id uuid := (p ->> 'id')::uuid;
begin
  if me is null or not can_do('ideas.ask', 'write') then raise exception 'Your permissions don''t include asking to run something.'; end if;
  if v_id is null then raise exception 'Something is missing. Close the form and try again.'; end if;
  if length(trim(coalesce(p ->> 'title', ''))) not between 1 and 80 then raise exception 'Give it a name, up to 80 letters.'; end if;
  if length(trim(coalesce(p ->> 'about', ''))) not between 1 and 2000 then raise exception 'Say a little about it, up to 2,000 letters.'; end if;
  if length(p ->> 'needs') > 1000 or length(note) > 1000 then raise exception 'That is too long. Keep it under 1,000 letters.'; end if;
  begin a := nullif(x ->> 'from', '')::date; b := nullif(x ->> 'to', '')::date; exception when others then raise exception 'Check the dates.'; end;
  if b < a then raise exception 'The last day must be on or after the first day.'; end if;
  if k = 'event' then
    if coalesce(x ->> 'type', '') not in ('camp', 'workshop', 'pno', 'party', 'demo', 'concert', 'exam', 'competition', 'other') then raise exception 'Pick what kind of event it is.'; end if;
    if coalesce(x ->> 'start', '') !~ '^(([01]\d|2[0-3]):[0-5]\d)?$' or coalesce(x ->> 'end', '') !~ '^(([01]\d|2[0-3]):[0-5]\d)?$' then raise exception 'Check the times.'; end if;
    if x ->> 'start' <> '' and x ->> 'end' <> '' and x ->> 'end' <= x ->> 'start' then raise exception 'It has to finish after it starts.'; end if;
    if coalesce(x ->> 'cap', '') !~ '^([1-9]\d{0,3})?$' then raise exception 'Check how many children.'; end if;
    d := jsonb_build_object('type', x ->> 'type', 'from', a, 'to', b, 'start', nullif(x ->> 'start', ''), 'end', nullif(x ->> 'end', ''), 'ages', left(nullif(trim(x ->> 'ages'), ''), 40), 'cap', nullif(x ->> 'cap', '')::int);
  elsif k = 'routine' then
    if nullif(x ->> 'class', '') is not null then select * into c from classes where id::text = x ->> 'class'; if c.id is null then raise exception 'That class isn''t there any more.'; end if; end if;
    if nullif(x ->> 'show', '') is not null and not exists (select 1 from events where id::text = x ->> 'show' and kind in ('concert', 'competition')) then raise exception 'That show isn''t there any more.'; end if;
    if coalesce(x ->> 'link', '') !~* '^(https?://\S+)?$' or length(x ->> 'link') > 500 then raise exception 'The link should start with https://'; end if;
    d := jsonb_build_object('class', c.id, 'class_name', c.name, 'show', nullif(x ->> 'show', ''), 'song', left(nullif(trim(x ->> 'song'), ''), 120), 'link', nullif(x ->> 'link', ''), 'from', a);
  else raise exception 'Pick an event or a routine.'; end if;

  select * into i from ideas where id = v_id for update;
  if i.id is null then
    if (select count(*) from ideas where asked_by = me and status in ('sent', 'question')) >= 20 then raise exception 'You have 20 waiting already. Withdraw one first.'; end if;
    insert into ideas (id, kind, title, about, needs, data, asked_by) values (v_id, k, trim(p ->> 'title'), trim(p ->> 'about'), nullif(trim(p ->> 'needs'), ''), jsonb_strip_nulls(d), me);
    return v_id;
  end if;
  if i.asked_by <> me then raise exception 'That one isn''t yours to change.'; end if;
  if i.status not in ('sent', 'question') then raise exception 'It has been answered already. Refresh to see it.'; end if;
  if i.event_id is not null then raise exception 'The event is being built already. Refresh to see it.'; end if;
  if i.kind <> k then raise exception 'Send a new one instead.'; end if;
  update ideas set title = trim(p ->> 'title'), about = trim(p ->> 'about'), needs = nullif(trim(p ->> 'needs'), ''), data = jsonb_strip_nulls(d), updated_at = now() where id = i.id;
  if note is not null then perform idea_answer(i.id, note); end if;
  return i.id;
end $$;

create or replace function public.idea_answer(p_id uuid, p_text text) returns void language plpgsql security definer set search_path = public as $$
declare i ideas;
begin
  if not can_do('ideas.ask', 'write') then raise exception 'Your permissions don''t include asking to run something.'; end if;
  if length(trim(coalesce(p_text, ''))) not between 1 and 1000 then raise exception 'Write an answer, up to 1,000 letters.'; end if;
  select * into i from ideas where id = p_id and asked_by = my_staff_id() for update;
  if i.id is null then raise exception 'That one isn''t yours to change.'; end if;
  if i.status <> 'question' then raise exception 'There is no question to answer now. Refresh to see it.'; end if;
  update ideas set status = 'sent', updated_at = now(), talk = talk || jsonb_build_object('by', my_staff_id(), 'at', now(), 'what', 'answer', 'text', trim(p_text)) where id = i.id;
end $$;

create or replace function public.idea_withdraw(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not can_do('ideas.ask', 'write') then raise exception 'Your permissions don''t include asking to run something.'; end if;
  update ideas set status = 'withdrawn', updated_at = now() where id = p_id and asked_by = my_staff_id() and status in ('sent', 'question') and event_id is null;
  if not found then raise exception 'It has been answered already. Refresh to see it.'; end if;
end $$;

-- ---------- the owner's side ----------
-- An event has to be built before it can be approved: idea_link ties the two together, and approving the event makes this a yes (0093).
create or replace function public.idea_yes(p_id uuid, p_text text, p_tell boolean) returns void language plpgsql security definer set search_path = public as $$
declare i ideas; me uuid := my_staff_id();
begin
  update ideas set status = 'yes', updated_at = now(), decided_by = me, decided_at = now(), talk = talk || jsonb_build_object('by', me, 'at', now(), 'what', 'yes', 'text', coalesce(p_text, '')) where id = p_id returning * into i;
  if p_tell and i.asked_by is distinct from me then insert into tasks (title, due, assigned_to, created_by) values (left('Yes to ' || i.title || coalesce('. ' || p_text, ''), 300), syd_today(), i.asked_by, me); end if;
  insert into audit (action, detail) values ('idea_yes', jsonb_build_object('id', i.id, 'title', i.title, 'by', me));
end $$;
revoke all on function public.idea_yes(uuid, text, boolean) from public, anon, authenticated;

-- The person who asked gets it as a to-do on My Day, and an alert on their phone if they turned those on (the push function does that for to-dos from an owner).
create or replace function public.idea_decide(p_id uuid, p_what text, p_text text default null) returns void language plpgsql security definer set search_path = public as $$
declare i ideas; me uuid := my_staff_id(); t text := nullif(trim(p_text), '');
begin
  if not can_do('ideas.approve', 'write') then raise exception 'Your permissions don''t include answering these.'; end if;
  if p_what not in ('yes', 'no', 'question') then raise exception 'Say yes, no, or ask a question.'; end if;
  if t is null and p_what <> 'yes' then raise exception '%', case p_what when 'no' then 'Say why, so they know.' else 'Write the question.' end; end if;
  if length(t) > 1000 then raise exception 'That is too long. Keep it under 1,000 letters.'; end if;
  select * into i from ideas where id = p_id for update;
  if i.id is null then raise exception 'That one isn''t there any more.'; end if;
  if i.status not in ('sent', 'question') then raise exception 'It has been answered already. Refresh to see it.'; end if;
  if p_what = 'yes' then
    if i.kind = 'event' then raise exception 'Build the event first, then approve it.'; end if;
    perform idea_yes(i.id, t, true); return;
  end if;
  update ideas set status = p_what, updated_at = now(), decided_by = case when p_what = 'no' then me end, decided_at = case when p_what = 'no' then now() end,
    talk = talk || jsonb_build_object('by', me, 'at', now(), 'what', p_what, 'text', t) where id = i.id;
  if i.asked_by is distinct from me then
    insert into tasks (title, due, assigned_to, created_by) values (left(case p_what when 'no' then 'Not this time: ' else 'A question about ' end || i.title || '. ' || t || case p_what when 'question' then ' (answer it in Ideas)' else '' end, 300), syd_today(), i.asked_by, me);
  end if;
  insert into audit (action, detail) values ('idea_' || p_what, jsonb_build_object('id', i.id, 'title', i.title, 'by', me));
end $$;

-- An event: ties the request to the event built from it. If whoever built it can approve events and it takes no bookings, it is approved already.
-- A routine: once it's a yes, which show it was added to.
create or replace function public.idea_link(p_id uuid, p_event uuid) returns void language plpgsql security definer set search_path = public as $$
declare i ideas; e events;
begin
  select * into i from ideas where id = p_id for update;
  if not (can_do('ideas.approve', 'write') or i.kind = 'routine' and can_do('events.list', 'write') and i.asked_by = my_staff_id()) or i.id is null then raise exception 'Your permissions don''t include setting this up.'; end if;
  select * into e from events where id = p_event; if e.id is null then raise exception 'That event isn''t there any more.'; end if;
  if i.event_id is not null then raise exception 'It is set up already.'; end if;
  if i.kind = 'routine' and i.status <> 'yes' or i.status not in ('sent', 'question', 'yes') then raise exception 'It hasn''t been approved, or it was answered already.'; end if;
  update ideas set event_id = p_event, updated_at = now() where id = p_id;
  if i.kind = 'event' and i.status <> 'yes' and e.pack in ('none', 'live') then
    if not can_do('events.approve', 'write') then raise exception 'That event was approved already. Build a new one for this.'; end if;
    perform idea_yes(p_id, null, true);
  end if;
end $$;

-- Who the phone alert goes to, and whose name teachers see. Empty: everyone who can approve. Any of them can still answer.
create or replace function public.idea_to(p_staff uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'Only an owner can change who these go to.'; end if;
  if p_staff is not null and not staff_may(p_staff, 'ideas.approve', 'write') then raise exception 'They can''t approve these. Change that in Settings, Staff access first.'; end if;
  insert into settings (key, value) values ('ideas', jsonb_build_object('to', p_staff)) on conflict (key) do update set value = excluded.value;
end $$;

revoke all on function public.idea_send(jsonb), public.idea_answer(uuid, text), public.idea_withdraw(uuid), public.idea_decide(uuid, text, text), public.idea_link(uuid, uuid), public.idea_to(uuid) from public, anon;
grant execute on function public.idea_send(jsonb), public.idea_answer(uuid, text), public.idea_withdraw(uuid), public.idea_decide(uuid, text, text), public.idea_link(uuid, uuid), public.idea_to(uuid) to authenticated;
