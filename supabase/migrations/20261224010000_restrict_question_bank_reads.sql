-- Prevent authenticated students from reading source questions and answer keys directly.
-- Student exam delivery remains server-side through the school-exam Edge Function.
begin;

drop policy if exists "questions_member_select" on public.questions;
create policy "admin reads question bank"
  on public.questions for select to authenticated
  using (
    exists (
      select 1 from public.app_members m
      where m.user_id = (select auth.uid())
        and m.role in ('owner', 'admin')
    )
  );

drop policy if exists "question_options_member_select" on public.question_options;
create policy "admin reads question options"
  on public.question_options for select to authenticated
  using (
    exists (
      select 1 from public.app_members m
      where m.user_id = (select auth.uid())
        and m.role in ('owner', 'admin')
    )
  );

drop policy if exists "question_set_items_member_select" on public.question_set_items;
create policy "admin reads question set items"
  on public.question_set_items for select to authenticated
  using (
    exists (
      select 1 from public.app_members m
      where m.user_id = (select auth.uid())
        and m.role in ('owner', 'admin')
    )
  );

drop policy if exists "question_sets_member_select" on public.question_sets;
create policy "admin reads question sets"
  on public.question_sets for select to authenticated
  using (
    exists (
      select 1 from public.app_members m
      where m.user_id = (select auth.uid())
        and m.role in ('owner', 'admin')
    )
  );

commit;
