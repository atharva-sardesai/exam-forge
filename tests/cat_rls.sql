begin;

select id as test_user_id from public.profiles limit 1 \gset

insert into public.cat_papers (title, source)
values ('CAT RLS test paper', 'custom')
returning id as test_paper_id \gset

insert into public.cat_questions (
  paper_id, section, order_in_section, qtype, stem_md, options, correct_option, topic
) values (
  :'test_paper_id', 'QA', 1, 'MCQ', 'Test question', '["1","2","3","4"]', 1, 'Percentages'
) returning id as test_question_id \gset

do $$
begin
  begin
    insert into public.cat_questions (section, order_in_section, qtype, stem_md, options, correct_option)
    values ('QA', 99, 'MCQ', 'Invalid options', '[]', 0);
    raise exception 'Invalid MCQ was accepted';
  exception when check_violation then null;
  end;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000999', true) \gset
select 'topics_visible=' || ((select count(*) from public.cat_topics) >= 36);
select 'non_admin=' || not (select private.is_cat_admin());

do $$
begin
  begin
    insert into public.cat_papers (title, source) values ('Forbidden paper', 'custom');
    raise exception 'Non-admin paper write was accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.cat_admins (user_id) values (auth.uid());
    raise exception 'Self-assigned CAT admin was accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.import_cat_paper('{"paper":{"title":"Forbidden import"},"stimuli":[],"questions":[{}]}'::jsonb);
    raise exception 'Non-admin CAT import was accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select 'non_admin_import=' || not exists (select 1 from public.cat_papers where title = 'Forbidden import');
do $$
begin
  begin
    insert into storage.objects (bucket_id, name)
    values ('cat-images', 'cat-rls/nonadmin-test.png');
    raise exception 'Non-admin image upload was accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select 'non_admin_image=' || not exists (
  select 1 from storage.objects where bucket_id = 'cat-images' and name = 'cat-rls/nonadmin-test.png'
);

select set_config('request.jwt.claim.sub', :'test_user_id', true) \gset
insert into public.cat_attempts (user_id, mode, settings)
values (:'test_user_id', 'sectional', '{"practiceTimers":false}')
returning id as test_attempt_id \gset

insert into public.cat_responses (
  attempt_id, question_id, final_status, answer_given, is_correct, marks,
  time_spent_ms, visit_count, first_seen_at
) values (
  :'test_attempt_id', :'test_question_id', 'ANSWERED', '1', true, 3,
  95000, 1, now()
);
update public.cat_attempts set key_lesson = 'Review the explanation' where id = :'test_attempt_id';
update public.cat_responses set
  revisit_started_at = now() - interval '1 minute',
  revisit_completed_at = now(), revisit_answer_given = '1'::jsonb,
  revisit_solved = true, revisit_time_ms = 60000
where attempt_id = :'test_attempt_id' and question_id = :'test_question_id';
select 'review_owner=' || exists (
  select 1 from public.cat_responses where attempt_id = :'test_attempt_id'
    and revisit_solved and revisit_time_ms = 60000
);
select 'lesson_owner=' || exists (
  select 1 from public.cat_attempts where id = :'test_attempt_id'
    and key_lesson = 'Review the explanation'
);

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000999', true) \gset
select 'attempt_private=' || ((select count(*) from public.cat_attempts where id = :'test_attempt_id') = 0);
select 'response_private=' || ((select count(*) from public.cat_responses where attempt_id = :'test_attempt_id') = 0);
update public.cat_responses set revisit_solved = false where attempt_id = :'test_attempt_id';
select 'review_private=' || ((select count(*) from public.cat_responses where attempt_id = :'test_attempt_id') = 0);
delete from public.cat_attempts where id = :'test_attempt_id';

reset role;
select 'non_owner_cannot_discard=' || exists (
  select 1 from public.cat_attempts where id = :'test_attempt_id'
);
select 'image_bucket=' || exists (select 1 from storage.buckets where id = 'cat-images' and public);
select 'image_admin_policy=' || exists (
  select 1 from pg_policies
  where schemaname = 'storage' and tablename = 'objects'
    and policyname = 'cat_images_admin_insert'
    and with_check like '%is_cat_admin%'
);
insert into public.cat_admins (user_id) values (:'test_user_id')
on conflict (user_id) do nothing;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'test_user_id', true) \gset
select 'admin_member=' || (select private.is_cat_admin());
insert into storage.objects (bucket_id, name)
values ('cat-images', 'cat-rls/admin-test.png');
select 'admin_image=' || exists (
  select 1 from storage.objects where bucket_id = 'cat-images' and name = 'cat-rls/admin-test.png'
);
insert into public.cat_papers (title, source, created_by)
values ('Allowed admin paper', 'custom', :'test_user_id');

do $$
begin
  begin
    perform public.import_cat_paper(jsonb_build_object(
      'paper', jsonb_build_object('title', 'CAT invalid import test'),
      'stimuli', '[]'::jsonb,
      'questions', jsonb_build_array(jsonb_build_object(
        'id', gen_random_uuid(), 'section', 'QA', 'order_in_section', 1,
        'qtype', 'MCQ', 'stem_md', 'Bad answer',
        'options', jsonb_build_array('A', 'B', 'C', 'D'), 'correct_option', 9
      ))
    ));
    raise exception 'Invalid CAT import was accepted';
  exception when others then
    if sqlerrm not like 'questions[1]:%' then raise; end if;
  end;
end;
$$;
select 'import_atomic=' || not exists (select 1 from public.cat_papers where title = 'CAT invalid import test');

select gen_random_uuid() as import_stimulus_id, gen_random_uuid() as import_question_id \gset
select public.import_cat_paper(jsonb_build_object(
  'paper', jsonb_build_object('title', 'CAT valid import test', 'source', 'custom'),
  'stimuli', jsonb_build_array(jsonb_build_object(
    'id', :'import_stimulus_id', 'section', 'DILR', 'kind', 'DILR_SET',
    'body_md', 'Original test data', 'title', 'Test set'
  )),
  'questions', jsonb_build_array(jsonb_build_object(
    'id', :'import_question_id', 'section', 'DILR', 'order_in_section', 1,
    'stimulus_id', :'import_stimulus_id', 'qtype', 'MCQ', 'stem_md', 'Which option?',
    'options', jsonb_build_array('A', 'B', 'C', 'D'), 'correct_option', 0
  ))
)) as imported_paper_id \gset
select 'import_linked=' || exists (
  select 1 from public.cat_questions q
  join public.cat_stimuli s on s.id = q.stimulus_id
  where q.paper_id = :'imported_paper_id' and s.paper_id = q.paper_id
);

delete from public.cat_attempts where id = :'test_attempt_id';
select 'owner_can_discard=' || not exists (
  select 1 from public.cat_attempts where id = :'test_attempt_id'
);
select 'discard_cascades_responses=' || not exists (
  select 1 from public.cat_responses where attempt_id = :'test_attempt_id'
);

rollback;
