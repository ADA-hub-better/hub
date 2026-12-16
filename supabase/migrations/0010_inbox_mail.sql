-- Inbox and family emails (ported from AMA OS Texts, Email and Family emails).
-- Every GHL conversation (texts, emails, Facebook, Instagram, calls) is copied here by the "ghl" edge function every 2 minutes,
-- with the hub's own working state (done, who has it, seen, team notes). GHL still sends everything.

-- ---------- inbox ----------
create table public.msg_threads (
  id text primary key,                 -- GHL conversation id
  contact_id text,
  name text not null default '',
  phone text not null default '',
  mobile9 text,
  email text,
  n int not null default 0,
  last_at timestamptz,
  last_in boolean not null default false,
  last_body text,
  last_auto boolean not null default false,
  last_channel text,
  channels text not null default '',
  unread int not null default 0,       -- GHL's own count, used until someone here opens it
  conv_at timestamptz,
  synced_at timestamptz,
  full_done boolean not null default false,
  status text not null default 'open' check (status in ('open','done')),
  handler uuid references public.staff(id) on delete set null,
  done_by uuid references public.staff(id) on delete set null,
  done_at timestamptz,
  seen_at timestamptz,                 -- 'epoch' = marked unread by hand
  seen_by uuid references public.staff(id) on delete set null,
  updated_at timestamptz not null default now()
);
create index on public.msg_threads (last_at desc nulls last);
create index on public.msg_threads (mobile9);
create index on public.msg_threads (lower(email));

create table public.msg_messages (
  id text primary key,                 -- GHL message id
  conv_id text not null references public.msg_threads(id) on delete cascade,
  dir text not null check (dir in ('in','out')),
  channel text not null check (channel in ('sms','email','fb','ig','call')),
  subject text,
  body text not null default '',
  at timestamptz not null,
  status text,
  source text,
  auto boolean not null default false,
  user_id text,
  by_name text,
  email_id text,                       -- GHL email message id (to fetch the body and to reply in the same email thread)
  needs_body boolean not null default false
);
create index on public.msg_messages (conv_id, at desc);
create index msg_messages_fts on public.msg_messages using gin (to_tsvector('simple', body));

create table public.msg_notes (
  id uuid primary key default gen_random_uuid(),
  conv_id text not null references public.msg_threads(id) on delete cascade,
  body text not null,
  by uuid references public.staff(id) default public.my_staff_id(),
  created_at timestamptz not null default now()
);
create index on public.msg_notes (conv_id, created_at);

alter table public.msg_threads enable row level security;
alter table public.msg_messages enable row level security;
alter table public.msg_notes enable row level security;
create policy staff_read on public.msg_threads for select to authenticated using (public.is_staff());
create policy staff_update on public.msg_threads for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy staff_read on public.msg_messages for select to authenticated using (public.is_staff());
create policy staff_read on public.msg_notes for select to authenticated using (public.is_staff());
create policy staff_insert on public.msg_notes for insert to authenticated with check (public.is_staff());
create policy own_delete on public.msg_notes for delete to authenticated using (public.is_staff() and by = public.my_staff_id());

