import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const { NextRequest } = require('next/server');
function assertPrivateUncached(response) {
  const directives = new Set((response.headers.get('cache-control') ?? '').split(',').map(value => value.trim()));
  assert.ok(directives.has('private'), 'Authenticated responses must remain private');
  assert.ok(directives.has('no-store'), 'Authenticated responses must not be stored');
}
function load(file, ssr, modules = {}) {
  const exports = {};
  const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  runInNewContext(outputText, {
    exports, URL, require: (name) => name === '@supabase/ssr' ? ssr : Object.hasOwn(modules, name) ? modules[name] : require(name),
    process: { env: { NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-key' } },
  });
  return exports;
}

test('protected MID and SMKI pages redirect to login without a verified user', async () => {
  const { proxy } = load('proxy.ts', {
    createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null }, error: null }) } }),
  });
  for (const path of ['/dashboard', '/dashboard/sales-performance', '/smki/dashboard', '/smki/dashboard/loglogin', '/landing-page']) {
    const response = await proxy(new NextRequest(`http://localhost:3000${path}`));
    assert.equal(response.status, 307);
    assert.equal(response.headers.get('location'), 'http://localhost:3000/login');
    assertPrivateUncached(response);
  }
});

test('refreshed cookies reach the request and response for a verified user', async () => {
  const request = new NextRequest('http://localhost:3000/dashboard');
  const { proxy } = load('proxy.ts', {
    createServerClient: (_, __, { cookies }) => ({ auth: { getUser: async () => {
      cookies.setAll([{ name: 'sb-test-auth-token', value: 'refreshed-session', options: { path: '/', sameSite: 'lax' } }]);
      return { data: { user: { id: 'verified-user' } }, error: null };
    } } }),
  });
  const response = await proxy(request);
  assert.equal(response.status, 200);
  assert.equal(request.cookies.get('sb-test-auth-token').value, 'refreshed-session');
  assert.equal(response.cookies.get('sb-test-auth-token').value, 'refreshed-session');
  assert.equal(response.headers.get('x-middleware-request-cookie').includes('sb-test-auth-token=refreshed-session'), true);
  assertPrivateUncached(response);
});

test('redirect preserves cookie expiry from Supabase without clearing unrelated cookies', async () => {
  const { proxy } = load('proxy.ts', {
    createServerClient: (_, __, { cookies }) => ({ auth: { getUser: async () => {
      cookies.setAll([{ name: 'sb-test-auth-token', value: '', options: { path: '/', maxAge: 0 } }]);
      return { data: { user: null }, error: { code: 'session_not_found' } };
    } } }),
  });
  const response = await proxy(new NextRequest('http://localhost:3000/smki/dashboard', { headers: { cookie: 'sb-unrelated=keep' } }));
  assert.equal(response.status, 307);
  assert.equal(response.cookies.get('sb-test-auth-token').value, '');
  assert.equal(response.cookies.get('sb-unrelated'), undefined);
});

test('shared browser client uses cookie-compatible SSR client', () => {
  const browserClient = { auth: {} };
  let created = false;
  const { supabase } = load('lib/supabaseClient.ts', {
    createBrowserClient: () => { created = true; return browserClient; },
  });
  assert.equal(created, true);
  assert.equal(supabase, browserClient);
});

test('Neon reports authorize the server-verified Supabase account and its current profile', async () => {
  const director = '0ec333af-8737-413f-adab-841a3067e485';
  const itPosition = '265c9357-105c-437c-a244-6897122f17c1';
  const itDepartment = '8113ab6f-d5cc-4c94-bbf6-e08047931fab';
  const { checkReportAccess } = load('lib/report-access.ts', null, {
    'server-only': {},
    '@/lib/activity': { IT_DEPARTMENT_ID: itDepartment },
    '@/lib/loginDestination': load('lib/loginDestination.ts'),
  });
  function client(profile, validToken = true) {
    return {
      auth: { getUser: async (token) => {
        assert.equal(token, 'test-token');
        return { data: { user: validToken ? { id: 'verified-id', user_metadata: { position_id: director } } : null } };
      } },
      from(table) {
        assert.equal(validToken, true);
        assert.equal(table, 'b2_register');
        return { select: () => ({
          eq(column, id) {
            assert.equal(column, 'id');
            assert.equal(id, 'verified-id');
            return { maybeSingle: async () => ({ data: profile }) };
          },
        }) };
      },
    };
  }
  assert.equal(await checkReportAccess(client(null, false), 'test-token', 'MID'), 401);
  assert.equal(await checkReportAccess(client({ position_id: director, is_active: false }), 'test-token', 'MID'), 403);
  assert.equal(await checkReportAccess(client({ position_id: director, is_active: true }), 'test-token', 'MID'), 200);
  assert.equal(await checkReportAccess(client({ position_id: itPosition, is_active: true }), 'test-token', 'MID'), 403);
  assert.equal(await checkReportAccess(client({ position_id: itPosition, is_active: true }), 'test-token', 'SMKI'), 200);
});
