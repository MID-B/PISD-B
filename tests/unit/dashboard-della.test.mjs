import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load(path, imports, env = {}) {
  const code = ts.transpileModule(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  runInNewContext(code, { exports, require: (name) => { if (!(name in imports)) throw new Error(`Unexpected import ${name}`); return imports[name]; }, process: { env }, Response, URL, Date, console });
  return exports;
}
const next = { NextResponse: { json: (body, options) => Response.json(body, options) } };
const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://example.test', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon' };

test('MID dashboard rejects missing session and validates period before reading data', async () => {
  let reads = 0;
  const route = load('app/api/dashboard/route.ts', {
    'next/server': next, '@supabase/supabase-js': { createClient: () => ({}) },
    '@/lib/report-access': { checkReportAccess: async () => 200 },
    '@/lib/neon-auth': { getNeonAuthPreview: () => null, checkNeonMidSession: async () => 401 },
    '@/lib/neon': { readNeon: async () => { reads++; return []; } },
  }, env);
  assert.equal((await route.GET(new Request('http://localhost/api/dashboard'))).status, 401);
  assert.equal((await route.GET(new Request('http://localhost/api/dashboard?start_period=invalid', { headers: { authorization: 'Bearer x' } }))).status, 400);
  assert.equal(reads, 0);
});

test('MID dashboard keeps financial data when Neon denies KPI access', async () => {
  const client = { from() { return { select() { return this; }, order() { return this; }, range: async () => ({ data: [{ overall_score: 80 }, { overall_score: 100 }], error: null }) }; } };
  const route = load('app/api/dashboard/route.ts', {
    'next/server': next, '@supabase/supabase-js': { createClient: () => client },
    '@/lib/report-access': { checkReportAccess: async () => 200 },
    '@/lib/neon-auth': { getNeonAuthPreview: () => null },
    '@/lib/neon': { readNeon: async (fn) => fn({ $queryRaw: async (sql) => {
      const query = sql.join('');
      if (query.includes('d4_kpi_assessments')) throw Error('permission denied');
      if (query.includes('c1_get_sales_overview_analytics') || query.includes('c1_get_sales_overview_macro')) return [];
      if (query.includes('outstanding')) return [{ outstanding: 12 }];
      return [{ period_month: '2026-01-01', total_revenue: 100, total_profit: 40 }];
    } }) },
  }, env);
  const response = await route.GET(new Request('http://localhost/api/dashboard?start_period=2026-01&end_period=2026-12', { headers: { authorization: 'Bearer x' } }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.data.avg_kpi_score, 90);
  assert.equal(result.data.summary.profit, 40);
});

test('SMKI dashboard serves current permitted rows and excludes Neon-only records', async () => {
  const registered = [{ id: 'current', full_name: 'Newest' }];
  const accepted = [{ application_id: 'permitted', full_name: 'Candidate' }];
  const client = { from(table) { const result = { data: table === 'b2_register' ? registered : accepted, error: null }; return { select() { return { order() { return Promise.resolve(result); }, then(resolve) { return Promise.resolve(result).then(resolve); } }; } }; } };
  const route = load('app/api/smki/dashboard/route.ts', {
    'next/server': next, '@supabase/supabase-js': { createClient: () => client },
    '@/lib/report-access': { checkReportAccess: async () => 200 },
    '@/lib/mid-data-source': { useNeonActivityReads: false },
    '@/lib/neon': { readNeon: async (fn) => fn({ $queryRaw: async (sql) => sql.join('').includes('b2_register') ? [{ id: 'current', full_name: 'Old' }, { id: 'hidden', full_name: 'Hidden' }] : [{ application_id: 'permitted', full_name: 'Candidate' }, { application_id: 'hidden', full_name: 'Hidden' }] }) },
  }, env);
  assert.equal((await route.GET(new Request('http://localhost/api/smki/dashboard'))).status, 401);
  const response = await route.GET(new Request('http://localhost/api/smki/dashboard', { headers: { authorization: 'Bearer x' } }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.registered, registered);
  assert.deepEqual(result.accepted, accepted);
  assert.equal(route.POST, undefined);
});

test('SMKI dashboard keeps Supabase data when Neon denies access', async () => {
  const registered = [{ id: 'current', full_name: 'User' }];
  const accepted = [{ application_id: 'candidate', full_name: 'Candidate' }];
  const client = { from(table) { const result = { data: table === 'b2_register' ? registered : accepted, error: null }; return { select() { return { order() { return Promise.resolve(result); }, then(resolve) { return Promise.resolve(result).then(resolve); } }; } }; } };
  const route = load('app/api/smki/dashboard/route.ts', {
    'next/server': next, '@supabase/supabase-js': { createClient: () => client },
    '@/lib/report-access': { checkReportAccess: async () => 200 },
    '@/lib/mid-data-source': { useNeonActivityReads: false },
    '@/lib/neon': { readNeon: async () => { throw Error('permission denied'); } },
  }, env);
  const response = await route.GET(new Request('http://localhost/api/smki/dashboard', { headers: { authorization: 'Bearer x' } }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.registered, registered);
  assert.deepEqual(result.accepted, accepted);
});

test('SMKI dashboard reads only PostgreSQL rows after access is allowed when full reads are enabled', async () => {
  let supabaseReads = 0;
  const client = { from() { supabaseReads++; throw Error('Supabase rows must not be read'); } };
  const registered = [{ id: 'aiven', full_name: 'Aiven User' }];
  const accepted = [{ application_id: 'aiven-candidate', full_name: 'Candidate' }];
  let access = 403;
  const route = load('app/api/smki/dashboard/route.ts', {
    'next/server': next, '@supabase/supabase-js': { createClient: () => client },
    '@/lib/report-access': { checkReportAccess: async () => access },
    '@/lib/mid-data-source': { useNeonActivityReads: true },
    '@/lib/neon': { readNeon: async (fn) => fn({ $queryRaw: async (sql) => sql.join('').includes('b2_register') ? registered : accepted }) },
  }, env);
  assert.equal((await route.GET(new Request('http://localhost/api/smki/dashboard', { headers: { authorization: 'Bearer x' } }))).status, 403);
  access = 200;
  const response = await route.GET(new Request('http://localhost/api/smki/dashboard', { headers: { authorization: 'Bearer x' } }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { registered, accepted });
  assert.equal(supabaseReads, 0);
});
