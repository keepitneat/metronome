// taptempo.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTapTempo } from './taptempo.js';

test('first tap returns null (need at least two to measure an interval)', () => {
  const t = createTapTempo({});
  assert.equal(t.tap(0), null);
});

test('two taps 500ms apart yield 120 BPM', () => {
  const t = createTapTempo({});
  t.tap(1000);
  assert.equal(t.tap(1500), 120);
});

test('averages multiple taps (steady 600ms → 100 BPM)', () => {
  const t = createTapTempo({});
  t.tap(0); t.tap(600); t.tap(1200);
  assert.equal(t.tap(1800), 100);
});

test('a gap longer than resetGapMs restarts the run', () => {
  const t = createTapTempo({ resetGapMs: 2000 });
  t.tap(0);
  t.tap(500);            // establishes 120
  const after = t.tap(5000); // 4.5s gap → reset, treated as a fresh first tap
  assert.equal(after, null);
});

test('clamps absurd tempos into the valid BPM range', () => {
  const t = createTapTempo({});
  t.tap(0);
  assert.equal(t.tap(10), 250);   // 10ms interval → way over max, clamped
});
