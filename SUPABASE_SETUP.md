# Optional Supabase setup

The current ZIP works as a static local demo without Supabase. To enable shared accounts and community submissions:

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the SQL Editor.
3. Enable Email authentication in Supabase Auth.
4. Create your first user account.
5. In the SQL Editor, insert that user's UUID into `public.profiles` with `role = 'admin'` (template at the bottom of `schema.sql`).
6. Build the production frontend integration using the Supabase project URL and anon/publishable key.
7. Never place the `service_role` key in browser code.
8. Test as anonymous, learner and admin users. Confirm that public users can only read approved resources and that learners cannot change roles or moderation status.

The static demo does not yet connect to Supabase. The SQL file is a secure starting point, not a claim that cloud authentication is already wired into this front end.
