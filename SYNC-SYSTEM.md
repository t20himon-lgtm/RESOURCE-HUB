# Daily PapaCambridge sync

A scheduled job in the Worker (`sync.mjs`) checks PapaCambridge every day and records what is new.

## What it does
- **Subjects:** re-reads the AS & A Level, IGCSE, O Level and Pre-U index pages. New subjects are added to the directory (never deleted). A subject that gains files stops showing as "no files".
- **Newest sessions (daily):** for every subject, reads the subject page (new year/series folders) and its 2 newest sessions (new papers).
- **Older sessions (background):** once the day's pass is done, the leftover budget walks through every older session of every subject, a few pages per run. The first visit to a session records what it holds; later visits flag any file added since. On the free plan this takes days to weeks per full cycle; on a paid plan, hours. Progress is shown as `deep` in `/api/updates`.
- **Feed and links:** new subjects, sessions and files go into a "New on PapaCambridge" list on the Past papers page. Each new file shows direct View links (up to 4 per item) plus an "Open on PapaCambridge" link, and only PapaCambridge links are ever shown. The site also merges new subjects into its search automatically, with no redeploy.
- **Safety:** checks `robots.txt` first and pauses if it disallows `/papers/caie/`. It stops on HTTP 429/503, waits 0.4 s between requests, and leaves the directory unchanged if an index page parses badly.
- **Links only:** it never downloads, copies or re-hosts any PDF.

The first pass builds a baseline, so nothing is flagged "new" on day one.

## Set up (once)
1. Deploy as usual. `wrangler.jsonc` already declares the `PAPA_KV` storage without an id, and recent Wrangler versions create it for you on deploy.
2. Optional, for manual runs: Cloudflare > your Worker > Settings > Variables and secrets, add a secret `SYNC_TOKEN` (any long random text). Never put it in a file.
3. Open `/api/updates` on your site. `"enabled": true` means the storage is connected.
4. If the deploy fails with a message about the KV namespace, run `npx wrangler kv namespace create PAPA_KV`, then add `"id": "<the id>"` to the `kv_namespaces` entry. The id is not a secret.

## Check it works
- `curl -X POST -H "Authorization: Bearer YOUR_TOKEN" https://resource-hub.thapahimon98.workers.dev/api/sync` runs one batch and prints `checked`, `newItems`, `errors`.
- `/api/updates` shows the feed and progress (`cursor` of `total`, `lastRun`, `lastError`).
- Cloudflare > Worker > Logs shows each scheduled run.

## Limits and settings
- **Schedule:** every 15 minutes, in small batches. One full pass finishes per UTC day, then it waits for the next day.
- **Older papers are slow on the free plan:** the daily pass uses most of the budget first.
- **Free plan:** a Worker run can make about 50 outside requests (KV calls count too). `SYNC_BUDGET` defaults to 40, which covers roughly 8 subjects per run, so the pass takes about 12 hours. On a paid plan, set `SYNC_BUDGET` to 900 and a pass finishes in minutes.
- **Boards:** only Cambridge (CAIE) is enabled. The parsers are written for PapaCambridge's CAIE pages. Other boards (Edexcel, AQA, OCR, IB…) need a source that permits this kind of checking and a confirmed page layout, then an entry in `BOARDS` in `sync.mjs`.
- **Not verified live:** the parsers were tested against pages shaped like PapaCambridge's, not the live site. If `lastError` in `/api/updates` says an index "parsed only X of Y", PapaCambridge's layout differs and `parseIndex` in `sync.mjs` needs adjusting. Nothing is damaged in that case.
- **Tests:** `node tools/test-sync.mjs`.
