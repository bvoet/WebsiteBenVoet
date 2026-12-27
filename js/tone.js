// Tone Match: ask the Worker (workers/tone/) for Mustang Micro Plus and
// GP-200 settings, then print them as each unit's panel with its knobs,
// and send them to the unit (js/tone-gp200.js over USB MIDI,
// js/tone-mustang.js over Bluetooth).
// Everything from the Worker is model output: it goes in with textContent.

import { createStage } from './turn.js?v=20261229g';
import * as gp200 from './tone-gp200.js?v=20261215a';
import * as mustang from './tone-mustang.js?v=20261215b';
import { record } from './tone-listen.js?v=20261216a';
import * as amp from './tone-amp.js?v=20261224a';
import { createSpeaker } from './tone-speaker.js?v=20261228c';

// The Cloudflare Worker that holds the Gemini key (see workers/tone/README.md).
const WORKER_URL = 'https://benvoet-tone.voetben.workers.dev';

const STORE = 'benvoet.tone';
const GUITAR_KEYS = { lp: 1, tele: 1, '': 1 };
const EXAMPLES = [
  'Neil Young – Like a Hurricane',
  'Pink Floyd – Comfortably Numb, the solo',
  'Glassy clean with spring reverb and tremolo',
  'The Black Keys – Lonely Boy',
  'Warme crunch zoals Tom Petty',
];

const $ = (id) => document.getElementById(id);
const form = $('ask');
const input = $('q');
const guitar = $('guitar');
const go = $('go');
const fbGo = $('fb-go');
const goText = $('go-text');
const status = $('status');
const result = $('result');

const narrow = matchMedia('(max-width: 999px)'); // a narrow window gets the narrow amp
let stage = null;
const fromLink = (new URLSearchParams(location.search).get('q') || '').trim().replace(/\s+/g, ' ').slice(0, 200);
let state = load();
let ctrl = null;
let asked = null; // { q, guitar } behind the answer on screen, for feedback
const clips = { orig: null, mine: null }; // Listen: base64 WAV of the record and of the player
let clipsFor = null; // the song they belong to
let recording = null; // { key, stop } while the mic records
let listening = false; // while Gemini compares

// ── Storage ──────────────────────────────────────────────────────────
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE)) || {};
    return {
      guitar: typeof s.guitar === 'string' ? s.guitar : 'lp',
      device: s.device === 'gp200' ? 'gp200' : 'mustang',
      recent: Array.isArray(s.recent) ? s.recent : [],
    };
  } catch {
    return { guitar: 'lp', device: 'mustang', recent: [] };
  }
}

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(state));
  } catch {
    // private mode or full: the page still works, it just forgets
  }
}

// ── Cleaning the model's answer ──────────────────────────────────────
const text = (v, max = 400) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
const list = (v, max) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, max) : []);

function cleanBlock(b) {
  return {
    slot: text(b.slot ?? b.module, 8).toUpperCase(),
    id: text(b.id, 40),
    model: text(b.model, 60),
    basedOn: text(b.basedOn, 80),
    sure: b.sure !== false,
    params: list(b.params, 10)
      .map((p) => ({ name: text(p.name, 24), value: text(p.value, 24), max: Number(p.max) }))
      .filter((p) => p.name && p.value && !/^no knobs$/i.test(p.name)), // answers from before the 2026-12-15 prompt fix
    note: text(b.note, 240),
  };
}

function clean(d) {
  d = d && typeof d === 'object' ? d : {};
  const mu = d.mustang && typeof d.mustang === 'object' ? d.mustang : {};
  const gp = d.gp200 && typeof d.gp200 === 'object' ? d.gp200 : {};
  return {
    title: text(d.title, 120),
    summary: text(d.summary, 500),
    reference: text(d.reference, 500),
    guitar: text(d.guitar, 400),
    mustang: { blocks: list(mu.blocks, 5).map(cleanBlock).sort((a, b) => rank(a.slot) - rank(b.slot)), notes: text(mu.notes, 400) },
    gp200: { chain: list(gp.chain, 12).map(cleanBlock), notes: text(gp.notes, 400) },
    tips: (Array.isArray(d.tips) ? d.tips : []).map((t) => text(t, 240)).filter(Boolean).slice(0, 6),
  };
}

