-- Permissions, 29 Dec 2026: every action has its own Read and Write for each role, in place of None/View/Edit/Approve for whole areas.
-- The list itself (names and wording) is PERMS in site/app.js; perm_defaults() here has to match it, and tests/security/db.test.mjs checks that.
-- Owners change them in Settings, Permissions. Saved in settings 'access' as {"families.notes":{"desk":"read"}}: only what differs from the defaults.
-- Every rule here is checked by tests/security/db.test.mjs.

-- ---------- 1. the list: what Managers, Front desk and Teachers start with (w = read and write, r = read, - = neither) ----------
create or replace function public.perm_defaults() returns jsonb language sql immutable set search_path = public as $$
  select '{
    "today.tasks":"www", "today.checklist":"www",
    "inbox.chats":"ww-", "inbox.send":"ww-", "inbox.gmail":"ww-",
    "care.missing":"ww-", "care.fresh":"ww-", "care.overdue":"ww-",
    "families.list":"wwr", "families.children":"wwr", "families.photos":"wwr", "families.notes":"wwr", "families.membership":"wwr", "families.classes":"wwr", "families.app":"wwr", "families.efc":"rrr",
    "timetable.view":"rrr", "timetable.roll":"www", "timetable.waitlist":"www", "timetable.classes":"w--", "timetable.kiosk":"www", "timetable.tv":"rr-",
    "passes.list":"ww-", "passes.outcome":"ww-", "passes.joining":"ww-", "passes.web":"ww-", "passes.referrals":"ww-",
    "memberships.holds":"ww-", "memberships.holds_approve":"---", "memberships.cancels":"ww-", "memberships.inperson":"w--", "memberships.lastpay":"w--", "memberships.cancels_approve":"---", "memberships.changes":"ww-",
    "reenrol.links":"ww-",
    "progress.stars":"wrw", "progress.levels":"wrr", "progress.ready":"www", "progress.moves_approve":"---", "progress.skills":"w--",
    "events.list":"www", "events.students":"www", "events.fees":"www", "events.bookings":"rrr", "events.build":"www", "events.approve":"---", "events.cards":"www", "events.cards_approve":"---", "events.delete":"w--",
    "automations.wording":"wr-", "automations.approve":"---", "automations.sending":"---", "automations.queue":"ww-",
    "workflows.list":"wr-",
    "mail.drafts":"w--", "mail.send":"w--", "mail.optouts":"ww-",
    "claude.use":"w--",
    "dashboard.numbers":"r--",
    "incidents.reports":"www", "incidents.delete":"w--",
    "roster.shifts":"wrr", "roster.clock":"www", "roster.hours":"w--",
    "parties.list":"ww-",
    "shop.stock":"ww-", "shop.products":"w--",
    "prints.requests":"wr-", "prints.approve":"---", "prints.order":"w--",
    "settings.studio":"w--", "settings.closures":"w--", "settings.staff":"w--", "settings.plans":"w--", "settings.scripts":"w--", "settings.checklists":"w--", "settings.efc":"w--", "settings.ghl":"w--", "settings.privacy":"w--"
  }'::jsonb $$;

/** May the person asking do this? Write includes read. Owners may do everything; an action nobody has heard of is for owners only. */
create or replace function public.can_do(p_do text, p_level text default 'read') returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff s where s.user_id = auth.uid() and s.active and (s.role = 'owner' or
    coalesce((select value -> p_do ->> s.role from settings where key = 'access'),
      case substr(perm_defaults() ->> p_do, array_position(array['admin','desk','teacher'], s.role), 1) when 'w' then 'write' when 'r' then 'read' else 'none' end)
    = any(case p_level when 'read' then array['read','write'] when 'write' then array['write'] else '{}' end)))
$$;
/** Any one of these is enough: can_any('families.list:write', 'passes.list:write') */
create or replace function public.can_any(variadic p text[]) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from unnest(p) x where can_do(split_part(x, ':', 1), split_part(x, ':', 2)))
$$;
revoke all on function public.perm_defaults(), public.can_do(text, text), public.can_any(text[]) from public, anon;
grant execute on function public.perm_defaults(), public.can_do(text, text), public.can_any(text[]) to authenticated, service_role;

-- anything saved the old way (whole areas) means nothing now
update public.settings set value = coalesce((select jsonb_object_agg(k, v) from jsonb_each(value) x(k, v) where perm_defaults() ? k), '{}') where key = 'access' and jsonb_typeof(value) = 'object';

