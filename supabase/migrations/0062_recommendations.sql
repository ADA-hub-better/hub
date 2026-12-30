-- Recommendations, 30 Dec 2026, in place of re-enrolment: a joining form that opens with "we recommend you join with this plan".
-- Same table, terms, signing and tidy-up as the joining form (0044). A row with "why" filled in is a recommendation, with its own permission, recommend.plans.
-- Checked by tests/features/joining.test.mjs and tests/security/db.test.mjs.
alter table public.joins add column if not exists why text check (length(why) <= 600);

do $$ declare d text; n text; c text; begin
  -- perm_defaults() has to match PERMS in site/app.js
  d := pg_get_functiondef('public.perm_defaults()'::regprocedure);
  n := replace(d, '"reenrol.links":"ww-"', '"recommend.plans":"ww-"'); if n = d then raise exception 'perm_defaults: place not found'; end if; execute n;

  d := pg_get_functiondef('public.joins_guard()'::regprocedure);
  n := replace(d, '    new.terms := t -> ''list'';', '    if new.why is not null and length(trim(new.why)) = 0 then raise exception ''Say why you recommend it.''; end if;
    for k in select x -> ''classes'' from jsonb_array_elements(new.kids) x where x ? ''classes'' loop
      if jsonb_typeof(k) is distinct from ''array'' or jsonb_array_length(k) > 8 or exists (select 1 from jsonb_array_elements(k) c where jsonb_typeof(c) <> ''string'' or length(c #>> ''{}'') > 120) then raise exception ''Choose up to 8 classes for each child.''; end if;
    end loop;
    new.terms := t -> ''list'';'); if n = d then raise exception 'joins_guard: place not found'; end if; execute n;

  d := pg_get_functiondef('public.join_get(text,boolean)'::regprocedure);
  n := replace(d, '''plan'', k ->> ''plan'')) from', '''plan'', k ->> ''plan'', ''classes'', coalesce(k -> ''classes'', ''[]''::jsonb))) from'); if n = d then raise exception 'join_get: plan not found'; end if; d := n;
  n := replace(d, '''terms'', j.terms,', '''why'', j.why, ''terms'', j.terms,'); if n = d then raise exception 'join_get: terms not found'; end if; execute n;

  d := pg_get_functiondef('public.family_erase(uuid)'::regprocedure);
  n := replace(d, 'update joins set token = rand_token(), pay_url = null', 'update joins set token = rand_token(), why = null, pay_url = null'); if n = d then raise exception 'family_erase: place not found'; end if; execute n;

  d := pg_get_functiondef('public.hub_load(date)'::regprocedure);
  n := regexp_replace(d, '\s*''reenrol'', \(select coalesce\(json_agg\(x\), ''\[\]''\) from reenrol x\),', ''); if n = d then raise exception 'hub_load: place not found'; end if; execute n;

  -- who may see and make them: a plain form follows passes.joining, a recommendation follows recommend.plans (passes.joining sees and finishes both)
  drop policy perm_read on public.joins; drop policy perm_insert on public.joins; drop policy perm_update on public.joins;
  create policy perm_read on public.joins for select to authenticated using ((select can_do('passes.joining', 'read')) or (why is not null and (select can_do('recommend.plans', 'read'))));
  create policy perm_insert on public.joins for insert to authenticated with check (case when why is null then (select can_do('passes.joining', 'write')) else (select can_do('recommend.plans', 'write')) end);
  c := $c$((select can_do('passes.joining', 'write')) or (why is not null and (select can_do('recommend.plans', 'write'))))$c$;
  execute 'create policy perm_update on public.joins for update to authenticated using ' || c || ' with check ' || c;
end $$;

-- re-enrolment is gone from the hub: no links were ever made. The empty table stays, closed to everyone.
do $$ declare p record; begin
  for p in select policyname n from pg_policies where schemaname = 'public' and tablename = 'reenrol' loop execute format('drop policy %I on public.reenrol', p.n); end loop; end $$;
drop function if exists public.enrol_get(text); drop function if exists public.enrol_submit(text, text, text);
delete from public.automations where key in ('reenrol_invite', 'reenrol_chase');
update public.settings set value = value - 'reenrol.links' where key = 'access' and value ? 'reenrol.links';
