// LevelUp Worker
//  - Serves the static site from ./public through the ASSETS binding (html_handling = "none",
//    so Cloudflare never issues its own redirects; routing is explicit and loop-free).
//  - /config.js         public Supabase settings built from Worker variables
//  - /api/papa          PapaCambridge listing reader (fixed host, slug-validated, cached)
//  - /api/updates|directory|sync|health   daily sync status + admin-only manual batch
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

const json = (body, status = 200, extra = {}) => secure(new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", ...extra }
}));

const methodNotAllowed = allow => json({ error: "method not allowed" }, 405, { allow });

// Supabase publishable/anon keys are public. Never expose a secret key, including
// legacy JWT service_role keys whose role is encoded in the token payload.
export function isSecretSupabaseKey(value = "") {
  const key = String(value).trim();
  if (!key) return false;
  if (/^sb_secret_/i.test(key) || /service_role/i.test(key)) return true;
  const parts = key.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(atob(payload + "=".repeat((4 - payload.length % 4) % 4)));
    return decoded?.role === "service_role" || decoded?.role === "supabase_admin";
  } catch { return false; }
}

function supabaseOrigin(env) {
  try {
    const parsed = new URL(String(env.SUPABASE_URL || "").trim());
    if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) return "";
    return parsed.origin;
  } catch { return ""; }
}

// ---------------------------------------------------------------- /api/papa
async function papa(request, url, ctx) {
  if (request.method !== "GET") return methodNotAllowed("GET");
  const slug = (url.searchParams.get("slug") || "").toLowerCase();
  // Only plain slugs are accepted and the host is fixed, so this cannot be pointed at other sites.
  if (!/^[a-z0-9-]{3,240}$/.test(slug)) return json({ error: "bad slug" }, 400);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const key = new Request(`${url.origin}/api/papa?slug=${slug}`);
  const hit = cache && await cache.match(key);
  if (hit) return hit;
  let upstream;
  try {
    upstream = await fetch(`${PC}/papers/caie/${slug}`, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; LevelUpHub/1.0)", accept: "text/html" },
      signal: AbortSignal.timeout(12000)
    });
  } catch { return json({ error: "could not reach PapaCambridge" }, 502); }
  if (!upstream.ok) return json({ error: `PapaCambridge returned ${upstream.status}` }, 502);
  const data = parsePage(await upstream.text(), slug);
  if (!data.sessions.length && !data.files.length) return json({ error: "no listing found on that page" }, 502);
  const response = json(data, 200, { "cache-control": "public, max-age=3600" });
  if (cache) ctx.waitUntil(cache.put(key, response.clone()));
  return response;
}

// ---------------------------------------------------------------- sync
// Subject directory bundled with the site (papacambridge-data.js) seeds the first sync.
async function bundled(env) {
  const response = await env.ASSETS.fetch("https://assets.invalid/papacambridge-data.js");
  const match = /window\.PAPA\s*=\s*([\s\S]*?);?\s*$/.exec((await response.text()).trim());
  return JSON.parse(match[1]).levels.map(({ id, label, page, items }) => ({ id, label, page, items }));
}
const sync = (env, extra = {}) => runBatch({
  kv: env.PAPA_KV, bundled: () => bundled(env), budget: Number(env.SYNC_BUDGET) || 36, ...extra
});

// Verifies the caller's Supabase session AND the Admin role server-side.
// Returns null when allowed, or a Response to send back.
async function requireAdmin(request, env) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY || isSecretSupabaseKey(env.SUPABASE_ANON_KEY)) {
    return json({ error: "valid Supabase session required" }, 401);
  }
  const origin = supabaseOrigin(env);
  if (!origin) return json({ error: "SUPABASE_URL must be a valid HTTPS Supabase project URL" }, 503);
  try {
    const headers = { apikey: env.SUPABASE_ANON_KEY.trim(), authorization: `Bearer ${token}` };
    const userResponse = await fetch(`${origin}/auth/v1/user`, { headers, signal: AbortSignal.timeout(8000) });
    if (!userResponse.ok) return json({ error: "admin authentication required" }, 403);
    const user = await userResponse.json();
    if (!user?.id) return json({ error: "admin authentication required" }, 403);
    const profileResponse = await fetch(
      `${origin}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`,
      { headers, signal: AbortSignal.timeout(8000) });
    if (!profileResponse.ok) return json({ error: "admin role could not be verified" }, 403);
    const profiles = await profileResponse.json();
    if (profiles?.[0]?.role !== "admin") return json({ error: "admin access required" }, 403);
  } catch {
    return json({ error: "could not verify admin session" }, 503);
  }
  return null;
}

