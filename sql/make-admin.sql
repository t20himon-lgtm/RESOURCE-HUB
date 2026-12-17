-- Promote ONE existing account to administrator.
-- 1) Create the account on the site first (sign up, confirm the email).
-- 2) Replace the email below, then run this in the Supabase SQL editor.
--    (The SQL editor runs as a trusted role, so the role-protection trigger allows it.)
update public.profiles p
set role = 'admin'
from auth.users u
where p.id = u.id
  and lower(u.email) = lower('YOUR_ADMIN_EMAIL@example.com');

-- Check the result (should show role = admin):
select u.email, p.role from public.profiles p join auth.users u on u.id = p.id where p.role = 'admin';
