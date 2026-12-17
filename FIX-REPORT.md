# Resource Hub reliability and repair report

## Changes made

- Added a hard 45-operation ceiling to each sync batch. The default `SYNC_BUDGET` is now 36, and five operations are reserved for saving the feed, directory, and progress state.
- Applied the same configured budget to scheduled and admin-triggered sync. The manual endpoint no longer forces a larger batch.
- Added a 12-second timeout to upstream PapaCambridge requests so a slow response does not hold a batch indefinitely.
- Added safe retry behavior for subject-page failures. The cursor stays on a temporarily failing subject for the next run. After three consecutive failures in one daily pass, the subject is deferred and the daily pass continues; retry counts reset on the next daily pass.
- Added the remaining internal budget to the sync report for diagnostics.
- Updated the sync documentation to avoid promising a fixed number of subjects or a fixed daily completion time.
- Kept the root-folder deployment, asset allowlist, Supabase session verification, Member/Admin role model, and metadata-only paper linking.

## Validation

- `node --check` on all JavaScript and module files.
- `npm test` — link checks, sync tests, and Worker route/security tests pass.
- `npm run build` — passes. The warning about missing `SUPABASE_URL` and `SUPABASE_ANON_KEY` is expected in a local build without Cloudflare runtime variables.
- The test suite now includes regressions for transient subject retry and the hard budget ceiling.

## Remaining external limitations

- The sync still depends on PapaCambridge's public page structure, availability, rate limits, and robots policy.
- Cambridge school-only materials and removed/unpublished papers cannot be discovered or made public by this project.
- The parser only enables CAIE. Other exam boards need a verified, permitted source and a separate parser.
- KV is eventually consistent and is not a transactional lock. Avoid manually starting multiple sync batches at the same time as a scheduled run.
- A successful build/test does not verify the live Cloudflare KV binding, Supabase policies, or live provider parsing. Those require deployment/runtime checks.


## Release 2.1.0 follow-up
- Updated Supabase browser SDK to 2.120.1 and added a fallback CDN; the main site now waits for the fallback before initializing auth.
- Reworked Admin startup so it waits for the SDK, refreshes sessions, checks the Admin profile, and gives explicit error feedback.
- Added HTTPS validation for external links in the Admin discovery feed.
- Added baseline security headers to Worker responses and 8-second timeouts for Supabase identity and role verification.
- Extended Worker tests to assert security headers.
- See `CHANGELOG-2.1.0.md` for verification scope and remaining limitations.
