// Serves /config.js from Cloudflare runtime variables, /api/papa (PapaCambridge listing reader); everything else is static assets.
// Having this script is what allows "Variables and secrets" on the Worker.
import { PC, parsePage } from "./papa-parse.mjs";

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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname === "/api/papa") return papa(request, url, ctx);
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
