# Login setup (Google + email/password)

1. Create a project at supabase.com. In SQL Editor, run `supabase/schema.sql`.
2. Copy the Project URL and anon/publishable key into `config.js`.
3. Authentication > Providers: keep Email on. Turn on Google.
4. In Google Cloud Console, create an OAuth client (Web application). Add the callback URL shown on Supabase's Google provider page as an authorised redirect URI. Paste the client ID and secret into Supabase (not into this code).
5. Authentication > URL Configuration: set Site URL to your live site address (e.g. `https://USERNAME.github.io/REPO/`) and add it to Redirect URLs. For local testing also add your Live Server address.
6. Open the site over http/https. Google login does not work from a double-clicked file.

Accounts are real once set up. Study tasks, submissions and the admin demo are still stored only in the browser.

# Put it on GitHub (public)

1. github.com > New repository > choose **Public** > Create.
2. "uploading an existing file" > drag in everything inside this folder > Commit.
3. Already private? Settings > General > Danger Zone > Change visibility > Public.
4. Live site: Settings > Pages > Deploy from a branch > `main` / root > Save.
