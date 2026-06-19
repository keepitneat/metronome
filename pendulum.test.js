// pendulum.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armAngle, swingAmplitude, beatWindow } from './pendulum.js';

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

test('beatWindow PREDICTS the next beat from tempo when none is scheduled yet (the no-freeze fix)', () => {
  // The scheduler only queues beats ~100ms ahead, so for most of a beat there is NO
  // future entry in the queue. Without prediction the window would be null and the arm
  // would freeze until the next beat is scheduled, then lurch. The window must extend
  // forward (prevTime + beatSeconds) so the arm sweeps the WHOLE beat continuously.
  const queue = [{ time: 0.05, beatNumber: 0 }, { time: 0.55, beatNumber: 1 }];
  const w = beatWindow(queue, 0.70, 0.5); // now is past the last queued beat (the freeze zone)
  assert.equal(w.prevTime, 0.55);
  assert.equal(+w.nextTime.toFixed(5), 1.05);  // predicted: 0.55 + 0.5
  assert.equal(w.prevBeatNumber, 1);
});

test('beatWindow uses the REAL next beat when one is already scheduled', () => {
  const queue = [{ time: 0.55, beatNumber: 1 }, { time: 1.05, beatNumber: 2 }];
  const w = beatWindow(queue, 0.70, 0.5);
  assert.equal(w.prevTime, 0.55);
  assert.equal(w.nextTime, 1.05);   // real scheduled time, not the prediction
  assert.equal(w.prevBeatNumber, 1);
});

test('beatWindow returns null before the first beat (nothing to anchor to)', () => {
  assert.equal(beatWindow([{ time: 0.05, beatNumber: 0 }], 0.0, 0.5), null);
});
