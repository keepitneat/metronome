// app.js — wires all modules to the DOM.
import { clampBpm, clampBeatsPerBar, clampSubdivision, tempoMarking, secondsPerBeat } from './tempo.js';
import { createScheduler } from './scheduler.js';
import { SOUNDS, voice, playClick } from './sound.js';
import { createPendulum, beatWindow } from './pendulum.js';
import { createTapTempo } from './taptempo.js';
import { loadState, saveState, setSettings, addPreset, deletePreset } from './presets.js';
import { THEME_STATES, normalizeTheme, themeAttr } from './theme.js';
import { isIosSafari, isFirefoxAndroid, isMacosSafari, isStandalone, installAffordance } from './install.js';

// Monotonic counter for collision-safe preset IDs (timestamp alone can repeat in tests)
let presetSeq = 0;

// --------------------------------------------------------------------------
// wireUp: inject document, window, storage, makeAudioContext
// Returns an api object (for testing hooks).
// --------------------------------------------------------------------------
export function wireUp({
  document,
  window: win,
  storage,
  makeAudioContext = () => new (win.AudioContext || win.webkitAudioContext)(),
} = {}) {

  // ── State ────────────────────────────────────────────────────────────────
  let state = loadState(storage);

  // ── Audio (lazy — created on first Start) ───────────────────────────────
  let audioContext = null;
  let scheduler = null;
  let pendulum = null;

  // Beat queue: { time, beatNumber }[] for getBeatWindow()
  const beatQueue = [];

  // ── Theme initialization ─────────────────────────────────────────────────
  let currentTheme = normalizeTheme(storage.getItem('theme'));
  applyTheme(currentTheme);

  // ── DOM refs ─────────────────────────────────────────────────────────────
  const $ = (id) => document.getElementById(id);
  const elBpm           = $('bpm');
  const elBpmInput      = $('bpm-input');
  const elBpmEditTrigger = $('bpm-edit-trigger');
  const elTempoMark     = $('tempo-mark');
  const elSigLabel      = $('sig-label');
  const elBeats         = $('beats');
  const elBpmSlider     = $('bpm-slider');
  const elBpmDown       = $('bpm-down');
  const elBpmUp         = $('bpm-up');
  const elTap           = $('tap');
  const elBeatsDown     = $('beats-down');
  const elBeatsUp       = $('beats-up');
  const elSubdivision   = $('subdivision');
  const elSound         = $('sound');
  const elVisualToggle  = $('visual-toggle');
  const elStart         = $('start');
  const elSavePreset       = $('save-preset');
  const elPresetList       = $('preset-list');
  const elPresetNameForm   = $('preset-name-form');
  const elPresetNameInput  = $('preset-name-input');
  const elPresetNameSave   = $('preset-name-save');
  const elPresetNameCancel = $('preset-name-cancel');
  const elPendulum      = $('pendulum');
  const elArm           = $('arm');
  const elPulseRing     = $('pulse-ring');
  const elBeatDots      = $('beat-dots');
  const elThemeToggle   = $('theme-toggle');
  const elAccentToggle  = $('accent-toggle');

  // ── Tap tempo ────────────────────────────────────────────────────────────
  const tapper = createTapTempo({ resetGapMs: 2000, maxTaps: 4 });

  // ── Render helpers ────────────────────────────────────────────────────────
  function renderBpm() {
    const bpm = state.settings.bpm;
    elBpm.textContent = String(bpm);
    elTempoMark.textContent = tempoMarking(bpm);
    elBpmSlider.value = String(bpm);
    elBpmSlider.setAttribute('aria-valuenow', String(bpm));
  }

  function renderSig() {
    const b = state.settings.beatsPerBar;
    elBeats.textContent = String(b);
    elSigLabel.textContent = `${b}/4`;
  }

  function renderDots(activeBeat) {
    const b = state.settings.beatsPerBar;
    const accentOn = state.settings.accent;
    // Rebuild dots if count changed OR if accent state changed (beat-one class)
    const needsRebuild = elBeatDots.children.length !== b
      || (elBeatDots.dataset.accent !== String(accentOn));
    if (needsRebuild) {
      elBeatDots.innerHTML = '';
      elBeatDots.dataset.accent = String(accentOn);
      for (let i = 0; i < b; i++) {
        const dot = document.createElement('div');
        // beat-one class (enlarged green) only when accent is on
        dot.className = 'dot' + (i === 0 && accentOn ? ' beat-one' : '');
        elBeatDots.appendChild(dot);
      }
    }
    // Highlight active beat
    const dots = elBeatDots.querySelectorAll('.dot');
    dots.forEach((dot, i) => {
      dot.classList.toggle('active', i === activeBeat);
    });
    const beatLabel = activeBeat !== undefined ? activeBeat + 1 : 1;
    elBeatDots.setAttribute('aria-label', `Beat ${beatLabel} of ${b}`);
  }

  function resetDots() {
    renderDots(undefined);
  }

  function renderVisualMode() {
    const mode = state.settings.visual;
    elPendulum.classList.toggle('mode-pendulum', mode === 'pendulum');
    elPendulum.classList.toggle('mode-pulse', mode === 'pulse');
    elVisualToggle.textContent = mode === 'pendulum' ? 'Pendulum' : 'Pulse';
  }

  function renderAccentToggle() {
    const on = state.settings.accent;
    elAccentToggle.setAttribute('aria-checked', String(on));
    elAccentToggle.classList.toggle('pill-toggle--on', on);
    elAccentToggle.classList.toggle('pill-toggle--off', !on);
    const textEl = elAccentToggle.querySelector('.pill-toggle__text');
    if (textEl) textEl.textContent = on ? 'On' : 'Off';
  }

  function renderPresets() {
    elPresetList.innerHTML = '';
    state.presets.forEach((preset) => {
      const li = document.createElement('li');
      li.className = 'preset-chip';
      // LOAD button must be first inside the li (test relies on this)
      const loadBtn = document.createElement('button');
      loadBtn.textContent = preset.name;
      loadBtn.className = 'preset-chip__load';
      loadBtn.setAttribute('aria-label', `Load preset ${preset.name}`);
      loadBtn.addEventListener('click', () => {
        state = setSettings(state, preset.settings);
        renderAll();
        persist();
      });
      const delBtn = document.createElement('button');
      delBtn.textContent = '×';
      delBtn.className = 'preset-chip__delete';
      delBtn.setAttribute('aria-label', `Delete preset ${preset.name}`);
      delBtn.addEventListener('click', () => {
        state = deletePreset(state, preset.id);
        renderPresets();
        persist();
      });
      li.appendChild(loadBtn);
      li.appendChild(delBtn);
      elPresetList.appendChild(li);
    });
  }

  function populateSoundSelect() {
    elSound.innerHTML = '';
    SOUNDS.forEach(({ id, label }) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = label;
      elSound.appendChild(opt);
    });
    elSound.value = state.settings.sound;
  }

  function renderAll() {
    renderBpm();
    renderSig();
    renderDots(undefined);
    renderVisualMode();
    renderAccentToggle();
    elSubdivision.value = String(state.settings.subdivision);
    elSound.value = state.settings.sound;
    renderPresets();
  }

  function persist() {
    saveState(storage, state);
  }

  // ── Theme helpers ─────────────────────────────────────────────────────────
  function applyTheme(theme) {
    const attr = themeAttr(theme);
    if (attr) {
      document.documentElement.setAttribute('data-theme', attr);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }

  // ── Audio / scheduler helpers ─────────────────────────────────────────────
  function getSchedulerState() {
    return {
      bpm: state.settings.bpm,
      beatsPerBar: state.settings.beatsPerBar,
      subdivision: state.settings.subdivision,
    };
  }

  function onSchedule(time, info) {
    // Accent is on if the setting is on AND this is beat 1 (isAccent)
    const accentOn = state.settings.accent && info.isAccent;

    // Play audio click — use accentOn for accent emphasis
    playClick(audioContext, time, voice(state.settings.sound, {
      isAccent: accentOn,
      isSubdivision: info.isSubdivision,
    }));

    // Track main beats in the beat queue for getBeatWindow()
    if (!info.isSubdivision) {
      beatQueue.push({ time, beatNumber: info.beatNumber });
      // Keep the last 20 main beats; getBeatWindow() evicts past ones as time advances.
      if (beatQueue.length > 20) beatQueue.splice(0, beatQueue.length - 20);
      // Update beat dots immediately (visual feedback on schedule)
      renderDots(info.currentBeat);
    }

    // Pulse-ring flash on each MAIN beat
    if (!info.isSubdivision && state.settings.visual === 'pulse') {
      elPulseRing.classList.add('beat');
      win.setTimeout(() => elPulseRing.classList.remove('beat'), 80); // 80ms pulse flash
    }
  }

  // getBeatWindow: returns { prevTime, nextTime, prevBeatNumber } or null.
  // Delegates the (pure, tested) windowing to beatWindow(), which predicts the next beat
  // from tempo when it isn't scheduled yet — so the arm sweeps continuously instead of
  // freezing between the scheduler's short look-ahead bursts.
  function getBeatWindow() {
    if (!audioContext) return null;
    const now = audioContext.currentTime;
    const win = beatWindow(beatQueue, now, secondsPerBeat(state.settings.bpm));
    if (!win) return null;
    // Evict entries strictly older than prevTime (keep the bracketing pair alive)
    const toEvict = beatQueue.findIndex(e => e.time >= win.prevTime);
    if (toEvict > 0) beatQueue.splice(0, toEvict);
    return win;
  }

  function ensureAudio() {
    if (!audioContext) {
      audioContext = makeAudioContext();
    }
  }

  function ensureScheduler() {
    if (!scheduler) {
      scheduler = createScheduler({
        audioContext,
        getState: getSchedulerState,
        onSchedule,
        setTimeoutFn: (fn, ms) => win.setTimeout(fn, ms),
        clearTimeoutFn: (id) => win.clearTimeout(id),
      });
    }
  }

  function ensurePendulum() {
    if (!pendulum) {
      pendulum = createPendulum({
        audioContext,
        getState: () => ({ bpm: state.settings.bpm }),
        getBeatWindow,
        armEl: elArm,
        rafFn: (fn) => win.requestAnimationFrame(fn),
        cafFn: (id) => win.cancelAnimationFrame(id),
      });
    }
  }

  // ── Start / Stop ──────────────────────────────────────────────────────────
  function isRunning() {
    return scheduler && scheduler.isRunning();
  }

  function startMetronome() {
    ensureAudio();
    audioContext.resume(); // fire-and-forget: first beat is scheduled ~lookahead later, context is running in time
    ensureScheduler();
    ensurePendulum();
    beatQueue.length = 0;
    scheduler.start();
    pendulum.start();
    elStart.setAttribute('aria-pressed', 'true');
    elStart.textContent = '■ Stop';
  }

  function stopMetronome() {
    if (scheduler) scheduler.stop();
    if (pendulum) pendulum.stop();
    elStart.setAttribute('aria-pressed', 'false');
    elStart.textContent = '▶ Start';
    resetDots();
  }

  function toggleStart() {
    if (isRunning()) {
      stopMetronome();
    } else {
      startMetronome();
    }
  }

  // ── BPM click-to-edit ─────────────────────────────────────────────────────

  function openBpmEdit() {
    elBpmInput.value = String(state.settings.bpm);
    elBpmInput.hidden = false;
    elBpm.hidden = true;
    // Focus and select for immediate typing
    win.setTimeout(() => {
      elBpmInput.focus();
      elBpmInput.select();
    }, 0);
  }

  function commitBpmEdit() {
    if (elBpmInput.hidden) return; // already committed/closed — keep change/Enter/blur idempotent
    const val = clampBpm(Number(elBpmInput.value));
    state = setSettings(state, { bpm: val });
    renderBpm();
    persist();
    closeBpmEdit();
  }

  function closeBpmEdit() {
    elBpmInput.hidden = true;
    elBpm.hidden = false;
    // Restore focus to the edit trigger
    if (elBpmEditTrigger) elBpmEditTrigger.focus();
  }

  // Trigger: clicking the display output or the pencil button
  elBpm.addEventListener('click', openBpmEdit);
  if (elBpmEditTrigger) {
    elBpmEditTrigger.addEventListener('click', openBpmEdit);
  }

  elBpmInput.addEventListener('change', commitBpmEdit);

  elBpmInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitBpmEdit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeBpmEdit();
    }
  });

  elBpmInput.addEventListener('blur', () => {
    // Only commit if still visible (blur fires before Escape can close in some browsers)
    if (!elBpmInput.hidden) {
      commitBpmEdit();
    }
  });

  // ── Control event handlers ────────────────────────────────────────────────

  elBpmSlider.addEventListener('input', () => {
    state = setSettings(state, { bpm: clampBpm(Number(elBpmSlider.value)) });
    renderBpm();
    persist();
  });

  elBpmDown.addEventListener('click', () => {
    state = setSettings(state, { bpm: clampBpm(state.settings.bpm - 1) });
    renderBpm();
    persist();
  });

  elBpmUp.addEventListener('click', () => {
    state = setSettings(state, { bpm: clampBpm(state.settings.bpm + 1) });
    renderBpm();
    persist();
  });

  elTap.addEventListener('click', () => {
    const now = (win.performance && typeof win.performance.now === 'function')
      ? win.performance.now()
      : Date.now();
    const bpm = tapper.tap(now);
    if (bpm !== null) {
      state = setSettings(state, { bpm });
      renderBpm();
      persist();
    }
  });

  elBeatsDown.addEventListener('click', () => {
    state = setSettings(state, { beatsPerBar: clampBeatsPerBar(state.settings.beatsPerBar - 1) });
    renderSig();
    renderDots(undefined);
    persist();
  });

  elBeatsUp.addEventListener('click', () => {
    state = setSettings(state, { beatsPerBar: clampBeatsPerBar(state.settings.beatsPerBar + 1) });
    renderSig();
    renderDots(undefined);
    persist();
  });

  elSubdivision.addEventListener('change', () => {
    state = setSettings(state, { subdivision: clampSubdivision(Number(elSubdivision.value)) });
    persist();
  });

  elSound.addEventListener('change', () => {
    state = setSettings(state, { sound: elSound.value });
    persist();
  });

  elVisualToggle.addEventListener('click', () => {
    const next = state.settings.visual === 'pendulum' ? 'pulse' : 'pendulum';
    state = setSettings(state, { visual: next });
    renderVisualMode();
    persist();
    // If running, restart pendulum for the new mode
    if (isRunning() && pendulum) {
      pendulum.stop();
      pendulum = null;
      ensurePendulum();
      pendulum.start();
    }
  });

  // Accent toggle
  if (elAccentToggle) {
    elAccentToggle.addEventListener('click', () => {
      state = setSettings(state, { accent: !state.settings.accent });
      renderAccentToggle();
      // Rebuild dots to reflect new accent state
      renderDots(undefined);
      persist();
    });
  }

  elStart.addEventListener('click', toggleStart);

  // Tapping the pendulum stage also toggles start/stop
  elPendulum.addEventListener('click', toggleStart);

  elThemeToggle.addEventListener('click', () => {
    const idx = THEME_STATES.indexOf(currentTheme);
    currentTheme = THEME_STATES[(idx + 1) % THEME_STATES.length];
    storage.setItem('theme', currentTheme);
    applyTheme(currentTheme);
  });

  // ── Inline preset naming form ─────────────────────────────────────────────

  function openPresetForm() {
    elPresetNameForm.hidden = false;
    elPresetNameInput.value = '';
    // Defer focus so the hidden→visible transition doesn't fight the browser
    win.setTimeout(() => elPresetNameInput.focus(), 0);
  }

  function closePresetForm() {
    elPresetNameForm.hidden = true;
    elPresetNameInput.value = '';
    elSavePreset.focus();
  }

  function commitPreset() {
    const name = elPresetNameInput.value.trim();
    if (!name) return;
    const id = 'p' + Date.now().toString(36) + '-' + (++presetSeq);
    state = addPreset(state, id, name, { ...state.settings });
    persist();
    renderPresets();
    closePresetForm();
  }

  elSavePreset.addEventListener('click', openPresetForm);

  elPresetNameSave.addEventListener('click', commitPreset);

  if (elPresetNameCancel) {
    elPresetNameCancel.addEventListener('click', closePresetForm);
  }

  elPresetNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitPreset();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePresetForm();
    }
  });

  // ── Keyboard ──────────────────────────────────────────────────────────────
  document.addEventListener('keydown', (e) => {
    const el = document.activeElement;
    const tag = el ? el.tagName.toLowerCase() : '';
    const isEditable = tag === 'input' || tag === 'select' || tag === 'textarea'
      || (el && el.isContentEditable);

    if (e.key === ' ' && !isEditable) {
      e.preventDefault();
      toggleStart();
    } else if (e.key === 'ArrowUp' && !isEditable) {
      e.preventDefault();
      state = setSettings(state, { bpm: clampBpm(state.settings.bpm + 1) });
      renderBpm();
      persist();
    } else if (e.key === 'ArrowDown' && !isEditable) {
      e.preventDefault();
      state = setSettings(state, { bpm: clampBpm(state.settings.bpm - 1) });
      renderBpm();
      persist();
    } else if ((e.key === 't' || e.key === 'T') && !isEditable) {
      const now = (win.performance && typeof win.performance.now === 'function')
        ? win.performance.now()
        : Date.now();
      const bpm = tapper.tap(now);
      if (bpm !== null) {
        state = setSettings(state, { bpm });
        renderBpm();
        persist();
      }
    }
  });

  // ── Install affordance ────────────────────────────────────────────────────

  const $installGroup    = $('install-group');
  const $installButton   = $('install-button');
  const $installIos      = $('install-ios');
  const $installFirefoxAndroid = $('install-firefox-android');
  const $installMacosSafari   = $('install-macos-safari');
  const $installDismissed     = $('install-dismissed');

  // beforeinstallprompt is Chromium-only and fires once: preventDefault suppresses
  // the legacy mini-infobar, and we stash the event so the Install button can
  // replay it on a user gesture (it can't be re-fired manually otherwise).
  let deferredInstallPrompt = null;

  // Set when the user dismisses the OS install dialog. We can't re-prompt without
  // a reload, so we keep the group visible with a manual hint instead of vanishing.
  let installPromptDismissed = false;

  // UA-derived flags are session-constant — compute once. A touch-capable
  // Macintosh is iPadOS (see isIosSafari), so thread maxTouchPoints through.
  const isTouchDevice = win.navigator.maxTouchPoints > 1;
  const UA_FLAGS = {
    iosSafari: isIosSafari(win.navigator.userAgent, isTouchDevice),
    firefoxAndroid: isFirefoxAndroid(win.navigator.userAgent),
    macosSafari: isMacosSafari(win.navigator.userAgent, isTouchDevice),
  };

  // standalone + promptAvailable are the reactive inputs; merge them onto the
  // session-constant UA flags.
  function installContext() {
    return {
      ...UA_FLAGS,
      standalone: isStandalone({
        displayModeStandalone: win.matchMedia('(display-mode: standalone)').matches,
        navigatorStandalone: win.navigator.standalone === true,
      }),
      promptAvailable: deferredInstallPrompt !== null,
    };
  }

  const INSTALL_ELEMENTS = {
    'install-button': $installButton,
    'ios-instructions': $installIos,
    'firefox-android-instructions': $installFirefoxAndroid,
    'macos-safari-instructions': $installMacosSafari,
  };

  function renderInstallAffordance() {
    const state = installAffordance(installContext());
    for (const [name, el] of Object.entries(INSTALL_ELEMENTS)) {
      el.hidden = name !== state;
    }
    // The dismiss hint rides alongside the Chromium button: once the user has
    // dismissed the prompt the button is gone, but the hint keeps the entry point.
    $installDismissed.hidden = !(installPromptDismissed && state === 'none');
    $installGroup.hidden = state === 'none' && !installPromptDismissed;
  }

  win.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    renderInstallAffordance();
  });

  // Once installed, drop the affordance for the rest of the session.
  win.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installPromptDismissed = false;
    renderInstallAffordance();
  });

  $installButton.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    // A prompt event is single-use; clear it before awaiting so a double-click
    // can't replay a consumed event.
    const prompt = deferredInstallPrompt;
    deferredInstallPrompt = null;
    await prompt.prompt();
    // On 'accepted' the appinstalled listener hides the affordance; on 'dismissed'
    // keep the group visible with a manual hint, since the event can't be re-fired.
    const { outcome } = await prompt.userChoice;
    if (outcome === 'dismissed') installPromptDismissed = true;
    renderInstallAffordance();
  });

  renderInstallAffordance();

  // ── Initial render ────────────────────────────────────────────────────────
  populateSoundSelect();
  renderAll();

  // Return api for tests
  return {
    getState: () => state,
    toggleStart,
    startMetronome,
    stopMetronome,
    isRunning,
  };
}

// ── Browser bootstrap (not executed in test/Node environment) ───────────────
if (typeof window !== 'undefined' && window.document) {
  wireUp({ document: window.document, window, storage: window.localStorage });
}
