# Setup & deployment

## 1. Supabase (accounts, roles, data)

1. Create a project at supabase.com.
2. **SQL Editor** → run `sql/schema.sql` (whole file), then `sql/papers.sql`. Both are safe to re-run.
   `schema.sql` also back-fills a profile row for any account that already existed.
3. **Authentication → Providers**: keep *Email* on; enable *Google* if you want Google sign-in
   (add the callback URL Supabase shows to your Google OAuth client; never paste secrets into this code).
4. **Authentication → URL Configuration**: set *Site URL* to your live address
   (e.g. `https://resource-hub.YOUR-NAME.workers.dev/`) and add it to *Redirect URLs*.
   For local work also add `http://localhost:8787/`.
5. **Project Settings → API**: copy the *Project URL* and the **publishable / anon** key.
   Never use a `service_role` or `sb_secret_` key anywhere in this project.

### Profile customisation (optional but recommended)
`sql/schema.sql` ends with a *profile customisation* block that adds bio, avatar, level, board, subjects, exam date and accent columns.
Re-run the whole file after updating. If you skip it, everything still works but those settings are saved only in each visitor's browser.

### Make yourself admin
Sign up on the site and confirm the email, then edit the email in `sql/make-admin.sql` and run it in the SQL editor.
Roles can only be changed from the SQL editor or by an existing admin; the site never accepts a role from the browser.

## 2. Cloudflare Worker

1. Create a KV namespace (Storage & Databases → KV) and put its id in `wrangler.jsonc` → `kv_namespaces[0].id`.
2. Push the repo to GitHub and connect it under Workers & Pages (or run `npx wrangler deploy` locally).
   Keep `name` in `wrangler.jsonc` equal to the Worker's name. Deploy command: `npx wrangler deploy`.
3. Worker → **Settings → Variables and Secrets**, add:

   | Name | Value |
   |------|-------|
   | `SUPABASE_URL` | your Project URL (https) |
   | `SUPABASE_ANON_KEY` | the publishable / anon key only |
   | `SYNC_BUDGET` | optional, default 36 (hard maximum 45) |

   The `PAPA_KV` binding comes from `wrangler.jsonc`.
4. Redeploy after changing variables, then open `/admin`.

## 3. Check it works

- `/api/health` should return `{"kv":true,"supabaseUrl":true,"supabaseKey":true}`.
- Sign in at `/admin` with the admin account. The dashboard shows three green health chips.
- **Run one sync batch** takes up to about a minute. The first pass creates a baseline, so the discovery feed fills up on later passes.

## Troubleshooting (admin dashboard)

| What you see | Cause / fix |
|--------------|-------------|
| Page loops or "too many redirects" | Old config. `wrangler.jsonc` must have `assets.html_handling: "none"` (`npm run build` checks this). |
| "Login is not configured" | `SUPABASE_URL` / `SUPABASE_ANON_KEY` missing in Worker variables, or not redeployed. |
| "No profile found" | Run `sql/schema.sql` (it back-fills profiles), then `sql/make-admin.sql`. |
| "Admin access required" | The account's `profiles.role` is `member`. Run `sql/make-admin.sql`. |
| Health chip ✗ KV | KV namespace id in `wrangler.jsonc` is wrong or the namespace was deleted. |
| Sync batch returns errors | Usually PapaCambridge rate limiting or being unreachable; the next run resumes where it stopped. |
| "The login library could not load" | An ad/privacy blocker or network issue is blocking jsDelivr, unpkg and cdnjs. |

## Local development

`npm run dev` serves the site and Worker together using `.dev.vars` (copy from `.dev.vars.example`).
Opening `index.html` as a file does **not** work: login, `/api/*` and `/config.js` need the Worker.
