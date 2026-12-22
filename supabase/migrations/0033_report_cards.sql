-- 22 Dec 2026 (Mark): report cards after a grading. Written by staff on an exam event, approved by an owner, then shared to the
-- family's parent app. Nothing is texted or emailed.
create table if not exists public.report_cards (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid unique references public.event_entries(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  level text, result text, strengths text, working_on text, comment text,
  teacher_id uuid references public.staff(id),
  status text not null default 'draft' check (status in ('draft','ready','approved','shared')),
  approved_by uuid references public.staff(id), approved_at timestamptz, shared_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.report_cards enable row level security;
drop policy if exists staff_all on public.report_cards;
create policy staff_all on public.report_cards for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- approving and sharing is an owner's call (or a role an owner gave Approve for Shows & exams)
create or replace function public.report_cards_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.status in ('approved', 'shared') and (tg_op = 'INSERT' or old.status is distinct from new.status) and not public.can_approve('events') then
    raise exception 'Only an owner can approve or share a report card.';
  end if;
  return new;
end $$;
drop trigger if exists report_cards_guard on public.report_cards;
create trigger report_cards_guard before insert or update on public.report_cards for each row execute function public.report_cards_guard();

-- the parent app: shared report cards for this family's children
create or replace function public.portal_reports(p_token text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'student', r.student_id, 'event', e.name, 'date', e.date, 'level', r.level, 'result', r.result,
    'strengths', r.strengths, 'working_on', r.working_on, 'comment', r.comment, 'teacher', split_part(coalesce(t.name, ''), ' ', 1), 'shared', r.shared_at) order by r.shared_at desc), '[]'::jsonb)
  from report_cards r join students s on s.id = r.student_id join families f on f.id = s.family_id
  left join events e on e.id = r.event_id left join staff t on t.id = r.teacher_id
  where r.status = 'shared' and f.portal_token = p_token and length(p_token) >= 32
$$;
grant execute on function public.portal_reports(text) to anon, authenticated;
