// scheduler.js
import { secondsPerBeat } from './tempo.js';

// Pure: report the flags for the CURRENT event and the advanced indices for the next one.
export function nextEvent(state) {
  const { bpm, beatsPerBar, subdivision, currentBeat, currentSub } = state;
  const isSubdivision = currentSub !== 0;
  const isAccent = currentSub === 0 && currentBeat === 0;
  const interval = secondsPerBeat(bpm) / subdivision;

  let nextSub = currentSub + 1;
  let nextBeat = currentBeat;
  if (nextSub >= subdivision) {
    nextSub = 0;
    nextBeat = (currentBeat + 1) % beatsPerBar;
  }
  return { isAccent, isSubdivision, interval, currentBeat: nextBeat, currentSub: nextSub };
}
