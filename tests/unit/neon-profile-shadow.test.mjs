import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function makeRoute({ tokenValid = true, supabaseRow = { full_name: 'User', email: 'a@example.test', phone: null, position_id: null, departement_id: null }, neonRow = supabaseRow, neonError = false } = {}) {
  let reads = 0;
  const client = { auth: { getUser: async () => ({ data: { user: tokenValid ? { id: '00000000-0000-4000-8000-000000000001' } : null }, error: null }) }, from() { return { select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: supabaseRow, error: null }) }; } };
  const imports = { '@supabase/supabase-js': { createClient: () => client }, '@/lib/neon': { readNeon: async () => { reads++; if (neonError) throw Error('unavailable'); return neonRow ? [neonRow] : []; } } };
  const text = readFileSync(new URL('../../app/api/profile/neon/route.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  runInNewContext(code, { exports, require: name => imports[name], Response, process: { env: { NEXT_PUBLIC_SUPABASE_URL: 'https://example.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test' } } });
  return { get: exports.GET, reads: () => reads };
}
const request = (token) => new Request('http://localhost/api/profile/neon', { headers: token ? { authorization: 'Bearer token' } : {} });

test('profil menolak permintaan tanpa sesi dan tidak membaca Neon', async () => {
  const route = makeRoute();
  assert.equal((await route.get(request(false))).status, 401);
  assert.equal(route.reads(), 0);
});
test('salinan Neon digunakan hanya jika semua data profil cocok', async () => {
  const route = makeRoute(); const response = await route.get(request(true));
  assert.equal(response.status, 200); assert.equal(response.headers.get('x-profile-source'), 'neon');
});
test('profil tetap dari Supabase ketika salinan berbeda atau Neon gagal', async () => {
  for (const options of [{ neonRow: { full_name: 'Old', email: 'a@example.test', phone: null, position_id: null, departement_id: null } }, { neonError: true }]) {
    const route = makeRoute(options); const response = await route.get(request(true));
    assert.equal(response.status, 200); assert.equal(response.headers.get('x-profile-source'), 'supabase');
    assert.equal((await response.json()).data.full_name, 'User');
  }
});
