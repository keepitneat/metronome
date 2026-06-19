// pendulum.js
const MAX_ANGLE = 30;       // degrees at full amplitude
const HIGH_BPM = 200;       // above this, ease the swing down
const MIN_AMP_FACTOR = 0.4; // never collapse fully

// Parity from the ABSOLUTE beatNumber (even: +amp→−amp over the beat; odd: −amp→+amp),
// phaseInBeat in [0,1] within the current beat. cos makes the extremes land on beat boundaries.
export function armAngle(beatNumber, phaseInBeat, amplitudeDeg) {
  const p = (beatNumber % 2 === 0) ? phaseInBeat : 1 + phaseInBeat;
  return amplitudeDeg * Math.cos(Math.PI * p);
}

export function swingAmplitude(bpm) {
  if (bpm <= HIGH_BPM) return MAX_ANGLE;
  // Linear ease from full at HIGH_BPM down toward MIN at the top of the range.
  const over = Math.min(1, (bpm - HIGH_BPM) / (250 - HIGH_BPM));
  return MAX_ANGLE * (1 - (1 - MIN_AMP_FACTOR) * over);
}

// Compute the swing window for the current audio time from the scheduled-beat queue.
// Returns { prevTime, nextTime, prevBeatNumber } or null before the first beat.
// The scheduler only queues beats a short time ahead, so when the next beat isn't
// scheduled yet we PREDICT it from the tempo (prevTime + beatSeconds). Without this the
// window would be null for most of each beat and the arm would freeze, then lurch — so
// prediction is what makes the swing continuous. No drift: prevTime is a real audio-clock
// beat, and the actual next beat lands at prevTime + beatSeconds at steady tempo.
export function beatWindow(queue, now, beatSeconds) {
  let prev = null;
  let next = null;
  for (const e of queue) {
    if (e.time <= now) {
      if (!prev || e.time > prev.time) prev = e;
    } else if (!next || e.time < next.time) {
      next = e;
    }
  }
  if (!prev) return null; // before the first beat — nothing to anchor the swing to
  const nextTime = next ? next.time : prev.time + beatSeconds;
  return { prevTime: prev.time, nextTime, prevBeatNumber: prev.beatNumber };
}

// rAF loop — reads the audio clock and the scheduled-beat window, sets the arm transform.
// getBeatWindow() returns { prevTime, nextTime, prevBeatNumber } (the two scheduled MAIN-beat
// times bracketing audioContext.currentTime, with prevBeatNumber the absolute index of prevTime)
// or null until ≥2 main beats are scheduled. Verified manually (rAF/DOM).
export function createPendulum({ audioContext, getState, getBeatWindow, armEl, rafFn = requestAnimationFrame, cafFn = cancelAnimationFrame }) {
  let id = null;
  let running = false;
  function frame() {
    if (!running) return;
    const win = getBeatWindow();
    if (win && win.nextTime > win.prevTime) {
      const t = audioContext.currentTime;
      const phaseInBeat = Math.max(0, Math.min(1, (t - win.prevTime) / (win.nextTime - win.prevTime)));
      const amp = swingAmplitude(getState().bpm);
      // Parity from the absolute beat number — stable even when the queue evicts old beats.
      armEl.style.transform = `rotate(${armAngle(win.prevBeatNumber, phaseInBeat, amp)}deg)`;
    }
    id = rafFn(frame);
  }
  return {
    start() { if (running) return; running = true; id = rafFn(frame); },
    stop() { running = false; if (id != null) cafFn(id); id = null; if (armEl) armEl.style.transform = 'rotate(0deg)'; },
  };
}
