-- "No money" means business money, 31 Dec 2026: what the studio earns, what it spends, and what people are paid. That gets its own switch, for owners only.
--   money.business  takings and totals, stock value, print costs (pay rates have their own switch with the roster)
-- What one family pays is part of the job for the people who sign families up, so See prices and See what families pay and owe start on for managers and
-- the front desk. Teachers start without them. Each can still be set for one person in Settings, Staff access.
-- Checked by tests/security/money.test.mjs.
do $$ declare d text := pg_get_functiondef('public.perm_defaults()'::regprocedure); n text; begin
  n := replace(d, '"money.prices":"---", "money.paid":"---"', '"money.prices":"rr-", "money.paid":"rr-", "money.business":"---"');
  if n = d then raise exception 'perm_defaults: place not found'; end if; execute n;
  d := pg_get_functiondef('masked.money_cols()'::regprocedure);
  n := regexp_replace(d, '(''print_requests'', ''(?:est_)?cost'', '')money\.paid', '\1money.business', 'g');
  if n = d then raise exception 'money_cols: place not found'; end if; execute n; end $$;
