-- Correct answers are only accessible to the server-side service role.
begin;
create table public.attempt_question_keys (
 attempt_question_id uuid primary key references public.attempt_questions(id) on delete cascade,
 answer_key text, correct_option_label text, explanation text,
 rubric jsonb not null default '[]'::jsonb
);
alter table public.attempt_question_keys enable row level security;
revoke all on public.attempt_question_keys from public,anon,authenticated;
grant all on public.attempt_question_keys to service_role;
drop table if exists private.attempt_question_keys;
drop policy if exists "student reads targeted published assignments" on public.assignments;
commit;