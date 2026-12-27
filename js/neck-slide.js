// Another root on the fretboard: the whole pattern slides along the neck to its new place, every
// note on its own string, and pulls the strings aside with its speed. When it stops they swing
// back and ring out. One number moves it all (how many frets the notes still are from their place),
// so a next root, picked halfway, takes over from where they are.

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/**
 * frets: the last fret. place(s, f): where that is, `a` millimetres from the nut and `at` in the neck's
 * box, in between frets and past the ends as well. draw(s, d): string s pulled aside by d(a), null for
 * straight. end: where the drawn strings end. noteAt(s, f): { label, root } of a note, or null.
 */
export function createSlide(neck, { frets, noteAt, place, draw, end: far, scale }) {
  let now = null; // { q, v, dots, ghosts, strings, up } while it slides
  let raf = 0;
  let last = 0;

  function set(q, v) {
    const spots = [...neck.querySelectorAll('.spot')];
    const strings = Array.from({ length: 6 }, (_, s) => ({ d: now?.strings[s].d || 0, v: now?.strings[s].v || 0 }));
    if (now) for (const { el } of now.ghosts) el.remove();
    // Notes that slide off one end, or come in from there, have no spot of their own.
    const ghosts = [];
    for (let k = 1; k <= Math.ceil(Math.abs(q)); k++) {
      const f = q < 0 ? frets + k : -k;
      for (let s = 0; s < 6; s++) {
        const n = noteAt(s, f);
        if (!n) continue;
        const el = document.createElement('span');
        el.className = `neck__guest${n.root ? ' is-root' : ''}`;
        el.setAttribute('aria-hidden', 'true');
        el.textContent = n.label;
        neck.append(el);
        ghosts.push({ el, s, f });
      }
    }
    const dots = spots.filter((b) => b.classList.contains('is-in')).map((b) => ({ el: b.firstElementChild, s: Number(b.dataset.s), f: Number(b.dataset.f) }));
    for (const b of spots) if (!b.classList.contains('is-in')) b.firstElementChild.removeAttribute('style');
    now = { q, v, up: neck.classList.contains('is-vertical'), strings, ghosts, dots };
    neck.classList.add('is-sliding');
  }

  // How far string s is pulled aside there, in millimetres.
  const aside = (s, a) => now.strings[s].d * Math.sin(Math.PI * clamp(a / far, 0, 1));

  function show() {
    const { up, q } = now;
    const k = scale();
    const put = (el, s, f, own) => {
      const to = place(s, f + q);
      const from = own ? place(s, f).at : [0, 0];
      const y = aside(s, to.a);
      el.style.translate = `${((to.at[0] - from[0] + (up ? y : 0)) * k).toFixed(2)}px ${((to.at[1] - from[1] + (up ? 0 : y)) * k).toFixed(2)}px`;
      el.style.scale = clamp(1 - Math.max(-(f + q), f + q - frets) * 1.4, 0, 1); // off the end of the neck it shrinks to nothing
    };
    for (const n of now.dots) put(n.el, n.s, n.f, true);
    for (const n of now.ghosts) put(n.el, n.s, n.f, false);
    for (let s = 0; s < 6; s++) draw(s, (a) => aside(s, a));
  }

  function step(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    let busy = false;
    for (let left = dt; left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      now.v += (-85 * now.q - 17.5 * now.v) * h;
      now.q += now.v * h;
      now.strings.forEach((o, s) => {
        const w = 2 * Math.PI * (5.2 + s * 0.45); // the thin ones swing faster
        o.v += (-w * w * o.d - 5.5 * o.v + now.v * 7.5 * 42) * h;
        o.d += o.v * h;
      });
    }
    for (const o of now.strings) {
      o.d = clamp(o.d, -3.2, 3.2);
      if (Math.abs(o.d) > 0.05 || Math.abs(o.v) > 1.2) busy = true;
    }
    if (!busy && Math.abs(now.q) < 0.005 && Math.abs(now.v) < 0.05) { end(); return; }
    show();
    raf = requestAnimationFrame(step);
  }

  /** The notes are where they belong, at once. */
  function end() {
    if (!now) return;
    cancelAnimationFrame(raf);
    for (const { el } of now.dots) { el.style.translate = ''; el.style.scale = ''; }
    for (const { el } of now.ghosts) el.remove();
    now = null;
    for (let s = 0; s < 6; s++) draw(s, null);
    neck.classList.remove('is-sliding');
  }

  return {
    end,
    get on() { return !!now; },
    /** The neck shows the new notes already; they come from `by` frets lower. */
    go(by) {
      const q = (now?.q || 0) - by;
      const v = now?.v || 0;
      cancelAnimationFrame(raf);
      set(q, v);
      show();
      last = performance.now();
      raf = requestAnimationFrame(step);
    },
  };
}
