// A drawn chord diagram you can play: tap it to strum the chord, or drag across its strings to
// pick them one by one, in the song's own tuning. Each string swings from the finger that holds
// it down to the bridge. Used by js/songbook.js on the SVG from the books' chords.js.
import { AudioEngine } from './engine/audio-engine.js';
import { createGuitar } from './guitar-pluck.js?v=20261224a';

const NS = 'http://www.w3.org/2000/svg';
const engine = new AudioEngine(); // no AudioContext until the first press
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let guitar = null;

/** Call in a gesture. The songbooks' one engine and guitar; js/tab.js plays on them too. */
export function wake() {
  try {
    engine.start().catch(() => {});
    guitar ||= createGuitar(engine);
  } catch { /* no Web Audio: the strings still swing */ }
  return { engine, guitar };
}

document.addEventListener('visibilitychange', () => { if (document.hidden) guitar?.allNotesOff(); });

/** Make a diagram playable. notes: six midi numbers, low string first, null where it's muted. */
export function strummable(svg, notes, name) {
  const lines = [...svg.querySelectorAll('line.string')];
  if (lines.length !== 6 || notes.every((n) => n == null)) return;
  const dots = [...svg.querySelectorAll('circle.dot')];
  const barre = svg.querySelector('rect.dot');
  const strings = lines.map((line, i) => {
    const x = Number(line.getAttribute('x1'));
    const bottom = Number(line.getAttribute('y2'));
    // It rings from the finger on it, or the nut, to the bridge.
    const held = [Number(line.getAttribute('y1'))];
    for (const d of dots) if (Math.abs(Number(d.getAttribute('cx')) - x) < 1) held.push(Number(d.getAttribute('cy')));
    if (barre) {
      const bx = Number(barre.getAttribute('x'));
      if (x >= bx && x <= bx + Number(barre.getAttribute('width'))) held.push(Number(barre.getAttribute('y')) + 5);
    }
    const from = Math.max(...held);
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('class', 'string');
    path.setAttribute('d', `M${x} ${held[0]}V${bottom}`);
    line.replaceWith(path);
    return { i, x, top: held[0], from, bottom, path, midi: notes[i], t0: 0, vel: 0 };
  });

  let raf = 0;
  const frame = (now) => {
    let busy = false;
    for (const s of strings) {
      if (!s.t0) continue;
      const amp = 5 * s.vel * Math.exp(-(now - s.t0) / 380);
      if (amp < 0.15) {
        s.t0 = 0;
        s.path.setAttribute('d', `M${s.x} ${s.top}V${s.bottom}`);
        s.path.classList.remove('is-ringing');
        continue;
      }
      busy = true;
      const dx = reduce ? 0 : amp * Math.sin(((now - s.t0) / 1000) * 2 * Math.PI * (9 + s.i));
      s.path.setAttribute('d', `M${s.x} ${s.top}V${s.from}Q${(s.x + 2 * dx).toFixed(2)} ${(s.from + s.bottom) / 2} ${s.x} ${s.bottom}`);
    }
    raf = busy ? requestAnimationFrame(frame) : 0;
  };

  const pick = (s, vel, delay = 0) => {
    if (s.midi == null) return;
    if (guitar) {
      const t = engine.ctx.currentTime + 0.01 + delay;
      guitar.noteOn(s.midi, vel, t);
      guitar.noteOff(s.midi, t + 2.6);
    }
    setTimeout(() => {
      s.t0 = performance.now();
      s.vel = 0.5 + vel / 2;
      s.path.classList.add('is-ringing');
      if (!raf) raf = requestAnimationFrame(frame);
    }, delay * 1000);
  };
  const strum = () => {
    wake();
    strings.filter((s) => s.midi != null).forEach((s, k) => pick(s, 0.7, k * 0.032));
  };

  // In the drawing's own units, whatever size it's shown at.
  const at = (e) => {
    const r = svg.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * svg.viewBox.baseVal.width;
  };
  let last = null; // where the pointer was, while it's down
  let picked = false;
  svg.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    wake();
    svg.setPointerCapture(e.pointerId);
    last = at(e);
    picked = false;
  });
  svg.addEventListener('pointermove', (e) => {
    if (last == null) return;
    const x = at(e);
    const hit = strings.filter((s) => (s.x - last) * (s.x - x) < 0);
    if (x < last) hit.reverse();
    for (const s of hit) { pick(s, 0.75); picked = true; }
    last = x;
  });
  svg.addEventListener('pointerup', () => {
    wake(); // a phone only unlocks sound when the finger lifts
    if (last != null && !picked) strum();
    last = null;
  });
  svg.addEventListener('pointercancel', () => { last = null; }); // the page scrolled instead
  svg.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
    e.preventDefault();
    e.stopPropagation();
    strum();
  });

  svg.removeAttribute('aria-hidden');
  svg.setAttribute('role', 'button');
  svg.setAttribute('tabindex', '0');
  svg.setAttribute('aria-label', `Strum ${name}`);
  svg.classList.add('is-playable');
}
