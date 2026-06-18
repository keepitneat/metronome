// tempo.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BPM_MIN, BPM_MAX, clampBpm, secondsPerBeat, tempoMarking, clampBeatsPerBar, clampSubdivision } from './tempo.js';

test('clampBpm clamps to the 30–250 range and rounds to integer', () => {
  assert.equal(clampBpm(10), BPM_MIN);
  assert.equal(clampBpm(999), BPM_MAX);
  assert.equal(clampBpm(120.6), 121);
  assert.equal(clampBpm(120), 120);
});

test('secondsPerBeat: 120 BPM is 0.5s, 60 BPM is 1s', () => {
  assert.equal(secondsPerBeat(120), 0.5);
  assert.equal(secondsPerBeat(60), 1);
});

test('tempoMarking maps representative tempos to Italian terms', () => {
  assert.equal(tempoMarking(30), 'Grave');
  assert.equal(tempoMarking(50), 'Largo');
  assert.equal(tempoMarking(72), 'Adagio');
  assert.equal(tempoMarking(90), 'Andante');
  assert.equal(tempoMarking(112), 'Moderato'); // boundary: Moderato is [108,120)
  assert.equal(tempoMarking(120), 'Allegro');  // boundary: Allegro is [120,168)
  assert.equal(tempoMarking(170), 'Vivace');
  assert.equal(tempoMarking(185), 'Presto');
  assert.equal(tempoMarking(210), 'Prestissimo');
});

test('tempoMarking has no gaps across the whole range', () => {
  for (let b = BPM_MIN; b <= BPM_MAX; b++) {
    assert.equal(typeof tempoMarking(b), 'string');
    assert.ok(tempoMarking(b).length > 0);
  }
});

test('clampBeatsPerBar holds 1–12 and rejects malformed values', () => {
  assert.equal(clampBeatsPerBar(4), 4);
  assert.equal(clampBeatsPerBar(0), 1);   // a 0 would busy-loop the scheduler
  assert.equal(clampBeatsPerBar(99), 12);
  assert.equal(clampBeatsPerBar(3.4), 3);
});

test('clampSubdivision only allows 1|2|3|4, else 1', () => {
  assert.equal(clampSubdivision(3), 3);
  assert.equal(clampSubdivision(0), 1);
  assert.equal(clampSubdivision(7), 1);
  assert.equal(clampSubdivision(undefined), 1);
});