async function syncApi(request, url, env) {
  const { pathname } = url;

  if (pathname === "/api/health") {
    if (request.method !== "GET") return methodNotAllowed("GET");
    const key = (env.SUPABASE_ANON_KEY || "").trim();
    return json({
      kv: Boolean(env.PAPA_KV),
      supabaseUrl: Boolean(supabaseOrigin(env)),
      supabaseKey: Boolean(key) && !isSecretSupabaseKey(key)
    }, 200, { "cache-control": "no-store" });
  }

  if (!env.PAPA_KV) {
    if (pathname === "/api/sync") return json({ error: "PAPA_KV is not configured; synchronization is unavailable." }, 503);
    return json({ enabled: false, updates: [], levels: null }, 200, { "cache-control": "no-store" });
  }

  if (pathname === "/api/updates") {
    if (request.method !== "GET") return methodNotAllowed("GET");
    const [updates, state] = await Promise.all([env.PAPA_KV.get("updates", "json"), env.PAPA_KV.get("state", "json")]);
    return json({
      enabled: true,
      updates: (updates || []).slice(0, 60),
      state: state && {
        passDay: state.passDay, cursor: state.cursor, total: state.total,
        lastRun: state.lastRun, lastError: state.lastError, deep: state.deep
      }
    }, 200, { "cache-control": "no-store" });
  }

  if (pathname === "/api/directory") {
    if (request.method !== "GET") return methodNotAllowed("GET");
    const dir = await env.PAPA_KV.get("directory", "json");
    return json({ enabled: true, levels: dir ? dir.levels : null, updated: dir && dir.updated }, 200, { "cache-control": "public, max-age=3600" });
  }

  if (pathname === "/api/sync") {
    if (request.method !== "POST") return methodNotAllowed("POST");
    const denied = await requireAdmin(request, env);
    if (denied) return denied;
    try {
      const result = await sync(env);
      return json(result, result.errors?.length ? 207 : 200, { "cache-control": "no-store" });
    } catch (error) {
      return json({ error: "synchronization failed", detail: String(error?.message || error) }, 503, { "cache-control": "no-store" });
    }
  }
  return json({ error: "not found" }, 404);
}

// ---------------------------------------------------------------- static files
const ALIASES = new Map([
  ["/", "/index.html"],
  ["/admin", "/admin.html"], ["/admin/", "/admin.html"],
  ["/admin-sync", "/admin.html"], ["/admin-sync/", "/admin.html"], ["/admin-sync.html", "/admin.html"]
]);

const notFound = () => secure(new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } }));

async function serveStatic(request, url, env) {
  if (request.method !== "GET" && request.method !== "HEAD") return methodNotAllowed("GET, HEAD");
  const path = ALIASES.get(url.pathname) || url.pathname;
  if (path.endsWith("/") || path.includes("..")) return notFound();
  const assetUrl = new URL(request.url);
  assetUrl.pathname = path;
  assetUrl.search = "";
  const response = await env.ASSETS.fetch(new Request(assetUrl, { method: request.method, headers: request.headers }));
  if (response.status === 404) return notFound();
  // Revalidate on every load (cheap thanks to ETags) so a new deploy is never masked by a stale cache.
  const out = new Response(response.body, response);
  out.headers.set("cache-control", "no-cache");
  return secure(out);
}

// ---------------------------------------------------------------- entry
export default {
  async scheduled(event, env, ctx) {
    if (env.PAPA_KV) ctx.waitUntil(sync(env).catch(error => console.error("Scheduled sync failed:", error?.message || error)));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/api/papa") return papa(request, url, ctx);
    if (pathname.startsWith("/api/")) return syncApi(request, url, env);

    if (pathname === "/config.js") {
      const key = (env.SUPABASE_ANON_KEY || "").trim();
      if (isSecretSupabaseKey(key)) {
        return secure(new Response("// refused: secret key detected. Use the anon/publishable key.", {
          status: 500, headers: { "content-type": "application/javascript; charset=utf-8" } }));
      }
      const config = { supabaseUrl: supabaseOrigin(env), supabaseKey: key };
      return secure(new Response(`window.LEVELUP_CONFIG = ${JSON.stringify(config)};\n`, {
        headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" }
      }));
    }

    return serveStatic(request, url, env);
  }
};
