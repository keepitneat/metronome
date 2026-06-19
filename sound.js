// sound.js — synthesized metronome clicks (no audio files, all Web Audio).

export const SOUNDS = [
  { id: 'wood',  label: 'Wood' },
  { id: 'beep',  label: 'Beep' },
  { id: 'click', label: 'Click' },
  { id: 'tick',  label: 'Tick' },
];

const DEFAULT_ID = 'wood';

// Per-timbre synth recipe.
//   mode 'tone'     → oscillator. `osc` waveform; optional `pitchTo` (pitch glides to
//                     freq*pitchTo over the note); optional `sustain` (hold then release).
//   mode 'noise'    → white-noise burst through a biquad filter. `freq` = filter center,
//                     `q` = resonance.
//   mode 'metallic' → sum of square partials at inharmonic `ratios` through a highpass —
//                     gives a bell/anvil-like metallic ring. `freq` = fundamental.
// Optional `accent` = a full param override used on beat 1, so the downbeat can be a
// genuinely DIFFERENT voice (not just louder). Falls back to a higher+louder scale.
const RECIPES = {
  // Woodblock "pock": a clean short sine (the original "beep" Ashlie liked for wood).
  wood:  { mode: 'tone',  osc: 'sine', freq: 880, gain: 0.6, duration: 0.03 },

  // Clean electronic beep: a SUSTAINED sine so the ear hears a tone, not a blip.
  beep:  { mode: 'tone',  osc: 'sine', freq: 800, sustain: true, gain: 0.5, duration: 0.13 },

  // Dry electronic click: a short bright high-passed noise snap.
  // Accent = a fuller, louder downbeat (drop the high-pass for body + longer) so beat 1 clearly stands apart.
  click: {
    mode: 'noise', filter: 'highpass', freq: 3000, q: 0.7, gain: 0.45, duration: 0.013,
    accent: { mode: 'noise', filter: 'highpass', freq: 1300, q: 0.9, gain: 0.9, duration: 0.022 },
  },

  // Clock tick: a crisp metallic burst — high, inharmonic square partials with NO strong
  // low fundamental (so it reads as "metal", not a pitched woodblock), short + high-passed.
  tick:  { mode: 'metallic', freq: 1050, ratios: [2.0, 2.74, 3.46, 4.21, 5.07], highpass: 1700, gain: 0.42, duration: 0.022 },
};

export function voice(soundId, { isAccent, isSubdivision }) {
  const r = RECIPES[soundId] || RECIPES[DEFAULT_ID];
  if (isAccent) {
    if (r.accent) return { ...r, ...r.accent };                          // distinct accent voice
    return { ...r, freq: r.freq * 1.5, gain: Math.min(1, r.gain * 1.5) }; // default: higher + louder
  }
  if (isSubdivision) return { ...r, freq: r.freq * 1.25, gain: r.gain * 0.5 }; // higher + quieter
  return { ...r };
}

// One reusable white-noise buffer. Not unit-tested (Web Audio) — verified by ear.
let noiseBuffer = null;
function getNoiseBuffer(audioContext) {
  if (noiseBuffer) return noiseBuffer;
  const len = Math.floor(audioContext.sampleRate * 0.2);
  noiseBuffer = audioContext.createBuffer(1, len, audioContext.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

// Not unit-tested (Web Audio node graph) — verified manually.
export function playClick(audioContext, time, params) {
  const end = time + params.duration;

  const env = audioContext.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(params.gain, time + 0.001);          // fast attack
  if (params.sustain) {
    env.gain.setValueAtTime(params.gain, Math.max(time + 0.001, end - 0.02)); // hold the tone body
  }
  env.gain.exponentialRampToValueAtTime(0.0001, end);                   // release (exp can't reach 0)
  env.connect(audioContext.destination);

  if (params.mode === 'metallic') {
    const ratios = params.ratios || [1, 1.41, 1.93, 2.41];
    const hp = audioContext.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = params.highpass || 1000;
    hp.connect(env);
    for (const ratio of ratios) {
      const osc = audioContext.createOscillator();
      osc.type = 'square';
      osc.frequency.value = params.freq * ratio;
      osc.connect(hp);
      osc.start(time);
      osc.stop(end + 0.02);
    }
    return;
  }

  let src;
  if (params.mode === 'noise') {
    src = audioContext.createBufferSource();
    src.buffer = getNoiseBuffer(audioContext);
    const filter = audioContext.createBiquadFilter();
    filter.type = params.filter || 'bandpass';
    filter.frequency.value = params.freq;
    filter.Q.value = params.q || 1;
    src.connect(filter).connect(env);
  } else {
    src = audioContext.createOscillator();
    src.type = params.osc || 'sine';
    src.frequency.setValueAtTime(params.freq, time);
    if (params.pitchTo && params.pitchTo !== 1) {
      src.frequency.exponentialRampToValueAtTime(params.freq * params.pitchTo, end); // pitch drop
    }
    src.connect(env);
  }
  src.start(time);
  src.stop(end + 0.02);
}
