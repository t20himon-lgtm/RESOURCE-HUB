// Offline test of sync.mjs with a fake PapaCambridge and fake KV. Run: node test-sync.mjs
import assert from "node:assert/strict";
import { runBatch, parseIndex } from "../src/sync.mjs";
const PC = "https://pastpapers.papacambridge.com";
const kvMap = new Map();
const kv = { get: async (k, t) => kvMap.has(k) ? JSON.parse(kvMap.get(k)) : null, put: async (k, v) => { kvMap.set(k, v); } };

// ---- fake site ----
const site = { robots: "User-agent: *\nDisallow: /admin/", index: { "as-and-a-level": ["accounting-9706", "mathematics-9709", "physics-9702"] },
  sessions: { "as-and-a-level-mathematics-9709": ["2023-may-june", "2024-may-june"], "as-and-a-level-physics-9702": ["2024-may-june"], "as-and-a-level-accounting-9706": ["2024-may-june"] },
  files: { "as-and-a-level-mathematics-9709-2024-may-june": ["9709_s24_qp_11.pdf", "9709_s24_ms_11.pdf"] }, fail: null };
const a = (href, t) => `<a href="${href}">${t}</a>`;
const fakeFetch = async url => {
  const u = new URL(url), p = u.pathname; await 0;
  if (site.fail) return { ok: false, status: site.fail, text: async () => "" };
  if (p === "/robots.txt") return { ok: true, status: 200, text: async () => site.robots };
  const slug = p.replace("/papers/caie/", "");
  let html;
  if (site.index[slug]) html = site.index[slug].map(s => a(`/papers/caie/${slug}-${s}`, s.replace(/-\d+$/, "") + " (" + s.match(/\d{4}$/)[0] + ")")).join("") + a(`/papers/caie/${slug}-mathematics-9709-2024-may-june`, "2024 session link");
  else if (site.sessions[slug]) html = site.sessions[slug].map(s => a(`/papers/caie/${slug}-${s}`, s)).join("");
  else if (site.files[slug]) html = site.files[slug].map(f => a(`/viewer/caie/${f}`, f.replace(".pdf", "")) + a(`/download_file.php?files=${PC}/directories/${f}`, "Download File")).join("");
  else if (Object.keys(site.sessions).some(k => slug.startsWith(k + "-"))) html = "";
  else return { ok: false, status: 404, text: async () => "" };
  return { ok: true, status: 200, text: async () => html };
};
const bundled = async () => [{ id: "alevel", label: "AS & A Level", page: "as-and-a-level", items: [["Accounting", "9706", "as-and-a-level-accounting-9706", 0], ["Mathematics", "9709", "as-and-a-level-mathematics-9709", 0], ["Physics", "9702", "as-and-a-level-physics-9702", 0]] }];
const run = (day, extra = {}) => runBatch({ kv, fetch: fakeFetch, bundled, delay: 0, now: () => new Date(day + "T03:00:00Z"), budget: 40, ...extra });
const updates = () => JSON.parse(kvMap.get("updates") || "[]");
const full = async day => { let r, n = 0; do { r = await run(day); n++; } while (!r.passDone && n < 30); return n; };   // finish today's pass
const deepCycles = async (day, more) => { const goal = JSON.parse(kvMap.get("state")).deep.cycle + more; let n = 0; while (JSON.parse(kvMap.get("state")).deep.cycle < goal && n++ < 60) await run(day); return n; };

// parseIndex ignores session folders and picks codes from slugs
const px = parseIndex(`<a href="/papers/caie/as-and-a-level-biology-9700">Biology (9700) No Content Available</a><a href="/papers/caie/as-and-a-level-biology-9700-2024-may-june">x</a>`, "as-and-a-level");
assert.deepEqual(px, [["Biology", "9700", "as-and-a-level-biology-9700", 1]]);

// Day 1: baseline, nothing flagged as new
await full("2026-12-17");
assert.equal(updates().length, 0, "baseline should not flag anything");
assert.ok(kvMap.has("snap:as-and-a-level-mathematics-9709"));
const again = await run("2026-12-17"); assert.equal(again.passDone, true); assert.equal(again.checked, 0, "no second daily pass on the same day");

// Day 2: new subject, new year folder, new file in the latest session
site.index["as-and-a-level"].push("chemistry-9701"); site.sessions["as-and-a-level-chemistry-9701"] = ["2024-may-june"];
site.sessions["as-and-a-level-mathematics-9709"].push("2024-oct-nov"); site.files["as-and-a-level-mathematics-9709-2024-oct-nov"] = ["9709_w24_qp_12.pdf"];
site.files["as-and-a-level-mathematics-9709-2024-may-june"].push("9709_s24_qp_12.pdf", "9709_s24_ms_12.pdf");
await full("2026-12-18");
const kinds = updates().map(u => u.kind).sort();
console.log(updates().map(u => u.text));
assert.deepEqual(kinds, ["file", "session", "subject"]);
assert.ok(JSON.parse(kvMap.get("directory")).levels[0].items.some(i => i[2] === "as-and-a-level-chemistry-9701"), "new subject added to directory");

// Day 3: nothing changed, so nothing new
await full("2026-12-19");
assert.equal(updates().length, 3);
assert.ok(updates().find(u => u.kind === "file").links.length === 2, "new papers come with links");

