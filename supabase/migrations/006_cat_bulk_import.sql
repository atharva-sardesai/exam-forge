insert into public.cat_topics (section, name) values ('DILR', 'Arrangements')
on conflict do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cat-figures', 'cat-figures', true, 10485760,
  array['image/png', 'image/jpeg'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.import_cat_paper(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  new_paper_id uuid;
  item jsonb;
  row_number integer;
begin
  if ((actor is null or not private.is_cat_admin()) and auth.role() is distinct from 'service_role') then
    raise exception 'CAT admin access required' using errcode = '42501';
  end if;
  if jsonb_typeof(payload) is distinct from 'object' or
     jsonb_typeof(payload->'paper') is distinct from 'object' or
     jsonb_typeof(payload->'stimuli') is distinct from 'array' or
     jsonb_typeof(payload->'questions') is distinct from 'array' then
    raise exception 'Import needs paper, stimuli array, and a nonempty questions array';
  end if;
  if jsonb_array_length(payload->'questions') = 0 then
    raise exception 'Import needs at least one question';
  end if;

  begin
    insert into public.cat_papers (id, title, year, slot, source, section_time_seconds,
      reserve_for_mocks, created_by)
    values (
      coalesce((payload->'paper'->>'id')::uuid, gen_random_uuid()),
      btrim(payload->'paper'->>'title'),
      (payload->'paper'->>'year')::integer,
      (payload->'paper'->>'slot')::smallint,
      coalesce(payload->'paper'->>'source', 'custom'),
      coalesce((payload->'paper'->>'section_time_seconds')::integer, 2400),
      coalesce((payload->'paper'->>'reserve_for_mocks')::boolean, false),
      actor
    ) returning id into new_paper_id;
  exception when others then
    raise exception 'paper: %', sqlerrm;
  end;

  row_number := 0;
  for item in select value from jsonb_array_elements(payload->'stimuli') loop
    row_number := row_number + 1;
    begin
      insert into public.cat_stimuli (
        id, paper_id, section, kind, title, body_md, image_urls, topic, difficulty
      ) values (
        (item->>'id')::uuid, new_paper_id, item->>'section', item->>'kind',
        coalesce(item->>'title', ''), coalesce(item->>'body_md', ''),
        array(select jsonb_array_elements_text(coalesce(item->'image_urls', '[]'::jsonb))),
        item->>'topic', (item->>'difficulty')::smallint
      );
    exception when others then
      raise exception 'stimuli[%]: %', row_number, sqlerrm;
    end;
  end loop;

  row_number := 0;
  for item in select value from jsonb_array_elements(payload->'questions') loop
    row_number := row_number + 1;
    begin
      insert into public.cat_questions (
        id, paper_id, section, order_in_section, stimulus_id, qtype, stem_md,
        image_urls, options, correct_option, correct_tita, tita_alternatives,
        topic, subtopic, difficulty, solution_md, solution_video_url, source_note
      ) values (
        (item->>'id')::uuid, new_paper_id, item->>'section',
        (item->>'order_in_section')::integer, (item->>'stimulus_id')::uuid,
        item->>'qtype', item->>'stem_md',
        array(select jsonb_array_elements_text(coalesce(item->'image_urls', '[]'::jsonb))),
        item->'options', (item->>'correct_option')::smallint, item->>'correct_tita',
        array(select jsonb_array_elements_text(coalesce(item->'tita_alternatives', '[]'::jsonb))),
        item->>'topic', item->>'subtopic', (item->>'difficulty')::smallint,
        item->>'solution_md', item->>'solution_video_url', item->>'source_note'
      );
    exception when others then
      raise exception 'questions[%]: %', row_number, sqlerrm;
    end;
  end loop;
  return new_paper_id;
end;
$$;

grant execute on function public.import_cat_paper(jsonb) to service_role;

create or replace function public.bulk_import_cat_paper(
  payload jsonb, replace_existing boolean default false, force_replace boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  title_text text := btrim(payload->'paper'->>'title');
  previous_id uuid;
  new_id uuid;
  has_attempts boolean;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service role required for bulk CAT import' using errcode = '42501';
  end if;
  if title_text is null or title_text = '' then
    raise exception 'paper.title is required';
  end if;
  perform pg_advisory_xact_lock(hashtext(lower(title_text))::bigint);
  if (select count(*) from public.cat_papers where lower(btrim(title)) = lower(title_text)) > 1 then
    raise exception 'Multiple existing papers have this title; resolve duplicates before bulk import';
  end if;
  select id into previous_id from public.cat_papers
    where lower(btrim(title)) = lower(title_text)
    order by created_at limit 1 for update;
  if previous_id is not null then
    if not replace_existing then
      return jsonb_build_object('status', 'skipped', 'id', previous_id);
    end if;
    select exists (
      select 1 from public.cat_attempts a where
        a.paper_id = previous_id or
        coalesce(a.runtime_state->'questions', '[]'::jsonb) @>
          jsonb_build_array(jsonb_build_object('paper_id', previous_id::text)) or
        exists (select 1 from public.cat_responses r
          join public.cat_questions q on q.id = r.question_id
          where r.attempt_id = a.id and q.paper_id = previous_id)
    ) into has_attempts;
    if has_attempts and not force_replace then
      raise exception 'Paper has attempts; use --force with --replace to delete affected attempts';
    end if;
    if has_attempts then
      delete from public.cat_attempts a where
        a.paper_id = previous_id or
        coalesce(a.runtime_state->'questions', '[]'::jsonb) @>
          jsonb_build_array(jsonb_build_object('paper_id', previous_id::text)) or
        exists (select 1 from public.cat_responses r
          join public.cat_questions q on q.id = r.question_id
          where r.attempt_id = a.id and q.paper_id = previous_id);
    end if;
    delete from public.cat_questions where paper_id = previous_id;
    delete from public.cat_stimuli where paper_id = previous_id;
    delete from public.cat_papers where id = previous_id;
  end if;
  new_id := public.import_cat_paper(payload);
  return jsonb_build_object('status', 'imported', 'id', new_id, 'replaced_id', previous_id);
end;
$$;

revoke all on function public.bulk_import_cat_paper(jsonb, boolean, boolean) from public, anon, authenticated;
grant execute on function public.bulk_import_cat_paper(jsonb, boolean, boolean) to service_role;
notify pgrst, 'reload schema';
