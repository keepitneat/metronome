// app.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { wireUp } from './app.js';

function setup() {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { pretendToBeVisual: true });
  const { document } = dom.window;
  const storage = (() => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k,v)=>m.set(k,String(v)) }; })();
  const audioContext = {
    currentTime: 0, state: 'suspended',
    resume() { this.state = 'running'; return Promise.resolve(); },
    createOscillator: () => ({ type:'', frequency:{ value:0 }, connect: () => ({ connect(){} }), start(){}, stop(){} }),
    createGain: () => ({ gain:{ setValueAtTime(){}, linearRampToValueAtTime(){}, exponentialRampToValueAtTime(){} }, connect: (n)=>n }),
    destination: {},
  };
  const api = wireUp({
    document, window: dom.window, storage,
    makeAudioContext: () => audioContext,
    promptFn: () => 'Test',
  });
  return { document, window: dom.window, storage, audioContext, api };
}

test('slider input updates the BPM readout and tempo marking', () => {
  const { document, window } = setup();
  const slider = document.getElementById('bpm-slider');
  slider.value = '90';
  slider.dispatchEvent(new window.Event('input'));
  assert.equal(document.getElementById('bpm').textContent, '90');
  assert.equal(document.getElementById('tempo-mark').textContent, 'Andante');
});

test('Space toggles Start/Stop (aria-pressed flips)', () => {
  const { document, window } = setup();
  const start = document.getElementById('start');
  assert.equal(start.getAttribute('aria-pressed'), 'false');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ' }));
  assert.equal(start.getAttribute('aria-pressed'), 'true');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ' }));
  assert.equal(start.getAttribute('aria-pressed'), 'false');
});

test('saving then loading a preset restores BPM to the UI', () => {
  const { document, window } = setup();
  const slider = document.getElementById('bpm-slider');
  slider.value = '132';
  slider.dispatchEvent(new window.Event('input'));
  document.getElementById('save-preset').click();        // promptFn returns 'Test'
  slider.value = '60'; slider.dispatchEvent(new window.Event('input'));
  const presetBtn = document.querySelector('#preset-list button'); // the load button for the saved preset
  presetBtn.click();
  assert.equal(document.getElementById('bpm').textContent, '132');
});

test('sound select is populated from SOUNDS', () => {
  const { document } = setup();
  const sound = document.getElementById('sound');
  assert.ok(sound.options.length >= 3);
});
