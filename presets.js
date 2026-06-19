// presets.js
export const STORAGE_KEY = 'neat-metronome';
export const SCHEMA_VERSION = 1;

export function defaultState() {
  return {
    version: SCHEMA_VERSION,
    settings: { bpm: 120, beatsPerBar: 4, subdivision: 1, sound: 'wood', visual: 'pendulum', accent: true },
    presets: [],
  };
}

export function loadState(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== SCHEMA_VERSION) return defaultState();
    return {
      version: SCHEMA_VERSION,
      settings: { ...defaultState().settings, ...parsed.settings },
      presets: Array.isArray(parsed.presets) ? parsed.presets : [],
    };
  } catch {
    return defaultState();
  }
}

export function saveState(storage, state) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function setSettings(state, partial) {
  return { ...state, settings: { ...state.settings, ...partial } };
}

export function addPreset(state, id, name, settings) {
  return { ...state, presets: [...state.presets, { id, name, settings: { ...settings } }] };
}

export function deletePreset(state, id) {
  return { ...state, presets: state.presets.filter(p => p.id !== id) };
}
