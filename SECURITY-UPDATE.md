# Resource Hub security and profile update

## Included
- Profile editor for signed-in users: users can update their display name.
- Account role is shown in the sidebar and profile dialog (Member / Admin).
- The browser never sends a role value when saving a profile.
- Supabase SQL creates a member profile automatically at signup.
- Supabase RLS limits profile reads, own-profile edits, resource submissions, and admin moderation.
- A database trigger blocks users from changing their own role or another user's role.
- Cloudflare Worker continues to serve Supabase URL + anon/publishable key only; secret/service-role keys are rejected.

## Required Supabase action
1. Open Supabase Dashboard → SQL Editor.
2. Run the complete `schema.sql` file.
3. Confirm RLS is enabled on `profiles` and `resources`.
4. Create your first administrator only after that account has registered. In SQL Editor, run (replace the email):

```sql
update public.profiles p
set role = 'admin'
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('YOUR_ADMIN_EMAIL');
```

Do not expose the Supabase `service_role` / `sb_secret_` key in frontend code, GitHub, Cloudflare public variables, or `config.js`. The site needs only the publishable/anon key. Keep any service-role key server-side only.

## Admin dashboard and moderation
- Community submissions are inserted into Supabase `resources` as `pending` and are attributed to the signed-in user.
- Approved resources are loaded from Supabase and are visible to visitors under the public-read-approved policy.
- The Admin dashboard checks the signed-in user's `profiles.role` and displays moderation controls only for `admin`.
- Approve/reject actions update the shared Supabase row and record `reviewed_by` and `reviewed_at`.
- UI checks are only a convenience. Supabase RLS is the actual authorization boundary; a Member cannot read the full queue or change moderation status by calling the API directly.
- The sync dashboard checks the Supabase Admin role before showing its controls. The Worker independently validates the Supabase access token and Admin role before starting a manual batch. Manual sync uses the signed-in Supabase access token; the Worker independently verifies the account and Admin role.

## Deployment reminder
After updating the repository, deploy the Worker and static assets together. Run the complete `schema.sql` in Supabase SQL Editor if it has not already been applied. No `SYNC_TOKEN` is required; configure only the Supabase URL, publishable key, and KV binding.


## 2.1.0 hardening
- Added `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy` to Worker responses.
- Added bounded timeouts to Supabase identity and role verification requests.
- Admin feed links are now accepted only when they resolve to HTTPS URLs, and text is HTML-escaped before rendering.
- The Admin page refreshes the Supabase session before checking the profile role and before invoking the protected endpoint.
