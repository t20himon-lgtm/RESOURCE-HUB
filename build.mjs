// Pre-deploy validation. Produces no files (there is no dist/ folder).
// Wrangler runs this automatically (see "build" in wrangler.jsonc); run it yourself with `npm run build`.
import { existsSync, readFileSync, statSync } from "node:fs";

const PUBLIC_FILES = [
  "index.html", "admin.html", "styles.css", "admin.css",
  "app.js", "auth.js", "profile.js", "admin.js", "admin-tools.js", "supabase-loader.js", "browse.js", "papers.js", "paperdb.js",
  "papacambridge.js", "papacambridge-data.js", "cambridge-official-pages.js"
].map(f => `public/${f}`);
const WORKER_FILES = ["src/worker.js", "src/sync.mjs", "src/papa-parse.mjs", "wrangler.jsonc"];

const fail = message => { console.error(`Build failed: ${message}`); process.exit(1); };

const missing = [...PUBLIC_FILES, ...WORKER_FILES].filter(f => !existsSync(f) || !statSync(f).isFile());
if (missing.length) fail(`missing required files: ${missing.join(", ")}`);

// The routing fix depends on these settings; a typo here brings back the admin redirect loop.
const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, ""));
if (config.assets?.directory !== "./public") fail('wrangler.jsonc: assets.directory must be "./public".');
if (config.assets?.html_handling !== "none") fail('wrangler.jsonc: assets.html_handling must be "none" (otherwise /admin redirects forever).');
if (config.main !== "src/worker.js") fail('wrangler.jsonc: main must be "src/worker.js".');

if (existsSync("public/config.js")) fail("public/config.js must not exist: the Worker generates /config.js from variables, and a static copy could leak keys.");
if (existsSync("dist")) fail("this project does not use a dist/ directory.");

const key = (process.env.SUPABASE_ANON_KEY || "").trim();
if (key.startsWith("sb_secret_") || /service_role/i.test(key)) fail("do not use a Supabase secret/service_role key. Use the anon/publishable key.");
if (!process.env.SUPABASE_URL || !key) {
  console.warn("Note: SUPABASE_URL / SUPABASE_ANON_KEY are Worker runtime variables; set them in Cloudflare (Settings > Variables and Secrets). They are not needed at build time.");
}
console.log(`Build check passed: ${PUBLIC_FILES.length} public files, ${WORKER_FILES.length} Worker files, routing config OK.`);
