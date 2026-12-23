// The speaker at the end of the cable (Tone Match): a twelve-inch cone, drawn, that moves with
// what Hear it plays, and the air it pushes shakes the words on the page: most of all the ones
// next to it, a moment later the ones further off. Once the sound has died away it all stands still.

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const FRAMES = 60; // how much of the cone's movement is remembered, for the words further off
const SPEED = 34; // px a frame: how fast the air gets across the page

/** `result` holds the answer, `analyser()` gives the sound, if there is any. */
export function createSpeaker(canvas, result, analyser) {
  const g = canvas.getContext('2d');
  const wave = new Float32Array(1024);
  const past = new Float32Array(FRAMES);
  let size = 0;
  let on = false;
  let raf = 0;
  let loud = 0;
  let slow = 0;
  let cone = 0;
  let head = 0;
  let things = []; // { el, x, y: which way it's pushed, by: how far, late: frames }
  let split = []; // [text node, its words]

  // ── The cone ─────────────────────────────────────────────────────────
  // Rings from the rim down to the coil and up over the cap, seen from a little above and to the
  // left. How deep a ring lies says how large it looks, so a push outwards is a cone that grows.
  const rings = [];
  for (let i = 0; i <= 5; i++) rings.push({ r: 0.86 - i * 0.022, z: i % 2 ? 0.035 : 0, give: i / 5 }); // the surround
  for (let i = 1; i <= 26; i++) rings.push({ r: 0.75 - (i / 26) * 0.5, z: -0.34 * (i / 26) ** 0.8, give: 1 });
  for (let i = 0; i <= 12; i++) rings.push({ r: 0.25 * Math.cos((i / 12) * 1.5), z: -0.34 + 0.13 * Math.sin((i / 12) * 1.5), give: 1, cap: true });

  function draw() {
    const c = size / 2;
    const R = c * 0.98;
    g.clearRect(0, 0, size, size);
    const disc = (r, x, y, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(c + x, c + y, Math.max(0, r), 0, 7); g.fill(); };
    const lit = (r, x, y, a, b) => {
      const l = g.createLinearGradient(c + x - r * 0.7, c + y - r * 0.7, c + x + r * 0.7, c + y + r * 0.7);
      l.addColorStop(0, `rgb(${a} ${a} ${a + 2})`);
      l.addColorStop(1, `rgb(${b} ${b} ${b + 2})`);
      return l;
    };
    // The frame and its eight bolts.
    disc(R, 0, 0, lit(R, 0, 0, 62, 34));
    disc(R * 0.985, 0, 0, lit(R, 0, 0, 40, 26));
    for (let i = 0; i < 8; i++) {
      const t = ((i + 0.5) * Math.PI) / 4;
      const [x, y] = [Math.cos(t) * R * 0.925, Math.sin(t) * R * 0.925];
      disc(R * 0.027, x, y, '#0d0d0e');
      disc(R * 0.019, x, y, lit(R * 0.02, x, y, 150, 84));
    }
    disc(R * 0.875, 0, 0, '#0b0b0c');
    let before = 0;
    rings.forEach((o, i) => {
      const z = o.z + cone * o.give;
      const k = 1 / (1 - z * 0.75);
      const slope = i ? z - before : 0; // light falls in from the top left
      before = z;
      let a = o.cap ? 74 - 26 * (o.r / 0.25) : 58 + slope * 700;
      let b = o.cap ? 40 : 58 - slope * 900;
      if (!o.cap && o.give === 1 && i % 5 === 0) { a -= 9; b -= 9; } // the ribs pressed into the paper
      const [x, y] = [-z * R * 0.13, -z * R * 0.17];
      disc(o.r * R * k, x, y, o.cap ? lit(o.r * R, x, y, a + 34, b - 8) : lit(o.r * R, x, y, 58 + slope * 600 - (i % 5 ? 0 : 9) - 22, b + 14));
    });
  }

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
      for (const el of result.querySelectorAll(sel)) for (const n of [...el.childNodes]) if (n.nodeType === 3 && n.textContent.trim()) loosen(n, letters);
    };
    words('.result__title', true);
    words('.result__sum, .notes dt, .notes dd, .notes__title, .tips li', false);
    const box = canvas.getBoundingClientRect();
    const [cx, cy] = [box.left + box.width / 2, box.top + box.height / 2];
    for (const el of result.querySelectorAll('.air__l, .air:not(:has(.air__l)), .blk, .detail__model, .detail__based, .knob, .plate, .hear__msg, .chain__notes, .refine__title, .refine__lead')) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      const [dx, dy] = [r.left + r.width / 2 - cx, r.top + r.height / 2 - cy];
      const d = Math.hypot(dx, dy) || 1;
      const off = Math.max(0, d - box.width / 2);
      const most = el.className === 'air__l' ? 9 : el.className === 'air' ? 5 : el.matches('.blk, .knob, .plate') ? 1.2 : 2.5; // what you press hardly moves
      things.push({ el, x: dx / d, y: dy / d, by: most * Math.exp(-off / 380), late: Math.min(FRAMES - 1, Math.round(off / SPEED)) });
    }
  }

  function still() {
    cancelAnimationFrame(raf);
    raf = 0;
    mend();
    past.fill(0);
    loud = slow = cone = 0;
    draw();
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
    draw();
    head = (head + 1) % FRAMES;
    past[head] = cone;
    for (const t of things) {
      const a = past[(head - t.late + FRAMES) % FRAMES] * 13 * t.by;
      if (t.el.classList.contains('is-turning')) { t.el.style.translate = ''; continue; } // hold still for the hand on it
      t.el.style.translate = Math.abs(a) < 0.05 ? '0 0' : `${(a * t.x).toFixed(2)}px ${(a * t.y).toFixed(2)}px`;
    }
  }

  new ResizeObserver(() => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    size = canvas.clientWidth;
    if (!size) return;
    canvas.width = canvas.height = Math.round(size * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
    measure();
  }).observe(canvas);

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
