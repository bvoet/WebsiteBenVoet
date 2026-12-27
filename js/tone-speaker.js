// What Hear it does to the amp (Tone Match): the picture of it thumps with every pick, and the air
// the speaker pushes shakes the words: most of all the ones next to it, a moment later the ones
// further off. Once the sound has died away it all stands still.

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const FRAMES = 60; // how much of the cone's movement is remembered, for the words further off
const SPEED = 34; // px a frame: how fast the air gets across the page

/** `layer` is what lies on the amp, `analyser()` gives the sound, if there is any. */
export function createSpeaker(layer, analyser) {
  const wave = new Float32Array(1024);
  const past = new Float32Array(FRAMES);
  let on = false;
  let raf = 0;
  let loud = 0;
  let slow = 0;
  let cone = 0;
  let head = 0;
  let things = []; // { el, x, y: which way it's pushed, by: how far, late: frames }
  let split = []; // [text node, its words]

  // ── The words ────────────────────────────────────────────────────────

  // Words, or letters, that can each be pushed; a screen reader keeps the text itself.
  function loosen(node, letters) {
    const text = node.textContent;
    const said = document.createElement('span');
    said.className = 'sr-only';
    said.textContent = text;
    const seen = document.createElement('span');
    seen.setAttribute('aria-hidden', 'true');
    for (const word of text.split(/(\s+)/)) {
      if (!word.trim()) { seen.append(word); continue; }
      const w = document.createElement('span');
      w.className = 'air';
      if (letters) for (const ch of word) w.append(Object.assign(document.createElement('span'), { className: 'air__l', textContent: ch }));
      else w.textContent = word;
      seen.append(w);
    }
    node.replaceWith(said, seen);
    split.push([node, said, seen]);
  }

  function mend() {
    for (const [node, said, seen] of split) {
      if (seen.isConnected) seen.replaceWith(node);
      said.remove();
    }
    split = [];
    for (const { el } of things) el.style.translate = '';
    things = [];
  }

  /** What's on the page has changed: finds its words again. */
  function measure() {
    if (!raf || reduce.matches) return;
    mend();
    const words = (sel, letters) => {
      for (const el of document.querySelectorAll(sel)) for (const n of [...el.childNodes]) if (n.nodeType === 3 && n.textContent.trim()) loosen(n, letters);
    };
    words('.detail__model', true);
    words('.detail__based, .detail__note, .leaf__title, .leaf__sum, .leaf__facts dt, .leaf__facts dd, .leaf__sub, .tips li', false);
    const box = layer.getBoundingClientRect(); // the cloth: a third of the way down
    const [cx, cy, size] = [box.left + box.width / 2, box.top + box.height * 0.38, innerWidth * 0.3];
    for (const el of document.querySelectorAll('.air__l, .air:not(:has(.air__l)), .blk, .knob')) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const [dx, dy] = [r.left + r.width / 2 - cx, r.top + r.height / 2 - cy];
      const d = Math.hypot(dx, dy) || 1;
      const off = Math.max(0, d - size / 2);
      const most = el.className === 'air__l' ? 9 : el.className === 'air' ? 5 : 1.2; // what you press hardly moves
      things.push({ el, x: dx / d, y: dy / d, by: most * Math.exp(-off / 380), late: Math.min(FRAMES - 1, Math.round(off / SPEED)) });
    }
  }

  function still() {
    cancelAnimationFrame(raf);
    raf = 0;
    mend();
    past.fill(0);
    loud = slow = cone = 0;
    layer.style.translate = '';
  }

  function step() {
    raf = requestAnimationFrame(step);
    const node = analyser();
    let peak = 0;
    let low = 0;
    if (node) {
      node.getFloatTimeDomainData(wave);
      for (let i = 0; i < wave.length; i++) peak += wave[i] * wave[i];
      peak = Math.sqrt(peak / wave.length);
      for (let i = 0; i < 90; i++) low += wave[i] / 90; // the strings' own swing, as the frame catches it
    }
    loud = Math.max(peak, loud * 0.88);
    slow += (loud - slow) * 0.09;
    if (!on && loud < 0.0025) { still(); return; }
    // A pick pushes the cone out, then it trembles about its place.
    const to = Math.max(-0.18, Math.min(0.13, (loud - slow) * 2 + low * 1.1 + Math.min(0.03, loud * 0.12)));
    cone += (to - cone) * 0.7;
    layer.style.translate = `0 ${(-cone * 16).toFixed(2)}px`;
    head = (head + 1) % FRAMES;
    past[head] = cone;
    for (const t of things) {
      const a = past[(head - t.late + FRAMES) % FRAMES] * 13 * t.by;
      if (t.el.classList.contains('is-turning')) { t.el.style.translate = ''; continue; } // hold still for the hand on it
      t.el.style.translate = Math.abs(a) < 0.05 ? '0 0' : `${(a * t.x).toFixed(2)}px ${(a * t.y).toFixed(2)}px`;
    }
  }

  return {
    measure,
    play() {
      on = true;
      if (raf || reduce.matches) return;
      raf = requestAnimationFrame(step);
      measure();
    },
    /** Follows the sound until it has died away; `now` when it was cut off. */
    stop(now) {
      on = false;
      if (now && raf) still();
    },
  };
}
