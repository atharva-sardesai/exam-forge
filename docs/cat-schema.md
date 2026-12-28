# CAT schema (Phase 1)

CAT data is separate from certification `exams`, `questions`, and `exam_attempts`.
Migration `002_cat_schema_rls.sql` adds `cat_papers`, `cat_stimuli`,
`cat_questions`, `cat_attempts`, `cat_responses`, `cat_topics`, and `cat_admins`.

To apply only the CAT migration to an existing ExamForge database:

```bash
npm run db:migrate -- 002_cat_schema_rls.sql
```

Run `npm run test:cat-db` afterward. It tests constraints and RLS in one
transaction and rolls back its temporary paper, question, attempt, response,
and admin membership.

The migration command uses one transaction and stops on SQL errors. Its default
remains `001_schema_rls.sql` for a fresh certification-only setup, so pass the
CAT filename explicitly on an existing database.

The taxonomy is seeded by the migration. CAT question counts are not stored in
paper presets; they come from the questions associated with each paper.
`section_time_seconds` defaults to 2400 and can be set to 3200 for a 53:20
section. `cat_attempts.settings` stores `practiceTimers`, `timerAmberMs`, and
`timerRedMs` along with other mode settings. It can store a validated
`sectionTimeSeconds` override; `allowEarlySectionSubmit` is always false for
Full Mock. The `runtime_state`, active section,
and deadline fields are reserved for refresh-safe session state in Phase 2.

All authenticated users can read CAT papers, stimuli, questions, and topics.
Only users listed in `cat_admins` can edit those tables. Users can read or write
only their own CAT attempts and responses. An empty `cat_admins` table is
intentional; nobody can self-assign editor access through the browser.

To grant editor access, use the Supabase SQL Editor as a database administrator,
replacing the example email with the intended existing account:

```sql
insert into public.cat_admins (user_id)
select id from auth.users where email = 'admin@example.com'
on conflict (user_id) do nothing;
```

Do not put the secret key or database URI in browser environment variables.
Question content is not included in this phase.
