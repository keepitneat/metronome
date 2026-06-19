// presets.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY, SCHEMA_VERSION, defaultState,
  loadState, saveState, setSettings, addPreset, deletePreset,
} from './presets.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('defaultState: 120 BPM, 4/4, no subdivision, wood, pendulum, no presets', () => {
  const s = defaultState();
  assert.equal(s.version, SCHEMA_VERSION);
  assert.deepEqual(s.settings, { bpm: 120, beatsPerBar: 4, subdivision: 1, sound: 'wood', visual: 'pendulum', accent: true });
  assert.deepEqual(s.presets, []);
});

test('loadState: corrupt JSON falls back to default', () => {
  const s = loadState(fakeStorage({ [STORAGE_KEY]: '{not json' }));
  assert.equal(s.settings.bpm, 120);
});

test('setSettings merges immutably', () => {
  const base = defaultState();
  const next = setSettings(base, { bpm: 96 });
  assert.equal(next.settings.bpm, 96);
  assert.equal(base.settings.bpm, 120);         // original untouched
  assert.equal(next.settings.beatsPerBar, 4);   // other fields preserved
});

test('addPreset stores current settings under a name; second preset coexists', () => {
  let s = addPreset(defaultState(), 'p1', 'Waltz', { bpm: 132, beatsPerBar: 3, subdivision: 1, sound: 'wood', visual: 'pendulum' });
  s = addPreset(s, 'p2', 'Practice', { bpm: 80, beatsPerBar: 4, subdivision: 2, sound: 'beep', visual: 'pulse' });
  assert.equal(s.presets.length, 2);
  assert.equal(s.presets[0].name, 'Waltz');
  assert.equal(s.presets[1].settings.subdivision, 2);
});

test('deletePreset removes only the target', () => {
  let s = addPreset(defaultState(), 'p1', 'Waltz', defaultState().settings);
  s = addPreset(s, 'p2', 'Practice', defaultState().settings);
  s = deletePreset(s, 'p1');
  assert.equal(s.presets.length, 1);
  assert.equal(s.presets[0].id, 'p2');
});

test('save then load round-trips presets', () => {
  const storage = fakeStorage();
  const s = addPreset(defaultState(), 'p1', 'Waltz', defaultState().settings);
  saveState(storage, s);
  assert.equal(loadState(storage).presets[0].name, 'Waltz');
});
