-- Individual official past-paper link database for LevelUp.
-- Run AFTER schema.sql. This stores links and metadata, not PDF files.

create table if not exists public.papers (
  id uuid primary key default gen_random_uuid(),
  board text not null check (board in ('caie','edexcel','oxfordaqa','ib','ap','uk')),
  qualification text not null check (qualification in ('IGCSE','O Level','AS Level','A Level','IB Diploma','AP')),
  subject text not null check (char_length(subject) between 2 and 120),
  syllabus_code text,
  year integer not null check (year between 1980 and 2100),
  session text not null check (session in ('Feb/Mar','May/Jun','Oct/Nov','Specimen','Other')),
  paper_code text,
  doc_type text not null check (doc_type in ('question_paper','mark_scheme','examiner_report','insert','grade_thresholds','specimen','answer_booklet','other')),
  title text not null check (char_length(title) between 3 and 240),
  url text not null unique,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint papers_official_https_url check (
    (board = 'caie' and url ~* '^https://([a-z0-9-]+\.)*cambridgeinternational\.org(/|$)') or
    (board = 'edexcel' and url ~* '^https://([a-z0-9-]+\.)*pearson\.com(/|$)') or
    (board = 'oxfordaqa' and url ~* '^https://([a-z0-9-]+\.)*oxfordaqa\.com(/|$)') or
    (board = 'ib' and url ~* '^https://([a-z0-9-]+\.)*ibo\.org(/|$)') or
    (board = 'ap' and url ~* '^https://([a-z0-9-]+\.)*collegeboard\.org(/|$)') or
    (board = 'uk' and url ~* '^https://([a-z0-9-]+\.)*(aqa\.org\.uk|ocr\.org\.uk|wjec\.co\.uk|ccea\.org\.uk)(/|$)')
  )
);


-- Safe upgrade path when a papers table was created manually or by an older version.
alter table public.papers add column if not exists notes text;
alter table public.papers add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.papers add column if not exists created_at timestamptz not null default now();

-- Keep the allowed document types in sync with the application, including printed answer booklets.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.papers'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%doc_type%'
  loop
    execute format('alter table public.papers drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.papers add constraint papers_doc_type_check
  check (doc_type in ('question_paper','mark_scheme','examiner_report','insert','grade_thresholds','specimen','answer_booklet','other'));

create unique index if not exists papers_url_unique_idx on public.papers (url);

create index if not exists papers_browse_idx
  on public.papers (board, qualification, subject, year desc, session);
create index if not exists papers_code_idx on public.papers (syllabus_code);

alter table public.papers enable row level security;

drop policy if exists "public read official papers" on public.papers;
create policy "public read official papers" on public.papers
  for select to anon, authenticated using (true);

drop policy if exists "admins add official papers" on public.papers;
create policy "admins add official papers" on public.papers
  for insert to authenticated
  with check (created_by = auth.uid() and public.is_admin());

drop policy if exists "admins update official papers" on public.papers;
create policy "admins update official papers" on public.papers
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Explicit API privileges; row-level security policies above remain authoritative.
revoke all on public.papers from anon, authenticated;
grant select on public.papers to anon, authenticated;
grant insert, update on public.papers to authenticated;

-- Summaries used by the Browse screen. security_invoker keeps the table's row-level security in force.
create or replace view public.paper_subjects with (security_invoker = true) as
  select board, qualification, subject, syllabus_code, count(*)::int as files
  from public.papers group by board, qualification, subject, syllabus_code;

create or replace view public.paper_series with (security_invoker = true) as
  select board, qualification, subject, year, session, count(*)::int as files
  from public.papers group by board, qualification, subject, year, session;

revoke all on public.paper_subjects, public.paper_series from anon, authenticated;
grant select on public.paper_subjects, public.paper_series to anon, authenticated;
