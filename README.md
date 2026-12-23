# Next Stop SG

A post-secondary explorer for Singapore students, with a protected content editor. It is an independent guide, not an MOE service.

## Run it locally

    npm install
    npm run dev

Open http://localhost:3000 for the student app and http://localhost:3000/editor for the editor. No keys are needed: the app uses the bundled fixtures, and the editor can check a CSV in preview mode.

    npm test          # rules, importer and database tests (Postgres runs in memory)
    npm run typecheck
    npm run build

## How it fits together

| Part | Where |
| --- | --- |
| Student app | `public/` in plain JavaScript, served at `/`. `engine.js` holds the admissions logic. `families.js` holds the field guide text |
| Content feed | `app/catalogue.js/route.ts` reads published rows from Supabase, or `fixtures/` if there is no connection |
| Editor | `app/editor/page.tsx` with `lib/validate.ts` |
| Database | `supabase/migrations/0001_init.sql`, `supabase/seed.sql` |
| CSV templates | `templates/`. Separate list items with `\|` |

The student app is not written in React. Only the editor and the content feed are Next.js.

## Connect Supabase

1. Create a project. In the SQL editor, run `supabase/migrations/0001_init.sql`, then `supabase/seed.sql`.
2. In Authentication, turn off public sign-ups and add your editors as users.
3. Give each person a role with their user id: `insert into editors values ('USER-ID', 'reviewer');` Use `editor` or `reviewer`. You need at least two people, because nobody can publish their own import, and at least one must be a reviewer.
4. Copy `.env.example` to `.env.local`, add the project URL and anon key, and restart. Never add the service role key.

## Deploy to Vercel

Import the repository, add the same variables and deploy. The `X-Content-From` header on `/catalogue.js` says `database` or `fixtures`, so you can see which one is live. If the database can't be reached, the app falls back to the fixtures.

The site asks search engines not to list it, through the `X-Robots-Tag` header in `next.config.ts`. Remove that header once the draft text has been reviewed.

## Update content

Import a CSV, fix any errors, send it for review, and a second person publishes. Published imports can be rolled back, newest first. Import the source record before the rows that cite it. Each import covers one table, so a new course takes four: programmes, offerings, admission options, then the links between them.

Before each exercise, recheck MOE's course table, entry rules, open house dates and moved campuses. Students starting in 2028 or later see **estimates**, made by `estimate28` in `engine.js`. Past scores are converted in a straight line between a perfect score and MOE's old and new limits (JC 20 to 16, polytechnic 26 to 22, Nursing 28 to 24). ITE 2-year scores use MOE's G3 to G2 table. When real 2028 scores and course rules come out, add them as new rows with `intake` 2028 and replace the estimates.

## Student accounts from Reddit

`public/accounts.js` holds 31 entries summarised from 46 public r/SGExams threads (23 December 2026). They are paraphrased, unverified and shown apart from the consented senior stories in the database. They are not in Supabase, so edit the file to change them. The links have not been checked one by one.

## Known gaps

- Demand and senior stories have no records, because no official counts or consented stories were found.
- Every polytechnic course has entry rules. Nine carry a note to confirm them, because MOE's table layout is ambiguous for those rows: C24, C30, C32, C54, C70, C85, N16, N73, N94.
- Republic Polytechnic's PFP score ranges, DPP rules, JC subject combinations and virtual tour links are not loaded. T72 and R68 are not in a published PFP cluster list.
- PFP clusters and ranges are from the 2026 intake. Recheck them when the 2027 lists are out.
- 3-year Higher Nitec points are ITE reference figures for 2026, not confirmed last posted scores. Eight courses need their subject rule confirmed with ITE.
- JC scores for 2023 to 2025 come from a third-party compilation of MOE tables.
- Field text, sample tasks and career examples are drafts. An ECG counsellor should review them.
- An automated WCAG 2.2 AA audit (axe) passes on every screen except one overlapping map cluster on phones. Not yet tested with a real screen reader, on physical phones or against a hosted Supabase project.

Map boundaries: URA via data.gov.sg. Rail: © OpenStreetMap contributors (ODbL).