// ── Drawing ──────────────────────────────────────────────────────────
const el = (tag, cls, content) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (content) e.textContent = content;
  return e;
};
const SVG = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => {
  const e = document.createElementNS(SVG, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
};
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// Eleven ticks from 7 to 5 o'clock, drawn once and reused by every knob.
const TICKS = Array.from({ length: 11 }, (_, i) => {
  const t = ((135 + i * 27) * Math.PI) / 180;
  const p = (r) => `${(24 + r * Math.cos(t)).toFixed(2)} ${(24 + r * Math.sin(t)).toFixed(2)}`;
  return `M${p(20.5)}L${p(23)}`;
}).join('');

// A knob position as a fraction of its turn, or null for text values.
function turnOf(p) {
  const n = parseFloat(p.value.replace(',', '.'));
  return p.max > 0 && /^-?\d+([.,]\d+)?\s*%?$/.test(p.value) && n >= 0 && n <= p.max ? n / p.max : null;
}

function knob(p, lead) {
  const turn = turnOf(p);
  if (turn === null) {
    const li = el('li', 'knob knob--word');
    li.append(el('span', 'knob__val', p.value), el('span', 'knob__name', p.name));
    return li;
  }
  const li = el('li', lead ? 'knob knob--lead is-zeroed' : 'knob is-zeroed');
  li.style.setProperty('--deg', `${(-135 + 270 * turn).toFixed(1)}deg`);
  const svg = svgEl('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' });
  svg.append(
    svgEl('path', { class: 'knob__ticks', d: TICKS }),
    svgEl('circle', { class: 'knob__cap', cx: 24, cy: 24, r: 17 }),
    svgEl('line', { class: 'knob__ptr', x1: 24, y1: 24, x2: 24, y2: 10 }),
  );
  li.append(svg, el('span', 'knob__val', p.value), el('span', 'knob__name', p.name));
  turnable(li, svg, p);
  return li;
}

const askedFor = new WeakMap(); // a knob → the value the answer came with

// A drawn knob turns: drag up or down, or use the arrow keys. The value goes back into the
// answer, written the way it came, so Hear it, Send and Adjust all use what you see.
function turnable(li, svg, p) {
  if (!askedFor.has(p)) askedFor.set(p, p.value);
  const asked = askedFor.get(p);
  const digits = /[.,](\d+)/.exec(asked)?.[1].length ?? (p.max <= 10 ? 1 : 0);
  const step = 10 ** -digits;
  const show = () => {
    li.style.setProperty('--deg', `${(-135 + 270 * turnOf(p)).toFixed(1)}deg`);
    li.querySelector('.knob__val').textContent = p.value;
    svg.setAttribute('aria-valuenow', parseFloat(p.value.replace(',', '.')));
    svg.setAttribute('aria-valuetext', p.value);
  };
  const set = (v) => {
    const n = Math.min(p.max, Math.max(0, v)).toFixed(digits);
    p.value = (digits && !/[.,]/.test(asked) ? String(Number(n)) : n) + (/%/.test(asked) ? '%' : '');
    if (asked.includes(',')) p.value = p.value.replace('.', ',');
    show();
    amp.setTone(blocksNow());
  };
  const now = () => parseFloat(p.value.replace(',', '.'));
  svg.removeAttribute('aria-hidden');
  for (const [k, v] of Object.entries({ role: 'slider', tabindex: 0, 'aria-label': p.name, 'aria-valuemin': 0, 'aria-valuemax': p.max })) svg.setAttribute(k, v);
  show();
  let grab = null; // { y, v }
  svg.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    svg.setPointerCapture(e.pointerId);
    grab = { y: e.clientY, v: now() };
    li.classList.add('is-turning');
  });
  svg.addEventListener('pointermove', (e) => {
    if (grab) set(grab.v + ((grab.y - e.clientY) / (e.shiftKey ? 800 : 160)) * p.max);
  });
  const drop = () => { grab = null; li.classList.remove('is-turning'); };
  svg.addEventListener('pointerup', drop);
  svg.addEventListener('pointercancel', drop);
  svg.addEventListener('dblclick', () => { p.value = asked; show(); amp.setTone(blocksNow()); });
  svg.addEventListener('keydown', (e) => {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    const to = by ? now() + by * Math.max(step, p.max / 100) : { Home: 0, End: p.max }[e.key];
    if (to == null) return;
    e.preventDefault();
    set(to);
  });
}

