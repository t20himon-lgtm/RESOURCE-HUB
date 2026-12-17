# LevelUp — International Exam Resources Hub

A responsive, no-build static web application for a multi-board study resource directory, with Cambridge International (CAIE) prioritised.

## Run locally

1. Extract the ZIP.
2. Open `index.html` in a modern browser, or serve the folder with VS Code Live Server.
3. For login, copy `config.example.js` to `config.js` and add your Supabase values (gitignored). See SUPABASE_SETUP.md, which also covers Cloudflare Pages deployment.

## Included

- Overview dashboard and board directory.
- Searchable past-paper link database (Supabase) with admin add/CSV import, plus the portal directory with instant keyword search and board, qualification, subject and resource-type filters.
- Searchable Cambridge syllabus-code keywords for common subjects (including 9709, 9702 and 9618).
- SEO metadata, social sharing metadata, accessible filter labels and WebSite structured data.
- Search-engine-readable guidance explaining the official-source directory model.
- CAIE-first ordering and official source links.
- Resource library landing page.
- Browser-local study planner.
- Weighted component percentage calculator.
- Community resource submission form.
- Supabase-backed Admin moderation (approve/reject queue) with Member/Admin roles.
- Responsive desktop and mobile layout.
- Supabase SQL starter schema and setup notes.

## Past paper finder (Cambridge)

The Past papers page opens on a single search box. Type a subject or code (for example 9709, maths, cs), optionally narrow by qualification, then pick a year and exam series. Each paper shows its Question paper and Mark scheme side by side (tap the name to view, ↓ to download), with Newer/Older session buttons and a Recently opened list saved in this browser. The finder lives in `papacambridge.js`; styles are the `pf-` block at the end of `styles.css`.

## Daily sync

A Cron-triggered job in the Worker checks PapaCambridge daily for new subjects, sessions and files and shows them in a "New on PapaCambridge" list. See `SYNC-SYSTEM.md` for setup (needs a KV namespace) and limits.

## PapaCambridge subject directory

`papacambridge-data.js` lists 357 CAIE subject entries (AS & A Level 114, IGCSE 148, O Level 58 and Pre-U 37) with their third-party page slugs. `subject-catalogue.csv` and `missing-subjects.csv` provide a spreadsheet audit against the official individual-paper seed. `papacambridge.js` renders it at the top of the Past papers page (level tabs + search), and Browse > CAIE > subject adds an "Open on PapaCambridge" link. PapaCambridge is a third-party site, so these links are kept separate from the official-source database, which still only accepts exam-board URLs. Picking a subject shows its years, then the paper types (question papers, mark schemes, inserts, grade thresholds, examiner reports), then each paper with **View PDF** (PapaCambridge's viewer page) and **Download** (PapaCambridge's own download link). The browser can't read PapaCambridge directly, so `worker.js` exposes `/api/papa?slug=...`, which fetches that one PapaCambridge listing page (fixed host, slug-validated, cached 1 hour) and `papa-parse.mjs` turns it into JSON. It needs the Worker, so it works on the deployed site or with `npx wrangler dev`, not by opening index.html as a file; without it the page falls back to a link. LevelUp never copies or re-hosts the PDFs. Subjects PapaCambridge marks "No Content Available" are shown greyed out. To refresh, re-read the three index pages and regenerate the data file.

## Past-paper browse + bulk import

- `papers.sql` creates the `papers` table, indexes and row-level security policies. Run it after `schema.sql`.
- **Browse** (Past papers page): board > qualification > subject > year > table with QP / MS / SF / ER links.
- Bulk add: prepare a CSV using the documented columns, then paste it into Admin > Import CSV. The starter `papers-seed.csv` contains only verified official links included with this project; it is not a complete archive. See `PAPER-COVERAGE-AUDIT.md` for exact counts and gaps.
- `node audit-seed.mjs` regenerates the subject and missing-seed CSV reports.
- `node check-cambridge.mjs 9709` or `node check-cambridge.mjs alevel` checks the third-party listing for a selected code/level.
- `node coverage.mjs 9709 9702 9618` writes a session-level coverage CSV. The scanners are rate-limited, check robots.txt and should only be run where the source site permits automated access.
- The library only fills with links you add. Use links to files the board publishes.

## Important scope and accuracy notes

This is an official-source directory, not a mirror of every paper ever published. It cannot guarantee that every subject, year, session or paper is publicly available. Examination boards change access rules, and some resources are only available to registered schools or subscribers. The official-source portal directory is not itself a complete catalogue of individual PDFs. The separate paper database stores only individual links that have been added and verified. Year, session and paper availability must be checked on each board's official site; filters do not guarantee that a specific paper exists.

Some board portals are general official entry points rather than direct links to individual papers. In particular, Cambridge School Support Hub access may require school credentials. The public Cambridge qualification page is included as an official starting point.

## Storage and security

The study planner and recently opened paper list are stored in the current browser's `localStorage`; these preferences do not sync between devices. Account profiles, community submissions, moderation status and the individual-paper link database are shared through Supabase when configured.

