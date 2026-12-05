import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load(path, imports, extra = {}) {
  const input = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
  const code = ts.transpileModule(input, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  runInNewContext(code, { exports, require: name => { if (!(name in imports)) throw Error(`Unexpected import: ${name}`); return imports[name]; }, Response, Request, Date, Intl, console, ...extra });
  return exports;
}

for (const path of ['app/api/login-log/heartbeat/route.ts', 'app/api/login-log/logout/route.ts']) {
  test(`${path} mode strict tidak menulis riwayat Supabase ketika baris Neon tidak ada`, async () => {
    let supabaseLogAccesses = 0;
    const admin = {
      auth: { getUser: async () => ({ data: { user: { id: 'uid' } }, error: null }) },
      from(table) {
        if (table === 'b3_log_login') supabaseLogAccesses++;
        return { select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data: { id: 'uid', is_active: true }, error: null }) };
      },
    };
    const imports = {
      '@/lib/supabaseAdmin': { getSupabaseAdmin: () => admin },
      '@/lib/mid-data-source': { strictNeonLoginHistory: true, useNeonLoginHistory: true },
      '@/lib/neon-login-log': { heartbeatNeonLogin: async () => false, closeNeonLogin: async () => false },
    };
    const route = load(path, imports);
    const response = await route.POST(new Request('http://localhost/api/login-log', { method: 'POST', headers: { authorization: 'Bearer token' } }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).logged, false);
    assert.equal(supabaseLogAccesses, 0);
  });
}

test('mode strict tidak mengalihkan pencatatan login ke Supabase jika profil Neon belum cocok', async () => {
  let reads = 0;
  const supabase = { auth: { getSession: async () => ({ data: { session: { access_token: 'token' } }, error: null }), getUser: async () => { reads++; throw Error('unexpected'); } } };
  const tracklog = load('query/tracklog.ts', {
    '@/lib/supabaseClient': { supabase },
    '@/lib/mid-data-source': { strictNeonLoginHistory: true, useNeonLoginHistory: true },
  }, { fetch: async () => new Response(null, { status: 409 }) });
  await assert.rejects(tracklog.recordLogin(), /Gagal menyimpan riwayat login/);
  assert.equal(reads, 0);
});
