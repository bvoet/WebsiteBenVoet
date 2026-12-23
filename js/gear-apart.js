// A guitar from the gear list, taken apart: its drawing lifts off the page, tilts back and comes
// apart into the pieces it's drawn from (gearParts in js/gear-art.js), floating above each other
// in the order they go together. Drag to turn it. Closing puts it back together, back on its
// place in the list. Pure display: a definition and the drawing it grows out of.

import { gearParts } from './gear-art.js?v=20261226a';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });

let open = null;

/** Take `g` apart, starting from the drawing `from` (its svg in the list). */
export function takeApart(g, from) {
  const drawn = gearParts(g);
  if (!drawn || open) return;

  const box = el('dialog', 'apart');
  box.setAttribute('aria-label', `${g.make} ${g.model}, taken apart`);
  const ground = el('div', 'apart__ground');
  const stage = el('div', 'apart__stage');
  const rig = el('div', 'apart__rig');
  const head = el('div', 'apart__head');
  head.append(
    el('h2', 'apart__name', `${g.make || ''} ${g.model || ''}`.trim()),
    el('p', 'apart__facts', [g.year, g.finish].filter(Boolean).join(', ')),
    el('p', 'apart__hint', 'Drag to turn it.'),
  );
  const shut = el('button', 'sheet__close');
  shut.type = 'button';
  shut.setAttribute('aria-label', 'Put it back together');
  shut.innerHTML = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 1.5l9 9M10.5 1.5l-9 9" /></svg>';

  // The body has thickness: its outline a few times, a little further back each time.
  const layers = [];
  const layer = (inner, defs, part, depth = 0) => {
    const node = el('div', 'apart__layer');
    node.innerHTML = drawn.svg(inner, defs); // our own drawing, none of the row's text in it
    rig.append(node);
    layers.push({ node, part, depth });
    return node;
  };
  for (let i = 6; i > 0; i--) layer(drawn.side, '', 0, -i * 2.6);
  drawn.parts.forEach(([name, inner], i) => {
    const node = layer(inner, i ? '' : drawn.defs, i, i * 0.3);
    const label = el('span', 'apart__label', name);
    node.append(label);
    layers.at(-1).label = label;
  });

  stage.append(rig);
  box.append(ground, stage, head, shut);
  document.body.append(box);
  box.showModal();
  shut.focus({ preventScroll: true });

  // Each piece's own box in the drawing (1200 by 400), for its name and the thin line to it.
  for (const l of layers) {
    if (!l.label) continue;
    const g0 = l.node.querySelector('svg > g');
    const b = g0.getBBox();
    const m = g0.transform.baseVal.consolidate().matrix;
    l.x = b.x * m.a + m.e;
    l.y = b.y * m.d + m.f;
    l.mid = l.x + (b.width * m.a) / 2;
    l.line = el('span', 'apart__line');
    l.node.append(l.line);
  }
  // Across a wide window the names stand in a column behind the tail; up a tall one, beside each
  // piece.
  const name = ({ label, line, x, y, mid }) => {
    const at = tall ? [mid / 12, -4, Math.max(0, y - 8) * (len / 1200), 90] : [-1.5, 50, Math.max(0, x - 8) * (len / 1200), 0];
    label.style.left = `${at[0]}%`;
    label.style.top = `${at[1]}%`;
    line.style.left = tall ? `${at[0]}%` : 0;
    line.style.top = tall ? 0 : '50%';
    line.style.width = `${at[2].toFixed(1)}px`;
    line.style.transform = `rotate(${at[3]}deg)`;
  };

  // Sizes: long side across a wide window, up a tall one.
  let tall;
  let len; // px, the drawing's long side
  let gap; // px between the pieces
  let home; // where it sits in the list, from the middle of the stage
  const measure = () => {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    tall = h > w;
    len = tall ? Math.min(h * 0.66, w * 1.45) : Math.min(w * 0.68, h * 1.2, 1180);
    gap = Math.min(tall ? w * 0.18 : 84, h * 0.088);
    rig.style.width = `${len}px`;
    rig.style.height = `${len / 3}px`;
    const r = from.getBoundingClientRect();
    home = { x: r.left + r.width / 2 - w / 2, y: r.top + r.height / 2 - h / 2, k: r.width / len };
    for (const l of layers) if (l.label) name(l);
  };
  measure();
  from.style.visibility = 'hidden';

  // Two springs: `up` takes it off the page (0) into the middle (1), `out` pulls it apart.
  const spring = (at = 0) => ({ at, v: 0, to: 0 });
  const up = spring(still.matches ? 1 : 0);
  const out = spring(still.matches ? 1 : 0);
  const step = (s, dt, k) => {
    s.v += (k * (s.to - s.at) - 2 * Math.sqrt(k) * s.v) * dt;
    s.at += s.v * dt;
    if (Math.abs(s.to - s.at) < 0.0005 && Math.abs(s.v) < 0.005) { s.at = s.to; s.v = 0; }
  };
  // Where you turn it: `turn` round its own axis, `lean` away from you.
  const turn = spring();
  const lean = spring();
  turn.at = turn.to = tall ? -80 : -20;
  lean.at = lean.to = tall ? 54 : 60;

  let closing = false;
  let before = 0;
  let raf = 0;
  const draw = () => {
    const o = up.at;
    const e = out.at;
    const rx = lean.at * o;
    const rz = turn.at * o;
    // Turned across the window's short side it steps back, so it stays in view.
    const a = (rz * Math.PI) / 180;
    const fit = 1 - (tall ? Math.abs(Math.cos(a)) * 0.45 : Math.abs(Math.sin(a)) * 0.3) * o;
    const k = home.k + (fit - home.k) * o;
    const mid = (drawn.parts.length - 1) / 2;
    ground.style.opacity = Math.min(1, Math.max(0, o * 1.3)).toFixed(3);
    head.style.opacity = shut.style.opacity = Math.max(0, o * 2 - 1).toFixed(3);
    rig.style.transform = `translate3d(${(home.x * (1 - o) + stage.clientWidth * 0.04 * o).toFixed(2)}px, ${(home.y * (1 - o) + stage.clientHeight * 0.02 * o).toFixed(2)}px, 0) scale(${k.toFixed(4)}) rotateX(${rx.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
    for (const { node, part, depth, label } of layers) {
      const z = (part - mid) * gap * e + depth * Math.min(1, o * 2);
      const x = drawn.parts[part][0] === 'Neck' ? len * 0.05 * e : 0; // out of its pocket
      node.style.transform = `translate3d(${x.toFixed(2)}px, 0, ${z.toFixed(2)}px)`;
      if (!label) continue;
      // The names face you however it's turned.
      label.style.transform = `translateX(${(-x).toFixed(2)}px) rotateZ(${(-rz).toFixed(2)}deg) rotateX(${(-rx).toFixed(2)}deg) translate(-100%, -50%)`;
      node.style.setProperty('--named', Math.max(0, e * 2.5 - 1.5).toFixed(3));
    }
  };
  const frame = (now) => {
    raf = 0;
    const dt = Math.min(0.032, (now - before) / 1000 || 0.016);
    before = now;
    up.to = closing && out.at < 0.12 ? 0 : 1;
    out.to = !closing && up.at > 0.55 ? 1 : 0;
    step(up, dt, closing ? 170 : 60);
    step(out, dt, closing ? 190 : 46);
    step(turn, dt, 220);
    step(lean, dt, 220);
    draw();
    if (closing && up.at < 0.004) { done(); return; }
    if ([up, out, turn, lean].some((s) => s.at !== s.to || s.v)) wake();
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

  const done = () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resized);
    from.style.visibility = '';
    box.close();
    box.remove();
    open = null;
    (from.closest('button') || document.body).focus({ preventScroll: true });
  };
  const close = () => {
    if (closing) return;
    closing = true;
    if (still.matches || !from.isConnected) { done(); return; } // redrawn meanwhile: nowhere to fly back to
    measure();
    wake();
  };
  const resized = () => { measure(); draw(); };

  addEventListener('resize', resized);
  shut.addEventListener('click', close);
  box.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  box.addEventListener('wheel', (e) => e.preventDefault(), { passive: false }); // the page stays where it was

  const nudge = (dx, dy) => {
    turn.to += dx;
    lean.to = Math.min(88, Math.max(8, lean.to + dy));
    wake();
  };
  let grab = null;
  let moved = false;
  stage.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    grab = { x: e.clientX, y: e.clientY };
    moved = false;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (!grab) return;
    const dx = e.clientX - grab.x;
    const dy = e.clientY - grab.y;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true;
    nudge(-dx * 0.35, -dy * 0.3);
    grab = { x: e.clientX, y: e.clientY };
  });
  stage.addEventListener('pointerup', () => {
    if (grab && !moved) close(); // a tap puts it back together
    grab = null;
  });
  stage.addEventListener('pointercancel', () => { grab = null; });
  box.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
    if (!by) return;
    e.preventDefault();
    nudge(...by);
  });

  open = { close, get state() { return { up: up.at, out: out.at }; } };
  draw();
  wake();
}

export const apart = () => open;
