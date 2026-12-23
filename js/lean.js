// The cut between the two champions is a tug of war: the better the lane is for you, the further
// it leans into theirs. Take hold of it anywhere and pull; it follows at the height you hold it
// and swings back when you let go. js/lol.js builds the picture, css/lol.css cuts it along
// --top and --bot, both in percent of its width.

const REST = 50;
const MOST = 11.5; // how far the pictures reach under each other (css/lol.css)
const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

/** The guides' score for the champion you'd play, 1 easy to 10 hard → how far the cut leans. */
export const leanOf = (score) => Math.max(-9, Math.min(9, (4.5 - score) * 2.6));

/** Pulls past the ends get heavier and never reach further than the pictures do. */
export const held = (x) => MOST * Math.tanh(x / MOST);

/** `from`: where the cut starts; without it, it's there at once. */
export function createLean(el, lean, from = lean) {
  const ends = [{ x: from, v: 0 }, { x: from, v: 0 }]; // top and bottom
  let grip = null;
  let raf = 0;
  let last = 0;

  const draw = () => {
    el.style.setProperty('--top', `${(REST + held(ends[0].x)).toFixed(2)}%`);
    el.style.setProperty('--bot', `${(REST + held(ends[1].x)).toFixed(2)}%`);
  };

  function step(now) {
    raf = 0;
    if (!el.isConnected || grip) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (let t = dt; t > 0; t -= 1 / 240) {
      const h = Math.min(t, 1 / 240);
      ends.forEach((e, i) => {
        e.v += (-300 * (e.x - lean) - 9 * e.v + 60 * (ends[1 - i].x - e.x)) * h;
        e.x += e.v * h;
      });
    }
    if (ends.every((e) => Math.abs(e.x - lean) < 0.03 && Math.abs(e.v) < 0.5)) {
      for (const e of ends) { e.x = lean; e.v = 0; }
      draw();
      return;
    }
    draw();
    raf = requestAnimationFrame(step);
  }

  /** `kick`: the two of them wrestle first, one end each way. */
  function go(kick = 0) {
    if (reduce?.matches) {
      for (const e of ends) { e.x = lean; e.v = 0; }
      draw();
      return;
    }
    ends[0].v += kick;
    ends[1].v -= kick;
    last = performance.now();
    raf ||= requestAnimationFrame(step);
  }

  el.addEventListener('pointerdown', (e) => {
    if (e.button || grip || !el.isConnected) return; // the press that skips the full screen ends here
    const box = el.getBoundingClientRect();
    const h = Math.max(0, Math.min(1, (e.clientY - box.top) / box.height));
    const all = (1 - h) ** 2 + h ** 2;
    // The two ends share the pull, so the cut moves with the hand at the height it's held.
    grip = { id: e.pointerId, x: e.clientX, t: e.timeStamp, width: box.width, from: ends.map((o) => o.x), by: [(1 - h) / all, h / all] };
    el.setPointerCapture(e.pointerId);
    el.classList.add('is-held');
  });
  el.addEventListener('pointermove', (e) => {
    if (grip?.id !== e.pointerId) return;
    const d = ((e.clientX - grip.x) / grip.width) * 100;
    const dt = Math.max(4, e.timeStamp - grip.t) / 1000;
    grip.t = e.timeStamp;
    ends.forEach((o, i) => {
      const x = grip.from[i] + d * grip.by[i];
      o.v = Math.max(-400, Math.min(400, (x - o.x) / dt));
      o.x = x;
    });
    draw();
  });
  const drop = (e) => {
    if (grip?.id !== e.pointerId) return;
    if (e.timeStamp - grip.t > 80) for (const o of ends) o.v = 0;
    for (const o of ends) o.x = Math.max(-2 * MOST, Math.min(2 * MOST, o.x)); // drawn the same, without a long way back
    grip = null;
    el.classList.remove('is-held');
    draw();
    go();
  };
  el.addEventListener('pointerup', drop);
  el.addEventListener('pointercancel', drop);

  draw();
  return { go };
}
