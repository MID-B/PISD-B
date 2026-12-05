import test from 'node:test';
import assert from 'node:assert/strict';
import { matchingEmployee } from '../../scripts/salin-biometrik-neon-uji.mjs';

test('referensi karyawan harus sama sebelum data wajah disalin', () => {
  const source = { id: '1', employee_id: 'EMP-1', full_name: 'Nama', email: 'x@example.test' };
  assert.equal(matchingEmployee(source, { ...source }), true);
  assert.equal(matchingEmployee(source, { ...source, id: '2' }), false);
  assert.equal(matchingEmployee(source, { ...source, email: 'y@example.test' }), false);
  assert.equal(matchingEmployee(source, null), false);
});