// The Mustang has five fixed positions; show the unused ones. Older answers used AMP + FX1-FX4.
const MUSTANG_SLOTS = Object.keys(mustang.NODES);
function rank(slot) {
  const i = MUSTANG_SLOTS.indexOf(slot);
  return i < 0 ? MUSTANG_SLOTS.length : i;
}

function slotsFor(dev, blocks) {
  if (dev !== 'mustang') return blocks;
  if (blocks.some((b) => !MUSTANG_SLOTS.includes(b.slot))) {
    const used = new Set(blocks.map((b) => b.slot));
    const empty = ['FX1', 'FX2', 'FX3', 'FX4'].filter((s) => !used.has(s)).slice(0, Math.max(0, 5 - blocks.length));
    return [...blocks, ...empty.map((slot) => ({ slot, empty: true }))];
  }
  return MUSTANG_SLOTS.map((slot) => blocks.find((b) => b.slot === slot) || { slot, empty: true });
}

// What sort of pedal it is, which gives it its paint.
const KINDS = [[/AMP|PRE|CAB/, 'amp'], [/STOMP|DST|DRV|\bOD|FX1/, 'drive'], [/MOD|WAH|FX2/, 'mod'], [/DLY|DELAY|FX3/, 'delay'], [/RVB|REV|FX4/, 'reverb']];
const kindOf = (slot) => KINDS.find(([re]) => re.test(slot))?.[1] || 'tool';

let answer = null; // the cleaned answer on screen, with the knobs you've turned
const blocksNow = () => (state.device === 'mustang' ? answer.mustang.blocks : answer.gp200.chain);
const picked = { mustang: 0, gp200: 0 };

function drawDetail(b, wait = 0) {
  const box = $('detail');
  const ul = $('knobs');
  box.scrollTop = 0;
  if (!b) {
    box.replaceChildren(el('p', 'detail__note', 'No settings came back for this unit.'));
    idle();
    return;
  }
  const h = el('h2', 'detail__model', b.model || b.basedOn || 'Unnamed');
  const known = (state.device === 'mustang' ? mustang : gp200).planBlock(b);
  if (!b.sure || (b.id && !known)) h.append(el('span', 'detail__unsure', 'name unsure'));
  const based = b.basedOn && b.basedOn !== b.model ? ` · based on ${b.basedOn}` : '';
  box.replaceChildren(h, el('p', 'detail__based', `${b.slot || 'Block'}${based}`));
  if (b.note) box.append(el('p', 'detail__note', b.note));
  ul.setAttribute('aria-live', 'off'); // a turning knob says its own value
  const lead = b.params.findIndex((p) => /gain|drive|dist/i.test(p.name) && turnOf(p) !== null);
  ul.replaceChildren(...b.params.map((p, i) => knob(p, i === lead)));
  ul.style.setProperty('--n', Math.max(5, b.params.length));
  // Turn the knobs from zero to their positions: the signature move. With a new answer they
  // wait for the cable to reach their block.
  const zeroed = [...ul.querySelectorAll('.is-zeroed')];
  if (reduce.matches) zeroed.forEach((k) => k.classList.remove('is-zeroed'));
  else setTimeout(() => requestAnimationFrame(() => zeroed.forEach((k) => k.classList.remove('is-zeroed'))), wait);
}

/** The amp before anybody asked it something: eight knobs, all the way down. */
function idle() {
  $('knobs').style.setProperty('--n', 8);
  $('knobs').replaceChildren(...Array.from({ length: 8 }, () => {
    const li = el('li', 'knob');
    li.setAttribute('aria-hidden', 'true');
    const svg = svgEl('svg', { viewBox: '0 0 48 48' });
    svg.append(svgEl('path', { class: 'knob__ticks', d: TICKS }), svgEl('line', { class: 'knob__ptr', x1: 24, y1: 24, x2: 24, y2: 10 }));
    li.append(svg);
    return li;
  }));
}

function select(i, focus = false, wait = 0) {
  const dev = state.device;
  const blocks = dev === 'mustang' ? answer.mustang.blocks : answer.gp200.chain;
  if (!blocks.length) return drawDetail(null);
  picked[dev] = Math.max(0, Math.min(blocks.length - 1, i));
  $('chain').querySelectorAll('.blk:not(.blk--empty)').forEach((btn, n) => {
    btn.setAttribute('aria-pressed', String(n === picked[dev]));
    if (n === picked[dev] && focus) {
      btn.focus({ preventScroll: true });
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
    }
  });
  drawDetail(blocks[picked[dev]], wait);
  speaker.measure();
}

