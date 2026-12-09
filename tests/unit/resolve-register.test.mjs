import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../lib/resolve-register.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const exports = {};
runInNewContext(code, { exports, require: () => ({}) });

function client(rows, fail = false) {
  return { from() { const filters = []; return {
    select() { return this; },
    eq(k, v) { filters.push([k, v]); return this; },
    is(k, v) { filters.push([k, v]); return this; },
    async maybeSingle() {
      if (fail) return { data: null, error: { message: 'database error' } };
      return { data: rows.find(r => filters.every(([k, v]) => r[k] === v)) ?? null, error: null };
    },
  }; } };
}

test('resolve employee by linked auth ID even when employee ID differs', async () => {
  const result = await exports.resolveRegister(client([{ id: 'employee-id', auth_user_id: 'auth-id', is_active: true }]), 'auth-id');
  assert.equal(result.data.id, 'employee-id');
});

test('legacy ID fallback only matches profiles without an auth link', async () => {
  const legacy = await exports.resolveRegister(client([{ id: 'auth-id', auth_user_id: null }]), 'auth-id');
  assert.equal(legacy.data.id, 'auth-id');
  const wrongLink = await exports.resolveRegister(client([{ id: 'auth-id', auth_user_id: 'someone-else' }]), 'auth-id');
  assert.equal(wrongLink.data, null);
});

test('database errors are propagated instead of trying an unrelated identity', async () => {
  const result = await exports.resolveRegister(client([], true), 'auth-id');
  assert.ok(result.error);
});
