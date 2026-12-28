# ExamForge

ExamForge is a Vite/React exam simulator backed by Supabase Auth, Postgres, RLS, and Realtime.

CAT Mode includes mocks, drills, a question-bank editor, skipped-question review,
and analytics. Schema and editor access are described in
[docs/cat-schema.md](docs/cat-schema.md); the question import format is in
[docs/cat-import.md](docs/cat-import.md), and results review/analytics are in
[docs/cat-analytics.md](docs/cat-analytics.md).

## Setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env` and fill in:

```bash
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your-key
SUPABASE_SECRET_KEY=sb_secret_your-key
```

Only the `VITE_` variables are exposed to the browser. Keep the secret key private and use it only for seeding.

Run `npm run doctor` before migration or deployment. It checks the configured URL, DNS, Postgres URI format, and SPA redirect without printing credentials. A successful local build does not prove that Supabase is reachable or that Netlify has its own environment variables set.

For Netlify, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the site's build environment and redeploy. The local `.env` is intentionally ignored by Git and is not deployed. Copy the project URL and database connection URI directly from Supabase; `DATABASE_URL` must start with `postgresql://`, not `https://`.

## Supabase Auth URLs

In Supabase Dashboard → Authentication → URL Configuration:

- Set **Site URL** to your deployed app URL, for example `https://your-site.netlify.app`.
- Add redirect URLs for local and production:

```text
http://localhost:5173/**
https://your-site.netlify.app/**
```

ExamForge also sends `emailRedirectTo` during signup and password reset using the current app origin, so confirmation links created from Netlify go back to Netlify instead of localhost.

## Database

Run the migration in Supabase SQL Editor or with the Supabase CLI:

```bash
supabase db push
```

Or set `DATABASE_URL` in `.env` and run:

```bash
npm run db:migrate
```

The migration creates:

- `profiles`
- `exams`
- `questions`
- `reference_notes`
- `exam_attempts`
- `exam_stats`

It also enables RLS and policies so exams/questions/notes are shared, while attempts and stats are private per user.

For CAT Mode on an existing database, apply the additional migrations in order:

```bash
npm run db:migrate -- 002_cat_schema_rls.sql
npm run db:migrate -- 003_cat_editor_import.sql
npm run db:migrate -- 004_cat_analytics_review.sql
npm run db:migrate -- 005_tag_drills.sql
npm run db:migrate -- 006_cat_bulk_import.sql
```

The second migration adds an admin-only atomic JSON import function and the
`cat-images` Storage bucket. An administrator must grant CAT editor access to an
existing account as described in [docs/cat-schema.md](docs/cat-schema.md).
The third CAT migration persists skipped-question review timing and answers.
The fourth adds cross-paper tag drills and the paper reservation flag. It reserves
the specified CAT 2024-2026 slots already in the bank and automatically reserves
future imports of those same PYQ slots. Admins can change the flag in Paper Settings.
The fifth adds the service-only bulk import transaction, DILR `Arrangements`, and
the `cat-figures` bucket. See [docs/cat-import.md](docs/cat-import.md) for the
dry-run-first command and figure naming rules.

## Seed Shared Content

After migrations, seed the preloaded exams and reference notes:

```bash
SUPABASE_URL=https://your-project.supabase.co \
SUPABASE_SECRET_KEY=sb_secret_your-key \
npm run db:seed
```

The seed inserts shared preloaded exams and questions. It is repeatable for the seeded exams.
The starter banks contain repeated variants of 15 scenarios per exam. They are practice samples, not a calibrated question bank.

For CAT editor testing, `npm run db:seed-cat-sample` inserts one clearly marked
original dummy paper (5 VARC, 5 DILR, 5 QA) using the local secret key. It is
repeatable and leaves an existing paper with the same title unchanged.

To repair answer positions on an existing seeded project without replacing question IDs, first run `npm run db:repair-answers` to inspect the proposed changes. Then run `npm run db:repair-answers -- --apply`. This verifies the system questions against the seed content before updating only their option order and correct index.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

For automated checks:

```bash
npm run lint
npm test
npm run test:cat-db
npm run test:e2e
npm run build
npm audit
```

The browser tests use mocked Supabase responses and require a local `.env` with the Vite URL and publishable key. Run `npx playwright install chromium` once if the browser binary is missing. A live sign-in, migration, seed, and upload smoke test still require a reachable Supabase project.

## Routes

- `/login`
- `/signup`
- `/forgot-password`
- `/`
- `/exams`
- `/exams/new`
- `/exams/:examId`
- `/exams/:examId/manage`
- `/exam-session/:sessionId`
- `/results/:attemptId`
- `/notes`
- `/notes/:noteId`
- `/history`
- `/profile`
- `/cat`
- `/cat/manage` (CAT bank admins only)
- `/cat/manage/:paperId` (CAT bank admins only)
- `/cat/analytics`
- `/cat/results/:attemptId/review`

During a CAT attempt, **Exit** offers **Leave and resume later** or
**Discard attempt**. Leaving saves progress and stops time on the current
question, but the section countdown continues. Discarding removes only that
attempt and its responses. Full Mocks still advance sections automatically
when time expires; to open a specific section immediately, use **Practice
Modes -> Sectional** from the CAT paper library.

## Security Model

Shared content:

- Exams are readable by all authenticated users.
- Questions are readable by all authenticated users.
- Reference notes are readable by all authenticated users.
- Creators can edit/delete their own shared content, with preloaded exams protected from deletion.

Private content:

- Exam attempts are visible only to the user who created them.
- Exam stats are visible only to the owning user.

Scoring and timing are browser-based for personal practice. This app is not a tamper-resistant proctoring system.

## Build

```bash
npm run build
```