// Older sessions: baseline them, then notice a file added later to a 2023 session, with links
site.sessions["as-and-a-level-mathematics-9709"].push("2022-may-june", "2021-may-june");
site.files["as-and-a-level-mathematics-9709-2022-may-june"] = ["9709_s22_qp_11.pdf"];
await full("2026-12-20"); await deepCycles("2026-12-20", 2);
assert.ok(kvMap.has("deep:as-and-a-level-mathematics-9709"), "older sessions baselined");
const before = updates().length;
site.files["as-and-a-level-mathematics-9709-2022-may-june"].push("9709_s22_ms_11.pdf");
await deepCycles("2026-12-20", 2);
const old = updates().find(u => u.older);
assert.ok(old, "added file in an older session is flagged"); assert.equal(updates().length, before + 1);
assert.match(old.links[0].view, /viewer\/caie\/9709_s22_ms_11/); assert.match(old.url, /2022-may-june/);
await deepCycles("2026-12-20", 3); assert.equal(updates().length, before + 1, "no repeat flags");
console.log("older-session scan OK:", old.text);

// Guard: a broken index page must not wipe or shrink the directory
site.index["as-and-a-level"] = [];
await full("2026-12-21");
assert.equal(JSON.parse(kvMap.get("directory")).levels[0].items.length, 4, "directory unchanged");
assert.match(JSON.parse(kvMap.get("state")).lastError, /left unchanged/);
site.index["as-and-a-level"] = ["accounting-9706", "mathematics-9709", "physics-9702", "chemistry-9701"];

// Rate limiting stops the batch without losing the position
site.fail = 429; const r429 = await run("2026-12-22"); site.fail = null;
assert.ok(r429.errors.some(e => /429/.test(e)));

// robots.txt disallow pauses everything
site.robots = "User-agent: *\nDisallow: /papers/"; kvMap.set("state", JSON.stringify({ cursor: 9, passDay: "2026-12-20", total: 4 }));
const rb = await run("2026-12-23"); assert.ok(rb.errors.some(e => /robots/.test(e)) && rb.checked === 0);
// Empty source directory is a clean idle state, not a divide-by-zero/deep-scan crash.
const emptyKvMap = new Map();
const emptyKv = { get: async k => emptyKvMap.has(k) ? JSON.parse(emptyKvMap.get(k)) : null,
  put: async (k, v) => emptyKvMap.set(k, v) };
const emptyResult = await runBatch({ kv: emptyKv, fetch: fakeFetch, bundled: async () => [], delay: 0, budget: 40,
  now: () => new Date("2026-12-24T03:00:00Z") });
assert.equal(emptyResult.idle, true);
assert.equal(emptyResult.passDone, true);
assert.match(emptyResult.errors[0], /No CAIE subjects/);

console.log("All sync tests passed.");

// Regression: a receiver-sensitive global fetch must be invoked with globalThis,
// not as a property of the internal batch state object.
{
  const originalFetch = globalThis.fetch;
  let receiverFetchCalled = false;
  const receiverCheckedFetch = function (...args) {
    receiverFetchCalled = true;
    assert.equal(this, globalThis, "global fetch must retain globalThis receiver");
    return fakeFetch(...args);
  };
  globalThis.fetch = receiverCheckedFetch;
  try {
    const receiverKvMap = new Map();
    const receiverKv = {
      get: async (k) => receiverKvMap.has(k) ? JSON.parse(receiverKvMap.get(k)) : null,
      put: async (k, v) => receiverKvMap.set(k, v)
    };
    const result = await runBatch({
      kv: receiverKv, bundled, delay: 0, budget: 40,
      now: () => new Date("2026-12-17T03:00:00Z")
    });
    assert.ok(receiverFetchCalled, "batch invokes global fetch");
    assert.ok(result && typeof result === "object", "receiver-safe fetch batch completes");
    assert.equal(result.errors.some(e => /illegal invocation/i.test(e)), false, "no illegal invocation regression");
  } finally {
    globalThis.fetch = originalFetch;
  }
}

// Regression: a transient subject-page failure keeps the cursor in place so the
// next scheduled/manual batch retries it instead of silently skipping it all day.
{
  const retryMap = new Map();
  const retryKv = { get: async k => retryMap.has(k) ? JSON.parse(retryMap.get(k)) : null,
    put: async (k, v) => retryMap.set(k, v) };
  site.robots = 'User-agent: *\nDisallow: /admin/';
  let failOnce = true;
  const retryFetch = async url => {
    const path = new URL(url).pathname;
    if (failOnce && path === '/papers/caie/as-and-a-level-accounting-9706') {
      failOnce = false;
      return { ok: false, status: 500, text: async () => '' };
    }
    return fakeFetch(url);
  };
  const oneSubject = async () => [{ id: 'alevel', label: 'AS & A Level', page: 'as-and-a-level',
    items: [['Accounting', '9706', 'as-and-a-level-accounting-9706', 0]] }];
  const opts = { kv: retryKv, fetch: retryFetch, bundled: oneSubject, delay: 0, budget: 40,
    now: () => new Date('2026-12-25T03:00:00Z') };
  const first = await runBatch(opts);
  assert.equal(JSON.parse(retryMap.get('state')).cursor, 0, 'transient subject error must preserve cursor');
  assert.ok(first.errors.some(e => /HTTP 500/.test(e)));
  const second = await runBatch(opts);
  assert.ok(JSON.parse(retryMap.get('state')).cursor >= 1, 'next batch should retry and advance after success');
  assert.ok(second.checked >= 1);
}

// Regression: oversized configured budgets are clamped to the safe Worker cap.
{
  const capMap = new Map();
  const capKv = { get: async k => capMap.has(k) ? JSON.parse(capMap.get(k)) : null,
    put: async (k, v) => capMap.set(k, v) };
  const capped = await runBatch({ kv: capKv, fetch: fakeFetch, bundled, delay: 0, budget: 100,
    now: () => new Date('2026-12-26T03:00:00Z') });
  assert.ok(capped.remainingBudget >= 0 && capped.remainingBudget <= 45,
    'remaining budget must reflect the hard 45-operation cap');
}
