insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cat-images', 'cat-images', true, 10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists cat_images_read on storage.objects;
create policy cat_images_read on storage.objects
for select to authenticated using (bucket_id = 'cat-images');

drop policy if exists cat_images_admin_insert on storage.objects;
create policy cat_images_admin_insert on storage.objects
for insert to authenticated
with check (bucket_id = 'cat-images' and (select private.is_cat_admin()));

drop policy if exists cat_images_admin_update on storage.objects;
create policy cat_images_admin_update on storage.objects
for update to authenticated
using (bucket_id = 'cat-images' and (select private.is_cat_admin()))
with check (bucket_id = 'cat-images' and (select private.is_cat_admin()));

drop policy if exists cat_images_admin_delete on storage.objects;
create policy cat_images_admin_delete on storage.objects
for delete to authenticated
using (bucket_id = 'cat-images' and (select private.is_cat_admin()));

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
  if actor is null or not private.is_cat_admin() then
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
    insert into public.cat_papers (title, year, slot, source, section_time_seconds, created_by)
    values (
      btrim(payload->'paper'->>'title'),
      (payload->'paper'->>'year')::integer,
      (payload->'paper'->>'slot')::smallint,
      coalesce(payload->'paper'->>'source', 'custom'),
      coalesce((payload->'paper'->>'section_time_seconds')::integer, 2400),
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

revoke all on function public.import_cat_paper(jsonb) from public, anon;
grant execute on function public.import_cat_paper(jsonb) to authenticated;
notify pgrst, 'reload schema';
