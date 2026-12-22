// Tune by ear: two sustained strings, the right one and yours. Out of tune they beat against each
// other; you turn the peg until the wobble stops. js/tuner.js draws the round and the answer.

const RANGE = 120; // cents either side of where the peg started
const TURN = 60; // cents in one full turn of the peg

// A bowed-sounding string: enough harmonics that the wobble is easy to hear on a low E.
function string(ctx, out) {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.connect(out);
  o.start();
  return o;
}

/**
 * Start a round. Call in a gesture. peg: the svg; onTurn runs after each turn.
 * Returns { cents (yours against the right one), tune(freq), stop(after) }.
 */
export function startRound(ctx, peg, freq, onTurn = () => {}) {
  const t = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.09, t + 0.12);
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.Q.value = 0;
  tone.connect(out).connect(ctx.destination);
  const right = string(ctx, tone);
  const yours = string(ctx, tone);

  // Where it starts is anyone's guess, and so is how the peg stands.
  const start = (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 30);
  const stand = Math.random() * 360;
  let turned = 0; // cents since the start
  const gone = new AbortController();

  const show = () => {
    yours.detune.setTargetAtTime(start + turned, ctx.currentTime, 0.02);
    const deg = Math.round((turned / TURN) * 360);
    peg.querySelector('.peg__turn').style.transform = `rotate(${(stand + deg).toFixed(1)}deg)`;
    peg.setAttribute('aria-valuenow', deg);
    peg.setAttribute('aria-valuetext', `Turned ${Math.abs(deg)}° ${deg < 0 ? 'looser' : 'tighter'}`);
  };
  const turn = (cents) => {
    turned = Math.max(-RANGE, Math.min(RANGE, turned + cents));
    show();
    onTurn();
  };
  const tune = (f) => {
    right.frequency.value = f;
    yours.frequency.value = f;
    tone.frequency.value = Math.min(5000, f * 9);
  };
  tune(freq);
  yours.detune.value = start;
  show();

  // Turning follows the pointer around the peg's middle, as many times round as you like.
  let last = null;
  const angle = (e) => {
    const r = peg.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * (180 / Math.PI);
  };
  const on = (type, fn) => peg.addEventListener(type, fn, { signal: gone.signal });
  on('pointerdown', (e) => {
    if (e.button) return;
    peg.setPointerCapture(e.pointerId);
    last = angle(e);
  });
  on('pointermove', (e) => {
    if (last == null) return;
    const a = angle(e);
    const d = ((a - last + 540) % 360) - 180;
    last = a;
    turn((d / 360) * TURN);
  });
  on('pointerup', () => { last = null; });
  on('pointercancel', () => { last = null; });
  on('keydown', (e) => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (!by) return;
    e.preventDefault();
    turn(by);
  });

  let stopped = false;
  return {
    get cents() { return start + turned; },
    tune,
    /** The peg lets go at once; the strings fade over `after` seconds. */
    stop(after = 0.05) {
      gone.abort();
      if (stopped && after > 0.05) return;
      stopped = true;
      const now = ctx.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setTargetAtTime(0, now, after / 4);
      for (const o of [right, yours]) o.stop(now + after * 1.5);
      right.onended = () => out.disconnect();
    },
  };
}
