// Landing page: the tools as a cover flow, the year in the footer.
// Without JS the tools stay a grid of tiles; with it, .tiles becomes the flow: drag, flick,
// scroll sideways, use the arrow keys or click a side cover to bring it to the centre, click
// the centre one to open it. Springs as on the Collection page (damping ratio + response).
// js/now-playing.js runs the now-playing player.

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

// iOS only shows :active press states when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const project = (v, d = 0.998) => (v / 1000) * d / (1 - d); // where a flick comes to rest
const rubber = (o, dim, c = 0.55) => (o * dim * c) / (dim + c * Math.abs(o));

function spring(from, to, { v = 0, response = 0.4, damping = 1, onUpdate }) {
  const k = (2 * Math.PI / response) ** 2;
  const c = 4 * Math.PI * damping / response;
  let x = from;
  let vel = v;
  let last = performance.now();
  let id = 0;
  const step = (now) => {
    let dt = Math.min(0.064, (now - last) / 1000);
    last = now;
    while (dt > 0) {
      const h = Math.min(dt, 1 / 240);
      vel += (-k * (x - to) - c * vel) * h;
      x += vel * h;
      dt -= h;
    }
    if (Math.abs(vel) < 0.002 && Math.abs(x - to) < 0.0005) {
      onUpdate(to);
      return;
    }
    onUpdate(x);
    id = requestAnimationFrame(step);
  };
  if (reduce) {
    onUpdate(to);
    return { stop() {}, v: 0 };
  }
  id = requestAnimationFrame(step);
  return { stop() { cancelAnimationFrame(id); }, get v() { return vel; } };
}

// Synth Lab sits in the middle, the guitar tools around it.
const ORDER = ['songx', 'dylanchords', 'tone', 'tuner', 'lab', 'fretboard', 'kana', 'collection', 'lol'];