// ── The cable ────────────────────────────────────────────────────────
// From the guitar into the first pedal, pedal to pedal, and out into the jack on the amp's panel,
// in the board's millimetres. A new answer lays it: each pedal is put down as the cable gets there.
const PEDAL = 57; // from its middle to the jack on its side
function cable(ms, lead = 0) {
  const chain = $('chain');
  chain.querySelector('.chain__cable')?.remove();
  const blks = [...chain.querySelectorAll('.blk:not(.blk--empty)')];
  if (!blks.length || !chain.clientWidth) return () => 0;
  const mm = stage?.s || 1;
  const at = blks.map((b) => ({ x: (b.parentElement.offsetLeft + b.offsetWidth / 2) / mm, y: (b.parentElement.offsetTop + b.offsetHeight / 2) / mm }));
  const wide = Math.max(chain.clientWidth, narrow.matches ? chain.scrollWidth : 0) / mm;
  const h = chain.clientHeight / mm;
  const box = el('li', 'chain__cable');
  box.setAttribute('aria-hidden', 'true');
  const svg = svgEl('svg', { viewBox: `0 0 ${wide} ${h}`, width: wide * mm, height: h * mm });
  const leg = ms / (blks.length + 1);
  const when = (i) => lead + leg * (i + 1); // when it reaches pedal i
  for (let i = 0; i <= blks.length; i++) {
    const a = at[i - 1] && { x: at[i - 1].x + PEDAL, y: at[i - 1].y };
    const b = at[i] && { x: at[i].x - PEDAL, y: at[i].y };
    let d;
    if (!a) d = `M-60 ${h + 40}C-40 ${h - 10} ${b.x - 46} ${b.y + 34} ${b.x} ${b.y}`;
    else if (!b) d = narrow.matches ? `M${a.x} ${a.y}C${a.x + 30} ${a.y} ${wide - 10} ${a.y - 20} ${wide + 20} -40` : `M${a.x} ${a.y}C${a.x + 90} ${a.y + 14} 816 ${a.y - 10} 818 -40C820 -120 832 -196 790 -231`;
    else if (Math.abs(a.y - b.y) < 20) d = `M${a.x} ${a.y}C${a.x + 9} ${a.y + 7} ${b.x - 9} ${b.y + 7} ${b.x} ${b.y}`;
    else { const m = (a.y + b.y) / 2; d = `M${a.x} ${a.y}C${a.x + 34} ${a.y} ${a.x + 26} ${m} ${a.x - 40} ${m}L${b.x + 40} ${m}C${b.x - 26} ${m} ${b.x - 34} ${b.y} ${b.x} ${b.y}`; }
    for (const part of ['shade', 'body', 'light']) {
      const p = svgEl('path', { class: `cable__${part}`, d, pathLength: 1 });
      svg.append(p);
      if (ms) p.animate([{ strokeDashoffset: 1.02 }, { strokeDashoffset: 0 }], { duration: leg, delay: when(i - 1), fill: 'backwards' });
    }
  }
  box.append(svg);
  chain.prepend(box);
  if (ms) {
    blks.forEach((b, i) => b.animate(
      [{ visibility: 'hidden', transform: 'translateY(-26%) scale(1.14)' }, { visibility: 'visible', transform: 'translateY(-26%) scale(1.14)', offset: 0.01 }, { visibility: 'visible', transform: 'none' }],
      { duration: 300, delay: Math.max(0, when(i) - 180), easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'backwards' },
    ));
  }
  return when;
}
let cableFor = 0;
const speaker = createSpeaker(document.querySelector('.stage__layer'), () => amp.engine.analyser);
new ResizeObserver(() => {
  const w = $('chain').clientWidth;
  if (answer && w && w !== cableFor) cable(0);
  cableFor = w;
}).observe($('chain'));

