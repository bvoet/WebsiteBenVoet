// The wishlist (collection/): every record Ben is still after with its front to you, on a lit wall one
// floor under his shelf. You scroll down to it, through the floor. The wall and the light on every sleeve
// are renders (tools/street/wall.py, wallpack.py): a board of it goes on for ever, so there are as many as
// the wishes need, and they are as big as fits with all of them in the window at once.

import { plain } from '../workers/collection/match.js?v=20261217c';
import { seed } from './record-shelf.js?v=20261230p';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const [W, HEAD, ROW, FOOT, STEP, SIDE, TOP, TALL] = [4800, 243.5, 347.06, 229.4, 345, 315, 3.5, 307]; // millimetres, as wallpack.py says
const PAPER = ['#463e36', '#2a3442', '#5c2e26', '#3a4638']; // no cover: a plain sleeve
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

/** How many next to each other, on how many boards, and how many pixels a millimetre gets, with n of them in w by h. */
export function fit(n, w, h) {
  const least = Math.min(108, w / 4.35) / SIDE; // smaller than this you can't tell them apart: then the wall gets longer
  let best = { s: 0 };
  for (let cols = 1; cols <= Math.max(n, 1); cols++) {
    const rows = Math.ceil(Math.max(n, 1) / cols);
    const s = Math.min(w / (cols * STEP - 30), h / (rows * ROW), 200 / SIDE);
    if (s >= best.s - 1e-9) best = { s, cols, rows }; // as big either way: next to each other
  }
  if (best.s < least) {
    const cols = Math.max(1, Math.floor((w / least + 30) / STEP + 1e-6));
    best = { s: least, cols, rows: Math.ceil(n / cols) };
  }
  return best;
}

