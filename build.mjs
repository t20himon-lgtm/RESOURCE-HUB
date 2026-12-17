// Single-folder production validation. No dist/ directory is created.
import { existsSync, statSync } from "node:fs";

const PUBLIC_SITE = [
  "index.html", "admin-sync.html", "styles.css", "app.js", "auth.js",
  "browse.js", "papers.js", "paperdb.js", "papacambridge.js",
  "papacambridge-data.js", "cambridge-official-pages.js"
];
const WORKER_FILES = ["worker.js", "sync.mjs", "papa-parse.mjs", "wrangler.jsonc"];
const missing = [...PUBLIC_SITE, ...WORKER_FILES].filter(file => !existsSync(file) || !statSync(file).isFile());
if (missing.length) {
  console.error(`Build failed. Missing required files: ${missing.join(", ")}`);
  process.exit(1);
}
const adminHtml = await (await import("node:fs/promises")).readFile("admin-sync.html", "utf8");
if (!adminHtml.includes("@supabase/supabase-js@2.120.1") || !adminHtml.includes("verifyAdmin();")) {
  console.error("Build failed: Admin dashboard SDK or initialization check is missing.");
  process.exit(1);
}
const key = (process.env.SUPABASE_ANON_KEY || "").trim();
if (key.startsWith("sb_secret_") || /service_role/i.test(key)) {
  console.error("ERROR: do not use a Supabase secret/service_role key. Use the anon/publishable key.");
  process.exit(1);
}
if (!process.env.SUPABASE_URL || !key) {
  console.warn("WARNING: configure SUPABASE_URL and SUPABASE_ANON_KEY as Worker runtime variables in Cloudflare.");
}
if (existsSync("dist")) {
  console.error("Build failed: this single-folder project must not contain a dist/ directory.");
  process.exit(1);
}
console.log(`Build check passed: ${PUBLIC_SITE.length} public assets and ${WORKER_FILES.length} Worker files verified. No dist/ folder is used.`);
