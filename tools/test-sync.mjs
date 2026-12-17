// Offline test of sync.mjs with a fake PapaCambridge and fake KV. Run: node tools/test-sync.mjs
import assert from "node:assert/strict";
import { runBatch, parseIndex } from "../sync.mjs";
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
const full = async day => { let r, n = 0; do { r = await run(day); n++; } while (!r.idle && n < 20); return n; };

// parseIndex ignores session folders and picks codes from slugs
const px = parseIndex(`<a href="/papers/caie/as-and-a-level-biology-9700">Biology (9700) No Content Available</a><a href="/papers/caie/as-and-a-level-biology-9700-2024-may-june">x</a>`, "as-and-a-level");
assert.deepEqual(px, [["Biology", "9700", "as-and-a-level-biology-9700", 1]]);

// Day 1: baseline, nothing flagged as new
await full("2026-12-17");
assert.equal(updates().length, 0, "baseline should not flag anything");
assert.ok(kvMap.has("snap:as-and-a-level-mathematics-9709"));
assert.equal((await run("2026-12-17")).idle, true, "no second pass on the same day");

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

// Guard: a broken index page must not wipe or shrink the directory
site.index["as-and-a-level"] = [];
await full("2026-12-20");
assert.equal(JSON.parse(kvMap.get("directory")).levels[0].items.length, 4, "directory unchanged");
assert.match(JSON.parse(kvMap.get("state")).lastError, /left unchanged/);
site.index["as-and-a-level"] = ["accounting-9706", "mathematics-9709", "physics-9702", "chemistry-9701"];

// Rate limiting stops the batch without losing the position
site.fail = 429; const r429 = await run("2026-12-21"); site.fail = null;
assert.ok(r429.errors.some(e => /429/.test(e)));

// robots.txt disallow pauses everything
site.robots = "User-agent: *\nDisallow: /papers/"; kvMap.set("state", JSON.stringify({ cursor: 9, passDay: "2026-12-20", total: 4 }));
const rb = await run("2026-12-22"); assert.ok(rb.errors.some(e => /robots/.test(e)) && rb.checked === 0);
console.log("All sync tests passed.");
