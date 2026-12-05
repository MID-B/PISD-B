import test from 'node:test';
import assert from 'node:assert/strict';
import { compareKeys, compareProfileFields } from '../../scripts/audit-neon-migration.mjs';

test('laporan ID membedakan baris yang sama dan baris yang hanya ada di salah satu database', () => {
  assert.deepEqual(compareKeys(['a', 'b', 'b'], ['b', 'c']), { matched: 1, onlySupabase: 1, onlyNeon: 1 });
});

test('jumlah sama tidak menyembunyikan ID yang berbeda', () => {
  assert.deepEqual(compareKeys(['a', 'b'], ['a', 'c']), { matched: 1, onlySupabase: 1, onlyNeon: 1 });
});

test('perbedaan hak akses dan status akun dihitung tanpa menampilkan data akun', () => {
  const source = [{ id: 'a', is_active: true, departement_id: 'd1', full_name: 'Nama baru' }];
  const destination = [{ id: 'a', is_active: false, departement_id: 'd2', full_name: 'Nama lama' }];
  const result = compareProfileFields(source, destination);
  assert.equal(result.is_active, 1);
  assert.equal(result.departement_id, 1);
  assert.equal(result.auth_user_id, 0);
  assert.equal(result.full_name, 1);
});
