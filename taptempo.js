// taptempo.js
import { clampBpm } from './tempo.js';

export function createTapTempo({ resetGapMs = 2000, maxTaps = 4 }) {
  let taps = []; // recent timestamps (ms)

  function reset() { taps = []; }

  function tap(nowMs) {
    if (taps.length && nowMs - taps[taps.length - 1] > resetGapMs) {
      taps = []; // stale run — start over
    }
    taps.push(nowMs);
    if (taps.length > maxTaps) taps.shift();
    if (taps.length < 2) return null;
    const span = taps[taps.length - 1] - taps[0];
    const avgInterval = span / (taps.length - 1);
    return clampBpm(60000 / avgInterval);
  }

  return { tap, reset };
}
