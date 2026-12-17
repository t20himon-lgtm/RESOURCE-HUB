# Changelog

## 3.1.0

### Added
- **Specimen papers from PapaCambridge.** Every subject page now has a *Specimen papers* section (chips per specimen set,
  plus **Show all** to list the newest sets in one go). Specimen papers and specimen mark schemes are now recognised
  separately (`_sp_` / `_sm_` files) and appear on the same paper row. Specimen sets no longer clutter the exam-year list
  and have their own previous/next navigation.
- **Profile customisation** (`public/profile.js`): avatar colour and emoji, short bio, qualification, main board,
  up to six subjects, exam date with a countdown, and an accent colour that re-themes buttons and highlights with a live
  preview. The Overview page shows a personal strip with one-tap subject shortcuts into the paper finder.
  Settings are stored in Supabase (new columns, see the end of `sql/schema.sql`) and fall back to the browser when the
  columns have not been added yet.
- Tests: `test/test-finder.mjs` (specimen parsing) and `test/test-admin-gate.mjs` (members never receive admin UI).

### Changed
- **Admin UI removed for members.** The Admin review menu item, moderation page, paper-import panel and sync link are no
  longer in the page markup. They live in `public/admin-tools.js`, which `app.js` downloads only for a verified admin and
  which is torn down again on sign-out. `/admin` sends signed-in non-admins back to the site. Public wording no longer
  mentions administrators.
- `app.js` is now limited to public features; `paperdb.js` exposes `window.LevelupPapers` for the admin tools.
- Profile dialog rebuilt with three tabs (About you, Study goals, Look & feel); the role field is gone.

### Fixed
- The resource submission form looked for a `type="submit"` button that did not exist, so the button was never disabled
  while sending.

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