const flow = document.querySelector('.tiles');
if (flow) {
  const covers = ORDER.map((id) => document.getElementById(id)).filter(Boolean);
  for (const t of flow.querySelectorAll('.tile')) if (!covers.includes(t)) covers.push(t);
  covers.forEach((t, i) => {
    t.index = i;
    t.draggable = false;
    t.setAttribute('aria-label', t.querySelector('.tile__name').textContent); // far faces are faded out
    flow.append(t);
  });

  const cap = document.createElement('div');
  cap.className = 'flow-cap';
  cap.innerHTML = '<p class="flow-cap__line"></p><a class="flow-cap__go"></a><div class="flow-cap__dots" aria-label="Tools"></div>';
  flow.after(cap);
  const capLine = cap.querySelector('.flow-cap__line');
  const capGo = cap.querySelector('.flow-cap__go');
  const dots = covers.map((t, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', `Show ${t.querySelector('.tile__name').textContent}`);
    b.addEventListener('click', () => goTo(i));
    cap.lastChild.append(b);
    return b;
  });

  flow.classList.add('is-flow');
  const start = covers.findIndex((t) => `#${t.id}` === location.hash);
  let pos = start >= 0 ? start : Math.max(0, covers.findIndex((t) => t.id === 'lab'));
  let tgt = pos;
  let anim = null;
  let G = 0;
  let S = 0;
  let shown = -1;
  let dragged = false;

  const measure = () => {
    const cw = Math.round(Math.min(flow.clientHeight * 0.78, flow.clientWidth * 0.66));
    G = cw * 0.7;
    S = cw * 0.22;
    flow.style.setProperty('--cw', `${cw}px`);
  };

  const caption = (t) => {
    capLine.textContent = t.querySelector('.tile__line').textContent;
    capGo.textContent = t.querySelector('.tile__go').textContent;
    capGo.href = t.getAttribute('href');
    capGo.style.setProperty('--accent', getComputedStyle(t).getPropertyValue('--accent'));
    capGo.style.color = getComputedStyle(t).getPropertyValue('--on-accent');
    dots.forEach((d, i) => d.setAttribute('aria-current', String(i === shown)));
    if (!reduce) {
      for (const a of capLine.getAnimations()) a.cancel();
      capLine.animate([{ opacity: 0.3, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' });
    }
  };

  const draw = () => {
    for (const t of covers) {
      const d = t.index - pos;
      const a = Math.abs(d);
      const s = Math.sign(d);
      const m = Math.min(a, 1);
      const x = a < 1 ? d * G : s * (G + (a - 1) * S);
      t.style.transform = `translate3d(${x}px, 0, ${-m * 200}px) rotateY(${-s * m * 60}deg)`;
      t.style.zIndex = String(100 - Math.round(a * 10));
      t.style.setProperty('--face', String(clamp(2 - a, 0, 1)));
      t.classList.toggle('is-centre', a < 0.5);
      t.tabIndex = a < 0.5 ? 0 : -1;
    }
    const idx = clamp(Math.round(pos), 0, covers.length - 1);
    if (idx !== shown) {
      shown = idx;
      caption(covers[idx]);
    }
  };

  // Comes to rest on `target`, or where a flick at `v` (covers a second) would carry it.
  const settle = (v = 0, target) => {
    anim?.stop();
    const t = clamp(target ?? Math.round(pos + clamp(project(v * S) / S, -4, 4)), 0, covers.length - 1);
    v = clamp(v, -30, 30);
    tgt = t;
    anim = spring(pos, t, { v, response: 0.42, damping: Math.abs(v) > 2 ? 0.82 : 1, onUpdate: (x) => { pos = x; draw(); } });
  };
  const goTo = (i) => settle(anim?.v || 0, i);

  let drag = null;
  flow.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    anim?.stop();
    dragged = false;
    drag = { x0: e.clientX, p0: pos, hist: [[e.clientX, e.timeStamp]], moved: false, id: e.pointerId };
  });
  flow.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x0;
    if (!drag.moved) {
      if (Math.abs(dx) < 8) return;
      drag.moved = true;
      flow.setPointerCapture(drag.id);
      flow.classList.add('is-drag');
    }
    const max = covers.length - 1;
    let p = drag.p0 - dx / S;
    if (p < 0) p = -rubber(-p * S, flow.clientWidth) / S;
    if (p > max) p = max + rubber((p - max) * S, flow.clientWidth) / S;
    pos = p;
    draw();
    drag.hist.push([e.clientX, e.timeStamp]);
    if (drag.hist.length > 6) drag.hist.shift();
  });
  const release = (e) => {
    if (!drag) return;
    const { hist: h, moved } = drag;
    drag = null;
    flow.classList.remove('is-drag');
    if (!moved) {
      if (e.type === 'pointercancel') settle();
      else if (Math.round(pos) !== pos) settle(); // caught mid-flight: finish the move
      return; // a click: handled below
    }
    dragged = true;
    const dt = Math.max(1, h.at(-1)[1] - h[0][1]);
    const v = (-(h.at(-1)[0] - h[0][0]) / dt) * 1000 / S;
    // A flick stopped before letting go carries no speed.
    settle(e.timeStamp - h.at(-1)[1] > 80 ? 0 : v);
  };
  flow.addEventListener('pointerup', release);
  flow.addEventListener('pointercancel', release);

  // The centre cover opens its tool; a side cover comes to the centre; a drag opens nothing.
  flow.addEventListener('click', (e) => {
    const t = e.target.closest('.tile');
    if (dragged) {
      dragged = false;
      e.preventDefault();
      return;
    }
    if (t && t.index !== tgt) {
      e.preventDefault();
      goTo(t.index);
    }
  });

  let wheelT = 0;
  flow.addEventListener('wheel', (e) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!d) return;
    e.preventDefault();
    anim?.stop();
    pos = clamp(pos + (d / S) * 0.5, -0.3, covers.length - 0.7);
    draw();
    clearTimeout(wheelT);
    wheelT = setTimeout(() => settle(), 90);
  }, { passive: false });

  flow.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const i = step ? clamp(tgt + step, 0, covers.length - 1)
      : e.key === 'Home' ? 0 : e.key === 'End' ? covers.length - 1 : -1;
    if (i < 0) return;
    e.preventDefault();
    goTo(i);
    covers[i].focus({ preventScroll: true });
  });

  addEventListener('resize', () => {
    measure();
    draw();
  });
  measure();
  draw();
}