-- ---------- 2. who can read, add, change and remove each kind of record ----------
-- 'staff' = anyone on staff. Families, children, classes, rolls and holds are on every roll and on My Day, so all staff can read those;
-- their Read switch hides the screens. Everything else is refused here as well.
-- A list like 'families.list passes.list' means either is enough: several actions add to the same record (booking a pass adds the family).
do $$
declare r record; p record; e text; mine text;
  cond text;
begin
  create temp table rules (t text, act text, who text, own text) on commit drop;
  insert into rules (t, act, who, own) values
    ('age_groups', 'read', 'staff', null), ('age_groups', 'write', 'timetable.classes', null),
    ('programs', 'read', 'staff', null), ('programs', 'write', 'timetable.classes', null),
    ('classes', 'read', 'staff', null), ('classes', 'write', 'timetable.classes', null),
    ('attendance', 'read', 'staff', null), ('attendance', 'write', 'timetable.roll timetable.kiosk', null),
    ('makeups', 'read', 'staff', null), ('makeups', 'write', 'timetable.roll timetable.kiosk settings.closures', null),
    ('waitlist', 'read', 'timetable.waitlist passes.web', null), ('waitlist', 'insert', 'timetable.waitlist passes.web', null), ('waitlist', 'update', 'timetable.waitlist', null), ('waitlist', 'delete', 'timetable.waitlist', null),
    ('enrolments', 'read', 'staff', null), ('enrolments', 'write', 'families.classes passes.outcome timetable.waitlist memberships.cancels', null),
    ('families', 'read', 'staff', null), ('families', 'delete', 'settings.privacy', null),
    ('families', 'insert', 'families.list passes.list events.students memberships.holds memberships.cancels', null),
    ('families', 'update', 'families.list families.app passes.list passes.outcome memberships.holds memberships.cancels', null),
    ('students', 'read', 'staff', null), ('students', 'delete', 'settings.privacy', null),
    ('students', 'insert', 'families.children passes.list events.students memberships.holds memberships.cancels', null),
    ('students', 'update', 'families.children families.photos passes.list passes.outcome memberships.holds memberships.holds_approve memberships.cancels memberships.cancels_approve', null),
    ('memberships', 'read', 'staff', null), ('memberships', 'write', 'families.membership passes.outcome memberships.changes memberships.holds memberships.holds_approve memberships.cancels memberships.cancels_approve', null),
    ('notes', 'read', 'families.notes:read', 'by'), ('notes', 'insert', 'families.notes care.missing care.fresh care.overdue memberships.cancels events.students incidents.reports', null), ('notes', 'update', 'families.notes', null), ('notes', 'delete', 'families.notes', null),
    ('tasks', 'read', 'today.tasks', 'assigned_to created_by'), ('tasks', 'insert', 'staff', null), ('tasks', 'update', 'today.tasks', 'assigned_to created_by'), ('tasks', 'delete', 'today.tasks', null),
    ('checklist_ticks', 'read', 'today.checklist', null), ('checklist_ticks', 'write', 'today.checklist', null),
    ('trials', 'read', 'staff', null), ('trials', 'insert', 'passes.list', null), ('trials', 'update', 'passes.list passes.outcome', null), ('trials', 'delete', 'passes.list', null),
    ('pass_requests', 'read', 'passes.web', null), ('pass_requests', 'write', 'passes.web', null),
    ('referrals', 'read', 'passes.referrals passes.list passes.outcome', null), ('referrals', 'insert', 'passes.referrals passes.list', null), ('referrals', 'update', 'passes.referrals passes.outcome', null), ('referrals', 'delete', 'passes.referrals', null),
    ('holds', 'read', 'staff', null), ('holds', 'write', 'memberships.holds memberships.holds_approve', null),
    ('cancellations', 'read', 'memberships.cancels memberships.cancels_approve dashboard.numbers', null), ('cancellations', 'write', 'memberships.cancels memberships.cancels_approve', null),
    ('changes', 'read', 'memberships.changes', null), ('changes', 'write', 'memberships.changes', null),
    ('reenrol', 'read', 'reenrol.links', null), ('reenrol', 'write', 'reenrol.links', null),
    ('skills', 'read', 'staff', null), -- a level's own skills belong to its page; the rest are the star chart's list (the policies are below)
    ('level_pages', 'read', 'staff', null), ('level_pages', 'write', 'progress.levels', null),
    ('level_moves', 'read', 'progress.ready progress.moves_approve', null), ('level_moves', 'insert', 'progress.ready', null), ('level_moves', 'update', 'progress.ready progress.moves_approve', null),
    ('joins', 'read', 'passes.joining', null), ('joins', 'insert', 'passes.joining', null), ('joins', 'update', 'passes.joining', null), ('join_forms', 'read', 'passes.joining', null),
    ('student_skills', 'read', 'staff', null), ('student_skills', 'write', 'progress.stars', null),
    ('events', 'read', 'staff', null), ('events', 'insert', 'events.list events.build', null), ('events', 'update', 'events.list events.build events.approve', null), ('events', 'delete', 'events.delete', null),
    ('event_groups', 'read', 'staff', null), ('event_groups', 'insert', 'events.list events.students events.build', null), ('event_groups', 'update', 'events.list events.build', null), ('event_groups', 'delete', 'events.list events.delete', null),
    ('event_entries', 'read', 'staff', null), ('event_entries', 'insert', 'events.students', null), ('event_entries', 'update', 'events.students events.fees', null), ('event_entries', 'delete', 'events.students events.list events.delete', null),
    ('event_bookings', 'read', 'events.bookings', null),
    ('report_cards', 'read', 'events.cards events.cards_approve', null), ('report_cards', 'write', 'events.cards events.cards_approve', null),
    ('automations', 'read', 'staff', null), ('automations', 'insert', 'workflows.list events.build', null), ('automations', 'update', 'automations.wording automations.approve workflows.list events.approve', null), ('automations', 'delete', 'workflows.list', null),
    ('workflows', 'read', 'staff', null), ('workflows', 'insert', 'workflows.list events.build', null), ('workflows', 'update', 'workflows.list', null), ('workflows', 'delete', 'workflows.list', null),
    ('outbox', 'read', 'automations.queue', 'created_by'), ('outbox', 'update', 'automations.queue', 'created_by'),
    ('msg_threads', 'read', 'inbox.chats', null), ('msg_threads', 'update', 'inbox.chats', null), ('msg_messages', 'read', 'inbox.chats', null), ('msg_notes', 'read', 'inbox.chats', null),
    ('mail_events', 'read', 'mail.drafts mail.send', null), ('mail_items', 'read', 'mail.drafts mail.send', null), ('mail_jobs', 'read', 'mail.drafts mail.send events.build:write', null),
    -- the "No marketing texts" warning must show for everyone who might text a family, so all staff can read these; Read is for the list itself
    ('mail_suppress', 'read', 'staff', null), ('mail_suppress', 'insert', 'mail.optouts', null), ('mail_suppress', 'delete', 'mail.optouts', null),
    ('text_suppress', 'read', 'staff', null), ('text_suppress', 'insert', 'mail.optouts', null), ('text_suppress', 'delete', 'mail.optouts', null),
    ('efc_members', 'read', 'families.efc care.overdue settings.efc dashboard.numbers', null), ('efc_bookings', 'read', 'families.efc settings.efc', null),
    ('incidents', 'read', 'incidents.reports', null), ('incidents', 'insert', 'incidents.reports', null), ('incidents', 'update', 'incidents.reports', null), ('incidents', 'delete', 'incidents.delete', null),
    ('shifts', 'read', 'roster.shifts', 'staff_id'), ('shifts', 'write', 'roster.shifts', null),
    ('time_entries', 'read', 'roster.hours', 'staff_id'), ('time_entries', 'delete', 'roster.hours', null),
    ('parties', 'read', 'parties.list', null), ('parties', 'write', 'parties.list', null),
    ('products', 'read', 'staff', null), ('products', 'write', 'shop.products', null),
    ('stock_moves', 'read', 'shop.stock shop.products', null), ('stock_moves', 'write', 'shop.stock shop.products', null),
    ('print_requests', 'read', 'prints.requests prints.approve prints.order', 'requested_by'), ('print_requests', 'update', 'prints.approve prints.order', 'requested_by'),
    ('plans', 'read', 'staff', null), ('plans', 'write', 'settings.plans', null),
    ('privacy_requests', 'read', 'settings.privacy', null), ('privacy_requests', 'update', 'settings.privacy', null),
    ('staff', 'read', 'staff', null), ('staff', 'write', 'settings.staff', null);
  for p in select tablename t, policyname n from pg_policies where schemaname = 'public'
    and (tablename in (select t from rules) or tablename in ('settings', 'ghl_contacts')) loop
    execute format('drop policy %I on public.%I', p.n, p.t);
  end loop;
  for r in select * from rules loop
    if r.who = 'staff' then cond := '(select public.is_staff())';
    else
      select '(select public.can_any(' || string_agg(quote_literal(case when x like '%:%' then x else x || case r.act when 'read' then ':read' else ':write' end end), ', ') || '))' into cond from unnest(string_to_array(r.who, ' ')) x;
      -- the person it belongs to
      if r.own is not null then
        select string_agg(format('%I = (select public.my_staff_id())', o), ' or ') into mine from unnest(string_to_array(r.own, ' ')) o;
        cond := cond || format(' or ((select public.is_staff()) and (%s))', mine);
      end if;
    end if;
    foreach e in array case r.act when 'read' then array['select'] when 'write' then array['insert', 'update', 'delete'] else array[r.act] end loop
      execute format('create policy perm_%s on public.%I for %s to authenticated %s', case e when 'select' then 'read' else e end, r.t, e,
        case e when 'insert' then format('with check (%s)', cond) when 'update' then format('using (%s) with check (%s)', cond, cond) else format('using (%s)', cond) end);
    end loop;
  end loop;
