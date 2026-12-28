// The records on the shelf in the shop, spine out (collection/). The camera turns from the room you
// come into to the bay (images/shelf/turn.mp4) and the records slide into it. The bay, and the light
// on every sleeve in it, are renders (tools/street/shelf.py, aisle.py); a spine is a piece of the
// blank row by its millimetres, in the colour of its own cover, with its words as text. A record
// comes out along its board and turns to its front, one spring back and forth.
// Across the aisle is the shop's own cabinet with the wishlist, sleeves with their front to you: the
// camera turns round to it (tools/street/aisle.py wfilm).
// js/collection.js says what stands where and what is told about it.

import { plain } from '../workers/collection/match.js?v=20261217c';
import { clamp, createTurn, mix } from './turn.js?v=20261230k';
import { take as filmed } from './through.js?v=20261229p';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const base = new URL('../images/shelf/', import.meta.url);
const V = '?v=3';
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const CASE = { d: 1950, x: -606, w: 1212, gap: 8, page: 24 }; // the cabinet's own: how far off you stand, how wide it is inside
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
  // The words get a colour that is on the cover too, if one of them reads.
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
 * root: the box it fills. cover(r, size): a cover's address. shot(r): another picture of it, shown until that
 * one is in, or ''. facts(r): what stands beside a record in
 * your hands. onOpen(r), onClose(), onArtist(name), onPage(), onPlace(): something changed.
 */
