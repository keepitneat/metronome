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

  // jsdom 24 does not implement matchMedia — stub it so install wiring works.
  if (!dom.window.matchMedia) {
    dom.window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
  }
  // jsdom does not expose maxTouchPoints — default to 0 (non-touch desktop).
  if (dom.window.navigator.maxTouchPoints === undefined) {
    Object.defineProperty(dom.window.navigator, 'maxTouchPoints', { value: 0, configurable: true });
  }

  // Full mock — createOscillator needs frequency.setValueAtTime + exponentialRampToValueAtTime
  // to match what sound.js actually calls (line 103–105).
  const makeFrequency = () => ({
    value: 0,
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const makeGain = () => ({
    gain: {
      value: 0,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
    },
    connect(n) { return n; },
  });
  const audioContext = {
    currentTime: 0, state: 'suspended',
    resume() { this.state = 'running'; return Promise.resolve(); },
    createOscillator() {
      return { type: '', frequency: makeFrequency(), connect(n) { return { connect() {} }; }, start() {}, stop() {} };
    },
    createGain: makeGain,
    createBiquadFilter() {
      return { type: '', frequency: makeFrequency(), Q: { value: 0 }, connect(n) { return n; } };
    },
    destination: {},
  };
  const api = wireUp({
    document, window: dom.window, storage,
    makeAudioContext: () => audioContext,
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

  // Open the inline preset naming form
  document.getElementById('save-preset').click();

  // Type the name into the inline input and commit via the Save button
  const nameInput = document.getElementById('preset-name-input');
  nameInput.value = 'Test';
  document.getElementById('preset-name-save').click();

  // A chip should now appear in the preset list
  assert.ok(document.querySelector('#preset-list .preset-chip'), 'a chip should appear in #preset-list');

  // Change BPM to something different
  slider.value = '60';
  slider.dispatchEvent(new window.Event('input'));

  // Click the load button (first button inside the chip)
  const presetBtn = document.querySelector('#preset-list button'); // the load button for the saved preset
  presetBtn.click();
  assert.equal(document.getElementById('bpm').textContent, '132');
});

test('inline preset form: hidden by default, revealed after clicking #save-preset', () => {
  const { document } = setup();
  const form = document.getElementById('preset-name-form');
  assert.ok(form.hidden, 'preset-name-form should be hidden by default');

  document.getElementById('save-preset').click();
  assert.equal(form.hidden, false, 'preset-name-form should be visible after clicking #save-preset');
});

test('inline preset form: Escape closes the form without saving', () => {
  const { document, window } = setup();
  document.getElementById('save-preset').click();

  const form = document.getElementById('preset-name-form');
  assert.equal(form.hidden, false, 'form should be open');

  const nameInput = document.getElementById('preset-name-input');
  nameInput.value = 'ShouldNotSave';
  nameInput.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  assert.ok(form.hidden, 'form should be hidden after Escape');
  assert.equal(document.querySelectorAll('#preset-list .preset-chip').length, 0, 'no chip should be saved');
});

test('inline preset form: Enter key commits the preset', () => {
  const { document, window } = setup();
  document.getElementById('save-preset').click();

  const nameInput = document.getElementById('preset-name-input');
  nameInput.value = 'ViaEnter';
  nameInput.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

  assert.ok(document.querySelector('#preset-list .preset-chip'), 'chip should appear after Enter');
  assert.ok(document.getElementById('preset-name-form').hidden, 'form should close after Enter');
});

test('sound select is populated from SOUNDS', () => {
  const { document } = setup();
  const sound = document.getElementById('sound');
  assert.ok(sound.options.length >= 3);
});

// ── Feature B: accent toggle ──────────────────────────────────────────────

test('accent-toggle: starts aria-checked="true"', () => {
  const { document } = setup();
  const toggle = document.getElementById('accent-toggle');
  assert.equal(toggle.getAttribute('aria-checked'), 'true');
});

test('accent-toggle: clicking flips aria-checked to "false"', () => {
  const { document } = setup();
  const toggle = document.getElementById('accent-toggle');
  toggle.click();
  assert.equal(toggle.getAttribute('aria-checked'), 'false');
});

test('accent-toggle: second click flips aria-checked back to "true"', () => {
  const { document } = setup();
  const toggle = document.getElementById('accent-toggle');
  toggle.click();
  toggle.click();
  assert.equal(toggle.getAttribute('aria-checked'), 'true');
});

test('accent-toggle: turning accent OFF drops the beat-one emphasis from the first dot', () => {
  // The wired result, not just the toggle: with accent off, beat 1 must render
  // like any other beat (no enlarged/green dot). Default accent is on.
  const { document } = setup();
  const firstDot = () => document.querySelector('#beat-dots .dot');
  assert.ok(firstDot().classList.contains('beat-one'), 'beat 1 emphasized while accent on');
  document.getElementById('accent-toggle').click(); // accent → off
  const dots = [...document.querySelectorAll('#beat-dots .dot')];
  assert.ok(dots.length > 0);
  assert.ok(!dots.some((d) => d.classList.contains('beat-one')), 'no dot emphasized while accent off');
});

// ── Feature A: click-to-edit BPM ─────────────────────────────────────────

test('click-to-edit BPM: bpm-input is hidden by default', () => {
  const { document } = setup();
  const input = document.getElementById('bpm-input');
  assert.ok(input.hidden, 'bpm-input should be hidden initially');
});

test('click-to-edit BPM: clicking the edit trigger reveals bpm-input and hides bpm display', () => {
  const { document } = setup();
  const trigger = document.getElementById('bpm-edit-trigger');
  const bpmDisplay = document.getElementById('bpm');
  const bpmInput = document.getElementById('bpm-input');
  trigger.click();
  assert.equal(bpmInput.hidden, false, 'bpm-input should be visible after clicking trigger');
  assert.equal(bpmDisplay.hidden, true, 'bpm display should be hidden while editing');
});

test('click-to-edit BPM: dispatching change event commits new value to display', () => {
  const { document, window } = setup();
  const trigger = document.getElementById('bpm-edit-trigger');
  const bpmDisplay = document.getElementById('bpm');
  const bpmInput = document.getElementById('bpm-input');

  // Open edit mode
  trigger.click();
  assert.equal(bpmInput.hidden, false);

  // Set a new value and dispatch change
  bpmInput.value = '150';
  bpmInput.dispatchEvent(new window.Event('change'));

  // Input should be hidden, display should show the new value
  assert.equal(bpmInput.hidden, true, 'bpm-input should be hidden after committing');
  assert.equal(bpmDisplay.hidden, false, 'bpm display should be visible after committing');
  assert.equal(bpmDisplay.textContent, '150', 'bpm display should show the new tempo');
});

test('click-to-edit BPM: Enter key commits the value', () => {
  const { document, window } = setup();
  const trigger = document.getElementById('bpm-edit-trigger');
  const bpmDisplay = document.getElementById('bpm');
  const bpmInput = document.getElementById('bpm-input');

  trigger.click();
  bpmInput.value = '80';
  bpmInput.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

  assert.equal(bpmDisplay.textContent, '80');
  assert.equal(bpmInput.hidden, true);
});

test('click-to-edit BPM: Escape cancels without changing the value', () => {
  const { document, window } = setup();
  const trigger = document.getElementById('bpm-edit-trigger');
  const bpmDisplay = document.getElementById('bpm');
  const bpmInput = document.getElementById('bpm-input');

  // BPM starts at 120
  assert.equal(bpmDisplay.textContent, '120');

  trigger.click();
  bpmInput.value = '999'; // out of range — would clamp, but we cancel
  bpmInput.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  // Value should still be 120 (cancelled)
  assert.equal(bpmDisplay.textContent, '120');
  assert.equal(bpmInput.hidden, true);
});

test('click-to-edit BPM: typing in bpm-input does not trigger Space/start toggle', () => {
  const { document, window } = setup();
  const trigger = document.getElementById('bpm-edit-trigger');
  const bpmInput = document.getElementById('bpm-input');
  const startBtn = document.getElementById('start');

  // Open edit
  trigger.click();
  assert.equal(bpmInput.hidden, false);

  // Simulate Space keydown while input is active element — should NOT toggle start
  // (jsdom doesn't actually focus, so we check activeElement manually — instead
  //  we dispatch on the input and verify the keyboard handler skips editable elements)
  assert.equal(startBtn.getAttribute('aria-pressed'), 'false');
  // The keyboard handler checks document.activeElement.tagName === 'input'
  // which in jsdom is the bpmInput once we set focus manually:
  bpmInput.focus();
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  // Still false — Space was consumed by the input, not the global handler
  assert.equal(startBtn.getAttribute('aria-pressed'), 'false');
});

// ── Feature: tap pendulum stage to start/stop ─────────────────────────────

test('tap pendulum stage: clicking #pendulum toggles aria-pressed on #start', () => {
  const { document } = setup();
  const pendulum = document.getElementById('pendulum');
  const startBtn = document.getElementById('start');

  // Initially stopped
  assert.equal(startBtn.getAttribute('aria-pressed'), 'false');

  // First click — should start
  pendulum.click();
  assert.equal(startBtn.getAttribute('aria-pressed'), 'true');

  // Second click — should stop
  pendulum.click();
  assert.equal(startBtn.getAttribute('aria-pressed'), 'false');
});

// ── Feature: PWA install affordance ──────────────────────────────────────────

test('install affordance: beforeinstallprompt reveals #install-button and #install-group', () => {
  const { window } = setup();
  const installGroup  = window.document.getElementById('install-group');
  const installButton = window.document.getElementById('install-button');

  // Before the event fires, both should be hidden (no install path available).
  assert.ok(installGroup.hidden, 'install-group should be hidden before beforeinstallprompt');
  assert.ok(installButton.hidden, 'install-button should be hidden before beforeinstallprompt');

  // Simulate Chromium firing beforeinstallprompt.
  const fakePromptEvent = Object.assign(new window.Event('beforeinstallprompt'), {
    preventDefault() {},
    prompt() { return Promise.resolve(); },
    userChoice: Promise.resolve({ outcome: 'dismissed' }),
  });
  window.dispatchEvent(fakePromptEvent);

  // Now the group should be visible and the install button un-hidden.
  assert.equal(installGroup.hidden, false, 'install-group should be visible after beforeinstallprompt');
  assert.equal(installButton.hidden, false, 'install-button should be visible after beforeinstallprompt');
});
