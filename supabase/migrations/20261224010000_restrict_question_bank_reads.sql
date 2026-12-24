-- Align source question access with the owner/admin/student role model.
-- Admins retain full question-bank management; students cannot read source
-- questions, answer options, answer keys, or package composition directly.
-- Student exam delivery remains server-side through school-exam.
begin;

-- Remove the old member-read/editor-write policies from the original baseline.
drop policy if exists "questions_member_select" on public.questions;
drop policy if exists "questions_editor_insert" on public.questions;
drop policy if exists "questions_editor_update" on public.questions;
drop policy if exists "questions_editor_delete" on public.questions;
drop policy if exists "questions_admin_all" on public.questions;
create policy "questions_admin_all" on public.questions
  for all to authenticated
  using (exists (
    select 1 from public.app_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ))
  with check (exists (
    select 1 from public.app_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));

drop policy if exists "question_options_member_select" on public.question_options;
drop policy if exists "question_options_editor_insert" on public.question_options;
drop policy if exists "question_options_editor_update" on public.question_options;
drop policy if exists "question_options_editor_delete" on public.question_options;
drop policy if exists "question_options_admin_all" on public.question_options;
create policy "question_options_admin_all" on public.question_options
  for all to authenticated
  using (exists (
    select 1 from public.app_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ))
  with check (exists (
    select 1 from public.app_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));

drop policy if exists "question_set_items_member_select" on public.question_set_items;
drop policy if exists "question_set_items_editor_insert" on public.question_set_items;
drop policy if exists "question_set_items_editor_update" on public.question_set_items;
drop policy if exists "question_set_items_editor_delete" on public.question_set_items;
drop policy if exists "question_set_items_admin_all" on public.question_set_items;
create policy "question_set_items_admin_all" on public.question_set_items
  for all to authenticated
  using (exists (
    select 1 from public.app_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ))
  with check (exists (
    select 1 from public.app_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));

drop policy if exists "question_sets_member_select" on public.question_sets;
drop policy if exists "question_sets_editor_insert" on public.question_sets;
drop policy if exists "question_sets_editor_update" on public.question_sets;
drop policy if exists "question_sets_editor_delete" on public.question_sets;
drop policy if exists "question_sets_admin_all" on public.question_sets;
create policy "question_sets_admin_all" on public.question_sets
  for all to authenticated
  using (exists (
    select 1 from public.app_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ))
  with check (exists (
    select 1 from public.app_members m
    where m.user_id = (select auth.uid()) and m.role in ('owner','admin')
  ));

commit;
