import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const code = ts.transpileModule(readFileSync(new URL('../../app/smki/dashboard/page.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

const ast = ts.createSourceFile('page.tsx', readFileSync(new URL('../../app/smki/dashboard/page.tsx', import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let checkAccess;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'checkAccess') checkAccess = node.initializer.getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast);
for (const subView of ['dashboard', 'log-activity', 'profile']) {
  test(`${subView} only waits for data that belongs to that view`, async () => {
    let dashboardReads = 0, loading = true;
    const context = {
      subView, IT_DEPARTMENT_ID: 'it', router: { push() { assert.fail('Unexpected redirect'); }, replace() { assert.fail('Unexpected redirect'); } },
      supabase: {
        auth: { getSession: async () => ({ data: { session: { user: { id: 'it-user' } } } }) },
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { departement_id: 'it', full_name: 'IT User', is_active: true }, error: null }) }) }) }),
      },
      setCurrentUserFullName() {}, setDashboardError() {}, setIsLoading(value) { loading = value; },
      fetchDashboardData: async () => { dashboardReads++; },
    };
    const source = ts.transpileModule(`this.run = ${checkAccess};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    runInNewContext(source, context);
    await context.run();
    assert.equal(dashboardReads, subView === 'dashboard' ? 1 : 0);
    assert.equal(loading, false);
  });
}

// Render the real route after loading, without running effects or contacting the database.
for (const tab of [null, 'log-activity', 'log-login', 'profile']) {
  test(`SMKI dashboard route renders the correct content for tab=${tab}`, () => {
    let stateIndex = 0;
    const exports = {};
    const text = value => value;
    const dependencies = {
      react: { ...React, useEffect() {}, useState(initial) {
        return [stateIndex++ === 0 ? false : initial, () => {}];
      } },
      'next/navigation': { useRouter: () => ({}), useSearchParams: () => new URLSearchParams(tab ? { tab } : {}) },
      '@/components/language': { Text: ({ children }) => children, LanguageSwitcher: () => null, useUiText: () => text, getUiText: text },
      '@/components/profile/ProfileContent': { default: () => React.createElement('div', null, 'PROFILE_CONTENT') },
      '@/app/smki/log-activity': { default: ({ active }) => active ? React.createElement('div', null, 'ACTIVITY_CONTENT') : null },
      '@/components/smki-sidebar': { default: ({ activeMenu }) => React.createElement('nav', { 'data-menu': activeMenu }) },
      '@/lib/supabaseClient': { supabase: {} },
      '@/lib/activity': { IT_DEPARTMENT_ID: 'test-it' },
      '@/lib/mid-data-source': { useNeonActivityEvents: false },
      '@/query/activity': {},
      './skeleton': { default: () => React.createElement('div', null, 'LOADING_CONTENT') },
    };
    runInNewContext(code, { exports, URLSearchParams, require: name => {
      if (Object.hasOwn(dependencies, name)) return dependencies[name];
      if (name === 'react/jsx-runtime') return require(name);
      throw new Error(`Unexpected dependency: ${name}`);
    } });
    const html = renderToStaticMarkup(React.createElement(exports.default));
    const activity = tab === 'log-activity' || tab === 'log-login';
    assert.equal(html.includes('Dashboard SMKI — Aktivasi Akun Karyawan'), tab === null);
    assert.equal(html.includes('Riwayat Pembuatan Akun'), tab === null);
    assert.equal(html.includes('ACTIVITY_CONTENT'), activity);
    assert.equal(html.includes('PROFILE_CONTENT'), tab === 'profile');
    assert.ok(html.includes(`data-menu="${activity ? 'log-activity' : 'dashboard'}"`));
    assert.ok(!html.includes('LOADING_CONTENT'));
  });
}