function drawDevice(fresh = false) {
  const dev = state.device;
  document.querySelectorAll('.tab').forEach((t) => {
    const on = t.dataset.dev === dev;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
  });
  const unit = dev === 'mustang' ? answer.mustang : answer.gp200;
  const blocks = dev === 'mustang' ? unit.blocks : unit.chain;
  const chain = $('chain');
  let n = 0;
  chain.replaceChildren(
    ...slotsFor(dev, blocks).map((b) => {
      const li = el('li');
      if (b.empty) {
        const d = el('div', 'blk blk--empty');
        d.append(el('span', 'blk__slot', b.slot), el('span', 'blk__model', 'Empty'));
        li.append(d);
        return li;
      }
      const idx = n++;
      const btn = el('button', 'blk');
      btn.type = 'button';
      btn.setAttribute('aria-pressed', 'false');
      btn.append(el('i', 'lamp'), el('span', 'blk__slot', b.slot || '—'), el('span', 'blk__model', b.model || b.basedOn || 'Unnamed'));
      if (b.basedOn && b.basedOn !== b.model) btn.append(el('span', 'blk__based', b.basedOn));
      btn.dataset.kind = kindOf(b.slot);
      btn.addEventListener('click', () => select(idx));
      li.append(btn);
      return li;
    }),
  );
  chain.classList.toggle('chain--long', chain.children.length > 6);
  chain.scrollLeft = 0;
  const reached = reduce.matches ? cable(0) : fresh ? cable(Math.min(1000, 320 + 110 * n), 260) : cable(360);
  cableFor = chain.clientWidth;
  $('chain-notes').textContent = unit.notes;
  $('chain-notes').hidden = !unit.notes;
  select(picked[dev], false, fresh ? reached(picked[dev]) : 0);
  drawSend();
  $('hear').hidden = !blocks.length;
  if (blocks.length) amp.setTone(blocks); // while it plays, the other unit's answer takes over
  else hear(false);
}

// ── Hearing it ───────────────────────────────────────────────────────
function hear(on, silence) {
  if (on) amp.play(blocksNow());
  else amp.stop(silence);
  if (on) speaker.play();
  else speaker.stop(silence);
  $('hear').setAttribute('aria-pressed', String(on));
  $('hear').textContent = on ? 'Stop' : 'Hear it';
}
$('hear').addEventListener('click', () => hear(!amp.playing()));
document.addEventListener('visibilitychange', () => { if (document.hidden) hear(false, true); });
addEventListener('pagehide', () => hear(false, true));

// ── Sending to the unit ──────────────────────────────────────────────
const UNITS = {
  gp200: {
    name: 'GP-200',
    api: () => 'requestMIDIAccess' in navigator,
    where: 'Sending to the GP-200 needs Chrome or Edge on a computer, with the unit on USB.',
    how: 'Over USB into the selected preset, without saving. Select a spare preset first: Save on the unit writes over it. Close the Valeton editor.',
  },
  mustang: {
    name: 'Micro Plus',
    api: () => 'bluetooth' in navigator,
    where: 'Sending to the Micro Plus needs Chrome or Edge on a computer or an Android phone.',
    how: 'Over Bluetooth, saved as a new preset in the first empty slot. Close Fender Tone first.',
  },
};
let sending = null; // { dev, msg, error } while a send runs and after it ends

function drawSend() {
  const dev = state.device;
  const unit = UNITS[dev];
  const go = $('send-go');
  const msg = $('send-msg');
  const p = dev === 'mustang' ? mustang.plan(answer.mustang.blocks) : gp200.plan(answer.gp200.chain);
  go.textContent = sending?.busy && sending.dev === dev ? 'Sending…' : `Send to the ${unit.name}`;
  go.hidden = !unit.api();
  go.disabled = Boolean(sending?.busy) || !p.ok;
  go.classList.toggle('is-busy', Boolean(sending?.busy && sending.dev === dev));
  const mine = sending && sending.dev === dev;
  msg.classList.toggle('is-error', Boolean(mine && sending.error));
  msg.textContent = mine ? sending.msg : !unit.api() ? unit.where : p.ok ? unit.how : 'Ask again to get settings the unit can load.';
}

async function send() {
  const dev = state.device;
  const tell = (msg, busy = true, error = false) => {
    sending = { dev, msg, busy, error };
    drawSend();
  };
  const progress = (n, total) => tell(`Sending… ${n} of ${total}`);
  const title = answer.title;
  // The Mustang's send must open the Bluetooth list before anything else is awaited.
  const job = dev === 'mustang' ? mustang.send(answer.mustang.blocks, title, progress) : gp200.send(answer.gp200.chain, progress);
  tell(dev === 'mustang' ? 'Choose the Micro Plus in the browser’s list…' : 'Connecting…');
  try {
    const r = await job;
    const left = r.skipped.length ? ` ${r.skipped.join(', ')} isn't on the unit’s list and stayed as it was.` : '';
    tell(dev === 'mustang'
      ? `Saved as preset ${r.slot}, “${r.name}”. The amp switched to it.${left}`
      : `Loaded into the selected preset. Press Save on the GP-200 to keep it there.${left}`, false);
  } catch (err) {
    if (!(err instanceof gp200.SendError || err instanceof mustang.SendError)) console.warn('Tone Match send:', err);
    tell(err instanceof gp200.SendError || err instanceof mustang.SendError ? err.message : 'Sending failed. Try again.', false, true);
  }
}
$('send-go').addEventListener('click', send);

