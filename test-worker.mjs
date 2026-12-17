// Worker route/security smoke tests. Run: node test-worker.mjs
import assert from 'node:assert/strict';
import worker from './worker.js';

const env = extra => ({ ASSETS: { fetch: async () => new Response('asset') }, ...extra });
const req = (path, method = 'GET', headers = {}) => new Request(`https://example.test${path}`, { method, headers });

// Unsupported methods must not reach upstream services.
let res = await worker.fetch(req('/api/papa?slug=as-and-a-level-mathematics-9709', 'POST'), env({}), { waitUntil() {} });
assert.equal(res.status, 405);
assert.equal(res.headers.get('allow'), 'GET');

// Missing KV must never claim sync is enabled or successful.
res = await worker.fetch(req('/api/sync', 'POST'), env({}), { waitUntil() {} });
assert.equal(res.status, 503);
assert.equal((await res.json()).error.includes('PAPA_KV'), true);

// Manual sync rejects invalid/missing authentication before doing work.
res = await worker.fetch(req('/api/sync', 'POST'), env({
  PAPA_KV: { get: async () => null, put: async () => {} },
  SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'public-anon-key'
}), { waitUntil() {} });
assert.equal(res.status, 401);

// Publishable keys are allowed; Supabase secret and legacy service-role JWTs are refused.
res = await worker.fetch(req('/config.js'), env({ SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'sb_publishable_public' }), { waitUntil() {} });
assert.equal(res.status, 200);
assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
assert.equal(res.headers.get('x-frame-options'), 'DENY');
res = await worker.fetch(req('/config.js'), env({ SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'sb_secret_private' }), { waitUntil() {} });
assert.equal(res.status, 500);
const payload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
const legacySecret = `header.${payload}.signature`;
res = await worker.fetch(req('/config.js'), env({ SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: legacySecret }), { waitUntil() {} });
assert.equal(res.status, 500);


// Root-folder static hosting must expose only the public website allowlist.
for (const path of ['/', '/index.html', '/admin-sync.html', '/styles.css', '/app.js', '/auth.js', '/browse.js', '/papers.js', '/paperdb.js', '/papacambridge.js', '/papacambridge-data.js', '/cambridge-official-pages.js']) {
  res = await worker.fetch(req(path), env({}), { waitUntil() {} });
  assert.equal(res.status, 200, `${path} should be served from the root asset folder`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff', `${path} should include security headers`);
}
for (const path of ['/schema.sql', '/papers.sql', '/sync.mjs', '/wrangler.jsonc', '/package.json', '/test-worker.mjs']) {
  res = await worker.fetch(req(path), env({}), { waitUntil() {} });
  assert.equal(res.status, 404, `${path} must not be publicly served`);
}

console.log('All Worker route/security smoke tests passed, including root-folder asset allowlisting.');
