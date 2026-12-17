// Cloudflare Pages build: copies the website files into dist/ and generates
// dist/config.js from environment variables, so no key lives in the repo.
import { mkdirSync, rmSync, copyFileSync, writeFileSync } from "node:fs";

// Website files served as static assets (everything else stays out of dist/).
const SITE = ["index.html", "admin-sync.html", "styles.css", "app.js", "auth.js", "browse.js",
  "papers.js", "paperdb.js", "papacambridge.js", "papacambridge-data.js", "cambridge-official-pages.js"];

const url = (process.env.SUPABASE_URL || "").trim();
const key = (process.env.SUPABASE_ANON_KEY || "").trim();

if (!url || !key) {
  console.warn("WARNING: SUPABASE_URL / SUPABASE_ANON_KEY not set. Site will build, but login will be disabled.");
}
if (key.startsWith("sb_secret_") || /service_role/i.test(key)) {
  console.error("ERROR: that looks like a secret/service_role key. Use the anon / publishable key only.");
  process.exit(1);
}
if (key.split(".").length === 3) {
  // Legacy JWT keys: refuse if the payload role is service_role.
  try {
    const role = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role;
    if (role === "service_role" || role === "supabase_admin") {
      console.error("ERROR: this is a service_role key. Use the anon key only.");
      process.exit(1);
    }
  } catch {}
}

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

for (const f of SITE) copyFileSync(f, "dist/" + f);

writeFileSync("dist/config.js",
  `window.LEVELUP_CONFIG = ${JSON.stringify({ supabaseUrl: url, supabaseKey: key })};\n`);
console.log("Built dist/ (config.js generated from environment variables).");
