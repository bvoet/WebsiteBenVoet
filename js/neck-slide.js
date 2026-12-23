// Another root on the fretboard: the whole pattern slides along the neck to its new place, every
// note on its own string, and pulls the strings aside with its speed. When it stops they swing
// back and ring out. One number moves it all (how many frets the notes still are from their place),
// so a next root, picked halfway, takes over from where they are.

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const SVG = 'http://www.w3.org/2000/svg';

/** `frets` is the last fret; `noteAt(s, f)` gives { label, root } for a note of the scale, past
 *  the ends of the neck too, or null. */
export function createSlide(neck, { frets, noteAt }) {
  let now = null; // { q, v, dots, ghosts, strings, at, ... } while it slides
  let raf = 0;
  let last = 0;

  // The middle of a fret along the neck, in between and past the ends as well.
  const along = (f) => {
    const { at } = now;
    const i = clamp(Math.floor(f), 0, frets - 1);
    return at[i] + (at[i + 1] - at[i]) * (f - i);
  };

  function set(q, v) {
    const up = neck.classList.contains('is-vertical');
    const mid = (el) => (up ? el.offsetTop + el.offsetHeight / 2 : el.offsetLeft + el.offsetWidth / 2);
    const spots = [...neck.querySelectorAll('.spot')];
    const at = spots.filter((b) => b.dataset.s === '0').map(mid);
    const lanes = [];
    for (let s = 0; s < 6; s++) {
      const b = spots.find((x) => x.dataset.s === String(s));
      lanes.push(up ? b.offsetLeft + b.offsetWidth / 2 : b.offsetTop + b.offsetHeight / 2);
    }
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'neck__bend');
    const strings = [...neck.querySelectorAll('.neck__string')].map((el, s) => {
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('stroke-width', el.style.getPropertyValue('--gauge'));
      svg.append(path);
      const a = up ? el.offsetTop : el.offsetLeft;
      return { path, a, z: a + (up ? el.offsetHeight : el.offsetWidth), x: up ? el.offsetLeft + el.offsetWidth / 2 : el.offsetTop + el.offsetHeight / 2, d: now?.strings[s].d || 0, v: now?.strings[s].v || 0 };
    });
    if (now) for (const el of [now.svg, ...now.ghosts.map((n) => n.el)]) el.remove();
    neck.append(svg);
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
    now = { q, v, up, at, lanes, svg, strings, ghosts, dots };
    neck.classList.add('is-sliding');
  }

  // How far string s is pulled aside at x along the neck.
  const aside = (s, x) => {
    const o = now.strings[s];
    return o.d * Math.sin(Math.PI * clamp((x - o.a) / (o.z - o.a), 0, 1));
  };

  function draw() {
    const { up, q, lanes } = now;
    const place = (el, s, f, own) => {
      const x = along(f + q);
      const y = aside(s, x);
      const [a, b] = own ? [x - along(f), y] : [x, lanes[s] + y];
      el.style.translate = up ? `${b.toFixed(2)}px ${a.toFixed(2)}px` : `${a.toFixed(2)}px ${b.toFixed(2)}px`;
      el.style.opacity = clamp(1 - Math.max(-(f + q), f + q - frets) * 1.4, 0, 1);
    };
    for (const n of now.dots) place(n.el, n.s, n.f, true);
    for (const n of now.ghosts) place(n.el, n.s, n.f, false);
    for (const [s, o] of now.strings.entries()) {
      let d = '';
      for (let i = 0; i <= 24; i++) {
        const x = o.a + ((o.z - o.a) * i) / 24;
        const y = o.x + aside(s, x);
        d += `${i ? 'L' : 'M'}${up ? `${y.toFixed(2)} ${x.toFixed(1)}` : `${x.toFixed(1)} ${y.toFixed(2)}`}`;
      }
      o.path.setAttribute('d', d);
    }
  }

  function step(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    const lane = Math.abs(now.lanes[1] - now.lanes[0]);
    let busy = false;
    for (let left = dt; left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      now.v += (-85 * now.q - 17.5 * now.v) * h;
      now.q += now.v * h;
      now.strings.forEach((o, s) => {
        const w = 2 * Math.PI * (5.2 + s * 0.45); // the thin ones swing faster
        o.v += (-w * w * o.d - 5.5 * o.v + now.v * lane * 42) * h;
        o.d += o.v * h;
      });
    }
    for (const o of now.strings) {
      o.d = clamp(o.d, -lane * 0.42, lane * 0.42);
      if (Math.abs(o.d) > 0.25 || Math.abs(o.v) > 6) busy = true;
    }
    if (!busy && Math.abs(now.q) < 0.005 && Math.abs(now.v) < 0.05) { end(); return; }
    draw();
    raf = requestAnimationFrame(step);
  }

  /** The notes are where they belong, at once. */
  function end() {
    if (!now) return;
    cancelAnimationFrame(raf);
    for (const { el } of now.dots) { el.style.translate = ''; el.style.opacity = ''; }
    for (const { el } of now.ghosts) el.remove();
    now.svg.remove();
    now = null;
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
      draw();
      last = performance.now();
      raf = requestAnimationFrame(step);
    },
  };
}
