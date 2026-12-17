# Changelog

## 3.0.0 — full refine

### Fixed
- **Admin dashboard never loaded.** Cloudflare's default HTML handling redirected `/admin-sync.html` → `/admin-sync`,
  and the Worker re-fetched the `.html` file, causing an endless redirect loop. Assets now use `html_handling: "none"` and
  the Worker routes `/`, `/admin`, `/admin-sync`, `/admin-sync.html` explicitly. A regression test and a build check guard this.
- Admin page showed a confusing "Auth session missing" error for signed-out visitors (it called `refreshSession()` with no session).
  It now shows a sign-in form.
- Manual sync batches were aborted by a 15-second client timeout; batches now get 120 s.
- Admin role was fetched two or three times per page load from different scripts and could flicker Member → Admin.
  `auth.js` loads the profile once and publishes it; other scripts reuse it.
- Accounts created before the signup trigger had no `profiles` row and could never be admins. `schema.sql` back-fills them.
- Pages raced the Supabase SDK on load. A shared `supabase-loader.js` (jsDelivr → unpkg → cdnjs) exposes `levelupSdk`;
  `auth.js` exposes `levelupReady`.
- Upstream `/api/papa` requests now time out after 12 s.

### Changed
- New layout: `public/` (only this is uploaded), `src/`, `sql/`, `data/`, `tools/`, `test/`, `docs/`.
  The asset allowlist and `.assetsignore` workaround are no longer needed.
- Admin dashboard split into `admin.html` / `admin.css` / `admin.js`; added health chips, "Run until pass complete",
  Stop button, sign-out and clear gate messages. Page is `noindex`.
- New `/api/health`, `sql/make-admin.sql`, `.dev.vars.example`, `SETUP.md`.
- Docs consolidated (README, SETUP, CHANGELOG); old fix reports removed.
- `is_admin()` is no longer executable by anonymous API callers.

### Unchanged
Features, data, Supabase schema/RLS model, sync algorithm and budgets, and the metadata-only policy.