/** cover(r, size), shot(r), facts(r): as in record-shelf.js. onOpen(r), onClose(): one is in your hands, or back. */
export function createWall(root, { cover, shot, facts: factsOf, onOpen, onClose }) {
  const boards = root.querySelector('.wall__boards');
  const tag = el('div', 'shelf__tag');
  const scrim = el('div', 'wall__scrim');
  const facts = el('div', 'shelf__facts');
  boards.append(tag);
  root.append(scrim, facts);
  let rows = []; // the wishes
  let items = []; // { r, node, x, y, col, row } in pixels
  let s = 0.4;
  let grid = { cols: 1, rows: 1 };
  let open = null; // { it, box, p, v, to, id, from, go }
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  const bar = () => document.querySelector('.site-bar')?.offsetHeight || 0;
  const src = (r, size) => (r.release_group_mbid ? cover(r, size) : shot(r));

  function blank(r) {
    const b = el('span', 'wall__blank');
    b.append(plain(r.title), el('small', '', plain(r.artist)));
    return b;
  }

  function dress(it) {
    const { r, node } = it;
    const sig = [r.title, r.artist, r.release_group_mbid, shot(r)].join('|');
    if (it.sig === sig) return;
    it.sig = sig;
    node.setAttribute('aria-label', `${plain(r.artist)}, ${plain(r.title)}`);
    node.style.setProperty('--card', PAPER[seed(r.id) % PAPER.length]);
    const early = shot(r);
    const url = src(r, SIDE * s * devicePixelRatio > 330 ? 500 : 250);
    if (early) node.style.setProperty('--cover', `url("${early}")`);
    else node.style.removeProperty('--cover');
    node.replaceChildren(...(early ? [] : [blank(r)]));
    if (!url || url === early) return;
    const img = new Image();
    img.fetchPriority = 'low'; // the shelf's first
    img.onload = () => { if (it.sig !== sig) return; node.style.setProperty('--cover', `url("${url}")`); node.replaceChildren(); };
    img.src = url;
  }

  function lay(again = true) {
    const w = root.clientWidth;
    const pad = w < 760 ? 10 : 26;
    const high = innerHeight - bar();
    const head = root.querySelector('.wall__head').offsetHeight;
    grid = fit(rows.length, w - 2 * pad, high - Math.max(head, 84) - 40);
    s = grid.s;
    root.style.setProperty('--s', s);
    if (again) { lay(false); return; } // the head is as high as the wall's scale makes it
    const many = Math.max(grid.rows, Math.floor((high - head - 40) / (ROW * s))); // boards left over stay empty
    boards.style.height = `${many * ROW * s}px`;
    root.style.minHeight = `${high}px`;
    const x0 = (w - (grid.cols * STEP - 30) * s) / 2;
    root.style.setProperty('--side', `${Math.max(pad, rows.length ? x0 : 0)}px`);
    items.forEach((it, i) => {
      it.col = i % grid.cols;
      it.row = Math.floor(i / grid.cols);
      it.x = x0 + it.col * STEP * s;
      it.y = (it.row * ROW + TOP) * s;
      it.node.style.translate = `${it.x}px ${it.y}px`;
      it.node.style.setProperty('--nth', (it.col + it.row * 5) % 12);
    });
  }

  /** Puts these on it. */
  function set(list) {
    const old = new Map(items.map((it) => [it.r.id, it]));
    const first = !items.length;
    rows = list;
    items = list.map((r) => {
      let it = old.get(r.id);
      if (it) old.delete(r.id);
      else {
        const node = el('button', 'wall__lp');
        node.type = 'button';
        it = { node };
        node.it = it;
        if (!first && !reduce) node.animate([{ transform: 'translate3d(0, 60vh, 0) scale(2.4)' }, { transform: 'none' }], { duration: 700, easing: OUT });
      }
      it.r = r;
      dress(it);
      boards.append(it.node); // in reading order
      it.node.tabIndex = -1;
      return it;
    });
    for (const { node } of old.values()) {
      node.tabIndex = -1;
      node.style.pointerEvents = 'none';
      if (reduce) node.remove();
      else node.animate([{ transform: 'none' }, { transform: 'translate3d(0, 90vh, 0) scale(2.4)' }], { duration: 420, easing: 'cubic-bezier(0.55, 0, 0.8, 0.4)', fill: 'forwards' }).onfinish = () => node.remove();
    }
    if (items.length) items[0].node.tabIndex = 0;
    lay();
  }

  // ── Pointing ──
  let near = null;
  function point(it) {
    if (near === it) return;
    near?.node.classList.remove('is-near');
    near = it;
    tag.classList.toggle('is-on', !!it);
    if (!it) return;
    it.node.classList.add('is-near');
    tag.replaceChildren(document.createTextNode(plain(it.r.title)), el('span', '', plain(it.r.artist) + (it.r.is_public === 0 ? ', private' : '')));
    tag.style.left = `${clamp(it.x + SIDE * s / 2 - tag.offsetWidth / 2, 10, root.clientWidth - tag.offsetWidth - 10)}px`;
    tag.style.top = `${it.row ? it.y - tag.offsetHeight - 12 : it.y + TALL * s + 10}px`;
  }

  // ── Taking one off the wall, towards you, and putting it back: one spring ──
  function target() {
    const vw = root.clientWidth;
    const vh = innerHeight - bar();
    const slim = vw < 760;
    const w = slim ? Math.min(vw - 72, vh * 0.44) : Math.min(vw * 0.4, vh * 0.78, 640);
    const top = open.top;
    const y = slim ? top + 18 : top + (vh - w) / 2;
    Object.assign(facts.style, slim
      ? { left: '24px', right: '24px', width: 'auto', top: `${y + w + 24}px`, translate: 'none' }
      : { left: `${vw * 0.5 + w * 0.12 + 12}px`, right: 'auto', width: `${Math.min(460, vw * 0.5 - w * 0.12 - 40)}px`, top: `${top + vh / 2}px`, translate: '0 -50%' });
    return { x: slim ? (vw - w) / 2 : vw * 0.5 - w * 1.02, y, w };
  }

  function paint(p) {
    const { it, box } = open;
    const go = open.go ||= target();
    if (open.w !== go.w) { box.style.width = box.style.height = `${go.w}px`; open.w = go.w; }
    const t = smooth(p);
    const k = mix((SIDE * s) / go.w, 1, t);
    const x = mix(it.x, go.x, t);
    const y = mix(it.y + boards.offsetTop, go.y, t) - Math.sin(Math.PI * t) * 26; // over the lip, not through it
    box.style.transform = `translate(${x}px, ${y}px) scale(${k}) perspective(1400px) rotateX(${8 * (1 - t) + tilt.y * t}deg) rotateY(${tilt.x * t}deg)`;
    box.style.setProperty('--lift', t);
    scrim.style.opacity = smooth(p / 0.8);
    facts.style.opacity = smooth((p - 0.7) / 0.3);
  }

  function run(to) {
    open.to = to;
    if (reduce) { open.p = to; paint(to); if (!to) done(); return; }
    if (open.id) return;
    let last = performance.now();
    const w = 2 * Math.PI / 0.62;
    const step = (now) => {
      let dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      for (; dt > 0; dt -= 1 / 240) {
        const h = Math.min(dt, 1 / 240);
        open.v += (w * w * (open.to - open.p) - 2 * w * open.v) * h;
        open.p += open.v * h;
      }
      const more = Math.abs(tilt.tx - tilt.x) + Math.abs(tilt.ty - tilt.y) > 0.02;
      tilt.x += (tilt.tx - tilt.x) * 0.12;
      tilt.y += (tilt.ty - tilt.y) * 0.12;
      const still = Math.abs(open.to - open.p) < 0.0008 && Math.abs(open.v) < 0.004;
      if (still) { open.p = open.to; open.v = 0; }
      paint(open.p);
      if (still && !open.to) { done(); return; }
      open.id = still && !more ? 0 : requestAnimationFrame(step);
    };
    open.id = requestAnimationFrame(step);
  }

  function done() {
    const { it, box, next } = open;
    it.node.classList.remove('is-out');
    box.remove();
    root.classList.remove('is-open');
    const mine = facts.contains(document.activeElement) || document.activeElement === document.body;
    open = null;
    facts.replaceChildren();
    if (next) { show(next); return; }
    if (mine) (it.node.isConnected ? it.node : items[0]?.node)?.focus({ preventScroll: true });
    onClose();
  }

  const late = (front, r) => {
    const url = src(r, 500);
    if (!url || front.dataset.src === url) return;
    front.dataset.src = url;
    const img = new Image();
    img.onload = () => { if (front.dataset.src !== url) return; front.style.setProperty('--cover', `url("${url}")`); front.replaceChildren(); };
    img.src = url;
  };

  function take(it) {
    const { r } = it;
    const box = el('div', 'wall__held');
    for (const v of ['--card', '--cover']) box.style.setProperty(v, it.node.style.getPropertyValue(v));
    if (!it.node.style.getPropertyValue('--cover')) box.append(blank(r));
    late(box, r);
    point(null);
    // Where you look: the whole wall, or as much of a long one as the window holds.
    const at = root.getBoundingClientRect();
    const top = clamp(bar() - at.top, 0, Math.max(0, at.height - innerHeight + bar()));
    const y = scrollY + at.top + top - bar();
    if (Math.abs(y - scrollY) > 2) scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
    root.append(box);
    facts.replaceChildren(...factsOf(r));
    Object.assign(tilt, { x: 0, y: 0, tx: 0, ty: 0 });
    open = { it, box, top, p: 0, v: 0, to: 1, id: 0 };
    root.classList.add('is-open');
    paint(0);
    it.node.classList.add('is-out');
    run(1);
    facts.querySelector('button.pill')?.focus({ preventScroll: true });
    onOpen(r);
  }

  function show(id) {
    const it = items.find((x) => x.r.id === id);
    if (!it) return false;
    if (!open) take(it);
    else if (open.it === it) run(1);
    else { open.next = id; run(0); }
    return true;
  }
  const close = () => { if (open) { open.next = null; run(0); } };

  function focus(it) {
    for (const n of items) n.node.tabIndex = n === it ? 0 : -1;
    it.node.focus({ preventScroll: true });
    it.node.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    if (it.node.matches(':focus-visible')) point(it);
  }

  boards.addEventListener('pointermove', (e) => { if (!open && e.pointerType === 'mouse') point(e.target.closest('.wall__lp')?.it || null); });
  boards.addEventListener('pointerleave', () => { if (!open) point(null); });
  boards.addEventListener('focusin', (e) => { if (!open && e.target.it && e.target.matches(':focus-visible')) point(e.target.it); });
  boards.addEventListener('focusout', () => { if (!open) point(null); });
  boards.addEventListener('click', (e) => { const it = e.target.closest('.wall__lp')?.it; if (it && !open) take(it); });
  scrim.addEventListener('click', () => { if (open) { open.next = null; run(open.to ? 0 : 1); } });
  boards.addEventListener('keydown', (e) => {
    const i = items.indexOf(document.activeElement?.it);
    if (open || i < 0) return;
    const next = items[{ ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + grid.cols, ArrowUp: i - grid.cols, Home: 0, End: items.length - 1 }[e.key]];
    if (!next) return;
    e.preventDefault();
    focus(next);
  });
  root.addEventListener('pointermove', (e) => {
    if (!open?.to || e.pointerType !== 'mouse' || reduce) return;
    tilt.tx = (e.clientX / innerWidth - 0.35) * 16;
    tilt.ty = (0.5 - e.clientY / innerHeight) * 10;
    run(open.to);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open && !e.defaultPrevented && !document.body.classList.contains('is-locked')) { e.preventDefault(); close(); }
  });
  let width = 0;
  addEventListener('resize', () => {
    if (!root.clientWidth) return;
    if (width === root.clientWidth && matchMedia('(pointer: coarse)').matches) return; // a phone's address bar coming and going
    width = root.clientWidth;
    lay();
    if (open) { open.go = null; paint(open.p); }
  });

  return {
    set, show, close, lay,
    /** ids: what a search found; the rest goes back into the dark. */
    mark(ids) {
      root.classList.toggle('has-marks', !!ids);
      for (const it of items) it.node.classList.toggle('is-found', !!ids?.has(it.r.id));
    },
    focusFirst(ids) { const it = items.find((n) => !ids || ids.has(n.r.id)); if (it) focus(it); return !!it; },
    refresh(r) {
      if (open?.it.r.id !== r.id) return;
      facts.replaceChildren(...factsOf(r));
      late(open.box, r);
    },
    get open() { return open?.to ? open.it.r : null; },
    get items() { return items; },
    get grid() { return grid; },
  };
}
