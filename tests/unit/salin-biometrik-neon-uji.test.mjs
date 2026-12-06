import test from 'node:test';
import assert from 'node:assert/strict';
import { matchingEmployee, matchingTemplate } from '../../scripts/salin-biometrik-neon-uji.mjs';

test('referensi karyawan harus sama sebelum data wajah disalin', () => {
  const source = { id: '1', employee_id: 'EMP-1', full_name: 'Nama', email: 'x@example.test' };
  assert.equal(matchingEmployee(source, { ...source }), true);
  assert.equal(matchingEmployee(source, { ...source, id: '2' }), false);
  assert.equal(matchingEmployee(source, { ...source, email: 'y@example.test' }), false);
  assert.equal(matchingEmployee(source, null), false);
});

test('template dengan auth sama tetapi isi berbeda dianggap konflik', () => {
  const template = { id: 'a', auth_user_id: 'u', employee_id: 'e', embedding_model: 'm', embedding_version: 1, descriptors: [[0.2]], enrollment_quality: { b: 2, a: 1 }, sample_paths: [] };
  assert.equal(matchingTemplate(template, { ...template, id: 'b', enrollment_quality: { a: 1, b: 2 } }), true);
  assert.equal(matchingTemplate(template, { ...template, descriptors: [[0.4]] }), false);
  assert.equal(matchingTemplate(template, { ...template, auth_user_id: 'other' }), false);
  assert.equal(matchingTemplate(template, null), false);
});