function render(raw, q = '') {
  answer = clean(raw);
  if (q.toLowerCase() !== clipsFor) {
    clips.orig = clips.mine = null;
    clipsFor = q.toLowerCase();
    drawListen('');
  }
  if (!sending?.busy) sending = null; // a finished send's message belongs to the previous answer
  $('r-title').textContent = answer.title || q || 'Your tone';
  $('r-sum').textContent = answer.summary;
  $('r-sum').hidden = !answer.summary;
  const facts = $('r-facts');
  facts.replaceChildren();
  [['On the record', answer.reference], ['Guitar', answer.guitar]].forEach(([k, v]) => {
    if (v) facts.append(el('dt', null, k), el('dd', null, v));
  });
  $('tips').replaceChildren(...answer.tips.map((t) => el('li', null, t)));
  $('tips-box').hidden = !answer.tips.length;
  // Start each device on its amp: that's where a tone is set first.
  picked.mustang = Math.max(0, answer.mustang.blocks.findIndex((b) => b.slot === 'AMP'));
  picked.gp200 = Math.max(0, answer.gp200.chain.findIndex((b) => b.slot === 'AMP'));
  $('try').hidden = true; // the examples are for a first visit
  result.hidden = false;
  $('adjust').hidden = false;
  document.body.classList.remove('is-asking');
  drawDevice(true);
  return answer;
}

function setDevice(dev, focus = false) {
  if (!(dev in picked)) return;
  state.device = dev;
  save();
  if (answer) drawDevice();
  if (focus) $(`tab-${dev}`).focus();
}

document.querySelectorAll('.tab').forEach((t) => {
  t.addEventListener('click', () => setDevice(t.dataset.dev));
  t.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    setDevice(state.device === 'mustang' ? 'gp200' : 'mustang', true);
  });
});

// ←/→ (and ↑/↓ on the phone's vertical chain) walk the chain.
$('chain').addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
  if (!step || !e.target.closest('.blk')) return;
  e.preventDefault();
  select(picked[state.device] + step, true);
});

function say(msg, { error = false, retry = false } = {}) {
  status.classList.toggle('is-error', error);
  status.replaceChildren(document.createTextNode(msg));
  if (retry) {
    const b = el('button', 'chip', 'Try again');
    b.type = 'button';
    b.addEventListener('click', () => form.requestSubmit());
    status.append(b);
  }
}

