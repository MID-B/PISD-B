import test from 'node:test';
import assert from 'node:assert/strict';
import { compareKeys } from '../../scripts/audit-neon-migration.mjs';

test('laporan ID membedakan baris yang sama dan baris yang hanya ada di salah satu database', () => {
  assert.deepEqual(compareKeys(['a', 'b', 'b'], ['b', 'c']), { matched: 1, onlySupabase: 1, onlyNeon: 1 });
});

test('jumlah sama tidak menyembunyikan ID yang berbeda', () => {
  assert.deepEqual(compareKeys(['a', 'b'], ['a', 'c']), { matched: 1, onlySupabase: 1, onlyNeon: 1 });
});
