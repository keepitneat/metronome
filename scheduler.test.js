// scheduler.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextEvent } from './scheduler.js';

// Walk the sequencer N events, collecting the flags emitted for each.
function walk(start, n) {
  let s = { ...start };
  const out = [];
  for (let i = 0; i < n; i++) {
    const e = nextEvent(s);
    out.push({ isAccent: e.isAccent, isSubdivision: e.isSubdivision, interval: e.interval });
    s = { ...s, currentBeat: e.currentBeat, currentSub: e.currentSub };
  }
  return out;
}

test('4/4, no subdivision: accent on beat 1 of EACH bar, not just the first', () => {
  const seq = walk({ bpm: 120, beatsPerBar: 4, subdivision: 1, currentBeat: 0, currentSub: 0 }, 8);
  assert.deepEqual(seq.map(e => e.isAccent), [true, false, false, false, true, false, false, false]);
  assert.deepEqual(seq.map(e => e.isSubdivision), Array(8).fill(false));
  assert.equal(seq[0].interval, 0.5); // 60/120
});

test('3/4 differs from 4/4: accent every 3rd beat', () => {
  const seq = walk({ bpm: 120, beatsPerBar: 3, subdivision: 1, currentBeat: 0, currentSub: 0 }, 6);
  assert.deepEqual(seq.map(e => e.isAccent), [true, false, false, true, false, false]);
});

test('eighth-note subdivision: off-beats flagged as subdivisions, interval halved', () => {
  const seq = walk({ bpm: 120, beatsPerBar: 4, subdivision: 2, currentBeat: 0, currentSub: 0 }, 4);
  assert.deepEqual(seq.map(e => e.isAccent), [true, false, false, false]);
  assert.deepEqual(seq.map(e => e.isSubdivision), [false, true, false, true]);
  assert.equal(seq[0].interval, 0.25); // 0.5 / 2
});

test('triplets: two subdivisions between each main beat', () => {
  const seq = walk({ bpm: 90, beatsPerBar: 2, subdivision: 3, currentBeat: 0, currentSub: 0 }, 6);
  assert.deepEqual(seq.map(e => e.isSubdivision), [false, true, true, false, true, true]);
  assert.deepEqual(seq.map(e => e.isAccent), [true, false, false, false, false, false]);
});