function drawRecent() {
  const ol = $('recent-list');
  ol.replaceChildren(
    ...state.recent.map((r) => {
      const li = el('li');
      const b = el('button');
      b.type = 'button';
      b.append(el('span', null, r.q));
      const t = el('time', null, new Date(r.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
      t.dateTime = new Date(r.t).toISOString();
      b.append(t);
      b.addEventListener('click', () => showRecent(r));
      li.append(b);
      return li;
    }),
  );
  $('recent').hidden = !state.recent.length;
}

function showRecent(r) {
  input.value = r.q;
  if (r.guitar in GUITAR_KEYS) guitar.value = r.guitar;
  render(r.data, r.q);
  asked = { q: r.q, guitar: r.guitar };
  say('');
  scrollTo({ top: 0, behavior: reduce.matches ? 'auto' : 'smooth' });
}

// ── Asking ───────────────────────────────────────────────────────────
const MESSAGES = {
  400: 'Type a song or a sound, 2 to 200 characters.',
  403: 'The tone service only answers this site.',
  429: 'Gemini’s free quota is used up for now. Try again in a minute, or tomorrow.',
};

// The question form, or with `feedback` the adjust form: the Worker gets the answer on screen
// with what to change, and the adjusted answer replaces it.
async function ask(e, feedback = '') {
  e.preventDefault();
  if (feedback && !asked) return;
  const q = feedback ? asked.q : input.value.trim();
  const g = feedback ? asked.guitar : guitar.value;
  if (q.length < 2 || !WORKER_URL) return;
  if (ctrl) ctrl.abort();
  ctrl = new AbortController();
  const mine = ctrl;

  if (!feedback) {
    state.guitar = g;
    save();
  }
  go.disabled = true;
  fbGo.disabled = true;
  (feedback ? fbGo : go).classList.add('is-busy');
  if (feedback) fbGo.textContent = 'Adjusting…';
  else goText.textContent = 'Listening…';
  document.body.classList.add('is-asking');
  const t0 = performance.now();
  const doing = feedback ? 'Adjusting the settings' : 'Working out the settings';
  // While Gemini works, a small knob idles back and forth beside the count (and the stale
  // answer's knobs do too, css/tone.css), like someone dialling in a sound.
  const dial = svgEl('svg', { class: 'status__dial', viewBox: '0 0 48 48', 'aria-hidden': 'true' });
  dial.append(svgEl('circle', { class: 'knob__cap', cx: 24, cy: 24, r: 17 }), svgEl('line', { class: 'knob__ptr', x1: 24, y1: 24, x2: 24, y2: 10 }));
  const line = document.createTextNode('');
  say('');
  status.append(dial, line);
  const tick = () => { line.data = `${doing}… ${Math.round((performance.now() - t0) / 1000)} s`; };
  tick();
  const timer = setInterval(tick, 1000);

  try {
    const res = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(feedback ? { q, guitar: g, feedback, prev: answer } : { q, guitar: g }),
      signal: mine.signal,
    });
    if (!res.ok) {
      console.warn('Tone Match:', res.status, await res.text().catch(() => ''));
      const known = MESSAGES[res.status];
      say(known || 'Gemini didn’t give a usable answer.', { error: true, retry: !known });
      return;
    }
    const data = render(await res.json(), q);
    asked = { q, guitar: g };
    if (feedback) {
      $('fb').value = '';
      clips.mine = null; // recorded through the old settings
      drawListen('');
    }
    say('');
    state.recent = [{ q, guitar: g, t: Date.now(), data }, ...state.recent.filter((r) => r.q.toLowerCase() !== q.toLowerCase())].slice(0, 12);
    save();
    drawRecent();
  } catch (err) {
    if (err.name === 'AbortError') return;
    say('Couldn’t reach the tone service. Check your connection.', { error: true, retry: true });
  } finally {
    if (ctrl === mine) {
      clearInterval(timer);
      go.disabled = false;
      fbGo.disabled = false;
      go.classList.remove('is-busy');
      fbGo.classList.remove('is-busy');
      goText.textContent = 'Find the tone';
      fbGo.textContent = 'Adjust';
      document.body.classList.remove('is-asking');
      ctrl = null;
    } else {
      clearInterval(timer);
    }
  }
}

// ── Start ────────────────────────────────────────────────────────────
guitar.value = state.guitar in GUITAR_KEYS ? state.guitar : 'lp';
guitar.addEventListener('change', () => {
  state.guitar = guitar.value;
  save();
});

$('try').replaceChildren(
  ...EXAMPLES.map((x) => {
    const b = el('button', 'chip', x);
    b.type = 'button';
    b.addEventListener('click', () => {
      input.value = x;
      input.focus();
    });
    return b;
  }),
);

// ── Listen: Gemini compares the record with the player and writes the feedback ──
const REC_LABEL = { orig: 'Record the record', mine: 'Record yourself' };
const listenMsg = $('listen-msg');

function drawListen(msg = null, error = false) {
  for (const key of ['orig', 'mine']) {
    const b = $(`rec-${key}`);
    const on = recording?.key === key;
    b.setAttribute('aria-pressed', String(on));
    if (!on) b.textContent = clips[key] ? `${REC_LABEL[key]} ✓` : REC_LABEL[key];
  }
  $('hear').disabled = !!recording;
  $('listen-go').disabled = !clips.orig || !clips.mine || !!recording || listening || !WORKER_URL;
  if (msg !== null) {
    listenMsg.textContent = msg;
    listenMsg.classList.toggle('is-error', error);
  }
}

