-- Allow teachers to inspect submitted work while students only see their own attempts.
begin;
create policy "admin reads all attempts" on public.assessment_attempts for select to authenticated
using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin reads all attempt questions" on public.attempt_questions for select to authenticated
using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
create policy "admin reads all attempt answers" on public.attempt_answers for select to authenticated
using(exists(select 1 from public.app_members m where m.user_id=(select auth.uid()) and m.role in ('owner','admin')));
commit;