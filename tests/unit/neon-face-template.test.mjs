import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

function load(rows, fail = false) {
  let queries = 0;
  const imports = { 'server-only': {}, '@/lib/neon': { readNeon: async (fn) => { queries++; if (fail) throw Error('unavailable'); return fn({ $queryRaw: async () => rows }); } } };
  const text = readFileSync(new URL('../../lib/neon-face-template.ts', import.meta.url), 'utf8');
  const code = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  runInNewContext(code, { exports, require: name => imports[name], JSON, Array });
  return { read: exports.readMatchingNeonFaceTemplate, queries: () => queries };
}
const current = { auth_user_id: 'same-user', embedding_model: 'model', descriptors: [[0.2, 0.5]] };

test('salinan wajah Neon hanya dipakai jika identitas, model, dan data sama', async () => {
  const candidate = { ...current, descriptors: [[0.2, 0.5]] };
  assert.equal(await load([candidate]).read('same-user', current), candidate);
  for (const row of [{ ...candidate, auth_user_id: 'other' }, { ...candidate, embedding_model: 'other' }, { ...candidate, descriptors: [[0.3, 0.5]] }, null]) {
    assert.equal(await load(row ? [row] : []).read('same-user', current), current);
  }
});

test('verifikasi tetap memakai sumber semula ketika Neon gagal', async () => {
  const reader = load([], true);
  assert.equal(await reader.read('same-user', current), current);
  assert.equal(reader.queries(), 1);
});
