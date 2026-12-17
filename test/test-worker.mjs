// Worker route/security tests. Run: node test/test-worker.mjs
import assert from "node:assert/strict";
import worker from "../src/worker.js";

// Mimics the ASSETS binding with html_handling = "none": exact paths only, never a redirect.
const FILES = new Set(["/index.html", "/admin.html", "/styles.css", "/admin.css", "/app.js", "/admin.js", "/admin-tools.js", "/auth.js", "/profile.js",
  "/supabase-loader.js", "/browse.js", "/papers.js", "/paperdb.js", "/papacambridge.js", "/papacambridge-data.js", "/cambridge-official-pages.js"]);
const requestedAssets = [];
const assets = {
  fetch: async input => {
    const path = new URL(input instanceof Request ? input.url : input).pathname;
    requestedAssets.push(path);
    if (path === "/papacambridge-data.js") return new Response("window.PAPA = {\"levels\":[]};");
    return FILES.has(path) ? new Response("asset", { status: 200 }) : new Response("nf", { status: 404 });
  }
};
const env = extra => ({ ASSETS: assets, ...extra });
const ctx = { waitUntil() {} };
const req = (path, method = "GET", headers = {}) => new Request(`https://example.test${path}`, { method, headers, redirect: "manual" });
const call = (path, e = env({}), method = "GET", headers) => worker.fetch(req(path, method, headers), e, ctx);

// --- REGRESSION: /admin, /admin-sync and /admin-sync.html used to redirect to each other forever.
for (const path of ["/admin", "/admin/", "/admin-sync", "/admin-sync/", "/admin-sync.html"]) {
  requestedAssets.length = 0;
  const res = await call(path);
  assert.equal(res.status, 200, `${path} must render the dashboard, not redirect`);
  assert.equal(requestedAssets.at(-1), "/admin.html", `${path} must map to /admin.html`);
}
for (const [path, asset] of [["/", "/index.html"], ["/index.html", "/index.html"]]) {
  requestedAssets.length = 0;
  const res = await call(path);
  assert.equal(res.status, 200); assert.equal(requestedAssets.at(-1), asset);
}

// --- Static files get security headers and are revalidated.
for (const path of [...FILES]) {
  const res = await call(path);
  assert.equal(res.status, 200, `${path} should be served`);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal(res.headers.get("cache-control"), "no-cache");
}

// --- Anything that is not a public file is a 404 (the asset directory holds only ./public).
for (const path of ["/schema.sql", "/papers.sql", "/src/worker.js", "/wrangler.jsonc", "/package.json", "/test/test-worker.mjs", "/nope", "/css/"]) {
  assert.equal((await call(path)).status, 404, `${path} must not be served`);
}
assert.equal((await call("/index.html", env({}), "POST")).status, 405);

// --- /api/papa
let res = await call("/api/papa?slug=as-and-a-level-mathematics-9709", env({}), "POST");
assert.equal(res.status, 405); assert.equal(res.headers.get("allow"), "GET");
assert.equal((await call("/api/papa?slug=../etc/passwd")).status, 400);

// --- Sync endpoints
res = await call("/api/sync", env({}), "POST");
assert.equal(res.status, 503);
assert.equal((await res.json()).error.includes("PAPA_KV"), true);
const kv = { get: async () => null, put: async () => {} };
const configured = { PAPA_KV: kv, SUPABASE_URL: "https://project.supabase.co", SUPABASE_ANON_KEY: "public-anon-key" };
assert.equal((await call("/api/sync", env(configured), "POST")).status, 401);                 // no token
assert.equal((await call("/api/sync", env(configured), "GET")).status, 405);
res = await call("/api/updates", env({}));
assert.equal(res.status, 200); assert.equal((await res.json()).enabled, false);

// --- /api/health reports configuration, never secrets
res = await call("/api/health", env(configured));
let health = await res.json();
assert.deepEqual(health, { kv: true, supabaseUrl: true, supabaseKey: true });
health = await (await call("/api/health", env({}))).json();
assert.deepEqual(health, { kv: false, supabaseUrl: false, supabaseKey: false });

// --- Admin verification happens server-side against Supabase.
const realFetch = globalThis.fetch;
const supabase = (role, userOk = true) => async input => {
  const url = String(input);
  if (url.includes("/auth/v1/user")) return userOk ? Response.json({ id: "user-1" }) : new Response("no", { status: 401 });
  if (url.includes("/rest/v1/profiles")) return Response.json(role ? [{ role }] : []);
  throw new Error("unexpected fetch " + url);
};
const bearer = { authorization: "Bearer token-123" };
globalThis.fetch = supabase("member");
assert.equal((await call("/api/sync", env(configured), "POST", bearer)).status, 403);
globalThis.fetch = supabase(null);
assert.equal((await call("/api/sync", env(configured), "POST", bearer)).status, 403);
globalThis.fetch = supabase("admin", false);
assert.equal((await call("/api/sync", env(configured), "POST", bearer)).status, 403);
globalThis.fetch = realFetch;

// --- /config.js: publishable keys pass; secret keys are refused.
res = await call("/config.js", env({ SUPABASE_URL: "https://project.supabase.co/", SUPABASE_ANON_KEY: "sb_publishable_public" }));
assert.equal(res.status, 200);
assert.match(await res.text(), /"supabaseUrl":"https:\/\/project\.supabase\.co"/);
assert.equal(res.headers.get("x-content-type-options"), "nosniff");
assert.equal((await call("/config.js", env({ SUPABASE_URL: "https://project.supabase.co", SUPABASE_ANON_KEY: "sb_secret_private" }))).status, 500);
const payload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
assert.equal((await call("/config.js", env({ SUPABASE_URL: "https://project.supabase.co", SUPABASE_ANON_KEY: `header.${payload}.signature` }))).status, 500);
res = await call("/config.js", env({ SUPABASE_URL: "http://insecure.example", SUPABASE_ANON_KEY: "sb_publishable_public" }));
assert.match(await res.text(), /"supabaseUrl":""/);   // non-HTTPS URLs are dropped

console.log("All Worker route/security tests passed (including the admin redirect-loop regression).");