export function createShelf(root, { cover, shot, artistOf, facts: factsOf, onOpen, onClose, onArtist, onPage, onPlace }) {
  let geo = null;
  let s = 1; // pixels to a millimetre
  let list = []; // what stands on it, in order: { r } or a missing album { title, year }
  let faces = []; // the ones with their front to you
  let page = 0; // more than a bay holds: the next bay
  let items = []; // the ones in this bay: { key, r, node, row, x, y, t, face }
  let wanted = []; // the wishlist
  let wants = []; // the ones of it in the cabinet, items too
  let leaf = 0; // more than it holds: its next page
  let marked = null; // ids the search found
  let turn = null; // the camera (js/turn.js)
  let named = true;
  const kept = new Map(); // key → item, across layouts
  const cards = new Map(); // album → its spine's colour
  const loads = [];

  const view = el('div', 'shelf__view');
  const bay = el('div', 'shelf__bay');
  const stage = el('div', 'shelf__stage');
  const chest = el('div', 'shelf__stage is-case is-off');
  const tag = el('div', 'shelf__tag');
  const scrim = el('div', 'shelf__scrim');
  const facts = el('div', 'shelf__facts');
  stage.setAttribute('role', 'group');
  stage.setAttribute('aria-label', 'Records on the shelf. Use the arrow keys to go along them and Enter to take one out.');
  chest.setAttribute('role', 'group');
  chest.setAttribute('aria-label', 'The wishlist. Use the arrow keys to go along the records and Enter to take one out.');
  stage.append(tag, scrim);
  bay.append(stage, chest);
  view.append(bay);
  root.prepend(view, facts);

  const away = () => turn?.here === 'wish'; // at the cabinet across the aisle
  const near_ = () => (away() ? wants : items);

  // ── Its size ──
  // The bay fills the window, and on a phone it's wider than that and you go along it.
  let width = 0;
  const barHeight = () => document.querySelector('.site-bar')?.offsetHeight || 0;
  const rise = () => Math.min(barHeight(), 62 * s); // as far as it goes under the bar without losing the tops of the sleeves
  function size() {
    // A phone's address bar coming and going changes nothing.
    if (width === root.clientWidth && matchMedia('(pointer: coarse)').matches) return;
    width = root.clientWidth;
    s = Math.max(0.86, Math.min((width + 24) / 1276, innerHeight / (geo.y1 - geo.y0)));
    root.style.setProperty('--s', s);
    root.style.setProperty('--hgt', `${Math.ceil((geo.y1 - geo.y0) * s)}px`);
    root.style.setProperty('--bay', `${Math.max(width, 1252 * s)}px`);
    root.style.setProperty('--up', `${turn?.there ? rise() : barHeight()}px`);
    names();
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
    node.replaceChildren(...(it.want ? early ? [] : [blank(r)] : face ? [] : [words(r, it.t, geo.h)]));
    const print = () => { node.style.setProperty('--cover', `url("${cover(r, 500)}")`); if (it.want) node.replaceChildren(); };
    node.style.setProperty('--cover', early ? `url("${early}")` : 'none');
    const paper = PAPER[seed(r.id) % PAPER.length];
    const dye = (c) => { it.card = c.card; node.style.setProperty('--card', rgb(c.card)); node.style.setProperty('--ink', rgb(c.ink)); };
    it.has = cards.has(id);
    dye(cards.get(id) || { card: paper, ink: readable(paper) });
    if (it.want ? it.has : face && id && !early) print();
    if (!id || it.has) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    loads.push(new Promise((ok) => {
      img.onerror = ok;
      img.onload = () => {
        cards.set(id, coloursOf(img));
        if (it.r.release_group_mbid === id) { it.has = true; dye(cards.get(id)); if (it.want || early) print(); }
        ok();
      };
    }));
    img.src = cover(r, it.want ? 500 : 250); // a wish's title makes way for its cover at once
  }

  function lay(move = true) {
    const spots = slots();
    const pages = Math.max(1, Math.ceil(list.length / spots.length));
    page = clamp(page, 0, pages - 1);
    const here = list.slice(page * spots.length, (page + 1) * spots.length);
    const next = here.map((e, i) => ({ ...e, ...spots[i], face: false }));
    const fronts = faces.map((r, k) => ({ r, row: k, x: geo.face, y: geo.rows[k].y, t: 5, face: true }));
    const was = new Map(items.map((it) => [it.key, { x: it.x, y: it.y }]));
    const glide = move && turn?.there && !reduce && !open;
    items = [...next, ...fronts].map((e) => {
      const key = keyOf(e) + (e.face ? ' front' : '');
      let it = kept.get(key);
      if (!it) {
        const node = el(e.r ? 'button' : 'div', e.face ? 'front' : e.r ? 'spine' : 'spine is-gap');
        if (e.r) { node.type = 'button'; node.tabIndex = -1; } else node.setAttribute('aria-hidden', 'true');
        it = { key, node };
        node.it = it;
        kept.set(key, it);
      }
      Object.assign(it, e);
      place(it.node, it.x, it.y, it.face ? geo.h : it.t);
      draw(it);
      if (!it.node.isConnected) stage.append(it.node);
      return it;
    });
    // In reading order for whoever goes along them without a mouse.
    items.sort((a, b) => a.row - b.row || a.x - b.x);
    const held = document.activeElement;
    let after = null;
    for (const { node } of items.toReversed()) { if (node.nextSibling !== after || !after) stage.insertBefore(node, after); after = node; }
    if (held?.it && held.isConnected && held !== document.activeElement) held.focus({ preventScroll: true });
    const stay = new Set(items.map((it) => it.key));
    for (const [key, it] of kept) {
      if (stay.has(key)) continue;
      kept.delete(key);
      if (!glide || !was.has(key)) { it.node.remove(); continue; }
      it.node.style.pointerEvents = 'none';
      it.node.animate([{ transform: 'none', opacity: 1 }, { transform: `translateZ(${160 * s}px)`, opacity: 0 }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).onfinish = () => it.node.remove();
    }
    if (glide) items.forEach((it, i) => {
      const a = was.get(it.key);
      const dx = a && (a.x - it.x) * s;
      const dy = a && (it.y - a.y) * s;
      if (a && !dx && !dy) return;
      const delay = i * 2.5;
      if (!a) { it.node.animate([{ transform: `translateZ(${200 * s}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 180 + delay, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }); return; }
      // Out of the row, along to its new place, and in again.
      const z = (70 + (i % 5) * 16) * s;
      it.node.animate([
        { transform: `translate3d(${dx}px, ${dy}px, 0)`, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        { transform: `translate3d(${dx}px, ${dy}px, ${z}px)`, offset: 0.2, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' },
        { transform: `translate3d(0, 0, ${z}px)`, offset: 0.8, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        { transform: 'none' },
      ], { duration: 950, delay, fill: 'backwards' });
    });
    stage.querySelectorAll('.shelf__dark').forEach((n) => n.remove());
    geo.rows.forEach((row, k) => {
      const mine = items.filter((it) => it.row === k && !it.face);
      if (!mine.length) return;
      const dark = el('div', 'shelf__dark');
      dark.dataset.row = k;
      place(dark, mine[0].x, row.y, mine.at(-1).x + mine.at(-1).t - mine[0].x);
      stage.prepend(dark);
    });
    const books = items.filter((it) => it.r);
    if (books.length && !books.some((it) => it.node.tabIndex === 0)) books[0].node.tabIndex = 0;
    names();
    mark(marked);
    if (!away()) onPage?.(page, pages);
  }

  // ── The wishlist: up to twelve on a board, over one another until you point at one ──
  function layCase() {
    const pages = Math.max(1, Math.ceil(wanted.length / CASE.page));
    leaf = clamp(leaf, 0, pages - 1);
    const here = wanted.slice(leaf * CASE.page, (leaf + 1) * CASE.page);
    const per = Math.max(3, Math.ceil(here.length / 2));
    const old = new Map(wants.map((it) => [it.r.id, it]));
    wants = here.map((r, i) => {
      let it = old.get(r.id);
      const fresh = !it;
      if (fresh) {
        const node = el('button', 'front');
        node.type = 'button';
        node.tabIndex = -1;
        it = { key: `wish ${r.id}`, node, want: true, face: true, t: 5 };
        node.it = it;
      }
      old.delete(r.id);
      Object.assign(it, { r, row: Math.floor(i / per), nth: i % per, y: geo.rows[Math.floor(i / per)].y });
      it.node.style.zIndex = it.nth + 1;
      place(it.node, 0, 0, geo.h);
      draw(it);
      chest.append(it.node); // in reading order
      if (fresh && away() && !reduce) it.node.animate([{ transform: `translate3d(0, ${500 * s}px, ${700 * s}px)` }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
      return it;
    });
    for (const { node } of old.values()) {
      node.tabIndex = -1;
      if (!away() || reduce) { node.remove(); continue; }
      node.style.pointerEvents = 'none';
      node.animate([{ transform: 'none' }, { transform: `translate3d(0, ${900 * s}px, ${900 * s}px)` }], { duration: 420, easing: 'cubic-bezier(0.55, 0, 0.8, 0.4)', fill: 'forwards' }).onfinish = () => node.remove();
    }
    if (wants.length && !wants.some((it) => it.node.tabIndex === 0)) wants[0].node.tabIndex = 0;
    fan(null);
    mark(marked);
    if (away()) onPage?.(leaf, pages);
  }

  /** Where they stand; the one you point at stands free, the others on its board move up for it. */
  function fan(hot) {
    for (const row of [0, 1]) {
      const mine = wants.filter((it) => it.row === row);
      const n = mine.length;
      if (!n) continue;
      const room = CASE.w - geo.h;
      const loose = (CASE.w - 3 * geo.h) / 4;
      const h = n > 3 && hot?.row === row && hot.nth < n - 1 ? hot.nth : -1;
      const step = h < 0 ? room / (n - 1) : (room - geo.h - CASE.gap) / (n - 2);
      mine.forEach((it, i) => {
        it.x = CASE.x + (n <= 3 ? loose + i * (geo.h + loose) : h < 0 || i <= h ? i * step : (i - 1) * step + geo.h + CASE.gap);
        it.node.style.translate = `${px(it.x)} ${px(-it.y)}`;
        it.node.style.setProperty('--at', at(it.x, it.y));
      });
    }
  }

  // The artists' names on the edge of the board, under the first of their records, where they fit.
  function names() {
    stage.querySelectorAll('.shelf__name').forEach((n) => n.remove());
    if (!named) return;
    const fs = Math.max(11, 12.5 * s);
    ruler.font = `600 ${fs}px Archivo`;
    for (const k of geo.rows.keys()) {
      const row = items.filter((it) => it.row === k && it.r && !it.face);
      for (let i = 0; i < row.length;) {
        const name = artistOf(row[i].r);
        let j = i;
        while (j + 1 < row.length && artistOf(row[j + 1].r) === name) j++;
        const room = (row[j].x + row[j].t - row[i].x) * s - 3;
        const bare = name.replace(/^the\s+/i, '');
        const text = [name, bare, bare.split(/\s+/).length > 2 ? bare.split(/\s+/).map((x) => x[0]).join('').toUpperCase() : bare.split(/\s+/).at(-1)]
          .find((x) => ruler.measureText(x).width + 14 <= room);
        if (text && j > i) {
          const b = el('button', 'shelf__name', text);
          b.type = 'button';
          b.setAttribute('aria-label', `Only ${name}`);
          b.onclick = () => onArtist(name);
          Object.assign(b.style, { left: px(row[i].x + geo.w / 2 + 1), top: px(geo.y1 - row[i].y + 2), fontSize: `${fs}px` });
          stage.append(b);
        }
        i = j + 1;
      }
    }
  }

  /** ids: what a search found, a little out of the row; the rest goes back into the dark. */
  function mark(ids) {
    marked = ids;
    root.classList.toggle('has-marks', !!ids);
    for (const it of [...items, ...wants]) it.node.classList.toggle('is-found', !!ids && !!it.r && ids.has(it.r.id));
  }

  // ── Pointing ──
  let near = null;
  function point(it) {
    if (near === it) return;
    near?.node.classList.remove('is-near');
    near = it;
    if (away()) fan(it);
    tag.classList.toggle('is-on', !!it);
    if (!it) return;
    it.node.classList.add('is-near');
    tag.replaceChildren(document.createTextNode(it.r ? plain(it.r.title) : `Missing: ${plain(it.title)}`), el('span', '', it.r ? plain(it.r.artist) + (it.r.is_public === 0 ? ', private' : '') : it.year < 9999 ? it.year : ''));
    const mid = (it.x + (it.face ? geo.h : it.t) / 2 + geo.w / 2) * s;
    const lo = view.scrollLeft - stage.offsetLeft + 12;
    const hi = lo + view.clientWidth - 24;
    tag.style.left = `${clamp(mid - tag.offsetWidth / 2, lo, hi - tag.offsetWidth)}px`;
    tag.style.top = `${Math.max(56, (geo.y1 - it.y - geo.h) * s - tag.offsetHeight - 8)}px`;
  }

  // ── Taking one out: along its board until it is clear, then round to its front ──
  let open = null; // { it, box, p, v, to, id }
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };

  function target() {
    const vw = root.clientWidth;
    const vh = Math.min(innerHeight, root.clientHeight);
    const top = rise();
    const slim = vw < 760;
    const w = slim ? Math.min(vw - 72, (vh - top) * 0.46) : Math.min(vw * 0.4, (vh - top) * 0.74, 640);
    const f = w / (geo.h * s);
    const cx = view.scrollLeft - stage.offsetLeft + (slim ? vw / 2 : vw * 0.5 - w * 0.52);
    const cy = slim ? top + 14 + w / 2 : top + (vh - top) * 0.48;
    // Where that is on the stage, undoing the camera.
    const ox = geo.w / 2 * s;
    const oy = (geo.y1 - geo.cy) * s;
    Object.assign(facts.style, slim
      ? { left: '24px', right: '24px', width: 'auto', top: `${top + w + 30}px`, translate: 'none' }
      : { left: `${vw * 0.5 + w * 0.12 + 12}px`, right: 'auto', width: `${Math.min(460, vw * 0.5 - w * 0.12 - 40)}px`, top: `${cy}px`, translate: '0 -50%' });
    return { x: ox + (cx - ox) / f - geo.h * s / 2, y: oy + (cy - oy) / f, z: (away() ? CASE.d : geo.d) * s * (1 - 1 / f) };
  }

  function paint(p) {
    const { it, box, neighbours } = open;
    const go = open.goal ||= target();
    const x0 = (it.x + (it.face ? 0 : it.t / 2) + geo.w / 2) * s;
    const y0 = (geo.y1 - it.y - geo.h / 2) * s;
    const pull = smooth(p / 0.45);
    const turn = smooth((p - 0.34) / 0.66);
    const z = mix(pull * (it.face ? 60 : 345) * s, go.z, turn);
    const deg = (it.face ? 0 : 90 * (1 - turn)) + tilt.x * turn;
    box.style.transform = `translate3d(${mix(x0, go.x, turn)}px, ${mix(y0, go.y, turn) - geo.h * s / 2}px, ${z}px) rotateX(${tilt.y * turn}deg) rotateY(${deg}deg)`;
    box.style.setProperty('--dim', (0.62 * Math.sin(clamp(deg, 0, 90) * Math.PI / 180)).toFixed(3));
    scrim.style.opacity = smooth((p - 0.1) / 0.7);
    facts.style.opacity = smooth((p - 0.74) / 0.26);
    // The next ones fall into the gap, as far as it is wide.
    const lean = smooth((p - 0.2) / 0.3) * Math.asin(it.t / geo.h) * 180 / Math.PI;
    neighbours.forEach((n, k) => { n.node.style.transform = lean > 0.01 ? `rotate(${-lean * [1, 0.55, 0.24][k]}deg)` : ''; });
  }

  function run(to) {
    open.to = to;
    if (reduce) { open.p = to; paint(to); if (!to) done(); return; }
    if (open.id) return;
    let last = performance.now();
    const w = 2 * Math.PI / 0.95;
    const step = (now) => {
      let dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      for (; dt > 0; dt -= 1 / 240) {
        const h = Math.min(dt, 1 / 240);
        open.v += (w * w * (open.to - open.p) - 2 * w * open.v) * h;
        open.v = clamp(open.v, -1.5, 1.5); // the first centimetres aren't a jerk
        open.p += open.v * h;
      }
      const more = Math.abs(tilt.tx - tilt.x) + Math.abs(tilt.ty - tilt.y) > 0.02;
      tilt.x += (tilt.tx - tilt.x) * 0.12;
      tilt.y += (tilt.ty - tilt.y) * 0.12;
      const still = Math.abs(open.to - open.p) < 0.0008 && Math.abs(open.v) < 0.004;
      if (still) { open.p = open.to; open.v = 0; }
      paint(open.p);
      if (still && !open.to) return done();
      open.id = still && !more ? 0 : requestAnimationFrame(step);
    };
    open.id = requestAnimationFrame(step);
  }

  function done() {
    const { it, box, neighbours, next } = open;
    it.node.classList.remove('is-out');
    box.remove();
    neighbours.forEach((n) => { n.node.style.transition = ''; });
    root.classList.remove('is-open');
    const mine = facts.contains(document.activeElement) || document.activeElement === document.body;
    open = null;
    facts.replaceChildren();
    if (next) { show(next); return; }
    if (mine) (it.node.isConnected ? it.node : near_()[0]?.node)?.focus({ preventScroll: true });
    point(null);
    if (it.want) fan(null);
    onClose();
  }

  const dress = (front, small, big = small) => {
    front.style.setProperty('--cover', `url("${small}")`);
    front.style.setProperty('--big', `url("${big}")`);
    front.querySelector('.lp__blank')?.remove();
  };

  // Its cover comes in while it's out.
  const late = (front, r) => {
    const src = r.release_group_mbid ? cover(r, 500) : shot(r);
    if (!src || front.style.getPropertyValue('--big').includes(src)) return;
    const img = new Image();
    img.src = src;
    img.decode().then(() => dress(front, src), () => {});
  };

  function take(it) {
    const { r } = it;
    const box = el('div', 'lp');
    box.style.setProperty('--t', px(it.t));
    for (const v of ['--card', '--ink', '--at']) box.style.setProperty(v, it.node.style.getPropertyValue(v));
    const front = el('div', 'lp__front');
    if (it.has) dress(front, cover(r, 250), cover(r, 500));
    else if (shot(r)) dress(front, shot(r));
    else front.append(blank(r));
    front.append(el('div', 'lp__shade'));
    late(front, r);
    const spine = el('div', 'spine');
    if (!it.face) spine.append(words(r, it.t, geo.h));
    box.append(el('div', 'lp__back'), el('div', 'lp__edge is-top'), el('div', 'lp__edge is-foot'), spine, front);
    box.style.top = '0';
    const free = near === it;
    point(null);
    if (it.want && free) fan(it); // its place stays open
    it.node.parentNode.append(tag, scrim, box);
    const row = items.filter((n) => n.row === it.row && !n.face);
    const neighbours = it.face ? [] : row.slice(row.indexOf(it) + 1, row.indexOf(it) + 4);
    neighbours.forEach((n) => { n.node.style.transition = 'none'; });
    facts.replaceChildren(...factsOf(r));
    Object.assign(tilt, { x: 0, y: 0, tx: 0, ty: 0 });
    open = { it, box, neighbours, p: 0, v: 0, to: 1, id: 0 };
    root.classList.add('is-open');
    paint(0);
    it.node.classList.add('is-out');
    run(1);
    facts.querySelector('button.pill')?.focus({ preventScroll: true });
    onOpen(r);
  }

  /** Takes a record out, wherever it stands; the one in your hands goes back first. */
  function show(id) {
    if (!turn.there) turn.land();
    if (open) {
      if (open.it.r.id === id) run(1);
      else { open.next = id; run(0); }
      return true;
    }
    if (away()) {
      const k = wanted.findIndex((r) => r.id === id);
      if (k >= 0 && Math.floor(k / CASE.page) !== leaf) { leaf = Math.floor(k / CASE.page); layCase(); }
    }
    const n = away() ? -1 : list.findIndex((e) => e.r?.id === id);
    const per = slots().length;
    if (n >= 0 && Math.floor(n / per) !== page) { page = Math.floor(n / per); lay(false); }
    const it = near_().find((x) => x.r?.id === id);
    if (!it) return false;
    if (view.scrollWidth > view.clientWidth) it.node.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' });
    take(it);
    return true;
  }
  const close = () => { if (open) { open.next = null; run(0); } };

  // ── The camera turns from the room to the shelf, and back when you leave ──
  function landed(turned) {
    size();
    names();
    (away() ? chest : stage).append(tag, scrim);
    onPage?.(...(away() ? [leaf, Math.ceil(wanted.length / CASE.page)] : [page, Math.ceil(list.length / slots().length)]));
    onPlace?.();
    setTimeout(() => { if (!away()) turn.prepare('wish'); warm(); }, 3000);
    // On a phone you land in the middle of the bay and go to where it starts.
    if (view.scrollWidth > view.clientWidth && turned) {
      view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
      setTimeout(() => { if (!open) view.scrollTo({ left: 0, behavior: 'smooth' }); }, 350);
    }
  }
  /** Draws the side behind you once, unseen: with the first drawing of two dozen covers the first turn stuttered. */
  async function warm() {
    const side = away() ? stage : chest;
    await Promise.race([Promise.all(loads), sleep(4000)]);
    if (reduce || open || !turn.there || !side.matches('.is-off')) return;
    side.inert = true;
    side.classList.add('is-warm');
    await sleep(500);
    side.classList.remove('is-warm');
    side.inert = false;
  }
  /** What's in your hands goes back first, and a phone goes back to the middle. */
  async function leaving() {
    point(null);
    close();
    if (view.scrollWidth > view.clientWidth) view.scrollTo({ left: (view.scrollWidth - view.clientWidth) / 2, behavior: 'smooth' });
    for (let k = 0; k < 45 && (open?.p > 0.1 || k < (view.scrollWidth > view.clientWidth ? 20 : 0)); k++) await sleep(20);
  }
  /** Round to the other side of the aisle: 'shelf' or 'wish'. */
  async function go(name) {
    if (!turn.there) turn.land();
    if (turn.here === name) return;
    await leaving();
    for (let k = 0; open && k < 60; k++) await sleep(16);
    await turn.go(name);
  }
  function slideIn() {
    if (reduce) return;
    items.forEach((it, i) => it.node.animate([{ transform: `translateZ(${420 * s}px)` }, { transform: 'none' }],
      { duration: 620, delay: 60 + i * 5, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' }));
    // The dark behind them comes along with them.
    stage.querySelectorAll('.shelf__dark').forEach((n) => {
      const mine = items.filter((it) => `${it.row}` === n.dataset.row && !it.face);
      const start = items.indexOf(mine[0]);
      n.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 -20px 0 0)' }], { duration: 200 + mine.length * 5, delay: 160 + start * 5, fill: 'backwards' });
    });
  }

  for (const side of [stage, chest]) {
    side.addEventListener('pointermove', (e) => { if (!open && e.pointerType === 'mouse') point(e.target.closest('.spine, .front')?.it || null); });
    side.addEventListener('pointerleave', () => { if (!open) point(null); });
    side.addEventListener('focusin', (e) => { if (!open && e.target.it && e.target.matches(':focus-visible')) point(e.target.it); });
    side.addEventListener('focusout', () => { if (!open) point(null); });
    side.addEventListener('click', (e) => {
      if (e.target.closest('.shelf__name')) return;
      if (open) { open.next = null; run(open.to ? 0 : 1); return; } // again on its way back: out once more
      const it = e.target.closest('.spine, .front')?.it;
      if (it?.r) take(it);
      else if (it) point(it); // a missing one says its name to a finger too
    });
    side.addEventListener('keydown', (e) => {
      const it = document.activeElement?.it;
      if (open || !it) return;
      const books = near_().filter((n) => n.r);
      const i = books.indexOf(it);
      const next = { ArrowRight: () => books[i + 1], ArrowLeft: () => books[i - 1], Home: () => books[0], End: () => books.at(-1) }[e.key]?.()
        || (/^Arrow(Up|Down)$/.test(e.key) && books.filter((n) => n.row === it.row + (e.key === 'ArrowDown' ? 1 : -1)).sort((a, b) => Math.abs(a.x - it.x) - Math.abs(b.x - it.x))[0]);
      if (!next) return;
      e.preventDefault();
      focus(next);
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
  function focus(it) {
    near_().forEach((n) => { if (n.r) n.node.tabIndex = n === it ? 0 : -1; });
    it.node.focus({ preventScroll: true });
    it.node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (it.node.matches(':focus-visible')) point(it);
  }
  addEventListener('resize', () => { if (geo) size(); });

  let first_ = () => {};
  const settled = new Promise((ok) => { first_ = ok; }); // the records stand there
  const ready = (async () => {
    [geo] = await Promise.all([
      fetch(new URL(`shelf.json${V}`, base)).then((r) => { if (!r.ok) throw new Error('shelf'); return r.json(); }),
      document.fonts.load('700 20px Archivo').catch(() => {}), document.fonts.load('700 20px "Source Serif 4"').catch(() => {}),
    ]);
    turn = createTurn(root, {
      shop: 'collection',
      from: { x: -2.375, z: 14.4, h: 1.6, yaw: 0, f: 900, shift: (700 * 0.52 - 448) / 1600 },
      places: { shelf: { cam: { x: -1.36, z: 14.692, h: 1.435, yaw: 90, f: 3200 / 2.2, shift: 0.01 / 2.2 }, d: 2, geo: { w: geo.w, y0: geo.y0, y1: geo.y1, cy: 315 }, layer: stage, scale: () => s, rise },
        wish: { cam: { x: -3.22, z: 14.692, h: 1.435, yaw: -90, f: (1600 * 1.95) / 2.2, shift: 0.01 / 2.2 }, d: CASE.d / 1000, geo: { w: geo.w, y0: geo.y0, y1: geo.y1, cy: 315 }, layer: chest, scale: () => s, rise } },
      start: () => (location.hash === '#wishlist' ? 'wish' : 'shelf'),
      film: (name) => new URL(`${name}.mp4${filmed('collection') ? `?v=${filmed('collection')}` : V}`, base).href,
      bar: barHeight, landed, leaving,
      straight: () => location.hash.length > 1,
      settled,
      still: (name) => Object.assign(new Image(), { src: new URL(name === 'wish' ? 'case.webp?v=1' : `plate.webp${V}`, base).href }).decode(),
    });
    layCase();
    size();
    turn.arrive();
  })();

  return {
    ready,
    /** Puts these on the shelf. entries: { r } or { title, year } for one that's missing. */
    set(entries, fronts = [], { names: n = true, first = false } = {}) {
      const empty = !items.length;
      list = entries;
      faces = fronts;
      named = n;
      if (first) page = 0;
      root.classList.toggle('has-gaps', entries.some((e) => !e.r));
      lay();
      if (first && !open) view.scrollTo({ left: 0, behavior: reduce ? 'auto' : 'smooth' });
      first_();
      if (empty && turn?.there) slideIn(); // late: else they stand there as the camera turns
    },
    mark,
    show,
    close,
    turnPage(by) { if (away()) { leaf += by; layCase(); } else { page += by; lay(); } },
    /** Puts these in the cabinet across the aisle. */
    wish(rows) { wanted = rows; if (geo) layCase(); },
    go,
    prepare: () => turn?.prepare(away() ? 'shelf' : 'wish'),
    get place() { return away() ? 'wish' : 'shelf'; },
    focusFirst() { const it = near_().find((n) => n.r && (!marked || marked.has(n.r.id))); if (it) focus(it); },
    /** The colour a record's spine has, once every cover is read (or 3 s went by). */
    colours: () => Promise.race([Promise.all(loads), sleep(3000)]).then(() => (r) => cards.get(r.release_group_mbid)?.card || PAPER[seed(r.id) % PAPER.length]),
    has: (id) => list.some((e) => e.r?.id === id) || faces.some((r) => r.id === id),
    refresh(r) {
      if (open?.it.r.id !== r.id) return;
      open.it.r = r;
      facts.replaceChildren(...factsOf(r));
      late(open.box.querySelector('.lp__front'), r);
    },
    get open() { return open && open.to ? open.it.r : null; },
    get items() { return near_(); },
    get landed() { return !!turn?.there; },
    get turn() { return turn; },
    get state() { return open; },
    at(p) { cancelAnimationFrame(open.id); open.id = 1; open.p = p; paint(p); },
  };
}
