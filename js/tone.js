// Tone Match: ask the Worker (workers/tone/) for Mustang Micro Plus and
// GP-200 settings, then print them as each unit's panel with its knobs.
// Everything from the Worker is model output: it goes in with textContent.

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
const goText = $('go-text');
const status = $('status');
const result = $('result');

let state = load();
let ctrl = null;

// ── Storage ──────────────────────────────────────────────────────────
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE)) || {};
    return { guitar: typeof s.guitar === 'string' ? s.guitar : 'lp', recent: Array.isArray(s.recent) ? s.recent : [] };
  } catch {
    return { guitar: 'lp', recent: [] };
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
    model: text(b.model, 60),
    basedOn: text(b.basedOn, 80),
    sure: b.sure !== false,
    params: list(b.params, 10)
      .map((p) => ({ name: text(p.name, 24), value: text(p.value, 24), max: Number(p.max) }))
      .filter((p) => p.name && p.value),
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
    mustang: { blocks: list(mu.blocks, 5).map(cleanBlock), notes: text(mu.notes, 400) },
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

// A knob turns through 270°, from 7 o'clock to 5 o'clock.
const START = 135;
const SWEEP = 270;
const pt = (deg, r) => {
  const t = (deg * Math.PI) / 180;
  return [(23 + r * Math.cos(t)).toFixed(2), (23 + r * Math.sin(t)).toFixed(2)];
};
const arc = (to, r) => {
  const [x1, y1] = pt(START, r);
  const [x2, y2] = pt(to, r);
  return `M${x1} ${y1}A${r} ${r} 0 ${to - START > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};

function knob(p) {
  const n = parseFloat(p.value.replace(',', '.'));
  const turn = p.max > 0 && /^-?\d+([.,]\d+)?\s*%?$/.test(p.value) && n >= 0 && n <= p.max ? n / p.max : null;
  const k = el('li', turn === null ? 'knob knob--text' : 'knob');
  if (turn !== null) {
    const deg = START + SWEEP * turn;
    const svg = svgEl('svg', { viewBox: '0 0 46 46', 'aria-hidden': 'true' });
    svg.append(svgEl('path', { class: 'knob__track', d: arc(START + SWEEP, 19) }));
    if (turn > 0.005) svg.append(svgEl('path', { class: 'knob__arc', d: arc(deg, 19) }));
    svg.append(svgEl('circle', { class: 'knob__cap', cx: 23, cy: 23, r: 13 }));
    const [x, y] = pt(deg, 11);
    svg.append(svgEl('line', { class: 'knob__ptr', x1: 23, y1: 23, x2: x, y2: y }));
    k.append(svg);
  }
  k.append(el('span', 'knob__val', p.value), el('span', 'knob__name', p.name));
  return k;
}

function block(b) {
  const li = el('li', 'blk');
  li.append(el('span', 'blk__slot', b.slot || '—'));
  const id = el('div');
  const model = el('div', 'blk__model', b.model || b.basedOn || 'Unnamed');
  if (!b.sure) model.append(el('span', 'blk__unsure', 'name unsure'));
  id.append(model);
  if (b.basedOn && b.basedOn !== b.model) id.append(el('div', 'blk__based', `based on ${b.basedOn}`));
  li.append(id);
  if (b.params.length) {
    const ks = el('ul', 'blk__knobs');
    ks.setAttribute('aria-label', 'Settings');
    b.params.forEach((p) => ks.append(knob(p)));
    li.append(ks);
  }
  if (b.note) li.append(el('p', 'blk__note', b.note));
  return li;
}

function rig(id, blocks, notes) {
  const card = $(id);
  const ol = card.querySelector('.rig__blocks');
  ol.replaceChildren(...blocks.map(block));
  if (!blocks.length) ol.append(el('li', 'rig__empty', 'No settings came back for this unit.'));
  const p = card.querySelector('.rig__notes');
  p.textContent = notes;
  p.hidden = !notes;
}

function render(raw, q = '') {
  const d = clean(raw);
  $('r-title').textContent = d.title || q || 'Your tone';
  $('r-sum').textContent = d.summary;
  $('r-sum').hidden = !d.summary;
  const facts = $('r-facts');
  facts.replaceChildren();
  [['On the record', d.reference], ['Guitar', d.guitar]].forEach(([k, v]) => {
    if (v) facts.append(el('dt', null, k), el('dd', null, v));
  });
  facts.hidden = !facts.childElementCount;
  rig('mustang', d.mustang.blocks, d.mustang.notes);
  rig('gp200', d.gp200.chain, d.gp200.notes);
  $('tips').replaceChildren(...d.tips.map((t) => el('li', null, t)));
  result.hidden = false;
  result.classList.remove('is-stale');
  return d;
}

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
      b.addEventListener('click', () => {
        input.value = r.q;
        if (r.guitar in GUITAR_KEYS) guitar.value = r.guitar;
        render(r.data, r.q);
        say('');
        result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      });
      li.append(b);
      return li;
    }),
  );
  $('recent').hidden = !state.recent.length;
}

// ── Asking ───────────────────────────────────────────────────────────
const MESSAGES = {
  400: 'Type a song or a sound, 2 to 200 characters.',
  403: 'The tone service only answers this site.',
  429: 'Gemini’s free quota is used up for now. Try again in a minute, or tomorrow.',
};

async function ask(e) {
  e.preventDefault();
  const q = input.value.trim();
  if (q.length < 2 || !WORKER_URL) return;
  if (ctrl) ctrl.abort();
  ctrl = new AbortController();
  const mine = ctrl;

  state.guitar = guitar.value;
  save();
  go.disabled = true;
  go.classList.add('is-busy');
  goText.textContent = 'Listening…';
  if (!result.hidden) result.classList.add('is-stale');
  const t0 = performance.now();
  const tick = () => say(`Working out the settings… ${Math.round((performance.now() - t0) / 1000)} s`);
  tick();
  const timer = setInterval(tick, 1000);

  try {
    const res = await fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q, guitar: guitar.value }),
      signal: mine.signal,
    });
    if (!res.ok) {
      console.warn('Tone Match:', res.status, await res.text().catch(() => ''));
      const known = MESSAGES[res.status];
      say(known || 'Gemini didn’t give a usable answer.', { error: true, retry: !known });
      return;
    }
    const data = render(await res.json(), q);
    say('');
    state.recent = [{ q, guitar: guitar.value, t: Date.now(), data }, ...state.recent.filter((r) => r.q.toLowerCase() !== q.toLowerCase())].slice(0, 12);
    save();
    drawRecent();
  } catch (err) {
    if (err.name === 'AbortError') return;
    say('Couldn’t reach the tone service. Check your connection.', { error: true, retry: true });
  } finally {
    if (ctrl === mine) {
      clearInterval(timer);
      go.disabled = false;
      go.classList.remove('is-busy');
      goText.textContent = 'Find the tone';
      result.classList.remove('is-stale');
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

form.addEventListener('submit', ask);
drawRecent();
if (state.recent[0]) render(state.recent[0].data, state.recent[0].q);

if (!WORKER_URL) {
  go.disabled = true;
  say('Not connected yet: the tone service goes live once its Worker is set up.');
}

// For checks from the console or playwright-cli.
window.toneLab = { render, clean, state: () => state };
