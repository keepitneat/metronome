// scheduler.js
import { secondsPerBeat, clampBeatsPerBar, clampSubdivision } from './tempo.js';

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

const LEAD_IN_SECONDS = 0.05; // delay before the first beat fires after start()

export function createScheduler({
  audioContext,
  getState,
  onSchedule,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
  lookahead = 25,        // ms between timer wakeups
  scheduleAhead = 0.1,   // seconds to schedule into the future
}) {
  let running = false;
  let timerId = null;
  let nextNoteTime = 0;
  let beat = 0;
  let sub = 0;
  let beatNumber = -1; // monotonic main-beat counter, never reset while running

  function tick() {
    if (!running) return;
    const raw = getState();
    const bpm = raw.bpm;
    const beatsPerBar = clampBeatsPerBar(raw.beatsPerBar); // guards against a 0 busy-loop
    const subdivision = clampSubdivision(raw.subdivision);
    while (nextNoteTime < audioContext.currentTime + scheduleAhead) {
      if (sub === 0) beatNumber += 1; // entering a new main beat
      const ev = nextEvent({ bpm, beatsPerBar, subdivision, currentBeat: beat, currentSub: sub });
      onSchedule(nextNoteTime, {
        isAccent: ev.isAccent,
        isSubdivision: ev.isSubdivision,
        currentBeat: beat,
        beatNumber, // subdivisions inherit their parent main beat's number
      });
      nextNoteTime += ev.interval;
      beat = ev.currentBeat;
      sub = ev.currentSub;
    }
    timerId = setTimeoutFn(tick, lookahead);
  }

  return {
    start() {
      if (running) return;
      running = true;
      beat = 0; sub = 0; beatNumber = -1;
      nextNoteTime = audioContext.currentTime + LEAD_IN_SECONDS;
      tick();
    },
    stop() {
      running = false;
      if (timerId != null) clearTimeoutFn(timerId);
      timerId = null;
    },
    isRunning() { return running; },
  };
}
