# Login setup (Google + email/password)

1. Create a project at supabase.com. In SQL Editor, run `schema.sql`.
2. Copy the Project URL and anon/publishable key from Project Settings > API.
   - Local testing: copy `config.example.js` to `config.js` and paste them there (`config.js` is gitignored).
   - Cloudflare Pages: add them as environment variables (see below). Never commit them.
3. Authentication > Providers: keep Email on. Turn on Google.
4. In Google Cloud Console, create an OAuth client (Web application). Add the callback URL shown on Supabase's Google provider page as an authorised redirect URI. Paste the client ID and secret into Supabase (not into this code).
5. Authentication > URL Configuration: set Site URL to your live site address (e.g. `https://YOUR-PROJECT.pages.dev/`) and add it to Redirect URLs. For local testing also add your Live Server address.
6. Open the site over http/https. Google login does not work from a double-clicked file.

Accounts and community submissions are shared through Supabase. Study planner tasks remain local to each browser. The Admin review dashboard reads the shared moderation queue from Supabase.

# Past-paper database

1. Supabase > SQL Editor: run `schema.sql`, then run `papers.sql`. The second file creates the official paper-link table used by the Past papers search and Browse views.
2. Make yourself admin (see the `profiles` insert at the bottom of `schema.sql`).
3. Sign in on the site > Past papers. An **Admin: add papers** panel appears for admins only.
4. Bulk add: choose a CSV (start with `papers-seed.csv`) and press **Import CSV**.
   Columns: board, qualification, subject, syllabus_code, year, session, paper_code, doc_type, title, url, notes.
   - board: caie, edexcel, oxfordaqa, ib, ap, uk
   - qualification: IGCSE, O Level, AS Level, A Level, IB Diploma, AP
   - session: Feb/Mar, May/Jun, Oct/Nov, Specimen, Other
   - doc_type: question_paper, mark_scheme, examiner_report, insert, grade_thresholds, specimen, answer_booklet, other
5. Only add links to files the exam board itself publishes. The database stores links, never the papers.

# Deploy on Cloudflare Workers

1. Push this folder to GitHub (public is fine: no keys are in the repo).
2. Cloudflare > Workers & Pages > connect the repo. Keep `name` in `wrangler.jsonc` equal to your Worker name.
3. Deploy command: `npx wrangler deploy` (the build runs automatically via `wrangler.jsonc`).
4. Worker > Settings > Variables and secrets (available because `worker.js` exists): add
   - `SUPABASE_URL` = your Project URL
   - `SUPABASE_ANON_KEY` = your anon / publishable key
5. Add your `*.workers.dev` address to Supabase Authentication > URL Configuration (Site URL and Redirect URLs).

`worker.js` serves `/config.js` from those variables at request time.

## Important: the anon key is public by design
Any browser-based Supabase app sends the anon key to every visitor, so it can be
read in dev tools no matter where it is hosted. Hiding it from GitHub keeps it out of
scrapers and history, but real protection comes from Row Level Security (already in
`schema.sql`). Never use the `service_role` key in this project.
