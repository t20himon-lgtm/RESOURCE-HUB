// Daily PapaCambridge sync. Runs inside the Worker on a Cron Trigger (see wrangler.jsonc).
// It checks the subject directory and the newest sessions of each subject, remembers what it saw in
// Cloudflare KV, and records what is NEW (subjects, sessions, files) in an updates feed.
// It stores link metadata only. It never downloads, copies or re-hosts any PDF.
import { PC, parsePage } from "./papa-parse.mjs";

// Boards handled by the sync. Only add a board once a permitted source and its page layout are confirmed.
export const BOARDS = {
  caie: { label: "Cambridge (CAIE)", path: "caie", enabled: true }
  // edexcel: { label: "Pearson Edexcel", path: "edexcel", enabled: false },
};

const UA = { "user-agent": "LevelUpHub-Sync/1.0 (daily metadata check of public listing pages)", accept: "text/html" };
const wait = ms => new Promise(r => setTimeout(r, ms));
const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|winter|summer|specimen";
const SESSION_SLUG = new RegExp(`-(19|20)\\d{2}-(${MONTHS})`);
export const yearOf = l => { const m = /\b((?:19|20)\d{2})\b/.exec(l); return m ? +m[1] : 0; };
export const rankOf = l => /oct|nov|winter/i.test(l) ? 0 : /may|jun|summer/i.test(l) ? 1 : /feb|mar/i.test(l) ? 2 : 3;
const text = h => h.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
class RateLimit extends Error {}
class BudgetExhausted extends Error {}
const keyOf = f => new URL(f.viewer || f.download).pathname + "|" + (f.file || "");
const linksOf = fs => fs.slice(0, 4).map(f => ({ title: f.title, view: f.viewer || "", dl: f.download || "" }));

// Reads a level index page (e.g. /papers/caie/as-and-a-level) into [name, codes, slug, noContent] rows.
export function parseIndex(html, prefix) {
  const out = new Map(), re = /<a\b[^>]*?\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    let u; try { u = new URL(m[1].replace(/&amp;/g, "&"), PC + "/papers/caie/"); } catch { continue; }
    const mm = u.origin === PC && /^\/papers\/caie\/([a-z0-9-]+)\/?$/.exec(u.pathname);
    if (!mm) continue;
    const slug = mm[1];
    if (!slug.startsWith(prefix + "-") || SESSION_SLUG.test(slug) || /syllabus|topical|specimen|past-papers$/.test(slug)) continue;
    const label = text(m[2]), codes = [...new Set(slug.match(/(?<=-)\d{4}(?=-|$)/g) || [])];
    if (!codes.length) continue;
    const name = label.replace(/no content available/ig, "").replace(/\(?\b\d{4}\b\)?/g, "").replace(/\s+/g, " ").trim() || slug;
    out.set(slug, [name, codes.join(" & "), slug, /no content/i.test(label) ? 1 : 0]);
  }
  return [...out.values()];
}

