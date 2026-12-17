# Resource Hub 2.1.0

## Updated
- Updated Supabase browser SDK from 2.45.4 to 2.120.1, pinned to a specific stable release.
- Added a jsDelivr-to-unpkg fallback for the main login page and Admin dashboard. Auth initialization now waits for the fallback SDK instead of racing it.
- Reworked Admin dashboard initialization, session refresh, profile-role verification, request timeouts, status handling, and discovery-feed rendering.
- Validated discovery-feed URLs as HTTPS before rendering links.
- Added baseline security headers to Worker responses and bounded the Supabase identity/profile verification requests.
- Updated the Cloudflare Workers compatibility date to 2026-12-18 and declared Node.js 22+ for local tooling.
- Extended regression tests to verify security headers.

## Verified locally
- `npm test` passes: file-link checks, synchronization tests, and Worker route/security tests.
- `npm run build` passes. It prints a configuration warning when local Supabase variables are absent; configure them as Cloudflare Worker variables before deployment.
- JavaScript syntax checks pass for project `.js` and `.mjs` files, plus the Admin page inline JavaScript.
- ZIP is packaged as one top-level `RESOURCE-HUB/` folder; no nested project folder and no `dist/` directory.

## Remaining constraints
- Cloudflare KV is eventually consistent and has no atomic compare-and-set lock. This release does not claim distributed locking across Worker isolates. Avoid overlapping scheduled and manual runs.
- Public-source coverage depends on what the upstream provider publishes and permits. This code cannot recover restricted or unavailable PDFs.
- A local test suite cannot verify the user's Cloudflare account bindings, Supabase policies, deployed secrets, or live domain. Those must be checked after deployment.
