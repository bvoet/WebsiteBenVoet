// Two bays along the record shop's left wall (collection/), both spine out: Ben's owned records
// (Bay 1) and his wishlist (Bay 2). The camera turns from the room you come into to Bay 1
// (images/shelf/turn.mp4), glides right along the wall to Bay 2 (wish.mp4 / wish-back.mp4), and
// returns to the room when leaving. Renders live in tools/street/shelf.py and aisle.py; a spine
// is a piece of its bay's blank row multiplied by its cover's left-edge colour, with text on top.
// One record pulls out at a time and turns to its front on a spring.

import { plain } from '../workers/collection/match.js?v=20261217c';
import { clamp, createTurn, mix } from './turn.js?v=20261230k';
import { take as filmed } from './through.js?v=20261229p';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = new URL('../images/shelf/', import.meta.url);
const V = '?v=3';
const WV = '?v=w1';
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const px = (mm) => `calc(${mm}px * var(--s))`;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

export const seed = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// ── A spine's colours, off its cover ──
const lum = ([r, g, b]) => {
  const f = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const rgb = (c) => `rgb(${c.map(Math.round).join(' ')})`;
const PAPER = [[70, 62, 54], [42, 52, 66], [92, 46, 38], [58, 70, 56]]; // no cover: a plain sleeve

function coloursOf(img) {
  const n = 40;
  const cv = Object.assign(document.createElement('canvas'), { width: n, height: n });
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data;
  const at = (x, y) => [...d.subarray((y * n + x) * 4, (y * n + x) * 4 + 3)];
  // The sleeve is printed round the fold, so the spine has the colour of the cover's left edge.
  const edge = [];
  for (let y = 3; y < n - 3; y++) for (const x of [1, 2]) edge.push(at(x, y));
  const mid = (k) => edge.map((p) => p[k]).sort((a, b) => a - b)[edge.length >> 1];
  const card = [mid(0), mid(1), mid(2)];
  const bins = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const p = [d[i], d[i + 1], d[i + 2]];
    const k = p.map((v) => v >> 5).join();
    const b = bins.get(k) || [0, 0, 0, 0];
    bins.set(k, [b[0] + p[0], b[1] + p[1], b[2] + p[2], b[3] + 1]);
  }
  let ink = null;
  let best = 0;
  for (const [r, gr, b, c] of bins.values()) {
    if (c < n * n * 0.012) continue;
    const p = [r / c, gr / c, b / c];
    if (contrast(p, card) < 6) continue;
    const score = (Math.max(...p) - Math.min(...p) + 30) * Math.sqrt(c);
    if (score > best) { best = score; ink = p; }
  }
  return { card, ink: ink || readable(card) };
}
const readable = (card) => (contrast([246, 240, 226], card) >= contrast([22, 18, 14], card) ? [246, 240, 226] : [22, 18, 14]);

const ruler = document.createElement('canvas').getContext('2d');
const FACES = ['700 100px Archivo', '600 100px Archivo', '700 100px "Source Serif 4"', '800 100px Archivo', '500 100px Archivo'];
const WIDE = [0.92, 1, 1, 0.8, 1.32]; // canvas doesn't set the width axis
function blank(r) {
  const b = el('div', 'lp__blank');
  b.append(plain(r.title), el('span', '', plain(r.artist)));
  return b;
}
function words(r, t, high) {
  const k = seed(r.id) % 5;
  const box = el('span', `spine__words f-${k}`);
  const [who, what] = [plain(r.artist), plain(r.title)];
  box.append(...(seed(r.title) % 3 ? [el('span', '', who), el('i', '', what)] : [el('span', '', what), el('i', '', who)]), el('small', '', r.label ? plain(r.label) : r.year || ''));
  ruler.font = FACES[k];
  const long = ruler.measureText([0, 3, 4].includes(k) ? `${who}  ${what}`.toUpperCase() : `${who}  ${what}`).width / 100 * WIDE[k];
  box.style.setProperty('--fs', px(Math.min(t * 0.7, 10.5, (high - 58) / long).toFixed(2)));
  return box;
}

/**
 * root: the box it fills. cover(r, size): a cover's address. shot(r): temporary picture until cover loads.
 * facts(r), wishFacts(r): what stands beside an open owned or wanted record.
 * onOpen(r), onClose(), onArtist(name, place), onPage(page, pages), onPlace(place).
 */
