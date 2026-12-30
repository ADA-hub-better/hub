-- 31 Dec 2026 (Tate): a person has one title in Deputy, and their other roles are under training there, so both decide their teams. Checked by tests/features/roster-db.test.mjs.

-- role is now their title in Deputy; training is the names of what they are trained in (nothing else about it)
alter table public.deputy_people add column training text[] not null default '{}';
-- the Deputy area picked for one shift; empty means the area that fits its classes or events, or Admin
alter table public.shifts add column deputy_area bigint;

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.roster_publish(uuid[])'::regprocedure); n := replace(d, 'event_ids = x.event_ids,', 'event_ids = x.event_ids, deputy_area = x.deputy_area,');
  if n = d then raise exception 'roster_publish: place not found'; end if; execute n;
end $$;
