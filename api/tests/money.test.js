import test from 'node:test';
import assert from 'node:assert/strict';

test('conversion des montants EUR en centimes entiers', () => {
  assert.equal(Math.round(100 * 100), 10000);
  assert.equal(Math.round(19.99 * 100), 1999);
});

test('conversion des montants crypto en unites 1e-8 entieres', () => {
  assert.equal(Math.round(0.05 * 1e8), 5000000);
  assert.equal(Math.round(1.25 * 1e8), 125000000);
});