export function createShelf(root, { cover, shot, artistOf, facts: factsOf, wishFacts, onOpen, onClose, onArtist, onPage, onPlace }) {
  let geo = null;
  let s = 1; // pixels to a millimetre
  let turn = null; // the camera (js/turn.js)
  const cards = new Map(); // album → its spine's colour
  const loads = [];

  const view = el('div', 'shelf__view');
  const bayEl = el('div', 'shelf__bay');
  const facts = el('div', 'shelf__facts');

  function makeBay(id, ariaLabel, extraCls = '') {
    const stage = el('div', `shelf__stage${extraCls ? ` ${extraCls}` : ''}`);
    const tag = el('div', 'shelf__tag');
    const scrim = el('div', 'shelf__scrim');
    stage.setAttribute('role', 'group');
    stage.setAttribute('aria-label', ariaLabel);
    stage.append(tag, scrim);
    bayEl.append(stage);
    return { id, stage, tag, scrim, list: [], faces: [], page: 0, items: [], kept: new Map(), marked: null, named: true, near: null };
  }

  const bays = {
    shelf: makeBay('shelf', 'Records on the shelf. Use the arrow keys to go along them and Enter to take one out.'),
    wish: makeBay('wish', 'Wishlist records. Use the arrow keys to go along them and Enter to take one out.', 'shelf__stage--wish'),
  };
  bays.wish.stage.classList.add('is-off');
  const active = () => bays[turn?.here === 'wish' ? 'wish' : 'shelf'];

  view.append(bayEl);
  root.prepend(view, facts);

  // ── Its size ──
  // The bay fills the window, and on a phone it's wider than that and you go along it.
  let width = 0;
  const barHeight = () => document.querySelector('.site-bar')?.offsetHeight || 0;
  const rise = () => Math.min(barHeight(), 62 * s);
  function size() {
    if (width === root.clientWidth && matchMedia('(pointer: coarse)').matches) return;
    width = root.clientWidth;
    s = Math.max(0.86, Math.min((width + 24) / 1276, innerHeight / (geo.y1 - geo.y0)));
    root.style.setProperty('--s', s);
    root.style.setProperty('--hgt', `${Math.ceil((geo.y1 - geo.y0) * s)}px`);
    root.style.setProperty('--bay', `${Math.max(width, 1252 * s)}px`);
    root.style.setProperty('--up', `${turn?.there ? rise() : barHeight()}px`);
    for (const b of Object.values(bays)) names(b);
    if (open) { open.goal = null; paint(open.p); }
  }

  const at = (x, y) => `calc(${-(x + geo.inx)}px * var(--s)) calc(${-(687 - y - geo.h)}px * var(--s))`;
  function place(node, x, y, w) {
    node.style.left = px(x + geo.w / 2);
    node.style.top = px(geo.y1 - y - geo.h);
    node.style.width = px(w);
    node.style.height = px(geo.h);
    node.style.setProperty('--at', at(x, y));
  }

  // ── What stands where ──
  const slots = () => geo.rows.flatMap((row, k) => row.slots.map(([x, t]) => ({ row: k, x, y: row.y, t: t + 0.5 })));
  const keyOf = (e) => (e.r ? e.r.id : `gap ${e.title} ${e.year}`);
  const pagesOf = (b) => Math.max(1, Math.ceil(b.list.length / slots().length));

  function draw(it) {
    const { r, face } = it;
    const sig = r ? [face, it.t, r.artist, r.title, r.label, r.year, r.release_group_mbid, shot(r)].join('|') : `${it.t}`;
    if (it.sig === sig) return;
    it.sig = sig;
    const { node } = it;
    if (!r) { node.replaceChildren(el('span', '', [it.year < 9999 && it.year, plain(it.title)].filter(Boolean).join('  '))); return; }
    node.setAttribute('aria-label', `${plain(r.artist)}, ${plain(r.title)}`);
    const id = r.release_group_mbid;
    const early = !cards.has(id) && shot(r);
    node.replaceChildren(...(face ? [] : [words(r, it.t, geo.h)]));
    const print = () => { node.style.setProperty('--cover', `url("${cover(r, 500)}")`); };
    node.style.setProperty('--cover', early ? `url("${early}")` : 'none');
    const paper = PAPER[seed(r.id) % PAPER.length];
    const dye = (c) => { it.card = c.card; node.style.setProperty('--card', rgb(c.card)); node.style.setProperty('--ink', rgb(c.ink)); };
    it.has = cards.has(id);
    dye(cards.get(id) || { card: paper, ink: readable(paper) });
    if (face && id && !early) print();
    if (!id || it.has) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    loads.push(new Promise((ok) => {
      img.onerror = ok;
      img.onload = () => {
        cards.set(id, coloursOf(img));
        if (it.r.release_group_mbid === id) { it.has = true; dye(cards.get(id)); if (early) print(); }
        ok();
      };
    }));
    img.src = cover(r, 250);
  }

  function lay(b, move = true) {
    const spots = slots();
    const pages = pagesOf(b);
    b.page = clamp(b.page, 0, pages - 1);
    const here = b.list.slice(b.page * spots.length, (b.page + 1) * spots.length);
    const next = here.map((e, i) => ({ ...e, ...spots[i], face: false }));
    const fronts = b.faces.map((r, k) => ({ r, row: k, x: geo.face, y: geo.rows[k].y, t: 5, face: true }));
    const was = new Map(b.items.map((it) => [it.key, { x: it.x, y: it.y }]));
    const glide = move && turn?.there && turn.here === b.id && !reduce && !open;
    b.items = [...next, ...fronts].map((e) => {
      const key = keyOf(e) + (e.face ? ' front' : '');
      let it = b.kept.get(key);
      if (!it) {
        const node = el(e.r ? 'button' : 'div', e.face ? 'front' : e.r ? 'spine' : 'spine is-gap');
        if (e.r) { node.type = 'button'; node.tabIndex = -1; } else node.setAttribute('aria-hidden', 'true');
        it = { key, node };
        node.it = it;
        b.kept.set(key, it);
      }
      Object.assign(it, e);
      place(it.node, it.x, it.y, it.face ? geo.h : it.t);
      draw(it);
      if (!it.node.isConnected) b.stage.append(it.node);
      return it;
    });
    b.items.sort((a, c) => a.row - c.row || a.x - c.x);
    const held = document.activeElement;
    let after = null;
    for (const { node } of b.items.toReversed()) { if (node.nextSibling !== after || !after) b.stage.insertBefore(node, after); after = node; }
    if (held?.it && held.isConnected && held !== document.activeElement) held.focus({ preventScroll: true });
    const stay = new Set(b.items.map((it) => it.key));
    for (const [key, it] of b.kept) {
      if (stay.has(key)) continue;
      b.kept.delete(key);
      if (!glide || !was.has(key)) { it.node.remove(); continue; }
      it.node.style.pointerEvents = 'none';
      it.node.animate([{ transform: 'none', opacity: 1 }, { transform: `translateZ(${160 * s}px)`, opacity: 0 }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).onfinish = () => it.node.remove();
    }
    if (glide) b.items.forEach((it, i) => {
      const a = was.get(it.key);
      const dx = a && (a.x - it.x) * s;
      const dy = a && (it.y - a.y) * s;
      if (a && !dx && !dy) return;
      const delay = i * 2.5;
      if (!a) { it.node.animate([{ transform: `translateZ(${200 * s}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 180 + delay, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }); return; }
      const z = (70 + (i % 5) * 16) * s;
      it.node.animate([
        { transform: `translate3d(${dx}px, ${dy}px, 0)`, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        { transform: `translate3d(${dx}px, ${dy}px, ${z}px)`, offset: 0.2, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' },
        { transform: `translate3d(0, 0, ${z}px)`, offset: 0.8, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        { transform: 'none' },
      ], { duration: 950, delay, fill: 'backwards' });
    });
    b.stage.querySelectorAll('.shelf__dark').forEach((n) => n.remove());
    geo.rows.forEach((row, k) => {
      const mine = b.items.filter((it) => it.row === k && !it.face);
      if (!mine.length) return;
      const dark = el('div', 'shelf__dark');
      dark.dataset.row = k;
      place(dark, mine[0].x, row.y, mine.at(-1).x + mine.at(-1).t - mine[0].x);
      b.stage.prepend(dark);
    });
    const books = b.items.filter((it) => it.r);
    if (books.length && !books.some((it) => it.node.tabIndex === 0)) books[0].node.tabIndex = 0;
    names(b);
    mark(b, b.marked);
    if (active() === b) onPage?.(b.page, pages);
  }

  // The artists' names on the edge of the board, under the first of their records, where they fit.
  function names(b) {
    b.stage.querySelectorAll('.shelf__name').forEach((n) => n.remove());
    if (!b.named) return;
    const fs = Math.max(11, 12.5 * s);
    ruler.font = `600 ${fs}px Archivo`;
    for (const k of geo.rows.keys()) {
      const row = b.items.filter((it) => it.row === k && it.r && !it.face);
      for (let i = 0; i < row.length;) {
        const name = artistOf(row[i].r);
        let j = i;
        while (j + 1 < row.length && artistOf(row[j + 1].r) === name) j++;
        const room = (row[j].x + row[j].t - row[i].x) * s - 3;
        const bare = name.replace(/^the\s+/i, '');
        const text = [name, bare, bare.split(/\s+/).length > 2 ? bare.split(/\s+/).map((x) => x[0]).join('').toUpperCase() : bare.split(/\s+/).at(-1)]
          .find((x) => ruler.measureText(x).width + 14 <= room);
        if (text && j > i) {
          const btn = el('button', 'shelf__name', text);
          btn.type = 'button';
          btn.setAttribute('aria-label', `Only ${name}`);
          btn.onclick = () => onArtist(name, b.id);
          Object.assign(btn.style, { left: px(row[i].x + geo.w / 2 + 1), top: px(geo.y1 - row[i].y + 2), fontSize: `${fs}px` });
          b.stage.append(btn);
        }
        i = j + 1;
      }
    }
  }

  function mark(b, ids) {
    b.marked = ids;
    b.stage.classList.toggle('has-marks', !!ids);
    for (const it of b.items) it.node.classList.toggle('is-found', !!ids && !!it.r && ids.has(it.r.id));
  }

  // ── Pointing ──
  function point(b, it) {
    if (b.near === it) return;
    b.near?.node.classList.remove('is-near');
    b.near = it;
    b.tag.classList.toggle('is-on', !!it);
    if (!it) return;
    it.node.classList.add('is-near');
    b.tag.replaceChildren(document.createTextNode(it.r ? plain(it.r.title) : `Missing: ${plain(it.title)}`), el('span', '', it.r ? plain(it.r.artist) + (it.r.is_public === 0 ? ', private' : '') : it.year < 9999 ? it.year : ''));
    const mid = (it.x + (it.face ? geo.h : it.t) / 2 + geo.w / 2) * s;
    const lo = view.scrollLeft - b.stage.offsetLeft + 12;
    const hi = lo + view.clientWidth - 24;
    b.tag.style.left = `${clamp(mid - b.tag.offsetWidth / 2, lo, hi - b.tag.offsetWidth)}px`;
    b.tag.style.top = `${Math.max(56, (geo.y1 - it.y - geo.h) * s - b.tag.offsetHeight - 8)}px`;
  }

  // ── Taking one out: along its board until it is clear, then round to its front ──
  let open = null; // { b, it, box, neighbours, p, v, to, id, next }
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };

  function target(b) {
    const vw = root.clientWidth;
    const vh = Math.min(innerHeight, root.clientHeight);
    const top = rise();
    const slim = vw < 760;
    const w = slim ? Math.min(vw - 72, (vh - top) * 0.46) : Math.min(vw * 0.4, (vh - top) * 0.74, 640);
    const f = w / (geo.h * s);
    const cx = view.scrollLeft - b.stage.offsetLeft + (slim ? vw / 2 : vw * 0.5 - w * 0.52);
    const cy = slim ? top + 14 + w / 2 : top + (vh - top) * 0.48;
    const ox = geo.w / 2 * s;
    const oy = (geo.y1 - geo.cy) * s;
    Object.assign(facts.style, slim
      ? { left: '24px', right: '24px', width: 'auto', top: `${top + w + 30}px`, translate: 'none' }
      : { left: `${vw * 0.5 + w * 0.12 + 12}px`, right: 'auto', width: `${Math.min(460, vw * 0.5 - w * 0.12 - 40)}px`, top: `${cy}px`, translate: '0 -50%' });
    return { x: ox + (cx - ox) / f - geo.h * s / 2, y: oy + (cy - oy) / f, z: geo.d * s * (1 - 1 / f) };
  }

  function paint(p) {
    p = clamp(p, 0, 1);
    const { b, it, box, front, back, top, foot, shades, cubby, neighbours } = open;
    const go = open.goal ||= target(b);
    const x0 = (it.x + (it.face ? 0 : it.t / 2) + geo.w / 2) * s;
    const y0 = (geo.y1 - it.y - geo.h / 2) * s;
    const pull = smooth(p / 0.45);
    const turn_ = it.face ? smooth(p) : smooth((p - 0.38) / 0.62);
    const z = it.face ? mix(-(it.t / 2) * s, go.z, turn_) : mix(pull * 345 * s, go.z, turn_);
    const deg = (it.face ? 0 : 90 * (1 - turn_)) + tilt.x * turn_;
    box.style.transform = `translate3d(${mix(x0, go.x, turn_)}px, ${mix(y0, go.y, turn_) - geo.h * s / 2}px, ${z}px) rotateX(${tilt.y * turn_}deg) rotateY(${deg}deg)`;
    const rad = clamp(deg, 0, 90) * Math.PI / 180;
    const dim = (0.62 * Math.sin(rad)).toFixed(3);
    for (const sh of shades) sh.style.opacity = dim;
    if (cubby) cubby.style.opacity = (1 - pull).toFixed(3);
    if (!it.face) {
      const sin = Math.sin(rad);
      const cos = Math.cos(rad);
      const clip = (dz) => (sin > 0.01 ? clamp(1 - (z + dz) / (geo.h * s * sin), 0, 1) * 100 : 0);
      const hf = clip((it.t * s / 2) * cos);
      const hb = clip(-(it.t * s / 2) * cos);
      const he = clip(0);
      front.style.clipPath = hf > 0.05 ? `inset(0 ${hf.toFixed(2)}% 0 0)` : '';
      back.style.clipPath = hb > 0.05 ? `inset(0 0 0 ${hb.toFixed(2)}%)` : '';
      const ec = he > 0.05 ? `inset(0 ${he.toFixed(2)}% 0 0)` : '';
      top.style.clipPath = ec;
      foot.style.clipPath = ec;
    }
    b.scrim.style.opacity = smooth((p - 0.1) / 0.7);
    facts.style.opacity = smooth((p - 0.74) / 0.26);
    const lean = smooth((p - 0.18) / 0.28) * Math.asin(it.t / geo.h) * 180 / Math.PI;
    neighbours.forEach((n, k) => { n.node.style.transform = lean > 0.01 ? `rotate(${-lean * [1, 0.55, 0.24][k]}deg)` : ''; });
  }

  function run(to) {
    open.to = to;
    root.classList.toggle('is-open', !!to);
    root.classList.toggle('is-closing', !to);
    root.classList.toggle('is-swap', !to && !!open.next);
    if (!to) { tilt.tx = 0; tilt.ty = 0; }
    if (reduce) { open.p = to; paint(to); if (!to) done(); return; }
    if (open.id) return;
    let last = performance.now();
    const step = (now) => {
      const fdt = Math.min(0.05, (now - last) / 1000);
      let dt = fdt;
      last = now;
      const w = 2 * Math.PI / (open.to ? 0.95 : 0.5);
      for (; dt > 0; dt -= 1 / 240) {
        const h = Math.min(dt, 1 / 240);
        open.v += (w * w * (open.to - open.p) - 2 * w * open.v) * h;
        open.v = clamp(open.v, -2.4, 1.5);
        open.p += open.v * h;
        if (open.p < 0) { open.p = 0; if (open.v < 0) open.v = 0; }
      }
      const more = Math.abs(tilt.tx - tilt.x) + Math.abs(tilt.ty - tilt.y) > 0.02;
      const tk = 1 - Math.exp(-12 * fdt);
      tilt.x += (tilt.tx - tilt.x) * tk;
      tilt.y += (tilt.ty - tilt.y) * tk;
      const still = open.to ? (Math.abs(1 - open.p) < 0.0008 && Math.abs(open.v) < 0.004) : (open.p <= 0.012 && open.v <= 0);
      if (still) { open.p = open.to; open.v = 0; }
      paint(open.p);
      if (still && !open.to) return done();
      open.id = still && !more ? 0 : requestAnimationFrame(step);
    };
    open.id = requestAnimationFrame(step);
  }

  function done() {
    if (open.id) cancelAnimationFrame(open.id);
    const { b, it, box, neighbours, next } = open;
    it.node.classList.remove('is-out');
    box.remove();
    neighbours.forEach((n) => { n.node.style.transform = ''; n.node.style.transition = ''; });
    b.scrim.style.opacity = '';
    facts.style.opacity = '';
    root.classList.remove('is-open', 'is-closing', 'is-swap');
    const mine = facts.contains(document.activeElement) || document.activeElement === document.body;
    open = null;
    facts.replaceChildren();
    if (next) { showIn(next.place, next.id); return; }
    if (mine) (it.node.isConnected ? it.node : b.items[0]?.node)?.focus({ preventScroll: true });
    point(b, null);
    onClose();
  }

  const dress = (front, small, big = small) => {
    front.style.setProperty('--cover', `url("${small}")`);
    front.style.setProperty('--big', `url("${big}")`);
    front.querySelector('.lp__blank')?.remove();
  };

  const late = (front, r) => {
    const src = r.release_group_mbid ? cover(r, 500) : shot(r);
    if (!src || front.style.getPropertyValue('--big').includes(src)) return;
    const img = new Image();
    img.src = src;
    img.decode().then(() => dress(front, src), () => {});
  };

  function take(b, it) {
    const { r } = it;
    const box = el('div', 'lp');
    box.style.setProperty('--t', px(it.t));
    for (const v of ['--card', '--ink', '--at']) box.style.setProperty(v, it.node.style.getPropertyValue(v));
    const front = el('div', 'lp__front');
    if (it.has) dress(front, cover(r, 250), cover(r, 500));
    else if (shot(r)) dress(front, shot(r));
    else front.append(blank(r));
    const frontShade = el('div', 'lp__shade');
    const backShade = el('div', 'lp__shade');
    const cubby = it.face ? el('div', 'lp__cubby') : null;
    if (cubby) front.append(cubby);
    front.append(frontShade);
    late(front, r);
    const back = el('div', 'lp__back');
    back.append(backShade);
    const top = el('div', 'lp__edge is-top');
    const foot = el('div', 'lp__edge is-foot');
    const spine = el('div', 'spine');
    if (!it.face) spine.append(words(r, it.t, geo.h));
    box.append(back, top, foot, spine, front);
    box.style.top = '0';
    point(b, null);
    b.stage.append(b.tag, b.scrim, box);
    const row = b.items.filter((n) => n.row === it.row && !n.face);
    const neighbours = it.face ? [] : row.slice(row.indexOf(it) + 1, row.indexOf(it) + 4);
    neighbours.forEach((n) => { n.node.style.transition = 'none'; });
    facts.replaceChildren(...(b.id === 'wish' && wishFacts ? wishFacts(r) : factsOf(r)));
    Object.assign(tilt, { x: 0, y: 0, tx: 0, ty: 0 });
    open = { b, it, box, front, back, top, foot, shades: [frontShade, backShade], cubby, neighbours, p: 0, v: 0, to: 1, id: 0, next: null };
    root.classList.remove('is-closing', 'is-swap');
    root.classList.add('is-open');
    paint(0);
    it.node.classList.add('is-out');
    run(1);
    facts.querySelector('button.pill')?.focus({ preventScroll: true });
    onOpen(r, b.id);
  }

  async function go(name) {
    await ready;
    if (open) {
      close();
      for (let k = 0; k < 45 && open; k++) await sleep(20);
    }
    if (view.scrollWidth > view.clientWidth) view.scrollTo({ left: 0, behavior: 'instant' });
    return turn.go(name);
  }

  async function showIn(place, id) {
    await ready;
    if (!turn.there) turn.land();
    if (turn.here !== place) {
      const ok = await go(place);
      if (!ok) return false;
    }
    const b = bays[place];
    if (open) {
      if (open.b === b && open.it.r.id === id) run(1);
      else { open.next = { place, id }; run(0); }
      return true;
    }
    const n = b.list.findIndex((e) => e.r?.id === id);
    const per = slots().length;
    if (n >= 0 && Math.floor(n / per) !== b.page) { b.page = Math.floor(n / per); lay(b, false); }
    const it = b.items.find((x) => x.r?.id === id);
    if (!it) return false;
    if (view.scrollWidth > view.clientWidth) it.node.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
    take(b, it);
    return true;
  }
  const close = () => { if (open) { open.next = null; run(0); } };

  // ── The camera turns from the room to a bay, glides between bays, and returns when leaving ──
  function landed(turned, name) {
    size();
    const b = bays[name] || bays.shelf;
    names(b);
    onPlace?.(name);
    onPage?.(b.page, pagesOf(b));
    if (view.scrollWidth > view.clientWidth && turned) {
      view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
      setTimeout(() => { if (!open) view.scrollTo({ left: 0, behavior: 'smooth' }); }, 350);
    }
    setTimeout(() => { if (turn?.here === name) turn.prepare(name === 'wish' ? 'shelf' : 'wish'); }, 300);
  }
  async function leaving() {
    point(active(), null);
    close();
    if (view.scrollWidth > view.clientWidth) view.scrollTo({ left: (view.scrollWidth - view.clientWidth) / 2, behavior: 'smooth' });
    for (let k = 0; k < 45 && (open?.p > 0.1 || k < (view.scrollWidth > view.clientWidth ? 20 : 0)); k++) await sleep(20);
  }
  function slideIn(b) {
    if (reduce) return;
    b.items.forEach((it, i) => it.node.animate([{ transform: `translateZ(${420 * s}px)` }, { transform: 'none' }],
      { duration: 620, delay: 60 + i * 5, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }));
    b.stage.querySelectorAll('.shelf__dark').forEach((n) => {
      const mine = b.items.filter((it) => `${it.row}` === n.dataset.row && !it.face);
      const start = b.items.indexOf(mine[0]);
      n.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 -20px 0 0)' }], { duration: 200 + mine.length * 5, delay: 160 + start * 5, fill: 'backwards' });
    });
  }

  for (const b of Object.values(bays)) {
    const side = b.stage;
    side.addEventListener('pointermove', (e) => { if (!open && e.pointerType === 'mouse' && active() === b) point(b, e.target.closest('.spine, .front')?.it || null); });
    side.addEventListener('pointerleave', () => { if (!open) point(b, null); });
    side.addEventListener('focusin', (e) => { if (!open && e.target.it && e.target.matches(':focus-visible')) point(b, e.target.it); });
    side.addEventListener('focusout', () => { if (!open) point(b, null); });
    side.addEventListener('click', (e) => {
      if (e.target.closest('.shelf__name')) return;
      if (open) {
        if (open.to) { open.next = null; run(0); return; }
        if (e.target.closest('.lp')) { open.next = null; run(1); return; }
        const it = e.target.closest('.spine, .front')?.it;
        if (it === open.it) { open.next = null; run(1); return; }
        if (it?.r) {
          open.next = { place: b.id, id: it.r.id };
          if (open.p < 0.15) done();
          else root.classList.add('is-swap');
        }
        return;
      }
      const it = e.target.closest('.spine, .front')?.it;
      if (it?.r) take(b, it);
      else if (it) point(b, it);
    });
    side.addEventListener('keydown', (e) => {
      const it = document.activeElement?.it;
      if (open || !it) return;
      const books = b.items.filter((n) => n.r);
      const i = books.indexOf(it);
      const next = { ArrowRight: () => books[i + 1], ArrowLeft: () => books[i - 1], Home: () => books[0], End: () => books.at(-1) }[e.key]?.()
        || (/^Arrow(Up|Down)$/.test(e.key) && books.filter((n) => n.row === it.row + (e.key === 'ArrowDown' ? 1 : -1)).sort((a, c) => Math.abs(a.x - it.x) - Math.abs(c.x - it.x))[0]);
      if (!next) return;
      e.preventDefault();
      focus(b, next);
    });
  }
  root.addEventListener('pointermove', (e) => {
    if (!open || !open.to || e.pointerType !== 'mouse' || reduce) return;
    tilt.tx = (e.clientX / innerWidth - 0.35) * 16;
    tilt.ty = (0.5 - e.clientY / innerHeight) * 10;
    run(open.to);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open && !e.defaultPrevented && !document.body.classList.contains('is-locked')) { e.preventDefault(); close(); }
  });
  function focus(b, it) {
    b.items.forEach((n) => { if (n.r) n.node.tabIndex = n === it ? 0 : -1; });
    it.node.focus({ preventScroll: true });
    it.node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (it.node.matches(':focus-visible')) point(b, it);
  }
  addEventListener('resize', () => { if (geo) size(); });

  let first_ = () => {};
  const settled = new Promise((ok) => { first_ = ok; });
  const ready = (async () => {
    [geo] = await Promise.all([
      fetch(new URL(`shelf.json${V}`, base)).then((r) => { if (!r.ok) throw new Error('shelf'); return r.json(); }),
      document.fonts.load('700 20px Archivo').catch(() => {}), document.fonts.load('700 20px "Source Serif 4"').catch(() => {}),
    ]);
    turn = createTurn(root, {
      shop: 'collection',
      from: { x: -2.375, z: 14.4, h: 1.6, yaw: 0, f: 900, shift: (700 * 0.52 - 448) / 1600 },
      places: {
        shelf: { cam: { x: -1.36, z: 14.692, h: 1.435, yaw: 90, f: 3200 / 2.2, shift: 0.01 / 2.2 }, d: 2, geo: { w: geo.w, y0: geo.y0, y1: geo.y1, cy: 315 }, layer: bays.shelf.stage, scale: () => s, rise },
        wish: { cam: { x: -1.68, z: 17.02, h: 1.435, yaw: 90, f: 2688 / 2.2, shift: 0.01 / 2.2 }, d: 1.68, geo: { w: geo.w, y0: geo.y0, y1: geo.y1, cy: 315 }, layer: bays.wish.stage, scale: () => s, rise },
      },
      start: () => (location.hash === '#wishlist' ? 'wish' : 'shelf'),
      film: (name) => new URL(`${name}.mp4${/^(turn|back)(-s)?$/.test(name) ? (filmed('collection') ? `?v=${filmed('collection')}` : V) : WV}`, base).href,
      bar: barHeight, landed, leaving,
      straight: () => location.hash.length > 1,
      settled,
      still: (name) => Object.assign(new Image(), { src: new URL(name === 'wish' ? 'wish-plate.webp?v=1' : `plate.webp${V}`, base).href }).decode(),
    });
    size();
    turn.arrive();
  })();

  function setBay(b, entries, fronts = [], { names: n = true, first = false } = {}) {
    const empty = !b.items.length;
    b.list = entries;
    b.faces = fronts;
    b.named = n;
    if (first) b.page = 0;
    b.stage.classList.toggle('has-gaps', entries.some((e) => !e.r));
    lay(b);
    if (first && !open && active() === b) view.scrollTo({ left: 0, behavior: reduce ? 'auto' : 'smooth' });
    if (b === bays.shelf) first_();
    if (empty && turn?.there && turn.here === b.id) slideIn(b);
  }

  return {
    ready,
    set: (entries, fronts, opts) => setBay(bays.shelf, entries, fronts, opts),
    setWish: (entries, fronts, opts) => setBay(bays.wish, entries, fronts, opts),
    mark: (ids) => mark(bays.shelf, ids),
    markWish: (ids) => mark(bays.wish, ids),
    go,
    show: (id) => showIn('shelf', id),
    showWish: (id) => showIn('wish', id),
    close,
    turnPage(by) { const b = active(); b.page += by; lay(b); },
    focusFirst(place = active().id) {
      const b = bays[place];
      const it = b.items.find((n) => n.r && (!b.marked || b.marked.has(n.r.id)));
      if (it) focus(b, it);
      return !!it;
    },
    colours: () => Promise.race([Promise.all(loads), sleep(3000)]).then(() => (r) => cards.get(r.release_group_mbid)?.card || PAPER[seed(r.id) % PAPER.length]),
    has: (id) => Object.values(bays).some((b) => b.list.some((e) => e.r?.id === id) || b.faces.some((r) => r.id === id)),
    refresh(r) {
      if (open?.it.r.id !== r.id) return;
      open.it.r = r;
      facts.replaceChildren(...(open.b.id === 'wish' && wishFacts ? wishFacts(r) : factsOf(r)));
      late(open.box.querySelector('.lp__front'), r);
    },
    get open() { return open && open.to ? open.it.r : null; },
    get place() { return turn?.here || (location.hash === '#wishlist' ? 'wish' : 'shelf'); },
    get items() { return bays.shelf.items; },
    get wishItems() { return bays.wish.items; },
    get landed() { return !!turn?.there; },
    get turn() { return turn; },
    get state() { return open; },
    at(p) { cancelAnimationFrame(open.id); open.id = 1; open.p = p; paint(p); },
  };
}
