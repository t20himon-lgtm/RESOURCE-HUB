// Cloudflare Pages build: copies the static site into dist/ and generates
// dist/config.js from environment variables, so no key lives in the repo.
import { mkdirSync, rmSync, cpSync, writeFileSync, readdirSync } from "node:fs";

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
    if (role === "service_role") {
      console.error("ERROR: this is a service_role key. Use the anon key only.");
      process.exit(1);
    }
  } catch {}
}

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });

const skip = new Set(["dist", "node_modules", ".git", "build.mjs", "config.js", "config.example.js",
  ".gitignore", "wrangler.jsonc", "worker.js", "sync.mjs", "README.md", "SUPABASE_SETUP.md", "package.json", "papa-parse.mjs"]);
for (const name of readdirSync(".")) {
  if (!skip.has(name)) cpSync(name, `dist/${name}`, { recursive: true });
}

writeFileSync("dist/config.js",
  `window.LEVELUP_CONFIG = ${JSON.stringify({ supabaseUrl: url, supabaseKey: key })};\n`);
console.log("Built dist/ (config.js generated from environment variables).");
