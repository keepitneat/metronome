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

// append to scheduler.test.js
import { createScheduler } from './scheduler.js';

// Fake clock + manually-pumped timer. advance(dt) moves the clock then fires
// the timers that were armed before this step; each tick re-arms a new one
// (captured for the NEXT advance, since the list is emptied first).
function harness() {
  let now = 0;
  const ctx = { get currentTime() { return now; } };
  let timers = [];
  const setTimeoutFn = (fn) => { timers.push(fn); return timers.length; };
  const clearTimeoutFn = () => { timers = []; };
  const scheduled = [];
  const advance = (dt) => { now += dt; const due = timers; timers = []; due.forEach(fn => fn()); };
  return { ctx, setTimeoutFn, clearTimeoutFn, scheduled, advance };
}

test('createScheduler schedules beats ahead on the audio clock at EXACT times', () => {
  const h = harness();
  const sched = createScheduler({
    audioContext: h.ctx,
    getState: () => ({ bpm: 120, beatsPerBar: 4, subdivision: 1 }),
    onSchedule: (time, info) => h.scheduled.push({ time: +time.toFixed(2), ...info }),
    setTimeoutFn: h.setTimeoutFn,
    clearTimeoutFn: h.clearTimeoutFn,
    lookahead: 25,
    scheduleAhead: 0.1,
  });
  sched.start();
  for (let i = 0; i < 20; i++) h.advance(0.05); // pump the clock deterministically to t=1.0
  assert.deepEqual(h.scheduled.map(s => s.time), [0.05, 0.55, 1.05]);
  assert.deepEqual(h.scheduled.map(s => s.isAccent), [true, false, false]);
  assert.deepEqual(h.scheduled.map(s => s.beatNumber), [0, 1, 2]);
  sched.stop();
});

test('a tempo change applies from the NEXT scheduled beat, with no seam (spec §8)', () => {
  const h = harness();
  let bpm = 120;
  const sched = createScheduler({
    audioContext: h.ctx,
    getState: () => ({ bpm, beatsPerBar: 4, subdivision: 1 }),
    onSchedule: (time, info) => h.scheduled.push({ time: +time.toFixed(2), ...info }),
    setTimeoutFn: h.setTimeoutFn,
    clearTimeoutFn: h.clearTimeoutFn,
    lookahead: 25,
    scheduleAhead: 0.1,
  });
  sched.start();   // beat #0 @0.05; nextNoteTime=0.55 already committed at 120 BPM
  bpm = 60;        // halve the tempo before 0.55 enters the window
  for (let i = 0; i < 40; i++) h.advance(0.05); // pump to t=2.0
  const times = h.scheduled.map(s => s.time);
  assert.deepEqual(times.slice(0, 3), [0.05, 0.55, 1.55]);
  assert.equal(+(times[1] - times[0]).toFixed(2), 0.5);
  assert.equal(+(times[2] - times[1]).toFixed(2), 1.0);
  sched.stop();
});