-- unread here: the family wrote after anyone here last opened it (GHL's unread count until it is first opened here)
create or replace function public.msg_is_unread(t public.msg_threads) returns boolean language sql stable as $$
  select t.seen_at = 'epoch'::timestamptz or (t.last_in and case when t.seen_at is null then t.unread > 0 else t.seen_at < t.last_at end)
$$;

-- the list for one box: open, unread, reply (needs a reply), mine, done, all; chan: '', sms, email, fb, ig, call
create or replace function public.inbox_list(p_box text, p_chan text default '', p_q text default '', p_limit int default 50, p_offset int default 0)
returns table (id text, contact_id text, name text, phone text, mobile9 text, email text, n int, last_at timestamptz, last_in boolean, last_body text,
  last_auto boolean, last_channel text, channels text, status text, handler uuid, done_by uuid, done_at timestamptz, unread boolean)
language sql stable security invoker set search_path = public as $$
  with q as (select nullif(trim(coalesce(p_q, '')), '') q, regexp_replace(coalesce(p_q, ''), '\D', '', 'g') d)
  select t.id, t.contact_id, t.name, t.phone, t.mobile9, t.email, t.n, t.last_at, t.last_in, left(t.last_body, 200), t.last_auto, t.last_channel, t.channels,
    t.status, t.handler, t.done_by, t.done_at, public.msg_is_unread(t)
  from public.msg_threads t, q
  where t.n > 0
    and (p_chan = '' or t.channels like '%' || p_chan || '%')
    and case p_box
      when 'open' then t.status = 'open'
      when 'unread' then public.msg_is_unread(t)
      when 'reply' then t.status = 'open' and t.last_in
      when 'mine' then t.status = 'open' and t.handler = public.my_staff_id()
      when 'done' then t.status = 'done'
      else true end
    and (q.q is null or t.name ilike '%' || q.q || '%' or t.email ilike '%' || q.q || '%'
      or (length(q.d) >= 4 and regexp_replace(t.phone, '\D', '', 'g') like '%' || q.d || '%')
      or exists (select 1 from public.msg_messages m where m.conv_id = t.id and to_tsvector('simple', m.body) @@ plainto_tsquery('simple', q.q)))
  order by t.last_at desc nulls last
  limit least(p_limit, 200) offset p_offset
$$;

create or replace function public.inbox_counts(p_chan text default '')
returns json language sql stable security invoker set search_path = public as $$
  select json_build_object(
    'open', count(*) filter (where status = 'open'),
    'unread', count(*) filter (where public.msg_is_unread(t)),
    'reply', count(*) filter (where status = 'open' and last_in),
    'mine', count(*) filter (where status = 'open' and handler = public.my_staff_id()),
    'done', count(*) filter (where status = 'done'),
    'all', count(*))
  from public.msg_threads t where n > 0 and (p_chan = '' or channels like '%' || p_chan || '%')
$$;

-- a thread's summary from its messages (called by the edge function after reading a conversation)
create or replace function public.msg_thread_refresh(p_id text) returns void language sql security definer set search_path = public as $$
  update public.msg_threads t set n = x.n, last_at = x.at, last_in = x.dir = 'in', last_body = left(coalesce(nullif(x.subject, '') || ': ', '') || x.body, 300),
    last_auto = x.auto, last_channel = x.channel, synced_at = coalesce(t.conv_at, now()), full_done = true, updated_at = now(),
    channels = coalesce((select string_agg(distinct c.channel, ',' order by c.channel) from public.msg_messages c where c.conv_id = p_id), ''),
    status = case when x.dir = 'in' and t.status = 'done' and x.at > coalesce(t.done_at, 'epoch') then 'open' else t.status end
  from (select (select count(*)::int from public.msg_messages where conv_id = p_id) n, m.at, m.dir, m.body, m.subject, m.auto, m.channel
        from public.msg_messages m where m.conv_id = p_id order by m.at desc limit 1) x
  where t.id = p_id;
  update public.msg_threads set synced_at = coalesce(conv_at, now()), full_done = true where id = p_id and synced_at is null;
$$;
revoke execute on function public.msg_thread_refresh(text) from public, anon, authenticated;

-- ---------- family emails ----------
create table public.mail_jobs (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Untitled email',
  subject text not null default '',
  design jsonb not null default '{}'::jsonb,   -- the simple editor's fields, or {mode:'html', html}
  html text not null default '',               -- the finished email, before each family's name and tracking go in
  links jsonb not null default '[]'::jsonb,    -- the links in it, in order (clicks go through the tracker to these)
  audience jsonb not null default '{}'::jsonb, -- what was ticked, for the record
  status text not null default 'draft' check (status in ('draft','scheduled','sending','done','stopped')),
  send_at timestamptz,
  total int not null default 0,
  created_by uuid references public.staff(id) default public.my_staff_id(),
  approved_by uuid references public.staff(id),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  parent uuid references public.mail_jobs(id) on delete set null
);
create table public.mail_items (
  id bigserial primary key,
  job uuid not null references public.mail_jobs(id) on delete cascade,
  family_id uuid references public.families(id) on delete set null,
  email text not null,
  first text,
  token text not null unique default encode(gen_random_bytes(16), 'hex'),
  status text not null default 'pending' check (status in ('pending','sending','sent','failed','skipped')),
  error text,
  sent_at timestamptz,
  opened_at timestamptz,
  clicked_at timestamptz,
  unique (job, email)
);
create index on public.mail_items (job, status);
create table public.mail_events (
  id bigserial primary key,
  job uuid references public.mail_jobs(id) on delete cascade,
  item bigint references public.mail_items(id) on delete cascade,
  kind text not null check (kind in ('open','click','unsub','resub')),
  link int,
  at timestamptz not null default now()
);
create index on public.mail_events (job, kind);
create table public.mail_suppress (
  email text primary key,
  family_id uuid references public.families(id) on delete set null,
  why text,
  job uuid references public.mail_jobs(id) on delete set null,
  by uuid references public.staff(id) default public.my_staff_id(),
  at timestamptz not null default now()
);

alter table public.mail_jobs enable row level security;
alter table public.mail_items enable row level security;
alter table public.mail_events enable row level security;
alter table public.mail_suppress enable row level security;
create policy staff_read on public.mail_jobs for select to authenticated using (public.is_staff());
create policy staff_draft_insert on public.mail_jobs for insert to authenticated with check (public.is_staff() and status = 'draft');
create policy staff_draft_update on public.mail_jobs for update to authenticated using (public.is_staff() and status = 'draft') with check (public.is_staff() and status = 'draft');
create policy staff_draft_delete on public.mail_jobs for delete to authenticated using (public.is_staff() and status = 'draft');
create policy staff_read on public.mail_items for select to authenticated using (public.is_staff());
create policy staff_read on public.mail_events for select to authenticated using (public.is_staff());
create policy staff_read on public.mail_suppress for select to authenticated using (public.is_staff());
create policy staff_write on public.mail_suppress for insert to authenticated with check (public.is_staff());
create policy staff_delete on public.mail_suppress for delete to authenticated using (public.is_staff());

create or replace function public.mail_stats() returns table (job uuid, total int, sent int, failed int, pending int, opened int, clicked int, unsubs int)
language sql stable security invoker set search_path = public as $$
  select i.job, count(*)::int, count(*) filter (where i.status = 'sent')::int, count(*) filter (where i.status = 'failed')::int,
    count(*) filter (where i.status in ('pending','sending'))::int, count(i.opened_at)::int, count(i.clicked_at)::int,
    (select count(distinct e.item)::int from public.mail_events e where e.job = i.job and e.kind = 'unsub')
  from public.mail_items i group by i.job
$$;

-- ---------- the 2-minute timer ----------
-- The timer calls the ghl edge function with a random key kept in a schema the API can't see.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.cron_key (k text not null);
insert into private.cron_key values (encode(gen_random_bytes(24), 'hex'));
create or replace function public.cron_ok(p text) returns boolean language sql stable security definer set search_path = public, private as $$
  select exists (select 1 from private.cron_key where k = p)
$$;
revoke execute on function public.cron_ok(text) from public, anon, authenticated;

-- one run at a time (a run that died frees the lock after 4 minutes)
create table private.locks (name text primary key, at timestamptz not null);
create or replace function public.take_lock(p_name text) returns boolean language plpgsql security definer set search_path = public, private as $$
begin
  insert into private.locks values (p_name, now()) on conflict (name) do update set at = now() where private.locks.at < now() - interval '4 minutes';
  return found;
end $$;
create or replace function public.drop_lock(p_name text) returns void language sql security definer set search_path = public, private as $$
  delete from private.locks where name = p_name
$$;
revoke execute on function public.take_lock(text), public.drop_lock(text) from public, anon, authenticated;
