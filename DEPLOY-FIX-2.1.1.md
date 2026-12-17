# Deployment fix 2.1.1

This patch addresses the Cloudflare deployment log supplied with v2.1.0.

## Changes
- Set Wrangler compatibility_date to 2026-12-17 to avoid the future-date validation error shown in the deployment log.
- Added `.assetsignore` so Git metadata, Wrangler cache, Worker source, scripts, docs, CSV/SQL files and local env files are not uploaded as public static assets.

## Required Cloudflare runtime configuration
In Workers & Pages > resource-hub > Settings > Variables and Secrets, configure:
- `SUPABASE_URL`: your Supabase project URL (HTTPS).
- `SUPABASE_ANON_KEY`: your Supabase publishable/anon key only. Never use a service_role or `sb_secret_` key.
- `PAPA_KV`: keep the existing KV namespace binding.
- `SYNC_BUDGET`: optional; if omitted, the Worker defaults to 36.

The deployment log showed only `PAPA_KV` and `ASSETS` bindings, and the build warned that the two Supabase runtime variables were not configured. Without them, Supabase-powered dashboard login/configuration and manual sync verification will not work.

No Supabase SQL migration is required for the compatibility-date error itself. Keep the existing schema and RLS policies.
