create schema if not exists private;

create table if not exists public.cat_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);

create or replace function private.is_cat_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cat_admins
    where user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_cat_admin() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_cat_admin() to authenticated;

create table if not exists public.cat_topics (
  section text not null check (section in ('VARC', 'DILR', 'QA')),
  name text not null,
  primary key (section, name)
);

insert into public.cat_topics (section, name) values
  ('QA', 'Percentages'),
  ('QA', 'Profit-Loss-Discount'),
  ('QA', 'Ratio-Proportion'),
  ('QA', 'Averages'),
  ('QA', 'Mixtures-Alligation'),
  ('QA', 'SI-CI'),
  ('QA', 'Time-Work'),
  ('QA', 'Time-Speed-Distance'),
  ('QA', 'Linear-Quadratic Equations'),
  ('QA', 'Inequalities-Modulus'),
  ('QA', 'Functions-Graphs'),
  ('QA', 'Logs-Surds-Indices'),
  ('QA', 'Progressions'),
  ('QA', 'Number System'),
  ('QA', 'Geometry'),
  ('QA', 'Mensuration'),
  ('QA', 'Coordinate Geometry'),
  ('QA', 'P&C'),
  ('QA', 'Probability'),
  ('QA', 'Set Theory'),
  ('QA', 'Maxima-Minima'),
  ('DILR', 'Tables-Charts'),
  ('DILR', 'Arrangements (linear/circular)'),
  ('DILR', 'Distribution-Matching'),
  ('DILR', 'Scheduling'),
  ('DILR', 'Games-Tournaments'),
  ('DILR', 'Venn'),
  ('DILR', 'Routes-Networks'),
  ('DILR', 'Quant-based LR'),
  ('DILR', 'Truth-Liars'),
  ('DILR', 'Other'),
  ('VARC', 'RC'),
  ('VARC', 'Para-jumble'),
  ('VARC', 'Odd sentence out'),
  ('VARC', 'Para summary'),
  ('VARC', 'Sentence placement / Fill-in')
on conflict do nothing;

create table if not exists public.cat_papers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) > 0),
  year integer check (year between 1990 and 2100),
  slot smallint check (slot between 1 and 3),
  source text not null check (source in ('PYQ', 'custom')),
  section_time_seconds integer not null default 2400 check (section_time_seconds > 0),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cat_stimuli (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid references public.cat_papers(id) on delete cascade,
  section text not null check (section in ('VARC', 'DILR')),
  kind text not null check (kind in ('RC_PASSAGE', 'DILR_SET', 'VA_PASSAGE')),
  title text not null default '',
  body_md text not null default '',
  image_urls text[] not null default '{}',
  topic text,
  difficulty smallint check (difficulty between 1 and 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (section, topic) references public.cat_topics(section, name),
  check (
    (section = 'DILR' and kind = 'DILR_SET') or
    (section = 'VARC' and kind in ('RC_PASSAGE', 'VA_PASSAGE'))
  )
);

create table if not exists public.cat_questions (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid references public.cat_papers(id) on delete cascade,
  section text not null check (section in ('VARC', 'DILR', 'QA')),
  order_in_section integer not null check (order_in_section > 0),
  stimulus_id uuid references public.cat_stimuli(id) on delete restrict,
  qtype text not null check (qtype in ('MCQ', 'TITA')),
  stem_md text not null check (length(btrim(stem_md)) > 0),
  image_urls text[] not null default '{}',
  options jsonb,
  correct_option smallint,
  correct_tita text,
  tita_alternatives text[] not null default '{}',
  topic text,
  subtopic text,
  difficulty smallint check (difficulty between 1 and 3),
  solution_md text,
  solution_video_url text,
  source_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (section, topic) references public.cat_topics(section, name),
  unique (paper_id, section, order_in_section),
  check (
    case qtype
      when 'MCQ' then
        case when jsonb_typeof(options) = 'array' then
          jsonb_array_length(options) = 4 and
          correct_option is not null and
          correct_option between 0 and 3 and
          correct_tita is null and
          cardinality(tita_alternatives) = 0
        else false end
      when 'TITA' then
        options is null and correct_option is null and
        correct_tita is not null and length(btrim(correct_tita)) > 0
      else false
    end
  )
);

create or replace function private.check_cat_question_stimulus()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  stimulus_paper_id uuid;
  stimulus_section text;
begin
  if new.stimulus_id is not null then
    select paper_id, section into stimulus_paper_id, stimulus_section
    from public.cat_stimuli where id = new.stimulus_id;
    if not found or stimulus_section <> new.section or
       stimulus_paper_id is distinct from new.paper_id then
      raise exception 'CAT stimulus must belong to the same paper and section';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists cat_question_stimulus_guard on public.cat_questions;
create trigger cat_question_stimulus_guard
before insert or update of paper_id, section, stimulus_id on public.cat_questions
for each row execute function private.check_cat_question_stimulus();

create table if not exists public.cat_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('full_mock', 'sectional', 'topic_speed', 'dilr_set', 'rc')),
  paper_id uuid references public.cat_papers(id) on delete restrict,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  runtime_state jsonb not null default '{}'::jsonb check (jsonb_typeof(runtime_state) = 'object'),
  current_section text check (current_section in ('VARC', 'DILR', 'QA')),
  section_started_at timestamptz,
  section_deadline_at timestamptz,
  section_scores jsonb not null default '{}'::jsonb check (jsonb_typeof(section_scores) = 'object'),
  total_score integer not null default 0,
  key_lesson text,
  check (finished_at is null or finished_at >= started_at)
);