async function recordClip(key) {
  if (recording) return recording.stop(); // any record button stops a running recording
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    return drawListen('This browser can’t record here. Open the page over https in a current browser.', true);
  }
  hear(false, true); // or the mic records the sketch
  const b = $(`rec-${key}`);
  let r;
  try {
    r = await record(10, (left) => (b.textContent = `Recording… ${left} s · Stop`));
  } catch {
    return drawListen('Microphone access was blocked. Allow it in the address bar, then try again.', true);
  }
  recording = { key, stop: r.stop };
  drawListen(key === 'orig' ? 'Play the record out loud now, a part where the guitar stands out.' : 'Now play the same part through the unit.');
  try {
    clips[key] = await r.done;
    recording = null;
    drawListen(clips.orig && clips.mine ? 'Both recorded. Press Compare.' : '');
  } catch {
    clips[key] = null;
    recording = null;
    drawListen('That was too short or couldn’t be read. Record at least a second.', true);
  }
}

async function compare() {
  if (!asked || !answer || !clips.orig || !clips.mine || listening) return;
  listening = true;
  $('listen-go').classList.add('is-busy');
  drawListen('Gemini is listening…');
  try {
    const res = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: asked.q, guitar: asked.guitar, prev: answer, listen: { original: clips.orig, mine: clips.mine } }),
    });
    if (!res.ok) throw res.status;
    const { feedback } = await res.json();
    if (typeof feedback !== 'string' || !feedback.trim()) throw 0;
    $('fb').value = feedback.trim().slice(0, 200);
    $('fb').focus();
    listening = false;
    drawListen('Gemini’s feedback is on the lower strip of tape: change it if you like, then press Adjust.');
  } catch (status) {
    listening = false;
    drawListen(MESSAGES[status] || 'Gemini couldn’t compare them this time. Try again.', true);
  } finally {
    $('listen-go').classList.remove('is-busy');
  }
}

$('rec-orig').addEventListener('click', () => recordClip('orig'));
$('rec-mine').addEventListener('click', () => recordClip('mine'));
$('listen-go').addEventListener('click', compare);
drawListen('');

form.addEventListener('submit', (e) => ask(e));
$('adjust').addEventListener('submit', (e) => ask(e, $('fb').value.trim().replace(/\s+/g, ' ')));
drawRecent();
idle();
if (state.recent[0]) {
  render(state.recent[0].data, state.recent[0].q);
  asked = { q: state.recent[0].q, guitar: state.recent[0].guitar };
}

if (!WORKER_URL) {
  go.disabled = true;
  say('Not connected yet: the tone service goes live once its Worker is set up.');
}

// ── The amp on the floor (tools/street/stage_tone.py) ───────────────────
const v = narrow.matches;
stage = createStage($('stage'), {
  shop: v ? 'tone-v' : 'tone',
  from: { x: 8.25, z: 14.4, h: 1.6, yaw: 0, f: 900, shift: -168 / 1600 },
  places: {
    amp: {
      cam: { x: 8.75, z: 14.25, h: v ? 0.44 : 0.4, yaw: 0, f: (1600 * 1.25) / (v ? 1.62 : 1.5), shift: v ? -0.095 / 1.62 : -0.065 / 1.5 }, d: 1.25,
      geo: v ? { w: 1620, y0: -110, y1: 600, cy: 340 } : { w: 1500, y0: -90, y1: 560, cy: 300 }, under: v ? 20 : 30,
      fit: (w, h) => (v ? Math.min(w / 352, Math.max(1.6, h / 600)) : Math.min(w / 900, Math.max(1.2, h / 566))),
    },
  },
  straight: () => fromLink.length >= 2,
  landed: () => { if (answer) cable(0); },
  leaving: async () => hear(false, true),
});
narrow.addEventListener('change', () => location.reload()); // the other one is another amp

// From a songbook sheet: ?q=Neil Young – Southern Man shows that song's answer, asking for it if
// it isn't in Recent yet. The query is dropped from the address so a reload doesn't ask again.
if (fromLink.length >= 2) {
  history.replaceState(null, '', location.pathname);
  const r = state.recent.find((x) => x.q.toLowerCase() === fromLink.toLowerCase());
  if (r) showRecent(r);
  else {
    input.value = fromLink;
    if (WORKER_URL) form.requestSubmit();
  }
}

// For checks from the console or playwright-cli.
window.toneLab = {
  render,
  amp,
  answer: () => answer,
  clean,
  state: () => state,
  // What a send would do, without a unit: the GP-200's SysEx messages and the Mustang's plan.
  dryRun: () => ({ gp200: gp200.messages(gp200.plan(answer.gp200.chain)), mustang: mustang.plan(answer.mustang.blocks) }),
};
