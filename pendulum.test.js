// pendulum.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armAngle, swingAmplitude } from './pendulum.js';

test('armAngle: even/odd beats alternate swing direction, continuous at boundaries', () => {
  const amp = 30;
  assert.equal(+armAngle(0, 0, amp).toFixed(5), 30);    // beat 0 starts far +
  assert.equal(+armAngle(0, 1, amp).toFixed(5), -30);   // ...and ends far −
  assert.equal(+armAngle(1, 0, amp).toFixed(5), -30);   // beat 1 starts where beat 0 ended — no jump
  assert.equal(+armAngle(1, 1, amp).toFixed(5), 30);    // ...swings back to +
  assert.equal(+armAngle(0, 0.5, amp).toFixed(5), 0);   // through center mid-beat
});

test('armAngle parity uses the ABSOLUTE beatNumber, so it is stable at large indices', () => {
  // This is the no-drift guarantee: even after the beat queue evicts old entries,
  // parity is driven by the monotonic index, never a queue position — so the arm never flips sides.
  const amp = 30;
  assert.equal(+armAngle(100, 0, amp).toFixed(5), 30);  // even → far +
  assert.equal(+armAngle(101, 0, amp).toFixed(5), -30); // odd  → far −
});

test('swingAmplitude is full at moderate tempo and eased-down at very high tempo', () => {
  const slow = swingAmplitude(90);
  const fast = swingAmplitude(240);
  assert.ok(fast < slow);
  assert.ok(fast > 0); // never collapses to nothing
});

test('swingAmplitude never exceeds the max below the high-BPM threshold', () => {
  assert.equal(swingAmplitude(60), swingAmplitude(120)); // both full amplitude
});