The Admin Review page is protected by Supabase authentication and Row Level Security. The browser UI is not the security boundary: database policies enforce who can read pending submissions and approve/reject them. New accounts receive the `member` role; assign the first `admin` role only through the Supabase SQL editor or another trusted server-side process. Never accept role changes from public signup forms or expose a service-role/secret key.

## Board coverage

- Cambridge International (CAIE) — primary focus.
- Pearson Edexcel.
- OxfordAQA.
- International Baccalaureate (IB).
- College Board Advanced Placement (AP).
- UK boards: AQA, OCR, WJEC and CCEA.

The site is independent and is not affiliated with or endorsed by any examination board. Board names and marks belong to their respective owners.


## SEO deployment checklist

The project includes a descriptive page title, meta description, robots directive, Open Graph/Twitter metadata, semantic headings, crawlable explanatory copy, descriptive official-source links and basic Schema.org `WebSite` JSON-LD. It deliberately does not include a fabricated canonical URL or sitemap URL because the production domain has not been supplied.

Before launch on your real domain:

1. Add a canonical URL using the final HTTPS domain to each indexable page.
2. Create `robots.txt` and an absolute-URL `sitemap.xml` for the deployed domain, then submit the sitemap in Google Search Console and Bing Webmaster Tools.
3. If you later create individual subject or paper pages, give each page unique, accurate text and metadata. Only index pages that contain useful, verified resource information; do not generate thin pages for years or papers that are not actually available.
4. Test the deployed pages with Google Search Console URL Inspection, PageSpeed Insights and the Schema Markup Validator. Search ranking and indexing cannot be guaranteed by code alone.


## Official Cambridge links in the subject flow

For 14 commonly used AS & A Level subjects, the subject view also provides a direct link to the official Cambridge past-paper/resource page. These pages expose only a public selection; additional resources may require School Support Hub access.

## Full Cambridge catalogue and PDF-link audit

The bundled subject directory contains 323 subject/code rows (322 distinct syllabus-code strings) across the three directory groups currently represented: AS & A Level, IGCSE and O Level. It is not a complete inventory of every Cambridge programme (for example, Primary and Lower Secondary are not represented in this provider-derived catalogue).

To scan every subject and session listed in the bundled catalogue, run:

```bash
node scan-all-cambridge.mjs
```

This checks the provider's `robots.txt`, uses a conservative delay, and writes `all-subject-scan.csv`, `all-pdf-links.csv`, and `ALL-SUBJECT-SCAN-SUMMARY.txt`. Then validate discovered PDF URLs without downloading the files:

```bash
node verify-pdf-links.mjs
```

This writes `all-pdf-validation.csv` with HTTP status and PDF-signature checks. The scan is metadata-only; it does not download, copy, or re-host copyrighted exam PDFs. If automated access is disallowed, unavailable, or rate-limited, the scan stops. Run only where the source's current terms permit automated requests.

The offline seed audit is in `seed-paper-audit.csv`. It reports what is actually in `papers-seed.csv`; it must not be interpreted as complete historical coverage.

## Layout

Everything lives in this one folder, with no generated the project root folder. Cloudflare serves only the public asset allowlist from the project root; the Worker blocks source, SQL, CSV, and test files.

- Website: `index.html`, `admin-sync.html`, `styles.css`, `app.js`, `auth.js`, `browse.js`, `papers.js`, `paperdb.js`, `papacambridge.js`, `papacambridge-data.js`, `cambridge-official-pages.js`, `config.example.js`
- Worker: `worker.js`, `sync.mjs`, `papa-parse.mjs`
- Tests and tools: `check-links.mjs` (run `npm run check`), `test-*.mjs`, `audit-seed.mjs`, `check-cambridge.mjs`, `coverage.mjs`, `scan-all-cambridge.mjs`, `verify-pdf-links.mjs`
- Database SQL: `schema.sql`, `papers.sql`
- Data: `*.csv`
- Docs: other `*.md` and `*.txt` files


### Sync reliability notes

- Sync batches use a 36-operation default budget with a hard 45-operation ceiling and reserve capacity for saving progress.
- Temporary subject-page failures keep the cursor in place for retry on the next run. Three consecutive failures are reported and deferred to the next daily pass.
- The sync records provider links and metadata only; it does not guarantee that every Cambridge paper is publicly available.


## Modernisation update (2.1.0)

- Browser Supabase client updated to `@supabase/supabase-js` 2.120.1 (pinned) with a CDN fallback.
- Admin dashboard initialization now has explicit session refresh, role checks, request timeouts, safer feed-link validation, and clearer error states.
- Worker responses now include baseline browser security headers; Supabase user/profile verification has an 8-second timeout.
- Node.js 22 or newer is the supported local tooling baseline.
- The project remains a single-folder deployment; no `dist/` directory is generated.
- Cloudflare KV remains eventually consistent and does not provide atomic distributed locks. This project does not claim cross-isolate mutual exclusion; avoid running overlapping manual and scheduled syncs.
