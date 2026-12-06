import test from 'node:test';
import assert from 'node:assert/strict';
import { positionIsSafe } from '../../scripts/salin-posisi-wajah-uji.mjs';
const candidate = { id:'p', code:'P', title:'Position', department_id:'d', created_at:'2026-01-01', is_global:false };
const departments = new Map([['d', { id:'d', name:'IT' }]]);
test('posisi hanya disalin jika departemen sesuai dan tidak bertabrakan', () => {
  assert.equal(positionIsSafe(candidate, departments, departments, []), true);
  assert.equal(positionIsSafe(candidate, departments, new Map(), []), false);
  assert.equal(positionIsSafe(candidate, departments, departments, [{ id:'other', code:'P', title:'Other' }]), false);
  assert.equal(positionIsSafe(candidate, departments, departments, [{ id:'other', code:'X', title:'Position' }]), false);
  assert.equal(positionIsSafe({ ...candidate, is_global:null }, departments, departments, []), false);
});
