import test from 'node:test';
import assert from 'node:assert/strict';
import { referencesMatch } from '../../scripts/salin-karyawan-wajah-uji.mjs';

const employee = { position_id: 'p', department_id: 'd' };
const positions = new Map([['p', { id: 'p', title: 'IT' }]]);
const departments = new Map([['d', { id: 'd', name: 'IT Department' }]]);

test('referensi harus sama di sumber dan branch Neon', () => {
  assert.equal(referencesMatch(employee, positions, positions, departments, departments), true);
  assert.equal(referencesMatch(employee, positions, new Map(), departments, departments), false);
  assert.equal(referencesMatch(employee, positions, new Map([['p', { title: 'Different' }]]), departments, departments), false);
  assert.equal(referencesMatch(employee, positions, positions, departments, new Map()), false);
});
