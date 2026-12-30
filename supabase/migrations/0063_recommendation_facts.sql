-- Recommendations the way AMA OS does them, 30 Dec 2026: one screen with the fact finding, the plan and the numbers, for a family in the hub or a blank one.
-- "why" is now what the family told us, for staff. The parent's page no longer gets it: it opens with "here's the plan we talked about", as AMA's does.
-- "facts" holds the rest of the fact finding (why now, importance, timeframe, who decides, recommended by, notes for the office, start date).
-- Checked by tests/features/joining.test.mjs and tests/features/recommend.test.mjs.
alter table public.joins add column if not exists facts jsonb check (facts is null or (jsonb_typeof(facts) = 'object' and length(facts::text) <= 6000 and why is not null));

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.join_get(text,boolean)'::regprocedure);
  n := replace(d, '''why'', j.why,', '''rec'', j.why is not null, ''start'', j.facts ->> ''start'','); if n = d then raise exception 'join_get: place not found'; end if; execute n;

  d := pg_get_functiondef('public.family_erase(uuid)'::regprocedure);
  n := replace(d, 'why = null, pay_url = null', 'why = null, facts = null, pay_url = null'); if n = d then raise exception 'family_erase: place not found'; end if; execute n;

  d := pg_get_functiondef('public.joins_guard()'::regprocedure);
  n := replace(d, 'Say why you recommend it.', 'Say why they want to join.'); if n = d then raise exception 'joins_guard: place not found'; end if; execute n;
end $$;