end $$;

-- the ones with a rule of their own
create policy perm_delete on public.level_moves for delete to authenticated using (status = 'ready' and (select can_do('progress.ready', 'write')) and (by = (select my_staff_id()) or (select can_do('progress.levels', 'write'))));
do $$ declare c text := $c$((page_id is null and (select can_do('progress.skills', 'write'))) or (page_id is not null and (select can_do('progress.levels', 'write'))))$c$; begin
  execute 'create policy perm_insert on public.skills for insert to authenticated with check ' || c;
  execute 'create policy perm_update on public.skills for update to authenticated using ' || c || ' with check ' || c;
  execute 'create policy perm_delete on public.skills for delete to authenticated using ' || c;
end $$;
create policy perm_insert on public.outbox for insert to authenticated with check ((select is_staff()) and created_by = (select my_staff_id()));
create policy perm_insert on public.msg_notes for insert to authenticated with check ((select can_do('inbox.chats', 'write')) and by = (select my_staff_id()));
create policy perm_delete on public.msg_notes for delete to authenticated using ((select is_staff()) and by = (select my_staff_id()));
create policy perm_insert on public.print_requests for insert to authenticated with check ((select can_any('prints.requests:write', 'events.build:write')) and requested_by = (select my_staff_id()));
create policy perm_insert on public.privacy_requests for insert to authenticated with check ((select can_do('settings.privacy', 'write')) and source = 'staff' and status = 'open' and erased_at is null);
create policy perm_insert on public.time_entries for insert to authenticated with check ((select can_do('roster.hours', 'write')) or ((select can_do('roster.clock', 'write')) and staff_id = (select my_staff_id())));
create policy perm_update on public.time_entries for update to authenticated using ((select can_do('roster.hours', 'write')) or ((select can_do('roster.clock', 'write')) and staff_id = (select my_staff_id())))
  with check ((select can_do('roster.hours', 'write')) or ((select can_do('roster.clock', 'write')) and staff_id = (select my_staff_id())));
