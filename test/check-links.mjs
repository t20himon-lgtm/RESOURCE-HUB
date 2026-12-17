// Checks every local file that the pages and Worker point at, so a missing file is caught
// before deploy instead of showing "Not found". Run: npm run check
import { readFileSync, existsSync } from "node:fs";

const GENERATED = new Set(["config.js"]);   // served by the Worker from variables, not stored in the repo
const missing = [];
let checked = 0;

for (const page of ["index.html", "admin.html"]) {
  const html = readFileSync(`public/${page}`, "utf8");
  for (const m of html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g)) {
    const ref = m[1];
    if (/^(https?:|data:|\/\/)/.test(ref)) continue;
    const name = ref.replace(/^\.?\//, "").split(/[?#]/)[0];
    checked++;
    if (!name || GENERATED.has(name)) continue;
    if (!existsSync(`public/${name}`)) missing.push(`public/${page} -> ${name}`);
  }
}
for (const file of ["src/worker.js", "src/sync.mjs", "test/test-sync.mjs", "test/test-worker.mjs"]) {
  for (const m of readFileSync(file, "utf8").matchAll(/from\s+["'](\.{1,2}\/[^"']+)["']/g)) {
    checked++;
    const target = new URL(m[1], new URL(file, `file://${process.cwd()}/`)).pathname;
    if (!existsSync(target)) missing.push(`${file} -> ${m[1]}`);
  }
}
if (missing.length) { console.error("MISSING FILES:\n  " + missing.join("\n  ")); process.exit(1); }
console.log(`All file connections OK (${checked} references checked).`);
