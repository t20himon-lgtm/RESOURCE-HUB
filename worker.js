// Serves /config.js from Cloudflare runtime variables; everything else is static assets.
// Having this script is what allows "Variables and secrets" on the Worker.
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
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
