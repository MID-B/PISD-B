import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';
import * as React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const compile = source => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
function calendarHarness() {
  const state = [];
  let index = 0;
  const changes = [];
  const exports = {};
  runInNewContext(compile(readFileSync(new URL('../../components/date-filter.tsx', import.meta.url), 'utf8')), {
    exports, Intl, Date, require: name => name === 'react' ? { ...React,
      useState(initial) { const key = index++; if (!(key in state)) state[key] = typeof initial === 'function' ? initial() : initial; return [state[key], value => { state[key] = value; }]; },
      useRef: () => ({ current: null }), useEffect() {},
    } : name === '@/components/language' ? { useLanguage: () => 'id' } : require(name),
  });
  const render = () => { index = 0; return exports.default({ id: 'qa-date', value: '2028-02-12', label: 'Tanggal', onChange: value => changes.push(value) }); };
  return { render, changes };
}
function find(node, predicate) {
  if (!React.isValidElement(node)) return null;
  if (predicate(node)) return node;
  for (const child of React.Children.toArray(node.props.children)) { const result = find(child, predicate); if (result) return result; }
  return null;
}
test('Katalon can open the DOM calendar, navigate months, select leap day and clear dates', () => {
  const { render, changes } = calendarHarness();
  let tree = render();
  find(tree, node => node.props.id === 'qa-date').props.onClick();
  tree = render();
  assert.ok(find(tree, node => node.props.role === 'dialog'));
  find(tree, node => node.props.id === 'qa-date-next-month').props.onClick();
  tree = render();
  assert.ok(find(tree, node => node.props['data-date'] === '2028-03-31'));
  find(tree, node => node.props.id === 'qa-date-previous-month').props.onClick();
  tree = render();
  assert.equal(find(tree, node => node.props['data-date'] === '2028-02-30'), null);
  find(tree, node => node.props['data-date'] === '2028-02-29').props.onClick();
  assert.deepEqual(changes, ['2028-02-29']);
  assert.equal(find(render(), node => node.props.role === 'dialog'), null);
  find(render(), node => node.props.id === 'qa-date').props.onClick();
  find(render(), node => node.props.id === 'qa-date-clear').props.onClick();
  assert.deepEqual(changes, ['2028-02-29', '']);
});

test('role remains Director during a new page profile request even when auth metadata has no position', async () => {
  const source = readFileSync(new URL('../../app/dashboard/dashboard-shell.tsx', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('shell.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let loader;
  function visit(node) { if (ts.isFunctionDeclaration(node) && node.name?.text === 'loadProfile') loader = node.getText(ast); ts.forEachChild(node, visit); }
  visit(ast);
  const updates = [];
  const context = { disposed: false, revision: 1, guestProfile: { name: 'Guest', position: 'Belum login' },
    lastHeaderProfile: { userId: 'user-1', profile: { name: 'Louisa', position: 'Director' } },
    positionLabels: { director: 'Director' }, setProfile: profile => updates.push(profile),
    supabase: { auth: { getUser: async () => ({ data: { user: { id: 'user-1', email: 'example@test.local', user_metadata: {} } } }) },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { full_name: 'Louisa', position_id: 'director' } }) }) }) }) },
  };
  runInNewContext(compile(`${loader}\nglobalThis.run = loadProfile;`), context);
  await context.run(1);
  assert.deepEqual(updates.map(profile => profile.position), ['Director', 'Director']);
  updates.length = 0;
  context.supabase.auth.getUser = async () => ({ data: { user: null }, error: true });
  await context.run(1);
  assert.equal(context.lastHeaderProfile, null);
  assert.equal(updates.at(-1).position, 'Belum login');
});
