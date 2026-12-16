# Login setup (Google + email/password)

1. Create a project at supabase.com. In SQL Editor, run `supabase/schema.sql`.
2. Copy the Project URL and anon/publishable key from Project Settings > API.
   - Local testing: copy `config.example.js` to `config.js` and paste them there (`config.js` is gitignored).
   - Cloudflare Pages: add them as environment variables (see below). Never commit them.
3. Authentication > Providers: keep Email on. Turn on Google.
4. In Google Cloud Console, create an OAuth client (Web application). Add the callback URL shown on Supabase's Google provider page as an authorised redirect URI. Paste the client ID and secret into Supabase (not into this code).
5. Authentication > URL Configuration: set Site URL to your live site address (e.g. `https://YOUR-PROJECT.pages.dev/`) and add it to Redirect URLs. For local testing also add your Live Server address.
6. Open the site over http/https. Google login does not work from a double-clicked file.

Accounts are real once set up. Study tasks, submissions and the admin demo are still stored only in the browser.

# Deploy on Cloudflare (static)

Works for both Workers (static assets) and Pages. The key is injected at **build time**.

1. Push this folder to GitHub (public is fine: no keys are in the repo).
2. Cloudflare dashboard > Workers & Pages > Create > connect the Git repo.
3. Edit `name` in `wrangler.jsonc` so it matches your Worker's name.
4. Build settings:
   - Build command: `node build.mjs`
   - Deploy command: `npx wrangler deploy`
   - (Pages instead of Workers: build output directory `dist`, no deploy command)
5. Add the variables as **build** variables, not runtime ones:
   - Workers: your Worker > Settings > Build > Variables and secrets
   - Pages: Settings > Variables and Secrets
   - `SUPABASE_URL` = your Project URL
   - `SUPABASE_ANON_KEY` = your anon / publishable key
   (Runtime variables are disabled on static-assets Workers; that is expected.)
6. Redeploy. Then add your `*.workers.dev` (or custom) address to Supabase
   Authentication > URL Configuration (Site URL and Redirect URLs).

`build.mjs` writes `dist/config.js` from those variables during the build.

## Important: the anon key is public by design
Any browser-based Supabase app sends the anon key to every visitor, so it can be
read in dev tools no matter where it is hosted. Hiding it from GitHub keeps it out of
scrapers and history, but real protection comes from Row Level Security (already in
`supabase/schema.sql`). Never use the `service_role` key in this project.