create policy perm_insert on public.mail_jobs for insert to authenticated with check (status = 'draft' and (select can_any('mail.drafts:write', 'events.build:write')));
create policy perm_update on public.mail_jobs for update to authenticated using (status = 'draft' and (select can_any('mail.drafts:write', 'mail.send:write', 'events.build:write'))) with check (status = 'draft');
create policy perm_delete on public.mail_jobs for delete to authenticated using (status = 'draft' and (select can_do('mail.drafts', 'write')));
create policy perm_read on public.ghl_contacts for select to authenticated using (not quiet and (select can_any('inbox.chats:read', 'passes.list:read', 'settings.ghl:read', 'dashboard.numbers:read')));

-- Keep in touch: the log says which list it came from
do $$ declare c text := $c$((kind = 'missing' and (select can_do('care.missing', 'write'))) or (kind = 'new' and (select can_do('care.fresh', 'write'))) or (kind = 'overdue' and (select can_do('care.overdue', 'write'))) or (kind = 'save' and (select can_do('memberships.cancels', 'write'))))$c$; p record; begin
  for p in select policyname n from pg_policies where schemaname = 'public' and tablename = 'checkins' loop execute format('drop policy %I on public.checkins', p.n); end loop;
  create policy perm_read on public.checkins for select to authenticated using ((select can_any('care.missing:read', 'care.fresh:read', 'care.overdue:read', 'memberships.cancels:read', 'dashboard.numbers:read')));
  execute 'create policy perm_insert on public.checkins for insert to authenticated with check ' || c;
  execute 'create policy perm_update on public.checkins for update to authenticated using ' || c || ' with check ' || c;
  execute 'create policy perm_delete on public.checkins for delete to authenticated using ' || c;
