-- Consolidate SELECT policies to avoid duplicate permissive RLS checks.
begin;
drop policy if exists "admin reads all attempts" on public.assessment_attempts;
drop policy if exists "student reads own attempts" on public.assessment_attempts;
create policy "student and admin read attempts" on public.assessment_attempts for select to authenticated
using(student_user_id=(select auth.uid()) or exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
drop policy if exists "admin reads all attempt questions" on public.attempt_questions;
drop policy if exists "student reads own attempt questions" on public.attempt_questions;
create policy "student and admin read attempt questions" on public.attempt_questions for select to authenticated
using(exists(select 1 from public.assessment_attempts a where a.id=attempt_id and (a.student_user_id=(select auth.uid()) or exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')))));
drop policy if exists "admin reads all attempt answers" on public.attempt_answers;
drop policy if exists "student reads own answers" on public.attempt_answers;
create policy "student and admin read attempt answers" on public.attempt_answers for select to authenticated
using(exists(select 1 from public.attempt_questions q join public.assessment_attempts a on a.id=q.attempt_id where q.id=attempt_question_id and (a.student_user_id=(select auth.uid()) or exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')))));
drop policy if exists "admin manages student profiles" on public.student_profiles;
create policy "admin inserts student profiles" on public.student_profiles for insert to authenticated with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin updates student profiles" on public.student_profiles for update to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin deletes student profiles" on public.student_profiles for delete to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
drop policy if exists "admin writes grade levels" on public.grade_levels;
create policy "admin inserts grade levels" on public.grade_levels for insert to authenticated with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin updates grade levels" on public.grade_levels for update to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin deletes grade levels" on public.grade_levels for delete to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
drop policy if exists "admin writes subjects" on public.subjects;
create policy "admin inserts subjects" on public.subjects for insert to authenticated with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin updates subjects" on public.subjects for update to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin deletes subjects" on public.subjects for delete to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
drop policy if exists "admin writes curricula" on public.curricula;
create policy "admin inserts curricula" on public.curricula for insert to authenticated with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin updates curricula" on public.curricula for update to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin'))) with check(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin deletes curricula" on public.curricula for delete to authenticated using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
commit;