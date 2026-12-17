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
  SYNC_TOKEN: 'x'.repeat(40), SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'public-anon-key'
}), { waitUntil() {} });
assert.equal(res.status, 403);

// Publishable keys are allowed; Supabase secret and legacy service-role JWTs are refused.
res = await worker.fetch(req('/config.js'), env({ SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'sb_publishable_public' }), { waitUntil() {} });
assert.equal(res.status, 200);
res = await worker.fetch(req('/config.js'), env({ SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'sb_secret_private' }), { waitUntil() {} });
assert.equal(res.status, 500);
const payload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
const legacySecret = `header.${payload}.signature`;
res = await worker.fetch(req('/config.js'), env({ SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: legacySecret }), { waitUntil() {} });
assert.equal(res.status, 500);

console.log('All Worker route/security smoke tests passed (6 cases).');
