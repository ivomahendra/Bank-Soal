begin;
create table public.learning_materials (
 id uuid primary key default gen_random_uuid(), title text not null, summary text, content text not null,
 grade_level_id uuid not null references public.grade_levels(id) on delete restrict,
 subject_id uuid references public.subjects(id) on delete set null,
 status text not null default 'draft' check(status in ('draft','published','archived')),
 available_from timestamptz not null default now(),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(length(trim(title))>0), check(length(trim(content))>0)
);
alter table public.learning_materials enable row level security;
create policy "admin manages learning materials" on public.learning_materials for all to authenticated
using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')))
with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
revoke all on public.learning_materials from anon,public;
grant select,insert,update,delete on public.learning_materials to authenticated;
create index learning_materials_grade_schedule_idx on public.learning_materials(grade_level_id,status,available_from);
commit;