export async function runBatch(opt) {
  // Do not store the Worker global fetch function directly and then invoke it as
  // B.fetch(...). Cloudflare's fetch implementation can reject that altered
  // receiver with "Illegal invocation". Keep the global receiver intact.
  const fetchImpl = opt.fetch
    ? (...args) => opt.fetch(...args)
    : (...args) => globalThis.fetch(...args);
  // Keep a hard ceiling below the typical Worker subrequest ceiling and reserve
  // capacity for persisting state/feed at the end of a batch.
  const requestedBudget = Number(opt.budget ?? 36);
  const B = { left: Math.max(12, Math.min(45, Number.isFinite(requestedBudget) ? requestedBudget : 36)),
    kv: opt.kv, fetch: fetchImpl, delay: opt.delay ?? 400, reserve: 5 };
  const spend = (reserve = B.reserve) => {
    if (B.left <= reserve) throw new BudgetExhausted('Batch budget reached; remaining work will continue on the next run.');
    B.left--;
  };
  const now = (opt.now ? opt.now() : new Date()), iso = now.toISOString(), day = iso.slice(0, 10);
  const report = { checked: 0, newItems: 0, errors: [], idle: false };
  const kvGet = async k => { spend(); return B.kv.get(k, "json"); };
  const kvPut = async (k, v) => { spend(); await B.kv.put(k, JSON.stringify(v)); };
  const commitGet = async k => { spend(0); return B.kv.get(k, "json"); };
  const commitPut = async (k, v) => { spend(0); await B.kv.put(k, JSON.stringify(v)); };
  const page = async path => {
    spend(); await wait(B.delay);
    const r = await B.fetch(`${PC}/papers/caie/${path}`, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(12000) });
    if (r.status === 429 || r.status === 503) throw new RateLimit(`PapaCambridge returned ${r.status}`);
    if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
    return r.text();
  };

  let state = (await kvGet("state")) || { cursor: 0, passDay: "", total: 0, subjectRetries: {} };
  state.subjectRetries ||= {};
  let dir = await kvGet("directory"), dirChanged = false;
  if (!dir) { dir = { levels: await opt.bundled(), updated: iso }; dirChanged = true; }
  const flat = () => dir.levels.flatMap(l => l.items.map(it => ({ level: l, it })));
  let list = flat();
  if (!list.length) {
    report.idle = true;
    report.passDone = true;
    report.errors.push("No CAIE subjects are configured; sync has nothing to scan.");
    return report;
  }
  const passPending = !(state.cursor >= list.length && state.passDay === day);

  const fresh = [];
  const add = u => { fresh.push({ t: iso, ...u }); report.newItems++; };

  let deepState = state.deep || { i: 0, j: 0, cycle: 0 };

  // Walks every subject's sessions (except the 2 newest, which the daily pass covers), a few pages per run.
  // The first visit to a session records a baseline; later visits flag files that were added since.
  async function deepScan() {
    const n = list.length; let guard = n * 2;
    while (B.left >= 12 && guard-- > 0) {
      const { level, it } = list[deepState.i % n], [name, code, slug, nc] = it;
      const advance = () => { deepState.i = (deepState.i + 1) % n; deepState.j = 0; if (deepState.i === 0) deepState.cycle++; };
      if (nc) { advance(); continue; }
      const snap = await kvGet("snap:" + slug);
      if (!snap) { advance(); continue; }                           // not baselined by the daily pass yet
      const dated = snap.sessions.filter(sl => yearOf(sl)).sort((a, b) => yearOf(b) - yearOf(a) || rankOf(a) - rankOf(b));
      const older = [...dated.slice(2), ...snap.sessions.filter(sl => !yearOf(sl))];
      if (deepState.j >= older.length) { advance(); continue; }
      const deep = (await kvGet("deep:" + slug)) || { files: {} };
      let dirty = false;
      while (deepState.j < older.length && B.left >= 8) {
        const sl = older[deepState.j], label = sl.slice(slug.length + 1);
        let pg; try { pg = parsePage(await page(sl), sl); } catch (e) { if (e instanceof RateLimit || e instanceof BudgetExhausted) { if (dirty) await kvPut("deep:" + slug, deep); throw e; } report.errors.push(`${sl}: ${e.message}`); deepState.j++; continue; }
        const keys = pg.files.map(keyOf), prev = deep.files[sl];
        if (prev) {
          const added = pg.files.filter((f, i) => !prev.includes(keys[i]));
          if (added.length) add({ kind: "file", older: true, level: level.id, name, code, slug, sess: { slug: sl, label }, count: added.length, links: linksOf(added), url: `${PC}/papers/caie/${sl}`,
            text: `${name} ${code} ${label.replace(/-/g, " ")}: ${added.length} new file${added.length === 1 ? "" : "s"} in an older session (${added.slice(0, 3).map(f => f.title).join(", ")}${added.length > 3 ? ", …" : ""})` });
        }
        if (!prev || keys.join() !== prev.join()) { deep.files[sl] = keys; dirty = true; }
        report.deepChecked = (report.deepChecked || 0) + 1; deepState.j++;
      }
      if (dirty) await kvPut("deep:" + slug, deep);
      if (deepState.j >= older.length) advance();
    }
  }

  try {
    if (passPending && (state.cursor >= list.length || !state.passDay)) {            // start a new daily pass
      spend();
      const r = await B.fetch(`${PC}/robots.txt`, { headers: UA, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`Cannot verify robots.txt (HTTP ${r.status}); sync paused.`);
      let wild = false; const dis = [];
      for (const raw of (await r.text()).split(/\r?\n/)) {
        const line = raw.split("#")[0].trim(); if (!line.includes(":")) continue;
        const [k, ...v] = line.split(":"), val = v.join(":").trim(), key = k.trim().toLowerCase();
        if (key === "user-agent") wild = val === "*"; else if (wild && key === "disallow" && val) dis.push(val);
      }
      if (dis.some(rule => rule === "/" || "/papers/caie/".startsWith(rule))) throw new Error("robots.txt disallows /papers/caie/; sync paused.");
      for (const L of dir.levels) {                                  // add new subjects, never delete
        if (!L.page) continue;
        let found; try { found = parseIndex(await page(L.page), L.page); } catch (e) { if (e instanceof RateLimit || e instanceof BudgetExhausted) throw e; report.errors.push(`${L.label} index: ${e.message}`); continue; }
        if (found.length < Math.ceil(L.items.length * 0.6)) { report.errors.push(`${L.label} index: parsed only ${found.length} of ${L.items.length} known subjects, so the directory was left unchanged.`); continue; }
        for (const f of found) {
          const have = L.items.find(i => i[2] === f[2]);
          if (!have) { L.items.push(f); dirChanged = true; add({ kind: "subject", level: L.id, name: f[0], code: f[1], slug: f[2], url: `${PC}/papers/caie/${f[2]}`, text: `New subject: ${f[0]} ${f[1]}` }); }
          else if (have[3] && !f[3]) { have[3] = 0; dirChanged = true; add({ kind: "subject", level: L.id, name: f[0], code: f[1], slug: f[2], url: `${PC}/papers/caie/${f[2]}`, text: `${f[0]} ${f[1]} now has files` }); }
        }
      }
      state = { ...state, cursor: 0, passDay: day, subjectRetries: {} }; list = flat();
    }
    while (passPending && B.left > B.reserve + 6 && state.cursor < list.length) {
      const { level, it } = list[state.cursor], [name, code, slug, nc] = it;
      let retrySubject = false;
      if (!nc) {
        try {
          const snap = await kvGet("snap:" + slug), top = parsePage(await page(slug), slug);
          const cur = { sessions: top.sessions.map(s => s.slug), files: {} };
          const newS = snap ? top.sessions.filter(s => !snap.sessions.includes(s.slug)) : [];
          newS.forEach(s => add({ kind: "session", level: level.id, name, code, slug, sess: s, url: `${PC}/papers/caie/${s.slug}`, text: `${name} ${code}: ${s.label.replace(/-/g, " ")}` }));
          const dated = top.sessions.filter(s => yearOf(s.label)).sort((a, b) => yearOf(b.label) - yearOf(a.label) || rankOf(a.label) - rankOf(b.label));
          const targets = [...new Map([...dated.slice(0, 2), ...newS.filter(s => yearOf(s.label)).slice(0, 2)].map(s => [s.slug, s])).values()];
          for (const s of targets) {
            if (B.left < 8) break;
            const prev0 = snap && snap.files && snap.files[s.slug];
            let pg; try { pg = parsePage(await page(s.slug), s.slug); } catch (e) { if (e instanceof RateLimit) throw e; report.errors.push(`${s.slug}: ${e.message}`); if (prev0) cur.files[s.slug] = prev0; continue; }
            const keys = pg.files.map(keyOf);
            cur.files[s.slug] = keys;
            const prev = snap && snap.files && snap.files[s.slug];
            if (prev) {
              const added = pg.files.filter((f, i) => !prev.includes(keys[i]));
              if (added.length) add({ kind: "file", level: level.id, name, code, slug, sess: s, count: added.length, links: linksOf(added), url: `${PC}/papers/caie/${s.slug}`,
                text: `${name} ${code} ${s.label.replace(/-/g, " ")}: ${added.length} new file${added.length === 1 ? "" : "s"} (${added.slice(0, 3).map(f => f.title).join(", ")}${added.length > 3 ? ", …" : ""})` });
            }
          }
          if (!snap || JSON.stringify([snap.sessions, snap.files]) !== JSON.stringify([cur.sessions, cur.files])) await kvPut("snap:" + slug, cur);
          delete state.subjectRetries[slug];
        } catch (e) {
          if (e instanceof RateLimit || e instanceof BudgetExhausted) throw e;
          report.errors.push(`${slug}: ${e.message}`);
          const attempts = (state.subjectRetries[slug] || 0) + 1;
          state.subjectRetries[slug] = attempts;
          retrySubject = attempts <= 2;
          if (!retrySubject) report.errors.push(`${slug}: skipped after 3 consecutive failed attempts; it will be retried in the next daily pass.`);
        }
      }
      if (retrySubject) break;
      state.cursor++; report.checked++;
    }
    // Deep scan: once today's pass is done, spend the remaining budget walking through OLDER sessions.
    if (state.passDay === day && state.cursor >= list.length) await deepScan();
  } catch (e) { report.errors.push(e.message); }
  report.passDone = state.cursor >= list.length;
  report.idle = report.passDone && !report.deepChecked;
  state.deep = deepState;

  state.total = list.length; state.lastRun = iso; state.lastError = report.errors[0] || "";
  if (fresh.length) {
    const old = (await commitGet("updates")) || [], seen = new Set(old.map(u => `${u.kind}|${u.sess ? u.sess.slug : u.slug}|${u.text}`));
    await commitPut("updates", [...fresh.filter(u => !seen.has(`${u.kind}|${u.sess ? u.sess.slug : u.slug}|${u.text}`)), ...old].slice(0, 300));
  }
  if (dirChanged) { dir.updated = iso; await commitPut("directory", dir); }
  await commitPut("state", state);
  report.remainingBudget = B.left;
  return report;
}
