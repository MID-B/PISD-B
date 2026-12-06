import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load({ current = [], mirrored = [], status = 200, failure = false } = {}) {
  let neonReads = 0;
  const client = { from: () => { const query = { select: () => query, order: () => query, range: async (start, end) => ({ data: current.slice(start, end + 1), error: null }) }; return query; } };
  const imports = {
    '@supabase/supabase-js': { createClient: () => client },
    '@/lib/mid-data-source': { useNeonAccountsShadow: true, useNeonActivityEvents: false },
    '@/lib/report-access': { checkReportAccess: async () => status },
    '@/lib/neon': { readNeon: async () => { neonReads++; if (failure) throw Error('unavailable'); return mirrored; } },
  };
  const source = readFileSync(new URL('../../app/api/smki/accounts/route.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  runInNewContext(code, { exports, require: name => imports[name], Response, Date, JSON, process: { env: { NEXT_PUBLIC_SUPABASE_URL: 'https://example.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test' } } });
  return { get: exports.GET, reads: () => neonReads };
}
const request = (authorized = true) => new Request('http://localhost/api/smki/accounts', { headers: authorized ? { authorization: 'Bearer token' } : {} });
const account = { id: 'a', employee_id: 'E1', full_name: 'Current', email: null, phone: null, departement_id: null, position_id: null, employment_status: null, is_active: true, created_at: '2026-01-01T00:00:00Z' };

test('akun menolak sesi yang tidak berhak tanpa membaca Neon', async () => {
  const route = load({ status: 403 });
  assert.equal((await route.get(request(false))).status, 401);
  assert.equal((await route.get(request())).status, 403);
  assert.equal(route.reads(), 0);
});
test('akun hanya memakai salinan Neon yang identik dan berizin', async () => {
  const route = load({ current: [account], mirrored: [{ ...account }, { ...account, id: 'hidden' }] });
  const response = await route.get(request());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-neon-account-rows'), '1');
  assert.deepEqual(await response.json(), [account]);
});
test('akun memakai sumber lama saat Neon berbeda, gagal, atau tanggal tidak valid', async () => {
  for (const option of [{ mirrored: [{ ...account, is_active: false }] }, { failure: true }, { mirrored: [{ ...account, created_at: 'invalid' }] }]) {
    const route = load({ current: [account], ...option });
    const response = await route.get(request());
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-neon-account-rows'), '0');
    assert.deepEqual(await response.json(), [account]);
  }
});

test('semua halaman akun tetap ditampilkan ketika jumlah melebihi batas Supabase', async () => {
  const rows = Array.from({ length: 1001 }, (_, index) => ({ ...account, id: String(index) }));
  const route = load({ current: rows });
  const response = await route.get(request());
  assert.equal(response.status, 200);
  assert.equal((await response.json()).length, 1001);
});
