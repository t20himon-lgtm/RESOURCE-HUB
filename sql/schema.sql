-- LevelUp: accounts, roles and community resources.
-- Run the WHOLE file in the Supabase SQL editor (safe to re-run), then run papers.sql.
-- Afterwards promote your own account with make-admin.sql.

create extension if not exists pgcrypto;

do $$ begin
  create type public.resource_status as enum ('pending', 'approved', 'rejected', 'removed');
exception when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'member' check (role in ('member','admin')),
  created_at timestamptz not null default now()
);

-- Normalize existing installations to exactly two roles: member and admin.
-- This also migrates existing learner accounts to member.
alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role = 'member' where role = 'learner';
alter table public.profiles alter column role set default 'member';
alter table public.profiles
  add constraint profiles_role_check check (role in ('member', 'admin'));

create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid references auth.users(id) on delete set null,
  title text not null check (char_length(title) between 3 and 180),
  board text not null,
  qualification text not null,
  subject text not null,
  resource_type text not null,
  url text not null,
  description text,
  status public.resource_status not null default 'pending',
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint valid_http_url check (url ~* '^https?://')
);

alter table public.profiles enable row level security;
alter table public.resources enable row level security;

-- security definer bypasses RLS, so the admin check cannot recurse into profiles' own policy.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

-- Users may read their own profile. Admins can read all profiles.
drop policy if exists "profile self or admin read" on public.profiles;
create policy "profile self or admin read" on public.profiles
for select to authenticated
using (id = auth.uid() or public.is_admin());

-- Users can create their own member profile only. Role is fixed to member.
drop policy if exists "create own member profile" on public.profiles;
create policy "create own member profile" on public.profiles
for insert to authenticated
with check (id = auth.uid() and role = 'member');

-- Public visitors see only approved resources.
drop policy if exists "public read approved resources" on public.resources;
create policy "public read approved resources" on public.resources
for select to anon, authenticated
using (status = 'approved');

-- Authenticated members may see their own submissions, including pending/rejected.
drop policy if exists "submitter reads own resources" on public.resources;
create policy "submitter reads own resources" on public.resources
for select to authenticated
using (submitted_by = auth.uid());

-- Authenticated users may submit resources, always pending and attributed to themselves.
drop policy if exists "authenticated submit pending resource" on public.resources;
create policy "authenticated submit pending resource" on public.resources
for insert to authenticated
with check (submitted_by = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null);

-- Admins must be able to see pending submissions in order to review them.
drop policy if exists "admins read all resources" on public.resources;
create policy "admins read all resources" on public.resources
for select to authenticated
using (public.is_admin());

-- Only an admin profile may update moderation state.
drop policy if exists "admins moderate resources" on public.resources;
create policy "admins moderate resources" on public.resources
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

-- IMPORTANT:
-- Create the first admin profile using the Supabase SQL editor / trusted server-side
-- process after the user account exists. Never expose the service_role key.
-- Example (replace with the real auth user UUID):
-- insert into public.profiles (id, display_name, role)
-- values ('00000000-0000-0000-0000-000000000000', 'Site administrator', 'admin')
-- on conflict (id) do update set role = 'admin';
--
-- In production, consider moving role authority to app_metadata set with the
-- Supabase Admin API and tightening policies accordingly. Never trust user-editable
-- user_metadata or client-side role values for admin authorization.

-- ---------------------------------------------------------------------------
-- SECURITY HARDENING + PROFILE EDITING (safe to re-run)
-- Run this whole file in the Supabase SQL Editor.
-- ---------------------------------------------------------------------------

-- Keep admin checks independent of profile RLS and fully qualify auth.uid().
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
  );
$$;

-- Create a member profile automatically for every new Auth account.
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)), 60),
    'member'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute function public.handle_new_user_profile();

-- Prevent a normal user from promoting themselves or changing another user's role.
-- Role changes are allowed only for an authenticated admin or trusted SQL/service-role work.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'Profile identity cannot be changed';
  end if;

  if new.role is distinct from old.role
     and (auth.uid() is not null and not public.is_admin()) then
    raise exception 'Only an administrator can change account roles';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_profile_role_before_update on public.profiles;
create trigger protect_profile_role_before_update
before update on public.profiles
for each row execute function public.protect_profile_role();

-- Users can edit their own profile row; the trigger above keeps their role immutable.
-- Admins can update profiles for account administration.
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles
for update to authenticated
using (id = (select auth.uid()) or public.is_admin())
with check (id = (select auth.uid()) or public.is_admin());

-- Keep profile insertion limited to the account owner and member role.
drop policy if exists "create own member profile" on public.profiles;
create policy "create own member profile" on public.profiles
for insert to authenticated
with check (id = (select auth.uid()) and role = 'member');

-- Ensure RLS remains enabled on every table holding user-generated content.
alter table public.profiles enable row level security;
alter table public.resources enable row level security;

-- Do not grant anonymous access to profile rows or moderation writes.
revoke all on public.profiles from anon;
revoke all on public.resources from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.resources to authenticated;
grant select on public.resources to anon;

-- ---------------------------------------------------------------------------
-- BACK-FILL + PERMISSIONS (safe to re-run)
-- ---------------------------------------------------------------------------

-- Accounts created before the signup trigger existed have no profile row, which makes the
-- admin dashboard report "no profile / not an admin". Create the missing member profiles.
insert into public.profiles (id, display_name, role)
select u.id,
       left(coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1)), 60),
       'member'
from auth.users u
on conflict (id) do nothing;

-- is_admin() is only needed by signed-in users (RLS policies); keep it off the public API surface.
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- PROFILE CUSTOMISATION (safe to re-run)
-- Adds the optional fields shown in "Customise profile". If you skip this block the site still works:
-- those settings are then kept in the visitor's browser instead of the database.
-- Users can edit only their own row (policy above); role stays protected by the trigger.
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists bio text,
  add column if not exists avatar_color text,
  add column if not exists avatar_emoji text,
  add column if not exists study_level text,
  add column if not exists exam_board text,
  add column if not exists subjects text[] not null default '{}',
  add column if not exists exam_date date,
  add column if not exists accent text;

alter table public.profiles drop constraint if exists profiles_display_name_len;
alter table public.profiles add constraint profiles_display_name_len
  check (display_name is null or char_length(display_name) between 1 and 60);
alter table public.profiles drop constraint if exists profiles_bio_len;
alter table public.profiles add constraint profiles_bio_len
  check (bio is null or char_length(bio) <= 160);
alter table public.profiles drop constraint if exists profiles_colors_hex;
alter table public.profiles add constraint profiles_colors_hex
  check ((avatar_color is null or avatar_color ~ '^#[0-9a-fA-F]{6}$') and (accent is null or accent ~ '^#[0-9a-fA-F]{6}$'));
alter table public.profiles drop constraint if exists profiles_emoji_len;
alter table public.profiles add constraint profiles_emoji_len
  check (avatar_emoji is null or char_length(avatar_emoji) <= 8);
alter table public.profiles drop constraint if exists profiles_study_level_valid;
alter table public.profiles add constraint profiles_study_level_valid
  check (study_level is null or study_level in ('IGCSE','O Level','AS Level','A Level','IB Diploma','AP'));
alter table public.profiles drop constraint if exists profiles_exam_board_valid;
alter table public.profiles add constraint profiles_exam_board_valid
  check (exam_board is null or exam_board in ('caie','edexcel','oxfordaqa','ib','ap','uk'));
alter table public.profiles drop constraint if exists profiles_subjects_max;
alter table public.profiles add constraint profiles_subjects_max
  check (cardinality(subjects) <= 6);
