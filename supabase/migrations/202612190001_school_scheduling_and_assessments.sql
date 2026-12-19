-- Add multi-level class management, student profiles, assignments and exam attempts.
begin;
alter table public.app_members drop constraint if exists app_members_role_check;
alter table public.app_members alter column role set default 'student';
alter table public.app_members add constraint app_members_role_check check(role in ('owner','admin','student'));

create table public.class_groups (
 id uuid primary key default gen_random_uuid(), name text not null,
 grade_level_id uuid not null references public.grade_levels(id) on delete restrict,
 academic_year text not null, homeroom_teacher text, is_active boolean not null default true,
 created_at timestamptz not null default now(), unique(name,grade_level_id,academic_year)
);
create table public.student_profiles (
 user_id uuid primary key references public.app_members(user_id) on delete cascade,
 student_id text not null unique, full_name text not null,
 grade_level_id uuid not null references public.grade_levels(id) on delete restrict,
 status text not null default 'active' check(status in ('active','inactive','graduated')),
 must_change_password boolean not null default true, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(student_id=upper(student_id) and student_id ~ '^[A-Z0-9-]{4,24}$')
);
create table public.class_memberships (
 id uuid primary key default gen_random_uuid(), class_id uuid not null references public.class_groups(id) on delete restrict,
 student_user_id uuid not null references public.student_profiles(user_id) on delete cascade,
 joined_at timestamptz not null default now(), left_at timestamptz,
 unique(class_id,student_user_id,joined_at)
);
create unique index one_active_class_per_student on public.class_memberships(student_user_id) where left_at is null;
create table public.assignments (
 id uuid primary key default gen_random_uuid(), title text not null, description text,
 question_set_id uuid not null references public.question_sets(id) on delete restrict,
 assessment_type text not null default 'practice' check(assessment_type in ('practice','homework','quiz','exam','midterm','final')),
 status text not null default 'draft' check(status in ('draft','scheduled','published','closed','archived')),
 available_from timestamptz not null, due_at timestamptz not null,
 duration_minutes integer check(duration_minutes is null or duration_minutes between 1 and 600),
 max_attempts smallint not null default 1 check(max_attempts between 1 and 10),
 shuffle_questions boolean not null default false, shuffle_options boolean not null default false,
 show_score_at timestamptz, show_explanation_at timestamptz, late_submission boolean not null default false,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(due_at>available_from)
);
create table public.assignment_targets (
 id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.assignments(id) on delete cascade,
 class_id uuid references public.class_groups(id) on delete cascade,
 student_user_id uuid references public.student_profiles(user_id) on delete cascade,
 created_at timestamptz not null default now(),
 check((class_id is not null)::int+(student_user_id is not null)::int=1)
);
create unique index assignment_target_class_unique on public.assignment_targets(assignment_id,class_id) where class_id is not null;
create unique index assignment_target_student_unique on public.assignment_targets(assignment_id,student_user_id) where student_user_id is not null;
create table public.assessment_attempts (
 id uuid primary key default gen_random_uuid(), assignment_id uuid not null references public.assignments(id) on delete restrict,
 student_user_id uuid not null references public.student_profiles(user_id) on delete cascade,
 attempt_no smallint not null, status text not null default 'in_progress' check(status in ('in_progress','submitted','graded','expired')),
 started_at timestamptz not null default now(), submitted_at timestamptz,
 score numeric(8,2), max_score numeric(8,2) not null default 0,
 objective_score numeric(8,2), manual_score numeric(8,2), feedback text, created_at timestamptz not null default now(),
 unique(assignment_id,student_user_id,attempt_no)
);
create index assessment_attempts_student_idx on public.assessment_attempts(student_user_id,created_at desc);
create table public.attempt_questions (
 id uuid primary key default gen_random_uuid(), attempt_id uuid not null references public.assessment_attempts(id) on delete cascade,
 source_question_id uuid references public.questions(id) on delete set null, position integer not null,
 points numeric(8,2) not null default 1 check(points>=0), question_snapshot jsonb not null,
 created_at timestamptz not null default now(), unique(attempt_id,position)
);
create table public.attempt_answers (
 id uuid primary key default gen_random_uuid(), attempt_question_id uuid not null unique references public.attempt_questions(id) on delete cascade,
 answer_text text, selected_option_label text, answer_payload jsonb, is_correct boolean,
 points_awarded numeric(8,2), teacher_feedback text, graded_by uuid references auth.users(id) on delete set null,
 graded_at timestamptz, updated_at timestamptz not null default now()
);