end $$;

-- signing links: hold, cancellation or plan change
do $$ declare c text; l text; p record; begin
  for p in select policyname n from pg_policies where schemaname = 'public' and tablename = 'sign_requests' loop execute format('drop policy %I on public.sign_requests', p.n); end loop;
  foreach l in array array['read', 'write'] loop
    c := format($c$((kind = 'hold' and (select can_any('memberships.holds:%1$s', 'memberships.holds_approve:%1$s'))) or (kind = 'cancel' and (select can_any('memberships.cancels:%1$s', 'memberships.cancels_approve:%1$s'))) or (kind = 'change' and (select can_do('memberships.changes', '%1$s'))))$c$, l);
    if l = 'read' then execute 'create policy perm_read on public.sign_requests for select to authenticated using ' || c;
    else
      execute 'create policy perm_insert on public.sign_requests for insert to authenticated with check ' || c;
      execute 'create policy perm_update on public.sign_requests for update to authenticated using ' || c || ' with check ' || c;
      execute 'create policy perm_delete on public.sign_requests for delete to authenticated using ' || c;
    end if;
  end loop;
end $$;

-- settings: each kept under its own key. Permissions, card payments and daily limits (and anything new) are for owners only.
create policy perm_read on public.settings for select to authenticated using ((select is_staff()));
do $$ declare c text := $c$((select is_owner()) or (key = 'studio' and (select can_do('settings.studio', 'write'))) or (key = 'closures' and (select can_do('settings.closures', 'write'))) or (key = 'scripts' and (select can_do('settings.scripts', 'write')))
  or (key = 'checklists' and (select can_do('settings.checklists', 'write'))) or (key = 'efc' and (select can_do('settings.efc', 'write'))) or (key = 'ghl' and (select can_any('settings.ghl:write', 'automations.sending:write'))))$c$; begin
  execute 'create policy perm_insert on public.settings for insert to authenticated with check ' || c;
  execute 'create policy perm_update on public.settings for update to authenticated using ' || c || ' with check ' || c;
  execute 'create policy perm_delete on public.settings for delete to authenticated using ' || c;
end $$;

-- ---------- 3. photos: children's and staff photos have their own permissions; event photos go with events ----------
do $$ declare p record; c text; begin
  for p in select policyname n from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname in ('photos_staff_read', 'photos_staff_add', 'photos_staff_change', 'photos_staff_remove', 'event_art_staff_insert', 'event_art_staff_update', 'event_art_staff_delete') loop execute format('drop policy %I on storage.objects', p.n); end loop;
  c := $c$(bucket_id = 'photos' and (((storage.foldername(name))[1] = 'students' and (select public.can_do('families.photos', 'write'))) or ((storage.foldername(name))[1] = 'staff' and (select public.can_do('settings.staff', 'write')))))$c$;
  execute $c$create policy photos_staff_read on storage.objects for select to authenticated using (bucket_id = 'photos' and (select public.is_staff()) and ((storage.foldername(name))[1] is distinct from 'students' or (select public.can_do('families.photos', 'read')) or (select public.can_do('settings.privacy', 'write'))))$c$;
  execute 'create policy photos_staff_add on storage.objects for insert to authenticated with check ' || c;
  execute 'create policy photos_staff_change on storage.objects for update to authenticated using ' || c || ' with check ' || c;
  -- deleting a family's data deletes their photos too
  execute 'create policy photos_staff_remove on storage.objects for delete to authenticated using (' || c || $c$ or (bucket_id = 'photos' and (select public.can_do('settings.privacy', 'write'))))$c$;
  c := $c$(bucket_id = 'event-art' and (select public.can_any('events.list:write', 'events.build:write')))$c$;
  execute 'create policy event_art_staff_insert on storage.objects for insert to authenticated with check ' || c;
  execute 'create policy event_art_staff_update on storage.objects for update to authenticated using ' || c || ' with check ' || c;
  execute 'create policy event_art_staff_delete on storage.objects for delete to authenticated using ' || c;
