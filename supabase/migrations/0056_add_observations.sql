-- Adding observations from the hub, 30 Dec 2026. Everyone on staff starts with adding them; showing them to parents is a permission of its own
-- (managers and front desk to start with), because EFC tells the family. They are saved in EFC by supabase/functions/observations, never here.
-- perm_defaults() has to match PERMS in site/app.js; tests/security/db.test.mjs checks that.
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"families.observations":"rrr"', '"families.observations":"www", "families.sharing":"ww-"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;
