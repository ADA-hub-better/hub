-- Adjust fees the way AMA OS does it (30 Dec 2026, Tate), on recommendations and plain joining forms: one-off adjustments to the first payment,
-- and special rates with a reason for the office. Kept in "facts" (adj, rate, due, sp), so a plain joining form can have facts too.
-- Only managers and owners can save them. The parent's page never gets the reason. Checked by tests/features/pay-link.test.mjs.
do $$ declare c record; begin for c in select conname n from pg_constraint where conrelid = 'public.joins'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%facts%' loop execute format('alter table public.joins drop constraint %I', c.n); end loop; end $$;
alter table public.joins add constraint joins_facts_check check (facts is null or (jsonb_typeof(facts) = 'object' and length(facts::text) <= 6000));

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.joins_guard()'::regprocedure);
  n := replace(d, '    new.terms := t -> ''list'';', '    if new.facts ?| array[''adj'', ''rate'', ''due'', ''sp''] then
      if not is_admin() then raise exception ''Only a manager or owner can adjust the fees.''; end if;
      if new.facts ?| array[''rate'', ''due''] and length(trim(coalesce(new.facts -> ''sp'' ->> ''why'', ''''))) = 0 then raise exception ''Add the reason for the special rate.''; end if;
      if new.facts ? ''sp'' then new.facts := jsonb_set(new.facts, ''{sp,by}'', to_jsonb((select name from staff where id = my_staff_id()))); end if;
    end if;
    new.terms := t -> ''list'';'); if n = d then raise exception 'joins_guard: place not found'; end if; execute n;

  -- the note on the family's EFC profile says what was changed and why
  d := pg_get_functiondef('public.pay_link_claim(text)'::regprocedure);
  n := replace(d, '      || case when jsonb_array_length(j.kids) > 1 then', '      || case when j.facts -> ''sp'' ->> ''why'' is not null then chr(10) || ''Special rate approved by '' || coalesce(j.facts -> ''sp'' ->> ''by'', ''a manager'') || '': '' || (j.facts -> ''sp'' ->> ''why'') else '''' end
      || case when jsonb_array_length(j.kids) > 1 then'); if n = d then raise exception 'pay_link_claim: place not found'; end if; execute n;
end $$;
