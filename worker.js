// Serves /config.js from Cloudflare runtime variables, /api/papa (PapaCambridge listing reader); everything else is static assets.
// Having this script is what allows "Variables and secrets" on the Worker.
import { PC, parsePage } from "./papa-parse.mjs";
import { runBatch } from "./sync.mjs";

const json = (o, status = 200, extra = {}) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json; charset=utf-8", ...extra } });

async function papa(request, url, ctx) {
  const slug = (url.searchParams.get("slug") || "").toLowerCase();
  // Only plain slugs are accepted and the host is fixed, so this cannot be pointed at other sites.
  if (!/^[a-z0-9-]{3,240}$/.test(slug)) return json({ error: "bad slug" }, 400);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const key = new Request(`${url.origin}/api/papa?slug=${slug}`);
  const hit = cache && await cache.match(key);
  if (hit) return hit;
  let r;
  try {
    r = await fetch(`${PC}/papers/caie/${slug}`, { headers: { "user-agent": "Mozilla/5.0 (compatible; LevelUpHub/1.0)", accept: "text/html" } });
  } catch { return json({ error: "could not reach PapaCambridge" }, 502); }
  if (!r.ok) return json({ error: `PapaCambridge returned ${r.status}` }, 502);
  const data = parsePage(await r.text(), slug);
  if (!data.sessions.length && !data.files.length) return json({ error: "no listing found on that page" }, 502);
  const res = json(data, 200, { "cache-control": "public, max-age=3600" });
  if (cache) ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

// Subject directory bundled with the site (papacambridge-data.js), used as the starting point for the sync.
async function bundled(env) {
  const r = await env.ASSETS.fetch("https://assets.invalid/papacambridge-data.js");
  const m = /window\.PAPA\s*=\s*([\s\S]*?);?\s*$/.exec((await r.text()).trim());
  return JSON.parse(m[1]).levels.map(({ id, label, page, items }) => ({ id, label, page, items }));
}
const sync = (env, extra = {}) => runBatch({ kv: env.PAPA_KV, bundled: () => bundled(env), budget: Number(env.SYNC_BUDGET) || 40, ...extra });

async function syncApi(request, url, env, ctx) {
  if (!env.PAPA_KV) return json({ enabled: false, updates: [], levels: null });
  if (url.pathname === "/api/updates") {
    const [updates, state] = await Promise.all([env.PAPA_KV.get("updates", "json"), env.PAPA_KV.get("state", "json")]);
    return json({ enabled: true, updates: (updates || []).slice(0, 60), state: state && { passDay: state.passDay, cursor: state.cursor, total: state.total, lastRun: state.lastRun, lastError: state.lastError, deep: state.deep } }, 200, { "cache-control": "public, max-age=300" });
  }
  if (url.pathname === "/api/directory") {
    const dir = await env.PAPA_KV.get("directory", "json");
    return json({ enabled: true, levels: dir ? dir.levels : null, updated: dir && dir.updated }, 200, { "cache-control": "public, max-age=3600" });
  }
  // POST /api/sync with "Authorization: Bearer <SYNC_TOKEN>" runs one batch now (for testing).
  if (url.pathname === "/api/sync") {
    const token = (env.SYNC_TOKEN || "").trim();
    if (request.method !== "POST" || !token || request.headers.get("authorization") !== `Bearer ${token}`) return json({ error: "not allowed" }, 403);
    return json(await sync(env, { budget: 45 }));
  }
  return json({ error: "not found" }, 404);
}

export default {
  async scheduled(event, env, ctx) {
    if (env.PAPA_KV) ctx.waitUntil(sync(env));
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname === "/api/papa") return papa(request, url, ctx);
    if (pathname === "/api/updates" || pathname === "/api/directory" || pathname === "/api/sync") return syncApi(request, url, env, ctx);
    if (pathname === "/config.js") {
      const key = (env.SUPABASE_ANON_KEY || "").trim();
      if (/^sb_secret_/.test(key) || /service_role/i.test(key)) {
        return new Response("// refused: secret key detected. Use the anon/publishable key.", {
          status: 500, headers: { "content-type": "application/javascript" } });
      }
      const cfg = { supabaseUrl: (env.SUPABASE_URL || "").trim(), supabaseKey: key };
      return new Response(`window.LEVELUP_CONFIG = ${JSON.stringify(cfg)};\n`, {
        headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" }
      });
    }
    return env.ASSETS.fetch(request);
  }
};
