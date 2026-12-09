import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { gzipSync } from 'node:zlib';

for (const fullRead of [false, true]) test(`history limits PostgreSQL rows to visible accounts (full read: ${fullRead})`, async () => {
  const activity = (id, register_id, description) => ({ id, register_id, user_id: register_id, description, ip_address: null, user_agent: null, created_at: '2026-12-01T00:00:00Z' });
  const tables = {
    b2_register: [{ id: 'visible' }],
    b1_activity: [activity('both', 'visible', 'Supabase'), activity('legacy', 'visible', 'legacy')],
    b3_log_login: [{ id: 'login-both', register_id: 'visible' }, { id: 'login-legacy', register_id: 'visible' }],
  };
  const client = { from(table) { const query = { select() { return query; }, order() { return query; }, range() { return Promise.resolve({ data: tables[table], error: null }); } }; return query; } };
  const neonActivity = [activity('both', 'visible', 'Neon'), activity('neon', 'visible', 'new'), activity('hidden', 'hidden', 'hidden')];
  const neonLogin = [{ id: 'login-both', register_id: 'visible' }, { id: 'login-neon', register_id: 'visible' }, { id: 'login-hidden', register_id: 'hidden' }];
  const imports = {
    'node:zlib': { gzipSync }, '@supabase/supabase-js': { createClient: () => client },
    '@/lib/mid-data-source': { useNeonActivityHybrid: !fullRead, useNeonActivityEvents: false, useNeonActivityReads: fullRead, useNeonLoginHistory: fullRead },
    '@/lib/report-access': { checkReportAccess: async () => 200 },
    '@/lib/neon-auth': { getNeonAuthPreview: () => null },
    '@/lib/neon': { readNeon: async (fn) => fn({ $queryRaw: async (strings) => strings.join('').includes('b1_activity') ? neonActivity : neonLogin }) },
  };
  const code = ts.transpileModule(readFileSync(new URL('../../app/api/smki/activity-history/route.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  runInNewContext(code, { exports, require: (name) => imports[name], Response, process: { env: { NEXT_PUBLIC_SUPABASE_URL: 'https://example.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test' } }, URL, Uint8Array });
  const response = await exports.GET(new Request('http://localhost/api/smki/activity-history', { headers: { authorization: 'Bearer token' } }));
  assert.equal(response.status, 200);
  const data = await response.json();
  if (fullRead) {
    // Akses SMKI sudah diperiksa; semua riwayat dibaca dari PostgreSQL saja.
    assert.deepEqual(data.activities.map((row) => row.id).sort(), ['both', 'hidden', 'neon']);
    assert.equal(data.activities.find((row) => row.id === 'both').description, 'Neon');
    assert.deepEqual(data.logins.map((row) => row.id).sort(), ['login-both', 'login-hidden', 'login-neon']);
    return;
  }
  assert.deepEqual(data.activities.map((row) => row.id).sort(), ['both', 'legacy', 'neon']);
  assert.equal(data.activities.find((row) => row.id === 'both').description, 'Supabase');
  assert.deepEqual(data.logins.map((row) => row.id).sort(), ['login-both', 'login-legacy', 'login-neon']);
});
