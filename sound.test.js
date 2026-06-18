// sound.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOUNDS, voice } from './sound.js';

test('SOUNDS lists 3–4 timbres, each with id + label', () => {
  assert.ok(SOUNDS.length >= 3 && SOUNDS.length <= 4);
  for (const s of SOUNDS) {
    assert.equal(typeof s.id, 'string');
    assert.equal(typeof s.label, 'string');
  }
});

test('accent is louder and higher-pitched than a normal beat', () => {
  const normal = voice('beep', { isAccent: false, isSubdivision: false });
  const accent = voice('beep', { isAccent: true, isSubdivision: false });
  assert.ok(accent.gain > normal.gain);
  assert.ok(accent.freq > normal.freq);
});

test('subdivision is quieter than a normal beat', () => {
  const normal = voice('beep', { isAccent: false, isSubdivision: false });
  const sub = voice('beep', { isAccent: false, isSubdivision: true });
  assert.ok(sub.gain < normal.gain);
});

test('unknown sound id falls back to a valid voice (no crash)', () => {
  const v = voice('does-not-exist', { isAccent: false, isSubdivision: false });
  assert.ok(v.freq > 0 && v.gain > 0 && v.duration > 0);
});