create table if not exists public.cat_responses (
  attempt_id uuid not null references public.cat_attempts(id) on delete cascade,
  question_id uuid not null references public.cat_questions(id) on delete restrict,
  final_status text not null default 'NOT_VISITED' check (final_status in (
    'NOT_VISITED', 'NOT_ANSWERED', 'ANSWERED', 'MARKED_FOR_REVIEW', 'ANSWERED_MARKED_FOR_REVIEW'
  )),
  answer_given jsonb check (answer_given is null or jsonb_typeof(answer_given) in ('number', 'string')),
  is_correct boolean,
  marks smallint not null default 0 check (marks in (-1, 0, 3)),
  time_spent_ms bigint not null default 0 check (time_spent_ms >= 0),
  visit_count integer not null default 0 check (visit_count >= 0),
  first_seen_at timestamptz,
  answered_at timestamptz,
  revisit_solved boolean,
  revisit_time_ms bigint check (revisit_time_ms >= 0),
  question_snapshot jsonb,
  primary key (attempt_id, question_id),
  check (first_seen_at is null or visit_count > 0)
);

create index if not exists cat_stimuli_paper_section_idx on public.cat_stimuli (paper_id, section);
create index if not exists cat_questions_paper_section_idx on public.cat_questions (paper_id, section, order_in_section);
create index if not exists cat_questions_stimulus_idx on public.cat_questions (stimulus_id);
create index if not exists cat_questions_topic_idx on public.cat_questions (section, topic);
create index if not exists cat_attempts_user_started_idx on public.cat_attempts (user_id, started_at desc);
create index if not exists cat_responses_question_idx on public.cat_responses (question_id);

alter table public.cat_admins enable row level security;
alter table public.cat_topics enable row level security;
alter table public.cat_papers enable row level security;
alter table public.cat_stimuli enable row level security;
alter table public.cat_questions enable row level security;
alter table public.cat_attempts enable row level security;
alter table public.cat_responses enable row level security;

revoke all on public.cat_admins from anon, authenticated;
grant select on public.cat_admins to authenticated;
revoke all on public.cat_topics, public.cat_papers, public.cat_stimuli,
  public.cat_questions, public.cat_attempts, public.cat_responses from anon;
grant select, insert, update, delete on public.cat_topics, public.cat_papers,
  public.cat_stimuli, public.cat_questions, public.cat_attempts, public.cat_responses to authenticated;

drop policy if exists cat_admins_read_own on public.cat_admins;
create policy cat_admins_read_own on public.cat_admins
for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists cat_topics_read on public.cat_topics;
create policy cat_topics_read on public.cat_topics
for select to authenticated using (true);
drop policy if exists cat_topics_admin_write on public.cat_topics;
create policy cat_topics_admin_write on public.cat_topics
for all to authenticated using ((select private.is_cat_admin()))
with check ((select private.is_cat_admin()));

drop policy if exists cat_papers_read on public.cat_papers;
create policy cat_papers_read on public.cat_papers
for select to authenticated using (true);
drop policy if exists cat_papers_admin_write on public.cat_papers;
create policy cat_papers_admin_write on public.cat_papers
for all to authenticated using ((select private.is_cat_admin()))
with check ((select private.is_cat_admin()));

drop policy if exists cat_stimuli_read on public.cat_stimuli;
create policy cat_stimuli_read on public.cat_stimuli
for select to authenticated using (true);
drop policy if exists cat_stimuli_admin_write on public.cat_stimuli;
create policy cat_stimuli_admin_write on public.cat_stimuli
for all to authenticated using ((select private.is_cat_admin()))
with check ((select private.is_cat_admin()));

drop policy if exists cat_questions_read on public.cat_questions;
create policy cat_questions_read on public.cat_questions
for select to authenticated using (true);
drop policy if exists cat_questions_admin_write on public.cat_questions;
create policy cat_questions_admin_write on public.cat_questions
for all to authenticated using ((select private.is_cat_admin()))
with check ((select private.is_cat_admin()));

drop policy if exists cat_attempts_owner on public.cat_attempts;
create policy cat_attempts_owner on public.cat_attempts
for all to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists cat_responses_owner on public.cat_responses;
create policy cat_responses_owner on public.cat_responses
for all to authenticated using (
  exists (select 1 from public.cat_attempts
    where id = attempt_id and user_id = (select auth.uid()))
) with check (
  exists (select 1 from public.cat_attempts
    where id = attempt_id and user_id = (select auth.uid()))
);

notify pgrst, 'reload schema';
