-- Observations from EFC on each child's profile, 29 Dec 2026: their own Read switch in Settings, Permissions. All staff start with it, like the EFC details.
-- The observations themselves are read from EFC when a profile opens (supabase/functions/observations) and are never stored here.
-- perm_defaults() has to match PERMS in site/app.js; tests/security/db.test.mjs checks that.
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"families.efc":"rrr"', '"families.efc":"rrr", "families.observations":"rrr"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;