end $$;

-- ---------- 4. parts of one record that have their own permission ----------
create or replace function public.parts_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.can_do('settings.privacy', 'write') and coalesce(current_setting('hub.erasing', true), '') = 'on' then return new; end if;
  if tg_table_name = 'families' then
    if new.portal_token is distinct from old.portal_token and not can_do('families.app', 'write') then raise exception 'Your permissions don''t include changing the parent app link.'; end if;
    if (new.parent_first, new.parent_last, new.mobile, new.mobile2, new.email, new.suburb, new.notes, new.emergency_name, new.emergency_phone) is distinct from (old.parent_first, old.parent_last, old.mobile, old.mobile2, old.email, old.suburb, old.notes, old.emergency_name, old.emergency_phone)
      and not can_any('families.list:write', 'memberships.holds:write', 'memberships.cancels:write') then raise exception 'Your permissions don''t include changing family details.'; end if;
  elsif tg_table_name = 'students' then
    if new.photo is distinct from old.photo and not can_do('families.photos', 'write') then raise exception 'Your permissions don''t include profile photos.'; end if;
    if (new.first, new.last, new.dob, new.school_year, new.medical, new.media_ok) is distinct from (old.first, old.last, old.dob, old.school_year, old.medical, old.media_ok)
      and not can_do('families.children', 'write') then raise exception 'Your permissions don''t include changing a child''s details.'; end if;
  elsif tg_table_name = 'event_entries' then
    if tg_op = 'INSERT' then
      if new.paid and not can_do('events.fees', 'write') then raise exception 'Your permissions don''t include marking fees paid.'; end if;
      return new;
    end if;
    if new.paid is distinct from old.paid and not can_do('events.fees', 'write') then raise exception 'Your permissions don''t include marking fees paid.'; end if;
    if (to_jsonb(new) - 'paid') is distinct from (to_jsonb(old) - 'paid') and not can_do('events.students', 'write') then raise exception 'Your permissions don''t include changing who is in an event.'; end if;
  end if;
  return new;
end $$;
revoke all on function public.parts_guard() from public, anon, authenticated;
drop trigger if exists parts_guard on public.families; create trigger parts_guard before update on public.families for each row execute function public.parts_guard();
drop trigger if exists parts_guard on public.students; create trigger parts_guard before update on public.students for each row execute function public.parts_guard();
drop trigger if exists parts_guard on public.event_entries; create trigger parts_guard before insert or update on public.event_entries for each row execute function public.parts_guard();

-- ---------- 5. the checks on approvals now ask for that one action ----------
create or replace function pg_temp.swap(p_fn text, variadic p text[]) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_fn::regprocedure); n text; i int; begin
  for i in 1 .. array_length(p, 1) by 2 loop
    n := replace(d, p[i], p[i + 1]); if n = d then raise exception '%: "%" not found', p_fn, p[i]; end if; d := n;
  end loop; execute d; end $$;
