// The wave on the scope can be grabbed and stretched. The picture starts at the left edge, so
// pulling a point from x0 to x makes every period x / x0 as long: the pitch follows by exactly
// that much and the wave stays under your finger. Let go and it springs back.

const RANGE = 12; // semitones either way
const HOLD = 110; // ms before a finger that isn't moving counts as a grab, so a swipe scrolls

/**
 * grab() starts it and returns false to refuse; bend(semitones) follows the pull;
 * release() comes at once on letting go, while bend still springs back to 0.
 * Returns { drop() }, which lets go without the spring.
 */
export function stretchable(scope, { grab, bend, release }) {
  const { canvas } = scope;
  let held = null; // { x0, id }
  let waiting = 0;
  let raf = 0;
  let semis = 0;

  const width = () => canvas.getBoundingClientRect();
  const at = (e) => e.clientX - width().left;

  function begin(e, x) {
    clearTimeout(waiting);
    waiting = 0;
    cancelAnimationFrame(raf);
    if (scope.mode !== 'scope' || grab() === false) return;
    held = { id: e.pointerId, x0: Math.max(12, x) };
    scope.grip = held.x0 / width().width;
    canvas.classList.add('is-held');
    set(0);
  }
  function set(s) {
    semis = s;
    bend(s);
  }
  function letGo() {
    held = null;
    scope.grip = null;
    canvas.classList.remove('is-held');
    release();
  }
  function spring() {
    const from = semis;
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.max(0, now - t0);
      const k = Math.exp(-t / 90);
      if (k < 0.004) { set(0); return; }
      set(from * k * Math.cos(t / 45));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function drop() {
    clearTimeout(waiting);
    waiting = 0;
    cancelAnimationFrame(raf);
    if (held) letGo();
    if (semis) set(0);
  }

  let down = null; // where a finger came down, before it counts
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || held) return;
    down = { x: at(e), e };
    if (e.pointerType === 'mouse') {
      canvas.setPointerCapture(e.pointerId);
      begin(e, down.x);
    } else {
      waiting = setTimeout(begin, HOLD, e, down.x);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (waiting && Math.abs(at(e) - down.x) > 6) begin(down.e, down.x);
    if (held?.id !== e.pointerId) return;
    const x = Math.max(1, at(e));
    set(Math.max(-RANGE, Math.min(RANGE, 12 * Math.log2(held.x0 / x))));
    scope.grip = (held.x0 * 2 ** (-semis / 12)) / width().width;
  });
  const up = (e) => {
    if (waiting) { // a tap: a short note
      begin(e, down.x);
      waiting = setTimeout(() => { waiting = 0; if (held) letGo(); }, 220);
      return;
    }
    if (held?.id !== e.pointerId) return;
    letGo();
    if (semis) spring();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => { if (!held) { clearTimeout(waiting); waiting = 0; } else drop(); });
  canvas.addEventListener('lostpointercapture', () => { if (held && !waiting) drop(); });
  return { drop };
}
