# LevelUp — International Exam Resources Hub

A study hub for international exam boards (Cambridge CAIE first, plus Edexcel, OxfordAQA, IB, AP and UK boards).
It runs as a single **Cloudflare Worker** that serves the website, a small API and a scheduled sync, with
**Supabase** for accounts, roles, community submissions and the official paper-link database.

## What's inside

| Area | What it does |
|------|--------------|
| Past papers | Cambridge finder (subject → year/series → Question paper + Mark scheme, plus a **Specimen papers** section per subject), browse by board, official portals, searchable paper-link database |
| Resources & community | Curated links, resource submissions with admin approve/reject |
| Study tools | Study planner and weighted grade calculator (saved in the browser) |
| Accounts | Email/password + Google sign-in, Member / Admin roles, **customisable profile** (avatar colour/emoji, bio, level, board, subjects, exam date and countdown, accent colour) |
| **Admin tools** | Admin-only: moderation queue, paper import (`admin-tools.js`) and the sync dashboard at `/admin`. Members and guests never receive any of it |
| Daily sync | Cron job (every 15 min, budgeted) that records new PapaCambridge subjects / sessions / files |

LevelUp stores **links and metadata only**; it never copies or re-hosts exam PDFs.

## Project layout

```
public/      the website (only this folder is uploaded as static assets)
             admin-tools.js is downloaded only after an admin is verified; profile.js is the profile customiser
src/         Worker code: worker.js (routes + API), sync.mjs (daily sync), papa-parse.mjs
sql/         schema.sql, papers.sql, make-admin.sql  (run in the Supabase SQL editor)
data/        CSV seed data and audit reports
tools/       optional CLI scanners (rate-limited; read their headers before running)
test/        npm test
docs/        sync design notes and coverage reports
wrangler.jsonc  build.mjs  package.json
```

## Quick start

```bash
npm install
cp .dev.vars.example .dev.vars     # add your Supabase URL + publishable key
npm run dev                        # http://localhost:8787  (admins: /admin)
npm test
```

Deploying and configuring Supabase: see **[SETUP.md](SETUP.md)**.

## Routes

- `/` main site · `/admin` admin dashboard (`/admin-sync` still works)
- `/config.js` public Supabase settings generated from Worker variables
- `/api/papa?slug=…` PapaCambridge listing reader · `/api/updates` `/api/directory` `/api/health`
- `POST /api/sync` run one sync batch (needs a Supabase session whose profile role is `admin`)

## Security model

- The browser UI is a convenience; **Row Level Security** in Supabase is the real boundary.
- Roles live in `profiles.role` (`member` or `admin`). A database trigger stops users changing roles.
- The Worker refuses to serve a Supabase **secret / service_role** key, and re-verifies the session and admin role server-side for every manual sync.
- Admin UI is not in the page for members: `app.js` loads `admin-tools.js` only when `profiles.role = 'admin'`, and `/admin` sends signed-in members back to the site.
- Only `public/` is uploaded; SQL, source, data and tests can never be fetched.

## Scope notes

This is an official-source directory, not a mirror of every paper ever published. Availability differs by board,
subject and session, and some resources require school access. The site is independent and not affiliated with any exam board.
KV is eventually consistent, so avoid starting a manual sync at the same moment a scheduled one runs.
