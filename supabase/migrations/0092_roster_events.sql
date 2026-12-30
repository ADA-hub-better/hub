-- 31 Dec 2026 (Tate): roster people on events and parties from the calendar, offering the teams set up in Deputy. Checked by tests/features/roster-db.test.mjs.

-- which events, parties or calendar dates a shift is for (ids from events, parties and calendar_items), beside class_ids
alter table public.shifts add column event_ids uuid[] not null default '{}';
-- the person's role in Deputy, and the Deputy areas they are set to work in
alter table public.deputy_people add column role text, add column areas bigint[] not null default '{}';

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.roster_publish(uuid[])'::regprocedure); n := replace(d, 'class_ids = x.class_ids,', 'class_ids = x.class_ids, event_ids = x.event_ids,');
  if n = d then raise exception 'roster_publish: place not found'; end if; execute n;
  -- events do run in the studio's breaks
  d := pg_get_functiondef('private.roster_errors(date,date)'::regprocedure); n := replace(d, 'from x where studio_closed(date)', 'from x where studio_closed(date) and cardinality(event_ids) = 0');
  if n = d then raise exception 'roster_errors: place not found'; end if; execute n;
end $$;
