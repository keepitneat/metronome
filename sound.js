// sound.js
export const SOUNDS = [
  { id: 'wood',  label: 'Wood',  type: 'triangle', base: 1000 },
  { id: 'beep',  label: 'Beep',  type: 'sine',     base: 880 },
  { id: 'click', label: 'Click', type: 'square',   base: 1200 },
  { id: 'tick',  label: 'Tick',  type: 'sine',     base: 1500 },
];

const DEFAULT = SOUNDS[0];

export function voice(soundId, { isAccent, isSubdivision }) {
  const s = SOUNDS.find(x => x.id === soundId) || DEFAULT;
  let freq = s.base;
  let gain = 0.6;
  if (isAccent) { freq *= 1.5; gain = 0.9; }
  else if (isSubdivision) { freq *= 1.25; gain = 0.32; }
  return { type: s.type, freq, gain, duration: 0.03 };
}

// Not unit-tested (Web Audio node graph) — verified manually.
export function playClick(audioContext, time, params) {
  const osc = audioContext.createOscillator();
  const env = audioContext.createGain();
  osc.type = params.type;
  osc.frequency.value = params.freq;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(params.gain, time + 0.001); // fast attack
  env.gain.exponentialRampToValueAtTime(0.0001, time + params.duration); // short decay
  osc.connect(env).connect(audioContext.destination);
  osc.start(time);
  osc.stop(time + params.duration + 0.02);
}
