// tempo.js
export const BPM_MIN = 30;
export const BPM_MAX = 250;

export function clampBpm(n) {
  return Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(n)));
}

export function secondsPerBeat(bpm) {
  return 60 / bpm;
}

// Lower bound inclusive; ordered low→high. Each entry's number is the EXCLUSIVE
// upper bound (band is [previous, this)). Last entry catches the top of the range.
const MARKINGS = [
  [40, 'Grave'],
  [60, 'Largo'],
  [66, 'Larghetto'],
  [76, 'Adagio'],
  [108, 'Andante'],
  [120, 'Moderato'],
  [168, 'Allegro'],
  [176, 'Vivace'],
  [200, 'Presto'],
  [Infinity, 'Prestissimo'],
];

export function tempoMarking(bpm) {
  for (const [upper, name] of MARKINGS) {
    if (bpm < upper) return name;
  }
  return 'Prestissimo';
}

export function clampBeatsPerBar(n) {
  return Math.max(1, Math.min(12, Math.round(n)));
}

export function clampSubdivision(n) {
  return [1, 2, 3, 4].includes(n) ? n : 1;
}
