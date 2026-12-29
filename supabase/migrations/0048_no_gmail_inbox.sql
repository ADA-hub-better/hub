-- The info@ Gmail inbox is gone from the hub (the studio's email runs through GHL), so its permission goes too.
-- perm_defaults() has to match PERMS in site/app.js; tests/security/db.test.mjs checks that.
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, ', "inbox.gmail":"ww-"', '');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n; end $$;
drop function if exists public.is_inbox_staff(); -- only the gmail server function used it
update public.settings set value = value - 'inbox.gmail' where key = 'access' and jsonb_typeof(value) = 'object' and value ? 'inbox.gmail';
