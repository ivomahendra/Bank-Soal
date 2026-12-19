-- Bank-Soal initial PostgreSQL schema
-- Target: Supabase PostgreSQL 17
-- Apply once to a new project. All application tables are protected by RLS.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end; $$;

create table public.app_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'viewer' check (role in ('owner','editor','viewer')),
  created_at timestamptz not null default now()
);
create table public.curricula (
  id uuid primary key default gen_random_uuid(), name text not null unique,
  description text, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.grade_levels (
  id uuid primary key default gen_random_uuid(),
  school_level text not null check (school_level in ('SD','SMP','SMA','SMK')),
  grade_code text not null, grade_name text not null, sort_order smallint not null,
  created_at timestamptz not null default now(), unique (school_level, grade_code)
);
create table public.subjects (
  id uuid primary key default gen_random_uuid(), name text not null unique,
  short_name text, description text, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.topics (
  id uuid primary key default gen_random_uuid(),
  curriculum_id uuid references public.curricula(id) on delete set null,
  grade_level_id uuid not null references public.grade_levels(id) on delete restrict,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  parent_topic_id uuid references public.topics(id) on delete set null,
  name text not null, description text, sort_order integer not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (grade_level_id, subject_id, name)
);
create table public.competency_indicators (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references public.topics(id) on delete set null,
  code text, description text not null,
  competency_type text not null default 'indicator'
    check (competency_type in ('learning_objective','competency','indicator')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.question_sets (
  id uuid primary key default gen_random_uuid(), title text not null, description text,
  curriculum_id uuid references public.curricula(id) on delete set null,
  grade_level_id uuid references public.grade_levels(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  assessment_type text not null default 'practice'
    check (assessment_type in ('practice','daily_test','midterm','final','diagnostic','tryout','other')),
  status text not null default 'draft' check (status in ('draft','review','ready','archived')),
  target_total integer not null default 0 check (target_total >= 0),
  difficulty_distribution jsonb not null default '{"easy":30,"medium":50,"hard":20}'::jsonb
    check (jsonb_typeof(difficulty_distribution) = 'object'),
  bloom_distribution jsonb not null default '{}'::jsonb check (jsonb_typeof(bloom_distribution) = 'object'),
  notes text, created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  curriculum_id uuid references public.curricula(id) on delete set null,
  grade_level_id uuid references public.grade_levels(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  competency_indicator_id uuid references public.competency_indicators(id) on delete set null,
  question_type text not null check (question_type in ('multiple_choice','essay','short_answer')),
  prompt text not null check (length(trim(prompt)) > 0), stimulus text,
  difficulty text not null default 'medium' check (difficulty in ('easy','medium','hard')),
  bloom_level text not null default 'C2' check (bloom_level in ('C1','C2','C3','C4','C5','C6')),
  answer_key text, explanation text,
  rubric jsonb not null default '[]'::jsonb check (jsonb_typeof(rubric) = 'array'),
  source_kind text not null default 'manual' check (source_kind in ('manual','imported','ai_assisted')),
  source_note text,
  review_status text not null default 'draft' check (review_status in ('draft','reviewed','published','archived')),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  option_label text not null, option_text text not null check (length(trim(option_text)) > 0),
  is_correct boolean not null default false, sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  unique (question_id, option_label), unique (question_id, sort_order)
);
create table public.question_set_items (
  id uuid primary key default gen_random_uuid(),
  question_set_id uuid not null references public.question_sets(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  position integer not null check (position > 0), points numeric(7,2) not null default 1 check (points >= 0),
  created_at timestamptz not null default now(),
  unique (question_set_id, question_id), unique (question_set_id, position)
);
create table public.question_blueprint_items (
  id uuid primary key default gen_random_uuid(),
  question_set_id uuid not null references public.question_sets(id) on delete cascade,
  competency_indicator_id uuid references public.competency_indicators(id) on delete set null,
  item_count integer not null check (item_count >= 0),
  difficulty text check (difficulty in ('easy','medium','hard')),
  bloom_level text check (bloom_level in ('C1','C2','C3','C4','C5','C6')),
  notes text, created_at timestamptz not null default now()
);
create table public.question_tags (
  id uuid primary key default gen_random_uuid(), name text not null unique,
  created_at timestamptz not null default now()
);
create table public.question_tag_links (
  question_id uuid not null references public.questions(id) on delete cascade,
  tag_id uuid not null references public.question_tags(id) on delete cascade,
  primary key (question_id, tag_id)
);

-- Lookup and foreign-key indexes
create index topics_subject_grade_idx on public.topics(subject_id, grade_level_id);
create index topics_curriculum_idx on public.topics(curriculum_id);
create index topics_parent_topic_idx on public.topics(parent_topic_id);
create index indicators_topic_idx on public.competency_indicators(topic_id);
create index question_sets_created_at_idx on public.question_sets(created_at desc);
create index question_sets_created_by_idx on public.question_sets(created_by);
create index question_sets_curriculum_idx on public.question_sets(curriculum_id);
create index question_sets_grade_level_idx on public.question_sets(grade_level_id);
create index question_sets_subject_idx on public.question_sets(subject_id);
create index question_sets_topic_idx on public.question_sets(topic_id);
create index questions_subject_grade_idx on public.questions(subject_id, grade_level_id);
create index questions_topic_idx on public.questions(topic_id);
create index questions_status_difficulty_idx on public.questions(review_status, difficulty);
create index questions_bloom_idx on public.questions(bloom_level);
create index questions_curriculum_idx on public.questions(curriculum_id);
create index questions_grade_level_idx on public.questions(grade_level_id);
create index questions_competency_indicator_idx on public.questions(competency_indicator_id);
create index questions_created_by_idx on public.questions(created_by);
create index question_options_question_idx on public.question_options(question_id, sort_order);
create index question_set_items_set_position_idx on public.question_set_items(question_set_id, position);
create index question_set_items_question_idx on public.question_set_items(question_id);
create index question_blueprint_set_idx on public.question_blueprint_items(question_set_id);
create index question_blueprint_indicator_idx on public.question_blueprint_items(competency_indicator_id);
create index question_tag_links_tag_idx on public.question_tag_links(tag_id);

create trigger curricula_set_updated_at before update on public.curricula
for each row execute function private.set_updated_at();
create trigger subjects_set_updated_at before update on public.subjects
for each row execute function private.set_updated_at();
create trigger topics_set_updated_at before update on public.topics
for each row execute function private.set_updated_at();
create trigger competency_indicators_set_updated_at before update on public.competency_indicators
for each row execute function private.set_updated_at();
create trigger question_sets_set_updated_at before update on public.question_sets
for each row execute function private.set_updated_at();
create trigger questions_set_updated_at before update on public.questions
for each row execute function private.set_updated_at();

alter table public.app_members enable row level security;
alter table public.curricula enable row level security;
alter table public.grade_levels enable row level security;
alter table public.subjects enable row level security;
alter table public.topics enable row level security;
alter table public.competency_indicators enable row level security;
alter table public.question_sets enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_set_items enable row level security;
alter table public.question_blueprint_items enable row level security;
alter table public.question_tags enable row level security;
alter table public.question_tag_links enable row level security;

create policy "members can read their own membership" on public.app_members
for select to authenticated using (user_id = (select auth.uid()));

-- Members may read; editors and owners may insert, update, and delete.
do $$
declare t text;
begin
  foreach t in array array['curricula','grade_levels','subjects','topics','competency_indicators',
    'question_sets','questions','question_options','question_set_items','question_blueprint_items',
    'question_tags','question_tag_links']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (exists (select 1 from public.app_members m where m.user_id = (select auth.uid())))',t||'_member_select',t);
    execute format('create policy %I on public.%I for insert to authenticated with check (exists (select 1 from public.app_members m where m.user_id = (select auth.uid()) and m.role in (''owner'',''editor'')))',t||'_editor_insert',t);
    execute format('create policy %I on public.%I for update to authenticated using (exists (select 1 from public.app_members m where m.user_id = (select auth.uid()) and m.role in (''owner'',''editor''))) with check (exists (select 1 from public.app_members m where m.user_id = (select auth.uid()) and m.role in (''owner'',''editor'')))',t||'_editor_update',t);
    execute format('create policy %I on public.%I for delete to authenticated using (exists (select 1 from public.app_members m where m.user_id = (select auth.uid()) and m.role in (''owner'',''editor'')))',t||'_editor_delete',t);
  end loop;
end $$;

revoke all on all tables in schema public from anon, public;
revoke all on public.app_members from authenticated;
grant select on public.app_members to authenticated;
grant select, insert, update, delete on public.curricula, public.grade_levels, public.subjects,
  public.topics, public.competency_indicators, public.question_sets, public.questions,
  public.question_options, public.question_set_items, public.question_blueprint_items,
  public.question_tags, public.question_tag_links to authenticated;
grant usage on schema public to authenticated;

insert into public.curricula(name,description) values
('Kurikulum Merdeka','Kurikulum nasional Indonesia yang berfokus pada pembelajaran sesuai kebutuhan dan perkembangan peserta didik.')
on conflict(name) do nothing;
insert into public.grade_levels(school_level,grade_code,grade_name,sort_order) values
('SMP','VII','Kelas VII',7),('SMP','VIII','Kelas VIII',8),('SMP','IX','Kelas IX',9),
('SMA','X','Kelas X',10),('SMA','XI','Kelas XI',11),('SMA','XII','Kelas XII',12),
('SD','I','Kelas I',1),('SD','II','Kelas II',2),('SD','III','Kelas III',3),
('SD','IV','Kelas IV',4),('SD','V','Kelas V',5),('SD','VI','Kelas VI',6)
on conflict(school_level,grade_code) do nothing;
insert into public.subjects(name,short_name) values
('Matematika','MTK'),('IPA','IPA'),('IPS','IPS'),('Bahasa Indonesia','BIN'),
('Bahasa Inggris','BIG'),('Pendidikan Pancasila','PP'),('PJOK','PJOK'),
('Informatika','INF'),('Seni Budaya','SBK'),('Prakarya','PRA'),('Pendidikan Agama','PAI')
on conflict(name) do nothing;
