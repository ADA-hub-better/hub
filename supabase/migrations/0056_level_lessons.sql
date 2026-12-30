-- Level skills, 30 Dec 2026: a skill on a level page can point to its lesson in the Instructor hub. Staff only: portal_levels never returns it.
alter table public.skills add column if not exists lesson_id uuid references public.learn_lessons(id) on delete set null;
create index if not exists skills_lesson on public.skills (lesson_id) where lesson_id is not null;
