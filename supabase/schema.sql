-- Supabase starter schema for a shared community resource directory.
-- Run in the Supabase SQL editor. Review before production use.

create extension if not exists pgcrypto;

do $$ begin
  create type public.resource_status as enum ('pending', 'approved', 'rejected', 'removed');
exception when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'learner' check (role in ('learner','admin')),
  created_at timestamptz not null default now()
);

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

-- Users can create their own learner profile only. Role is fixed to learner.
drop policy if exists "create own learner profile" on public.profiles;
create policy "create own learner profile" on public.profiles
for insert to authenticated
with check (id = auth.uid() and role = 'learner');

-- Public visitors see only approved resources.
drop policy if exists "public read approved resources" on public.resources;
create policy "public read approved resources" on public.resources
for select to anon, authenticated
using (status = 'approved');

-- Authenticated learners may see their own submissions, including pending/rejected.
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