select pg_temp.swap('public.holds_decide_guard()', 'public.can_approve(''memberships'')', 'public.can_do(''memberships.holds_approve'', ''write'')');
-- notice in person comes first now: someone who approves early stops doesn't have to be someone who takes notice in person
select pg_temp.swap('public.cx_decide_guard()',
  'if auth.uid() is null or public.can_approve(''memberships'') then return new; end if;', 'if auth.uid() is null then return new; end if;',
  'and not public.is_admin() then raise exception ''Only an owner or a manager can take notice in person.''; end if;', 'and not public.can_do(''memberships.inperson'', ''write'') then raise exception ''Your permissions don''''t include taking notice in person. Ask them to email instead.''; end if;
  if tg_op = ''UPDATE'' and new.last_payment is distinct from old.last_payment and (new.status, new.notice_start, new.early) is not distinct from (old.status, old.notice_start, old.early) and not public.can_do(''memberships.lastpay'', ''write'') then
    raise exception ''Your permissions don''''t include changing the last payment date.''; end if;
  if public.can_do(''memberships.cancels_approve'', ''write'') then return new; end if;');
select pg_temp.swap('public.event_groups_guard()', 'public.can_approve(''events'')', 'public.can_do(''events.approve'', ''write'')');
select pg_temp.swap('public.events_pack_guard()', 'public.can_approve(''events'')', 'public.can_do(''events.approve'', ''write'')',
  'return new;
end', '-- closing bookings, or opening them again, is the same decision
  if tg_op = ''UPDATE'' and old.pack = ''live'' and new.pack is distinct from ''live'' and not public.can_do(''events.approve'', ''write'') then raise exception ''Your permissions don''''t include closing an event''''s bookings.''; end if;
  return new;
end');
select pg_temp.swap('public.report_cards_guard()', 'public.can_approve(''events'')', 'public.can_do(''events.cards_approve'', ''write'')');
select pg_temp.swap('public.level_moves_guard()', 'can_approve(''progress'')', 'can_do(''progress.moves_approve'', ''write'')',
  'and not (old.status = ''approved'' and new.status = ''given'')', 'and not (old.status = ''approved'' and new.status = ''given'' and can_do(''progress.ready'', ''write''))');
select pg_temp.swap('public.prints_guard()', 'public.can_approve(''prints'')', 'public.can_do(''prints.approve'', ''write'')',
  '  return new;
end', '  if new.status in (''ordered'', ''received'') and new.status <> old.status and not public.can_do(''prints.order'', ''write'') then raise exception ''Your permissions don''''t include ordering prints.''; end if;
  return new;
end');
select pg_temp.swap('public.settings_guard()', 'public.is_owner()', 'public.can_do(''automations.sending'', ''write'')', 'Only an owner can switch sending on.', 'Your permissions don''''t include switching sending on.');
select pg_temp.swap('public.family_erase(uuid)', 'if not is_admin() then raise exception ''Only an owner or admin can delete a family''''s data.''; end if;',
  'if not can_do(''settings.privacy'', ''write'') then raise exception ''Your permissions don''''t include deleting a family''''s data.''; end if; perform set_config(''hub.erasing'', ''on'', true);');
select pg_temp.swap('public.privacy_finish(uuid)', 'if not is_admin() then raise exception ''Only an owner or admin can finish this.''; end if;', 'if not can_do(''settings.privacy'', ''write'') then raise exception ''Your permissions don''''t include finishing this.''; end if;');

create or replace function public.automations_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.approved_at := null; new.approved_by := null;
    if new.mode = 'send' then new.mode := 'off'; end if;
    return new;
  end if;
  -- new wording, channel or timing needs approving again
  if new.body is distinct from old.body or new.subject is distinct from old.subject or new.channel is distinct from old.channel
     or new.trigger is distinct from old.trigger or new.trigger_days is distinct from old.trigger_days then
    if not public.can_do('automations.wording', 'write') then raise exception 'Your permissions don''t include changing the wording.'; end if;
    new.approved_at := null; new.approved_by := null;
    if new.mode = 'send' then new.mode := 'record'; end if;
  end if;
  -- putting an event live approves that event's own messages
  ok := public.can_do('automations.approve', 'write') or (public.can_do('events.approve', 'write') and exists (select 1 from workflows where id = old.workflow and event_id is not null));
  if new.approved_at is not null and old.approved_at is distinct from new.approved_at and not ok then
    raise exception 'Your permissions don''t include approving messages.';
  end if;
  if new.mode = 'send' and old.mode <> 'send' and not ok then
    raise exception 'Your permissions don''t include switching a message to Send.';
  end if;
  if new.mode = 'send' and new.approved_at is null then
    raise exception 'Approve the wording before switching it to Send.';
  end if;
  return new;
end $$;
select pg_temp.swap('public.marketing_guard()', 'is_owner()', 'can_do(''automations.approve'', ''write'')', 'only the owner changes', 'only someone who approves messages changes', 'until an owner approves it', 'until it is approved');

-- ---------- 6. the inbox, and the server functions ----------
create or replace function public.is_inbox_staff() returns boolean language sql stable security definer set search_path = public as $$ select can_do('inbox.gmail', 'read') $$;
-- the server functions ask can_do now. can_area stays only so the ones already running keep working until they're updated.
create or replace function public.can_area(p_area text, p_level text default 'view') returns boolean language sql stable security definer set search_path = public as $$
  select case p_area || ':' || p_level when 'inbox:view' then can_do('inbox.chats', 'read') when 'inbox:edit' then can_do('inbox.send', 'write')
    when 'messages:view' then can_do('automations.queue', 'write') when 'mail:edit' then can_do('mail.drafts', 'write') else is_owner() end $$;
drop function public.can_approve(text);
