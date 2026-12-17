// Checks every local file the site and Worker point at, so a missing file is caught
// before deploy instead of showing "file not found". Run: npm run check
import { readFileSync, existsSync } from "node:fs";

const GENERATED = new Set(["config.js"]); // created by build.mjs / the Worker, not stored in the repo
const missing = [];
const seen = new Set();

function need(from, ref) {
  const name = ref.replace(/^\.?\//, "").split(/[?#]/)[0];
  if (!name || seen.has(from + name)) return;
  seen.add(from + name);
  if (!existsSync(name) && !GENERATED.has(name)) missing.push(`${from} -> ${name}`);
}

for (const page of ["index.html", "admin-sync.html"]) {
  const html = readFileSync(page, "utf8");
  for (const m of html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)) {
    if (!/^(https?:|data:|\/\/)/.test(m[1])) need(page, m[1]);
  }
}
for (const f of ["worker.js", "sync.mjs", "build.mjs", "test-sync.mjs", "test-worker.mjs"]) {
  const js = readFileSync(f, "utf8");
  for (const m of js.matchAll(/from\s+["']\.\/([^"']+)["']/g)) need(f, m[1]);
}
const build = readFileSync("build.mjs", "utf8");
for (const m of build.matchAll(/"([\w.-]+\.(?:html|js|css))"/g)) need("build.mjs", m[1]);
need("wrangler.jsonc", JSON.parse(readFileSync("wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, "")).main);

if (missing.length) {
  console.error("MISSING FILES:\n  " + missing.join("\n  "));
  process.exit(1);
}
console.log(`All file connections OK (${seen.size} references checked).`);
