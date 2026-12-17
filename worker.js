// Serves /config.js from Cloudflare runtime variables, /api/papa (PapaCambridge listing reader), and an explicit allowlist of public site assets.
// Having this script is what allows "Variables and secrets" on the Worker.
import { PC, parsePage } from "./papa-parse.mjs";
import { runBatch } from "./sync.mjs";

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "cross-origin-opener-policy": "same-origin"
};
const secure = response => {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
};
const json = (o, status = 200, extra = {}) => secure(new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json; charset=utf-8", ...extra }
}));

// Supabase publishable/anon keys are public. Never expose a secret key, including
// legacy JWT service_role keys whose role is encoded in the token payload.
function isSecretSupabaseKey(value = "") {
  const key = String(value).trim();
  if (!key) return false;
  if (/^sb_secret_/i.test(key) || /service_role/i.test(key)) return true;
  const parts = key.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = payload + "=".repeat((4 - payload.length % 4) % 4);
    const decoded = JSON.parse(atob(padded));
    return decoded?.role === "service_role" || decoded?.role === "supabase_admin";
  } catch { return false; }
}

async function papa(request, url, ctx) {
  if (request.method !== "GET") return json({ error: "method not allowed" }, 405, { allow: "GET" });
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
const sync = (env, extra = {}) => runBatch({ kv: env.PAPA_KV, bundled: () => bundled(env), budget: Number(env.SYNC_BUDGET) || 36, ...extra });

// The static asset directory is the project root to avoid a generated dist/ folder.
// Only these public website files may be served; source, SQL, CSV, config and test files stay blocked.
const PUBLIC_ASSETS = new Set([
  "/", "/index.html", "/admin-sync.html", "/styles.css", "/app.js", "/auth.js",
  "/browse.js", "/papers.js", "/paperdb.js", "/papacambridge.js",
  "/papacambridge-data.js", "/cambridge-official-pages.js"
]);

async function syncApi(request, url, env, ctx) {
  if (!env.PAPA_KV) {
    if (url.pathname === "/api/sync") {
      return json({ error: "PAPA_KV is not configured; synchronization is unavailable." }, 503);
    }
    return json({ enabled: false, updates: [], levels: null });
  }
  if (url.pathname === "/api/updates") {
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405, { allow: "GET" });
    const [updates, state] = await Promise.all([env.PAPA_KV.get("updates", "json"), env.PAPA_KV.get("state", "json")]);
    return json({ enabled: true, updates: (updates || []).slice(0, 60), state: state && { passDay: state.passDay, cursor: state.cursor, total: state.total, lastRun: state.lastRun, lastError: state.lastError, deep: state.deep } }, 200, { "cache-control": "no-store" });
  }
  if (url.pathname === "/api/directory") {
    if (request.method !== "GET") return json({ error: "method not allowed" }, 405, { allow: "GET" });
    const dir = await env.PAPA_KV.get("directory", "json");
    return json({ enabled: true, levels: dir ? dir.levels : null, updated: dir && dir.updated }, 200, { "cache-control": "public, max-age=3600" });
  }
  // Manual batches require a long Worker secret. The admin page additionally checks the Supabase Admin role.
  if (url.pathname === "/api/sync") {
    const auth = request.headers.get("authorization") || "";
    const sessionToken = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    if (request.method !== "POST") return json({ error: "method not allowed" }, 405, { allow: "POST" });
    if (!sessionToken || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY ||
        isSecretSupabaseKey(env.SUPABASE_ANON_KEY)) {
      return json({ error: "valid Supabase session required" }, 401);
    }
    let supabaseOrigin;
    try {
      const parsed = new URL(env.SUPABASE_URL);
      if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) throw new Error("invalid URL");
      supabaseOrigin = parsed.origin;
    } catch {
      return json({ error: "SUPABASE_URL must be a valid HTTPS Supabase project URL" }, 503);
    }
    // Verify the real Supabase session and Admin role server-side; never trust a browser role flag.
    try {
      const headers = { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${sessionToken}` };
      const userResponse = await fetch(`${supabaseOrigin}/auth/v1/user`, { headers, signal: AbortSignal.timeout(8000) });
      if (!userResponse.ok) return json({ error: "admin authentication required" }, 403);
      const user = await userResponse.json();
      if (!user?.id) return json({ error: "admin authentication required" }, 403);
      const profileUrl = `${supabaseOrigin}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`;
      const profileResponse = await fetch(profileUrl, { headers, signal: AbortSignal.timeout(8000) });
      if (!profileResponse.ok) return json({ error: "admin role could not be verified" }, 403);
      const profiles = await profileResponse.json();
      if (profiles?.[0]?.role !== "admin") return json({ error: "admin access required" }, 403);
    } catch {
      return json({ error: "could not verify admin session" }, 503);
    }
    try {
      const result = await sync(env);
      const status = result.errors?.length ? 207 : 200;
      return json(result, status, { "cache-control": "no-store" });
    } catch (error) {
      return json({ error: "synchronization failed", detail: String(error?.message || error) }, 503, { "cache-control": "no-store" });
    }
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
    // Stable aliases prevent dashboard links from failing when users omit the .html suffix.
    if (["/admin", "/admin/", "/admin-sync", "/admin-sync/"].includes(pathname)) {
      const assetUrl = new URL(request.url);
      assetUrl.pathname = "/admin-sync.html";
      return secure(await env.ASSETS.fetch(new Request(assetUrl, request)));
    }
    if (pathname === "/config.js") {
      const key = (env.SUPABASE_ANON_KEY || "").trim();
      if (isSecretSupabaseKey(key)) {
        return secure(new Response("// refused: secret key detected. Use the anon/publishable key.", {
          status: 500, headers: { "content-type": "application/javascript" } }));
      }
      const cfg = { supabaseUrl: (env.SUPABASE_URL || "").trim(), supabaseKey: key };
      return secure(new Response(`window.LEVELUP_CONFIG = ${JSON.stringify(cfg)};\n`, {
        headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" }
      }));
    }
    if (PUBLIC_ASSETS.has(pathname)) return secure(await env.ASSETS.fetch(request));
    return secure(new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } }));
  }
};
