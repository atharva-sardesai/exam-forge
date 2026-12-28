alter table public.cat_responses
  add column if not exists revisit_started_at timestamptz,
  add column if not exists revisit_completed_at timestamptz,
  add column if not exists revisit_answer_given jsonb;

alter table public.cat_responses
  drop constraint if exists cat_responses_revisit_answer_type;
alter table public.cat_responses
  add constraint cat_responses_revisit_answer_type check (
    revisit_answer_given is null or jsonb_typeof(revisit_answer_given) in ('number', 'string')
  );

alter table public.cat_responses
  drop constraint if exists cat_responses_revisit_order;
alter table public.cat_responses
  add constraint cat_responses_revisit_order check (
    revisit_completed_at is null or
    (revisit_started_at is not null and revisit_completed_at >= revisit_started_at)
  );

notify pgrst, 'reload schema';
