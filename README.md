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
- Admin moderation demo (approve/reject queue).
- Responsive desktop and mobile layout.
- Supabase SQL starter schema and setup notes.

## PapaCambridge subject directory

`papacambridge-data.js` lists every CAIE subject and syllabus code (AS & A Level, IGCSE, O Level) with the page slug on pastpapers.papacambridge.com, taken from that site's own index pages. `papacambridge.js` renders it at the top of the Past papers page (level tabs + search), and Browse > CAIE > subject adds an "Open on PapaCambridge" link. PapaCambridge is a third-party site, so these links are kept separate from the official-source database, which still only accepts exam-board URLs. Picking a subject shows its years, then the paper types (question papers, mark schemes, inserts, grade thresholds, examiner reports), then each paper with **View PDF** (PapaCambridge's viewer page) and **Download** (PapaCambridge's own download link). The browser can't read PapaCambridge directly, so `worker.js` exposes `/api/papa?slug=...`, which fetches that one PapaCambridge listing page (fixed host, slug-validated, cached 1 hour) and `papa-parse.mjs` turns it into JSON. It needs the Worker, so it works on the deployed site or with `npx wrangler dev`, not by opening index.html as a file; without it the page falls back to a link. LevelUp never copies or re-hosts the PDFs. The board row covers CAIE (full drill-down, every subject and every year PapaCambridge lists), Pre-U (subjects loaded live from PapaCambridge's Pre-U page), and AQA, Pearson Edexcel, OCR, WJEC, CCEA, IB and SQA, which link to each board's area on Papafy because PapaCambridge now serves those boards from there. Subjects PapaCambridge marks "No Content Available" are shown greyed out. To refresh, re-read the three index pages and regenerate the data file.

## Past-paper browse + bulk import

- `supabase/papers.sql` creates the `papers` table, RLS and the two small views the Browse tabs use. Run it after `schema.sql`.
- **Browse** (Past papers page): board > qualification > subject > year > table with QP / MS / SF / ER links.
- Bulk add: `node tools/urls-to-csv.mjs urls.txt --level "A Level" > out.csv`, then paste `out.csv` into Admin > Import CSV.
- `node tools/fetch-official.mjs --contact you@example.com > cambridge.csv` reads Cambridge's own public subject pages (all IGCSE, O Level, AS & A Level) and writes every file Cambridge lists there. Run it on your computer, slowly; it checks robots.txt. Only publicly listed files appear, so older papers Cambridge does not publish are not included. Check Cambridge's website terms first.
- The library only fills with links you add. Use links to files the board publishes.

## Important scope and accuracy notes

This is an official-source directory, not a mirror of every paper ever published. It cannot guarantee that every subject, year, session or paper is publicly available. Examination boards change access rules, and some resources are only available to registered schools or subscribers. The directory does not pretend to index individual years or PDF files. Year, session and paper availability must be checked on each board's official site. The search filters narrow official portals and are not a guarantee that a specific paper exists.

Some board portals are general official entry points rather than direct links to individual papers. In particular, Cambridge School Support Hub access may require school credentials. The public Cambridge qualification page is included as an official starting point.

## Demo storage and security

The study planner and submissions are stored in the current browser's `localStorage`. This is suitable only for trying the interface on one device. It does not sync between users or browsers.

The Admin Review page is intentionally labelled **Demo mode**. Anyone who can access this browser can use its demo moderation controls. Do not deploy this as real moderation or add a client-side admin password. For a public deployment, configure Supabase Auth, server-side role assignment, and Row Level Security using `supabase/schema.sql`. The trusted admin role must be assigned only by a trusted administrator/service role, never by a public signup form or client code.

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