do $$ declare t text; begin
 foreach t in array array['curricula','grade_levels','subjects','topics','competency_indicators','question_sets','questions','question_options','question_set_items','question_blueprint_items','question_tags','question_tag_links'] loop
  execute format('drop policy if exists %I on public.%I',t||'_member_select',t);
  execute format('drop policy if exists %I on public.%I',t||'_editor_insert',t);
  execute format('drop policy if exists %I on public.%I',t||'_editor_update',t);
  execute format('drop policy if exists %I on public.%I',t||'_editor_delete',t);
  execute format('create policy %I on public.%I for all to authenticated using (exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in (''owner'',''admin''))) with check (exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in (''owner'',''admin'')))',t||'_admin_all',t);
 end loop;
end $$;
alter table public.class_groups enable row level security;
alter table public.student_profiles enable row level security;
alter table public.class_memberships enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_targets enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.attempt_questions enable row level security;
alter table public.attempt_answers enable row level security;

create policy "admin manages class groups" on public.class_groups for all to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin manages student profiles" on public.student_profiles for all to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "student reads own profile" on public.student_profiles for select to authenticated using(user_id=(select auth.uid()));
create policy "admin manages class memberships" on public.class_memberships for all to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin manages assignments" on public.assignments for all to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin manages assignment targets" on public.assignment_targets for all to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "student reads own attempts" on public.assessment_attempts for select to authenticated using(student_user_id=(select auth.uid()));
create policy "student reads own attempt questions" on public.attempt_questions for select to authenticated using(exists(select 1 from public.assessment_attempts a where a.id=attempt_id and a.student_user_id=(select auth.uid())));
create policy "student reads own answers" on public.attempt_answers for select to authenticated using(exists(select 1 from public.attempt_questions q join public.assessment_attempts a on a.id=q.attempt_id where q.id=attempt_question_id and a.student_user_id=(select auth.uid())));
drop policy if exists grade_levels_admin_all on public.grade_levels;
drop policy if exists subjects_admin_all on public.subjects;
drop policy if exists curricula_admin_all on public.curricula;
create policy "authenticated reads grade levels" on public.grade_levels for select to authenticated using(true);
create policy "authenticated reads subjects" on public.subjects for select to authenticated using(true);
create policy "authenticated reads curricula" on public.curricula for select to authenticated using(true);
create policy "admin writes grade levels" on public.grade_levels for all to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin writes subjects" on public.subjects for all to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin writes curricula" on public.curricula for all to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
revoke all on public.app_members from authenticated; grant select on public.app_members to authenticated;
revoke all on public.class_groups,public.student_profiles,public.class_memberships,public.assignments,public.assignment_targets,public.assessment_attempts,public.attempt_questions,public.attempt_answers from anon,public;
grant select,insert,update,delete on public.class_groups,public.student_profiles,public.class_memberships,public.assignments,public.assignment_targets,public.assessment_attempts,public.attempt_questions,public.attempt_answers to authenticated;
grant usage on schema public to authenticated;
create index class_memberships_student_idx on public.class_memberships(student_user_id) where left_at is null;
create index assignment_targets_class_idx on public.assignment_targets(class_id);
create index assignment_targets_student_idx on public.assignment_targets(student_user_id);
create index assignments_schedule_idx on public.assignments(status,available_from,due_at);
create index attempt_questions_attempt_idx on public.attempt_questions(attempt_id,position);
commit;
