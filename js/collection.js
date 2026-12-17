// Collection (collection/): Ben's gear and records, from the collection Worker
// (workers/collection/). Visitors see what is marked public. After signing in,
// everything is editable here: gear with its maintenance log and known problems,
// and records (vinyl and CD). The Worker validates every field again; everything
// it returns goes into the page through textContent. The Albums view lays each artist's
// discography out as a sticker album: owned albums show their cover, missing ones an
// empty numbered slot. Discographies come from MusicBrainz, looked up from this browser
// (MusicBrainz, like Discogs, throttles the Worker's shared Cloudflare IPs) and stored
// by the Worker; covers come from the Cover Art Archive.

import { artistKey, bare, findGroup, kind, leadOf, mainArtist, plain, yearOf } from '../workers/collection/match.js?v=20261217c';
import { fromSearch } from '../workers/collection/discogs.js?v=20261217b';

const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const WORKER_URL = LOCAL ? 'http://127.0.0.1:8787' : 'https://benvoet-collection.voetben.workers.dev';
const TOKEN_KEY = 'benvoet.collection.token';

const CATEGORIES = [
  ['guitar', 'Guitar', 'Guitars'],
  ['bass', 'Bass', 'Basses'],
  ['amp', 'Amp', 'Amps'],
  ['effects', 'Effects', 'Effects'],
  ['synth', 'Synth', 'Synths'],
  ['other', 'Other', 'Other'],
];
const MAINT_TYPES = [
  ['strings', 'Strings'], ['setup', 'Setup'], ['cleaning', 'Cleaning'], ['frets', 'Frets'],
  ['electronics', 'Electronics'], ['tubes', 'Tubes'], ['repair', 'Repair'], ['other', 'Other'],
];
const SEVERITY = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];
const FORMATS = [['vinyl', 'Vinyl'], ['cd', 'CD']];
const GRADES = [['', '—'], ...['M', 'NM', 'VG+', 'VG', 'G+', 'G', 'F', 'P'].map((g) => [g, g])];

// The edit form of each table: [field, label, kind, options]. Field names match the Worker.
const FORMS = {
  gear: [
    ['category', 'Type', 'select', CATEGORIES],
    ['make', 'Make', 'text', { required: true, maxlength: 80 }],
    ['model', 'Model', 'text', { required: true, maxlength: 120 }],
    ['year', 'Year', 'number', { min: 1900, max: 2100 }],
    ['finish', 'Finish', 'text', { maxlength: 80 }],
    ['serial', 'Serial number', 'text', { maxlength: 60 }],
    ['strings', 'Strings', 'text', { maxlength: 120, placeholder: 'Brand and gauge' }],
    ['tuning', 'Tuning', 'text', { maxlength: 60, placeholder: 'E standard' }],
    ['notes', 'Notes', 'textarea', { maxlength: 2000 }],
    ['is_public', 'Show on the site', 'check'],
  ],
  maintenance: [
    ['date', 'Date', 'date', { required: true }],
    ['type', 'What', 'select', MAINT_TYPES],
    ['notes', 'Notes', 'text', { maxlength: 2000, placeholder: 'Gauge, parts, who did it…' }],
    ['cost', 'Cost (€)', 'number', { min: 0, max: 100000, step: 0.01 }],
  ],
  issue: [
    ['title', 'Problem', 'text', { required: true, maxlength: 120, placeholder: 'Scratchy volume pot' }],
    ['severity', 'How bad', 'select', SEVERITY],
    ['opened', 'Noticed', 'date'],
    ['notes', 'Notes', 'textarea', { maxlength: 2000 }],
  ],
  record: [
    ['artist', 'Artist', 'text', { required: true, maxlength: 200, list: 'artists' }],
    ['title', 'Title', 'text', { required: true, maxlength: 200 }],
    ['format', 'Format', 'select', FORMATS],
    ['year', 'Released', 'number', { min: 1900, max: 2100 }],
    ['pressing_year', 'This pressing', 'number', { min: 1900, max: 2100 }],
    ['label', 'Label', 'text', { maxlength: 120 }],
    ['catno', 'Catalogue no.', 'text', { maxlength: 60 }],
    ['barcode', 'Barcode', 'text', { maxlength: 20, inputmode: 'numeric' }],
    ['genre', 'Genre', 'text', { maxlength: 60, list: 'genres' }],
    ['condition', 'Condition', 'select', GRADES],
    ['notes', 'Notes', 'textarea', { maxlength: 2000 }],
    ['is_public', 'Show on the site', 'check'],
  ],
};

const $ = (id) => document.getElementById(id);
const data = { gear: [], maintenance: [], issue: [], record: [], discography: [] };
let token = readToken();
let owner = false;
let loadFailed = false; // keeps the empty-list lines hidden when the Worker is unreachable
let openGear = null; // the gear item whose details are open
const filters = { artist: '', format: '', q: '' };
const PREFS_KEY = 'benvoet.collection.prefs';
const KINDS = [['studio', 'Studio albums'], ['live', 'Live'], ['compilation', 'Compilations'], ['ep', 'EPs'],
  ['soundtrack', 'Soundtracks'], ['other', 'Other']];
const prefs = readPrefs(); // { view: 'list' | 'albums', kinds: ['studio', …] }

// ── Small helpers ──────────────────────────────────────────────────────

function readToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

function readPrefs() {
  const prefs = { view: 'list', kinds: ['studio'] };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    if (saved.view === 'albums') prefs.view = 'albums';
    if (Array.isArray(saved.kinds)) prefs.kinds = saved.kinds.filter((k) => KINDS.some(([v]) => v === k));
  } catch { /* defaults */ }
  return prefs;
}

function writePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* not kept */ }
}

function writeToken(t) {
  token = t;
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* private mode: signed in for this tab only */ }
}

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) node.append(c);
  return node;
}

const today = () => new Date().toISOString().slice(0, 10);
const label = (list, value) => (list.find(([v]) => v === value) || [value, value])[1];
const sortArtist = (a) => a.replace(/^the\s+/i, '').toLocaleLowerCase();
const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const showDate = (iso) => (iso ? dateFmt.format(new Date(`${iso}T12:00:00`)) : '');
const daysSince = (iso) => Math.max(0, Math.round((Date.now() - Date.parse(`${iso}T12:00:00`)) / 86400000));
const live = (rows) => rows.filter((r) => !r.deleted_at);

function setStatus(text) {
  $('status').textContent = text || '';
}

// ── The Worker ─────────────────────────────────────────────────────────

class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `HTTP ${status}`);
    this.status = status;
    this.body = body || {};
  }
}

async function api(method, path, body) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(WORKER_URL + path, { method, headers, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, json);
  return json;
}

function problem(err) {
  if (!(err instanceof ApiError)) return "Can't reach the collection right now. Check the connection and try again.";
  if (err.status === 401) return 'You were signed out. Sign in again to make changes.';
  if (err.status === 400) {
    const f = Object.values(FORMS).flat().find(([name]) => name === err.body.detail);
    return f ? `Check the ${f[1]} field.` : 'Something in the form is off. Check it and try again.';
  }
  return 'The collection had a problem saving that. Try again in a minute.';
}

async function load() {
  setStatus('');
  loadFailed = false;
  try {
    if (token) {
      const all = await api('GET', '/all');
      Object.assign(data, { gear: all.gear, maintenance: all.maintenance, issue: all.issue, record: all.record, discography: all.discography || [] });
      owner = true;
    } else {
      const pub = await api('GET', '/public');
      Object.assign(data, { gear: pub.gear, maintenance: [], issue: [], record: pub.record, discography: pub.discography || [] });
      owner = false;
    }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      writeToken(null);
      return load();
    }
    loadFailed = true;
    setStatus(problem(err));
  }
  render();
}

// Saves a row and puts the saved version in place. Returns an error message or ''.
async function save(table, row) {
  try {
    const saved = await api('PUT', `/${table}/${row.id}`, row);
    const i = data[table].findIndex((r) => r.id === saved.id);
    if (i >= 0) data[table][i] = saved;
    else data[table].push(saved);
    return '';
  } catch (err) {
    if (err.status === 401) signedOut();
    return problem(err);
  }
}

async function remove(table, id) {
  try {
    await api('DELETE', `/${table}/${id}`);
    data[table] = data[table].filter((r) => r.id !== id);
    if (table === 'gear') {
      data.maintenance = data.maintenance.filter((m) => m.gear_id !== id);
      data.issue = data.issue.filter((m) => m.gear_id !== id);
    }
    return '';
  } catch (err) {
    if (err.status === 401) signedOut();
    return problem(err);
  }
}

function signedOut() {
  writeToken(null);
  owner = false;
  setStatus('You were signed out. Sign in again to make changes.');
}

// ── Forms ──────────────────────────────────────────────────────────────

// An inline form for one row. `row` is the existing row or the defaults for a new one.
function form(table, row, { isNew, onDone }) {
  const fields = FORMS[table].map(([name, text, kind, opt]) => {
    const value = row[name] ?? '';
    const id = `f-${table}-${name}-${row.id.slice(0, 8)}`;
    let input;
    if (kind === 'select') {
      input = el('select', { class: 'select', id, name }, opt.map(([v, t]) => el('option', { value: v, text: t })));
      input.value = value || opt[0][0];
    } else if (kind === 'textarea') {
      input = el('textarea', { class: 'input input--area', id, name, rows: 3, ...opt });
      input.value = value;
    } else if (kind === 'check') {
      input = el('input', { type: 'checkbox', id, name, checked: !!value });
      return el('label', { class: 'check' }, input, el('span', { text }));
    } else {
      input = el('input', { class: 'input', id, name, type: kind, autocomplete: 'off', ...opt });
      input.value = value;
    }
    return el('label', { class: `field${kind === 'textarea' ? ' field--wide' : ''}`, for: id },
      el('span', { class: 'field__label', text }), input);
  });

  const msg = el('p', { class: 'msg', role: 'status', 'aria-live': 'polite' });
  const saveBtn = el('button', { class: 'key', type: 'submit', text: isNew ? 'Add' : 'Save' });
  const cancel = el('button', { class: 'chip', type: 'button', text: 'Cancel', onclick: () => onDone(false) });
  let del = null;
  if (!isNew) {
    let armed = 0;
    del = el('button', {
      class: 'chip chip--bad', type: 'button', text: 'Delete',
      onclick: async () => {
        if (Date.now() - armed > 4000) {
          armed = Date.now();
          del.textContent = 'Click again to delete';
          setTimeout(() => { if (del.isConnected) del.textContent = 'Delete'; }, 4000);
          return;
        }
        del.disabled = true;
        const err = await remove(table, row.id);
        if (err) { msg.textContent = err; del.disabled = false; return; }
        onDone(true);
      },
    });
  }

  const f = el('form', { class: 'editor', novalidate: true },
    table === 'gear' ? identifyBar(() => f) : null,
    table === 'record' && isNew ? findBar(() => f) : null,
    el('div', { class: 'editor__fields' }, fields),
    el('div', { class: 'editor__keys' }, saveBtn, cancel, del, msg));

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!f.reportValidity()) return;
    const values = { ...row };
    for (const [name, , kind] of FORMS[table]) {
      const input = f.elements[name];
      if (kind === 'check') values[name] = input.checked;
      else if (kind === 'number') values[name] = input.value === '' ? null : Number(input.value);
      else values[name] = input.value;
    }
    saveBtn.disabled = true;
    msg.textContent = '';
    const err = await save(table, values);
    saveBtn.disabled = false;
    if (err) { msg.textContent = err; return; }
    onDone(true);
  });

  requestAnimationFrame(() => f.querySelector('input:not([type=checkbox]):not([type=file]), select')?.focus());
  return f;
}

// Gear forms: a photo goes to the Worker's /identify (Gemini), whose guess fills the fields.
// Nothing is saved until Add/Save, and the photo isn't kept.
const SURE = { high: 'Sure of it.', medium: 'Fairly sure.', low: 'Not sure.' };

function identifyBar(getForm) {
  const note = el('p', { class: 'identify__note', role: 'status', 'aria-live': 'polite' });
  const file = el('input', { type: 'file', accept: 'image/*', class: 'identify__file', tabindex: -1, 'aria-hidden': 'true' });
  const btn = el('button', { class: 'chip', type: 'button', text: 'Identify from photo', onclick: () => file.click() });
  file.addEventListener('change', async () => {
    const pic = file.files[0];
    file.value = '';
    if (!pic) return;
    btn.disabled = true;
    note.textContent = 'Looking at the photo…';
    try {
      const g = await api('POST', '/identify', { image: await jpegOf(pic) });
      const f = getForm();
      const put = (name, v) => { if (v) f.elements[name].value = v; };
      put('category', g.category);
      put('make', g.make);
      put('model', g.model);
      put('year', g.year);
      put('finish', g.finish);
      note.textContent = g.make || g.model
        ? `${SURE[g.confidence] || ''} ${g.note} Check it, then save.`.trim()
        : g.note || 'No gear recognised in that photo.';
    } catch (err) {
      note.textContent = err.message === 'photo' ? "Couldn't read that photo. Try another one."
        : !(err instanceof ApiError) ? "Can't reach the collection right now. Check the connection and try again."
        : err.status === 401 ? 'You were signed out. Sign in again.'
        : err.body?.error === 'not set up' ? "Photo identification isn't set up yet (the Gemini key, see workers/collection/README.md)."
        : err.status === 429 ? "Gemini's free quota is used up for now. Try again later."
        : "Gemini couldn't answer. Try again, or another photo.";
    }
    btn.disabled = false;
  });
  return el('div', { class: 'identify' }, btn, file, note);
}

// New records: type the album (and the artist if needed), pick it from Discogs' album search,
// and its artist, title, original year and genre fill the form. Discogs is called from this
// browser (it throttles Cloudflare's shared IPs) with the token the Worker hands over.
let discogsToken = null;

async function findAlbums(q, signal) {
  discogsToken ||= (await api('GET', '/discogs')).token;
  const res = await fetch(`https://api.discogs.com/database/search?type=master&per_page=8&q=${encodeURIComponent(q)}`,
    { headers: { Authorization: `Discogs token=${discogsToken}` }, signal });
  if (!res.ok) throw Object.assign(new Error('discogs'), { status: res.status });
  return ((await res.json()).results || []).map(fromSearch).filter(Boolean);
}

function findBar(getForm) {
  const listId = `find-${Math.random().toString(36).slice(2, 8)}`;
  const input = el('input', {
    class: 'input', type: 'search', autocomplete: 'off', enterkeyhint: 'search', spellcheck: 'false',
    placeholder: 'Find the album: title, and the artist if needed', 'aria-label': 'Find the album on Discogs',
    role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': listId,
  });
  const list = el('ul', { class: 'find__list', role: 'listbox', id: listId, 'aria-label': 'Albums on Discogs', hidden: true });
  const note = el('p', { class: 'identify__note', role: 'status', 'aria-live': 'polite' });
  let albums = [];
  let active = -1;
  let timer = 0;
  let pending = null;
  let shownFor = ''; // the text the listed albums were found for

  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };
  const mark = (i) => {
    active = i;
    [...list.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === i)));
    if (i >= 0) {
      input.setAttribute('aria-activedescendant', list.children[i].id);
      list.children[i].scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  };
  const pick = (a) => {
    const f = getForm();
    f.elements.artist.value = a.artist;
    f.elements.title.value = a.title;
    f.elements.year.value = a.year ?? '';
    if (a.genre) f.elements.genre.value = a.genre;
    close();
    input.value = '';
    note.textContent = `${a.artist} – ${a.title}${a.year ? ` (${a.year})` : ''} filled in. Pick the format, then Add.`;
    f.elements.format.focus();
  };
  const show = () => {
    list.replaceChildren(...albums.map((a, i) => el('li', {
      class: 'find__item', role: 'option', id: `${listId}-${i}`, 'aria-selected': 'false',
      onmousedown: (e) => e.preventDefault(), // keeps focus in the box
      onclick: () => pick(a),
    },
    a.thumb ? el('img', { class: 'find__cover', src: a.thumb, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })
      : el('span', { class: 'find__cover' }),
    el('span', { class: 'find__text' },
      el('strong', { text: a.title }),
      el('span', { text: [a.artist, a.year, a.genre].filter(Boolean).join(' · ') })))));
    list.hidden = !albums.length;
    input.setAttribute('aria-expanded', String(!!albums.length));
    active = -1;
  };
  const search = async () => {
    const q = input.value.trim();
    pending?.abort();
    if (q.length < 2) { albums = []; show(); note.textContent = ''; return; }
    const ctl = new AbortController();
    pending = ctl;
    note.textContent = 'Searching Discogs…';
    try {
      albums = await findAlbums(q, ctl.signal);
      if (ctl.signal.aborted) return;
      shownFor = q;
      show();
      note.textContent = albums.length ? '' : 'Nothing on Discogs by that name. Try fewer words, or fill it in below.';
    } catch (err) {
      if (err.name === 'AbortError') return;
      albums = [];
      show();
      note.textContent = err.body?.detail === 'DISCOGS_TOKEN' ? "The Discogs token isn't set up yet (see workers/collection/README.md)."
        : err.status === 401 ? 'You were signed out. Sign in again.'
        : err.status === 429 ? 'Discogs is busy. Wait a few seconds and type again.'
        : err.message === 'discogs' ? `Discogs refused the search (${err.status}).`
        : "Can't reach Discogs right now. Fill it in below.";
    }
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(search, 350);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && albums.length) {
      e.preventDefault();
      if (list.hidden) show();
      mark(Math.min(active + 1, albums.length - 1));
    } else if (e.key === 'ArrowUp' && !list.hidden) {
      e.preventDefault();
      mark(Math.max(active - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault(); // never submits the form from here
      if (!list.hidden && albums.length && shownFor === input.value.trim()) pick(albums[Math.max(active, 0)]);
      else { clearTimeout(timer); search(); }
    } else if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault();
      close();
    }
  });
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.addEventListener('focus', () => { if (albums.length && input.value.trim()) show(); });

  return el('div', { class: 'identify find' }, input, list, note);
}

// A photo as a JPEG of at most 1024 px a side, in base64. Also turns an iPhone's HEIC into JPEG.
async function jpegOf(file, max = 1024) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = el('canvas', { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.7).split(',')[1];
  } catch {
    throw new Error('photo');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Opens a form in `slot` (replacing what's there) and re-renders when it closes.
function openForm(slot, table, row, isNew) {
  slot.replaceChildren(form(table, row, {
    isNew,
    onDone: (changed) => {
      slot.replaceChildren();
      if (changed) render();
    },
  }));
}

// ── Gear ───────────────────────────────────────────────────────────────

function renderGear() {
  const gear = live(data.gear);
  const list = $('gear-list');
  list.replaceChildren();
  $('gear-empty').hidden = loadFailed || gear.length > 0;
  $('n-gear').textContent = gear.length || '';

  for (const [cat, , plural] of CATEGORIES) {
    const items = gear.filter((g) => g.category === cat)
      .sort((a, b) => `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`));
    if (!items.length) continue;
    list.append(el('section', { class: 'group' },
      el('h2', { class: 'group__title' }, plural, el('span', { class: 'group__n', text: items.length })),
      el('ul', { class: 'rows' }, items.map(gearRow))));
  }
}

function gearRow(g) {
  const name = el('span', { class: 'row__name' }, el('b', { text: g.make }), ` ${g.model}`);
  const meta = el('span', { class: 'row__meta', text: [g.year, g.finish].filter(Boolean).join(' · ') });
  if (!owner) return el('li', { class: 'row' }, el('div', { class: 'row__head' }, name, meta));

  const open = openGear === g.id;
  const flags = el('span', { class: 'row__flags' });
  const strings = lastStrings(g.id);
  if (strings) {
    const d = daysSince(strings.date);
    flags.append(el('span', { text: `Strings ${d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`}` }));
  } else if (g.category === 'guitar' || g.category === 'bass') {
    flags.append(el('span', { class: 'faint', text: 'No string change logged' }));
  }
  const problems = live(data.issue).filter((i) => i.gear_id === g.id && i.status === 'open');
  if (problems.length) {
    const bad = problems.some((p) => p.severity === 'high');
    flags.append(el('span', { class: bad ? 'bad' : '', text: `${problems.length} problem${problems.length > 1 ? 's' : ''}` }));
  }
  if (!g.is_public) flags.append(el('span', { class: 'tag', text: 'Private' }));

  const head = el('button', {
    class: 'row__head', type: 'button', 'aria-expanded': String(open), 'aria-controls': `gear-${g.id}`,
    onclick: () => { openGear = open ? null : g.id; renderGear(); },
  }, name, meta, flags);
  return el('li', { class: `row${open ? ' is-open' : ''}` }, head, open ? gearDetail(g) : null);
}

function lastStrings(gearId) {
  return live(data.maintenance)
    .filter((m) => m.gear_id === gearId && m.type === 'strings')
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

function gearDetail(g) {
  const facts = [
    ['Serial number', g.serial], ['Strings', g.strings], ['Tuning', g.tuning], ['Notes', g.notes],
    ['On the site', g.is_public ? 'Yes' : 'No'],
  ].filter(([, v]) => v);
  const editSlot = el('div');
  const body = el('div', { class: 'detail', id: `gear-${g.id}` });

  const info = el('div', { class: 'detail__info' },
    el('dl', { class: 'facts' }, facts.map(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])),
    el('div', { class: 'detail__keys' },
      el('button', { class: 'chip', type: 'button', text: 'Edit', onclick: () => openForm(editSlot, 'gear', g, false) })),
    editSlot);

  body.append(info, logSection(g), issueSection(g));
  return body;
}

function logSection(g) {
  const slot = el('div');
  const entries = live(data.maintenance).filter((m) => m.gear_id === g.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at - a.created_at);
  const add = () => openForm(slot, 'maintenance',
    { id: crypto.randomUUID(), gear_id: g.id, date: today(), type: 'strings' }, true);

  return el('section', { class: 'sub' },
    el('div', { class: 'sub__head' },
      el('h3', { class: 'sub__title', text: 'Maintenance' }),
      el('button', { class: 'chip', type: 'button', text: 'Log work', onclick: add })),
    slot,
    entries.length
      ? el('ol', { class: 'log' }, entries.map((m) => {
        const editSlot = el('div');
        return el('li', { class: 'log__item' },
          el('button', {
            class: 'log__head', type: 'button', onclick: () => openForm(editSlot, 'maintenance', m, false),
          },
          el('time', { datetime: m.date, text: showDate(m.date) }),
          el('b', { text: label(MAINT_TYPES, m.type) }),
          el('span', { class: 'log__notes', text: m.notes || '' }),
          el('span', { class: 'log__cost', text: m.cost ? `€${m.cost}` : '' })),
          editSlot);
      }))
      : el('p', { class: 'empty', text: 'Nothing logged yet.' }));
}

function issueSection(g) {
  const slot = el('div');
  const issues = live(data.issue).filter((i) => i.gear_id === g.id)
    .sort((a, b) => (a.status === b.status ? b.created_at - a.created_at : a.status === 'open' ? -1 : 1));
  const add = () => openForm(slot, 'issue',
    { id: crypto.randomUUID(), gear_id: g.id, status: 'open', severity: 'low', opened: today() }, true);

  const toggle = async (i, btn) => {
    btn.disabled = true;
    const resolved = i.status === 'open';
    const err = await save('issue', { ...i, status: resolved ? 'resolved' : 'open', resolved: resolved ? today() : null });
    if (err) { setStatus(err); btn.disabled = false; return; }
    renderGear();
  };

  return el('section', { class: 'sub' },
    el('div', { class: 'sub__head' },
      el('h3', { class: 'sub__title', text: 'Known problems' }),
      el('button', { class: 'chip', type: 'button', text: 'Add a problem', onclick: add })),
    slot,
    issues.length
      ? el('ul', { class: 'issues' }, issues.map((i) => {
        const editSlot = el('div');
        const fix = el('button', {
          class: 'chip', type: 'button', text: i.status === 'open' ? 'Fixed' : 'Reopen',
          onclick: () => toggle(i, fix),
        });
        return el('li', { class: `issue issue--${i.status}` },
          el('div', { class: 'issue__head' },
            el('span', { class: `sev sev--${i.severity}`, text: label(SEVERITY, i.severity) }),
            el('b', { class: 'issue__title', text: i.title }),
            el('span', {
              class: 'issue__when',
              text: i.status === 'resolved' ? `Fixed ${showDate(i.resolved)}` : i.opened ? `Since ${showDate(i.opened)}` : '',
            }),
            el('span', { class: 'issue__keys' },
              fix,
              el('button', { class: 'chip', type: 'button', text: 'Edit', onclick: () => openForm(editSlot, 'issue', i, false) }))),
          i.notes ? el('p', { class: 'issue__notes', text: i.notes }) : null,
          editSlot);
      }))
      : el('p', { class: 'empty', text: 'No known problems.' }));
}

// ── Records ────────────────────────────────────────────────────────────

// The artist each record is filed under: the discography it's linked to, or else its credit's
// leader when that leader is an artist here on their own ('Neil Young & Crazy Horse' goes under
// Neil Young, 'Simon & Garfunkel' stays whole; see mainArtist in match.js).
function shelfOf() {
  const known = new Map();
  const discos = new Map();
  for (const d of live(data.discography)) {
    known.set(artistKey(d.name), d.name);
    discos.set(d.id, d);
  }
  for (const r of live(data.record)) if (!known.has(artistKey(r.artist))) known.set(artistKey(r.artist), r.artist);
  return (r) => discos.get(r.artist_mbid)?.name || mainArtist(r.artist, known);
}

function renderRecords() {
  const all = live(data.record);
  const shelf = shelfOf();
  $('n-records').textContent = all.length || '';

  // Artist filter and the form's suggestions.
  const byName = (a, b) => sortArtist(a).localeCompare(sortArtist(b));
  const artists = [...new Set(all.map(shelf))].sort(byName);
  if (filters.artist && !artists.includes(filters.artist)) filters.artist = '';
  $('f-artist').replaceChildren(el('option', { value: '', text: 'Every artist' }),
    artists.map((a) => el('option', { value: a, text: a })));
  $('f-artist').value = filters.artist;
  $('artists').replaceChildren(...[...new Set(all.map((r) => r.artist))].sort(byName).map((a) => el('option', { value: a })));
  $('genres').replaceChildren(...[...new Set(all.map((r) => r.genre).filter(Boolean))].sort().map((g) => el('option', { value: g })));

  const q = filters.q.trim().toLocaleLowerCase();
  const shown = all.filter((r) => (!filters.artist || shelf(r) === filters.artist)
    && (!filters.format || r.format === filters.format)
    && (!q || [r.artist, r.title, r.label, r.genre, r.catno].some((v) => v && v.toLocaleLowerCase().includes(q))));

  const vinyl = shown.filter((r) => r.format === 'vinyl').length;
  const artistCount = new Set(shown.map(shelf)).size;
  $('tally').textContent = shown.length
    ? `${shown.length} ${shown.length === 1 ? 'record' : 'records'} · ${vinyl} vinyl · ${shown.length - vinyl} CD · ${artistCount} ${artistCount === 1 ? 'artist' : 'artists'}`
    : '';
  $('record-empty').hidden = loadFailed || shown.length > 0;
  $('record-empty').textContent = all.length ? 'No records match.' : 'No records yet.';

  for (const c of document.querySelectorAll('[data-view]')) c.setAttribute('aria-pressed', String(c.dataset.view === prefs.view));
  const albums = prefs.view === 'albums';
  $('kinds-row').hidden = !albums;
  $('stats').hidden = !albums || !shown.length;
  const list = $('record-list');
  list.replaceChildren();
  if (albums) {
    renderStats(shown);
    renderAlbums(shown, list, shelf);
  } else {
    renderList(shown, list, shelf);
  }
}

function renderList(shown, list, shelf) {
  const byArtist = new Map();
  for (const r of shown) byArtist.set(shelf(r), [...(byArtist.get(shelf(r)) || []), r]);
  for (const artist of [...byArtist.keys()].sort((a, b) => sortArtist(a).localeCompare(sortArtist(b)))) {
    const rows = byArtist.get(artist).sort((a, b) => (a.year || a.pressing_year || 9999) - (b.year || b.pressing_year || 9999) || a.title.localeCompare(b.title));
    list.append(el('section', { class: 'group' },
      el('h2', { class: 'group__title' }, artist, el('span', { class: 'group__n', text: rows.length })),
      el('ul', { class: 'rows' }, rows.map((r) => recordRow(r, artist)))));
  }
}

// ── Albums: a sticker album per artist ─────────────────────────────────

const byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.title.localeCompare(b.title);
const COVER = (id) => `https://coverartarchive.org/release-group/${id}/front-250`;

function renderAlbums(shown, list, shelf) {
  $('kinds').replaceChildren(...KINDS.map(([value, text]) => el('button', {
    class: 'chip', type: 'button', text, 'aria-pressed': String(prefs.kinds.includes(value)),
    onclick: () => {
      prefs.kinds = prefs.kinds.includes(value) ? prefs.kinds.filter((k) => k !== value) : [...prefs.kinds, value];
      writePrefs();
      renderRecords();
    },
  })));

  const discos = new Map(live(data.discography).map((d) => [d.id, d]));
  // A record not linked yet whose artist is looked up already goes in that artist's sheet.
  const named = new Map(live(data.discography).map((d) => [d.name, d]));
  const looked = new Map();
  const rest = [];
  for (const r of shown) {
    const d = r.artist_mbid ? discos.get(r.artist_mbid) : named.get(shelf(r));
    if (d) looked.set(d, [...(looked.get(d) || []), r]);
    else rest.push(r);
  }
  for (const d of [...looked.keys()].sort((a, b) => sortArtist(a.name).localeCompare(sortArtist(b.name)))) {
    list.append(albumSheet(d, looked.get(d)));
  }
  if (rest.length) {
    list.append(el('p', { class: 'note-line', text: owner
      ? 'Not looked up on MusicBrainz yet. Fill in discographies finds their albums.'
      : 'Not in a discography yet:' }));
    renderList(rest, list, shelf);
  }
}

function albumSheet(d, recs) {
  const owned = new Map();
  const loose = [];
  const ids = new Set(d.groups.map((g) => g.id));
  for (const r of recs) {
    // Not linked yet: placed by its title until Fill in discographies (or the picker) links it.
    const id = r.release_group_mbid || (r.artist_mbid ? null : findGroup(r.title, d.groups)?.id);
    if (id && ids.has(id)) owned.set(id, [...(owned.get(id) || []), r]);
    else loose.push(r);
  }
  const on = new Set(prefs.kinds);
  const counted = d.groups.filter((g) => on.has(kind(g)));
  const have = counted.filter((g) => owned.has(g.id)).length;
  // Owned albums of a kind that's switched off still get their slot.
  const slots = d.groups.filter((g) => on.has(kind(g)) || owned.has(g.id)).sort(byDate);
  const what = on.size === 1 && on.has('studio') ? 'studio albums' : 'releases';

  const sheet = el('section', { class: 'group group--albums' },
    el('h2', { class: 'group__title' }, d.name,
      el('span', { class: 'group__n', text: counted.length ? `${have} of ${counted.length} ${what}` : `none of these kinds` })),
    slots.length ? el('ol', { class: 'disco' }, slots.map((g, i) => slot(g, i + 1, owned.get(g.id)))) : null);

  if (loose.length) {
    sheet.append(el('div', { class: 'loose' },
      el('p', { class: 'loose__title', text: loose.length === 1 ? 'Not in the grid' : `${loose.length} not in the grid` }),
      el('ul', { class: 'rows' }, loose.map((r) => linkRow(r, d)))));
  }
  if (owner && owned.size) {
    const fix = el('details', { class: 'fix' }, el('summary', { text: 'Change which album a record is' }));
    fix.addEventListener('toggle', () => {
      if (fix.open && fix.children.length === 1) {
        fix.append(el('ul', { class: 'rows' }, [...owned.values()].flat().sort((a, b) => a.title.localeCompare(b.title)).map((r) => linkRow(r, d))));
      }
    }, { once: false });
    sheet.append(fix);
  }
  return sheet;
}

function slot(g, n, recs) {
  const year = yearOf(g);
  const no = el('span', { class: 'slot__no', text: String(n).padStart(2, '0') });
  const art = el('div', { class: 'slot__art' }, no);
  if (recs) {
    const img = el('img', { src: COVER(g.id), alt: '', loading: 'lazy', decoding: 'async', width: 250, height: 250 });
    img.addEventListener('error', () => { img.remove(); art.classList.add('no-cover'); }, { once: true });
    art.prepend(img);
  }
  const formats = recs ? [...new Set(recs.map((r) => r.format))].sort().reverse() : [];
  return el('li', { class: `slot${recs ? ' is-owned' : ''}`, title: kind(g) === 'studio' ? null : label(KINDS, kind(g)) },
    art,
    el('span', { class: 'slot__title', text: g.title }),
    el('span', { class: 'slot__meta' }, year ? String(year) : '',
      formats.map((f) => el('span', { class: `fmt fmt--${f}`, text: label(FORMATS, f) }))));
}

// A record and, when signed in, the album it belongs to.
function linkRow(r, d) {
  const text = [el('span', { class: 'row__name', text: r.artist === d.name ? r.title : `${r.title} · ${r.artist}` }),
    el('span', { class: `fmt fmt--${r.format}`, text: label(FORMATS, r.format) })];
  if (!owner) return el('li', { class: 'row row--link' }, el('div', { class: 'row__head' }, text));
  const groups = [...d.groups].sort(byDate);
  const select = el('select', { class: 'select', 'aria-label': `Album for ${r.title}` },
    el('option', { value: '', text: 'Not in the discography' }),
    groups.map((g) => el('option', {
      value: g.id,
      text: `${yearOf(g) || '—'} · ${g.title}${kind(g) === 'studio' ? '' : ` (${label(KINDS, kind(g))})`}`,
    })));
  select.value = r.release_group_mbid || '';
  const msg = el('span', { class: 'msg' });
  select.addEventListener('change', async () => {
    const g = groups.find((x) => x.id === select.value);
    select.disabled = true;
    msg.textContent = '';
    try {
      await api('POST', '/link', { links: [{ id: r.id, artist_mbid: d.id, release_group_mbid: g?.id || null, year: yearOf(g) }] });
      Object.assign(r, { artist_mbid: d.id, release_group_mbid: g?.id || null }, yearOf(g) ? { year: yearOf(g) } : {});
      renderRecords();
    } catch (err) {
      if (err.status === 401) signedOut();
      msg.textContent = problem(err);
      select.disabled = false;
    }
  });
  return el('li', { class: 'row row--link' }, el('div', { class: 'row__head' }, text, select, msg));
}

// Counts for what's shown: original release decades, genres, formats.
function renderStats(shown) {
  const count = (keyOf) => {
    const m = new Map();
    for (const r of shown) {
      const k = keyOf(r);
      if (k) m.set(k, (m.get(k) || 0) + 1);
    }
    return m;
  };
  const decades = [...count((r) => (r.year ? `${Math.floor(r.year / 10) * 10}s` : null))].sort((a, b) => a[0].localeCompare(b[0]));
  const genres = [...count((r) => r.genre)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const top = genres.slice(0, 6);
  const others = genres.slice(6).reduce((n, [, v]) => n + v, 0);
  if (others) top.push(['Other genres', others]);
  const formats = FORMATS.map(([v, t]) => [t, shown.filter((r) => r.format === v).length]).filter(([, n]) => n);
  const unknown = shown.filter((r) => !r.year).length;

  const bars = (title, rows, foot) => {
    const max = Math.max(1, ...rows.map(([, n]) => n));
    return el('div', { class: 'stat' },
      el('h3', { class: 'stat__title', text: title }),
      rows.length ? el('ul', { class: 'bars' }, rows.map(([k, n]) => el('li', { class: 'bar' },
        el('span', { class: 'bar__label', text: k }),
        el('span', { class: 'bar__track' }, el('span', { class: 'bar__fill', style: `width: ${(n / max) * 100}%` })),
        el('span', { class: 'bar__n', text: n })))) : el('p', { class: 'faint', text: 'Nothing yet.' }),
      foot ? el('p', { class: 'stat__foot', text: foot }) : null);
  };
  $('stats').replaceChildren(
    bars('Released', decades, unknown ? `${unknown} without an original year yet` : ''),
    bars('Genre', top),
    bars('Format', formats));
}

function recordRow(r, filedUnder) {
  const parts = [
    // Until the discography view fills the original year, an imported record shows its pressing's.
    el('span', { class: 'row__year', text: r.year || r.pressing_year || '' }),
    el('span', { class: 'row__name', text: r.title }),
    el('span', { class: `fmt fmt--${r.format}`, text: label(FORMATS, r.format) }),
    // The full credit when it's filed under its leader: 'Neil Young & Crazy Horse · Reprise · Rock'.
    el('span', { class: 'row__meta', text: [r.artist !== filedUnder && r.artist, r.label, r.genre].filter(Boolean).join(' · ') }),
  ];
  if (!owner) return el('li', { class: 'row row--record' }, el('div', { class: 'row__head' }, parts));
  if (!r.is_public) parts.push(el('span', { class: 'tag', text: 'Private' }));
  const slot = el('div');
  return el('li', { class: 'row row--record' },
    el('button', { class: 'row__head', type: 'button', onclick: () => openForm(slot, 'record', r, false) }, parts),
    slot);
}

// Imports the Discogs collection one page per request (the Worker's limit), showing progress.
async function importDiscogs() {
  const btn = $('import');
  const msg = $('import-msg');
  btn.disabled = true;
  const total = { added: 0, linked: 0, already: 0, otherFormat: 0 };
  try {
    // Discogs is called from this browser, not from the Worker: Discogs throttles by IP,
    // and Cloudflare's IPs are shared. The Worker hands over the token and saves each page.
    msg.textContent = 'Importing from Discogs…';
    const { token, perPage } = await api('GET', '/discogs');
    const discogs = async (path) => {
      const res = await fetch(`https://api.discogs.com${path}`, { headers: { Authorization: `Discogs token=${token}` } });
      if (!res.ok) throw Object.assign(new Error('discogs'), { status: res.status, body: { error: 'discogs', status: res.status } });
      return res.json();
    };
    const { username } = await discogs('/oauth/identity');
    for (let page = 1, pages = 1; page <= pages; page++) {
      msg.textContent = `Importing from Discogs… page ${page}${pages > 1 ? ` of ${pages}` : ''}`;
      const list = await discogs(`/users/${encodeURIComponent(username)}/collection/folders/0/releases`
        + `?page=${page}&per_page=${perPage}&sort=artist`);
      pages = list.pagination?.pages || 1;
      const r = await api('POST', '/import/discogs', { releases: list.releases || [] });
      for (const k of Object.keys(total)) total[k] += r[k];
    }
    msg.textContent = [
      `Added ${total.added}`,
      total.linked && `linked ${total.linked} you'd typed in`,
      total.already && `${total.already} already here`,
      total.otherFormat && `skipped ${total.otherFormat} that aren't vinyl or CD`,
    ].filter(Boolean).join(', ') + '.';
    await load();
  } catch (err) {
    msg.textContent = err.body?.detail === 'DISCOGS_TOKEN'
      ? 'The Discogs token isn\'t set up yet (see workers/collection/README.md).'
      : err.status === 429 ? 'Discogs is busy. Wait a minute and press Import again; records already imported are skipped.'
        : err.body?.error === 'discogs' ? `Discogs refused the request (${err.body.status}). Check the token.`
          : problem(err);
  }
  btn.disabled = false;
}

// ── Filling in discographies from MusicBrainz ─────────────────────────
// For every artist with records that aren't linked yet: find the artist on MusicBrainz,
// fetch their albums and EPs (official ones: release-group-status=website-default leaves
// out bootlegs), store them through the Worker and link the records. A record imported
// from Discogs names its artist exactly: MusicBrainz knows which of its releases a Discogs
// release is. Others go through MusicBrainz's search, which is busy more often than not
// and turns browsers away first, so it's the fallback; a name that's shared (Nirvana) or
// that matches none of the albums is left for Ben to pick. MusicBrainz allows one request
// a second and sheds load when busy, so a big collection takes a while; it can be stopped,
// and what's done is kept.

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let mbLast = 0;
let mbGap = 1100; // grows when MusicBrainz turns requests away, shrinks again as they get through
let filling = false;
let stopFill = false;
let onRetry = null; // the run says when it tries again while MusicBrainz turns requests away

// Waits, but Stop ends the run at once.
async function pause(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end && !stopFill) await sleep(Math.min(250, end - Date.now()));
  if (stopFill) throw new Error('stopped');
}

// MusicBrainz is busy for minutes at a time, for everyone: the run waits it out (Stop ends it).
async function mb(path, tries = Infinity) {
  for (let attempt = 0; ; attempt++) {
    await pause(mbLast + mbGap - Date.now());
    mbLast = Date.now();
    const res = await fetch(`https://musicbrainz.org/ws/2/${path}&fmt=json`);
    if (res.ok) {
      mbGap = Math.max(1100, mbGap * 0.85);
      return res.json();
    }
    // When it's busy it allows less than a request a second: slow down and try again.
    if ((res.status === 503 || res.status === 429) && attempt < tries) {
      mbGap = Math.min(60000, mbGap * 2);
      onRetry?.(mbGap);
      continue;
    }
    throw Object.assign(new Error('musicbrainz'), { status: res.status });
  }
}

async function mbGroups(artistId) {
  const groups = [];
  for (let offset = 0, total = 1; offset < total; offset += 100) {
    const page = await mb(`release-group?artist=${artistId}&type=album|ep&release-group-status=website-default&limit=100&offset=${offset}`);
    total = page['release-group-count'] || 0;
    const items = page['release-groups'] || [];
    for (const g of items) {
      if (g['primary-type'] !== 'Album' && g['primary-type'] !== 'EP') continue;
      groups.push({ id: g.id, title: g.title, date: g['first-release-date'] || '', type: g['primary-type'], sec: g['secondary-types'] || [] });
    }
    if (!items.length) break;
  }
  return groups;
}

// The MusicBrainz release a Discogs release is, or null. Lookups with includes are the
// first thing MusicBrainz sheds when busy, so these use plain lookups and browses.
async function viaDiscogs(discogsId, tries) {
  try {
    const url = await mb(`url?resource=${encodeURIComponent(`https://www.discogs.com/release/${discogsId}`)}&inc=release-rels`, tries);
    return (url.relations || []).find((x) => x.release)?.release.id || null;
  } catch (err) {
    if (err.status === 404) return null; // MusicBrainz has no link to it
    throw err;
  }
}

// The artist credited on a release; of several, the one the record's credit names first
// (Neil Young for 'Neil Young & Crazy Horse').
async function artistOf(release, credit) {
  const { artists = [] } = await mb(`artist?release=${release}`);
  const lead = artistKey(leadOf(credit) || credit);
  const a = artists.length === 1 ? artists[0] : artists.find((x) => artistKey(x.name) === lead);
  return a ? { id: a.id, name: a.name } : null;
}

async function albumOf(release, tries) {
  const page = await mb(`release-group?release=${release}`, tries);
  return page['release-groups']?.[0]?.id || null;
}

// Artists named like `n`, scored by MusicBrainz.
async function searchArtists(n) {
  const q = encodeURIComponent(`artist:"${n.replace(/["\\]/g, ' ')}"`);
  const found = await mb(`artist?query=${q}&limit=5`);
  return (found.artists || []).filter((a) => a.score >= 70)
    .map((a) => ({ id: a.id, name: a.name, note: a.disambiguation || a.country || '', score: a.score }));
}

// An album found by its title and a loose artist name, and the first artist of its credit
// that the name holds: 'Super Session' by 'Mike Bloomfield Al Kooper' → Mike Bloomfield. Or null.
async function viaAlbum(title, artist) {
  const words = (s) => String(s || '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (!words(title) || !words(artist)) return null;
  const q = encodeURIComponent(`releasegroup:"${words(title)}" AND artist:(${words(artist)})`);
  const found = await mb(`release-group?query=${q}&limit=5`);
  const key = artistKey(artist);
  for (const g of found['release-groups'] || []) {
    if (g.score < 90 || bare(g.title) !== bare(title)) continue;
    const a = (g['artist-credit'] || []).map((c) => c.artist).find((x) => x && key.includes(artistKey(x.name)));
    if (a) return { artist: { id: a.id, name: a.name }, group: g.id };
  }
  return null;
}

// The artist and their albums, with the album of each record that has a Discogs link
// (`exact`, record id → release group); or, when the name is unclear, the candidates.
async function findArtist(name, recs) {
  const exact = new Map();
  let artist = null;
  for (const r of recs.filter((x) => x.discogs_id).slice(0, 3)) {
    const release = await viaDiscogs(r.discogs_id);
    artist = release && await artistOf(release, r.artist);
    if (artist) break;
  }
  if (!artist) {
    // A sure hit whose albums hold one of the records; otherwise the candidates for Ben.
    const byName = async (n) => {
      const cands = await searchArtists(n);
      const [top, next] = cands;
      if (!top || top.score < 100 || (next && next.score >= 90)) return { cands };
      const groups = await mbGroups(top.id);
      return recs.some((r) => findGroup(r.title, groups)) ? { artist: top, groups, exact } : { cands };
    };
    const clean = plain(name);
    let res = await byName(clean);
    if (res.artist) return res;
    // 'Mike Bloomfield / Al Kooper / Stephen Stills' is no artist: Ben picks its leader.
    if (!res.cands.length && leadOf(clean)) res = { cands: await searchArtists(leadOf(clean)) };
    // No sure artist by that name (Nirvana, 'Mike Bloomfield Al Kooper'): the album decides,
    // else Ben picks from the candidates, else Gemini's names are tried.
    let album = await viaAlbum(plain(recs[0].title), clean);
    if (!album && res.cands.length) return res;
    if (!album) {
      const hint = await api('POST', '/artist-hint', { artist: name, titles: recs.slice(0, 5).map((r) => r.title) }).catch(() => null);
      if (!hint?.artist) return { cands: [] };
      album = hint.album ? await viaAlbum(hint.album, hint.artist) : null;
      if (!album) return byName(hint.artist);
    }
    artist = album.artist;
    exact.set(recs[0].id, album.group);
  }
  const groups = await mbGroups(artist.id);
  // Imported records whose title isn't an album title: ask MusicBrainz which album they are.
  const ids = new Set(groups.map((g) => g.id));
  // Optional: when MusicBrainz is too busy for it, the record is left for Ben to place.
  for (const r of recs.filter((x) => x.discogs_id && !findGroup(x.title, groups)).slice(0, 10)) {
    try {
      const release = await viaDiscogs(r.discogs_id, 3);
      const group = release && await albumOf(release, 3);
      if (group && ids.has(group)) exact.set(r.id, group);
    } catch (err) {
      if (err.message !== 'musicbrainz') throw err;
    }
  }
  return { artist, groups, exact };
}

// Stores an artist's discography and links these records (filed under that artist) to it.
async function keepDiscography(recs, artist, groups, exact) {
  const d = await api('PUT', `/discography/${artist.id}`, { name: artist.name, groups });
  data.discography = [...data.discography.filter((x) => x.id !== d.id), d];
  return linkByTitle(recs, d, exact);
}

async function linkByTitle(all, d, exact = new Map()) {
  const recs = all.filter((r) => !r.artist_mbid);
  if (!recs.length) return 0;
  const links = recs.map((r) => {
    const g = d.groups.find((x) => x.id === exact.get(r.id)) || findGroup(r.title, d.groups);
    return { id: r.id, artist_mbid: d.id, release_group_mbid: g?.id || null, year: r.year ? null : yearOf(g) };
  });
  for (let i = 0; i < links.length; i += 200) await api('POST', '/link', { links: links.slice(i, i + 200) });
  for (const [i, r] of recs.entries()) {
    const l = links[i];
    Object.assign(r, { artist_mbid: l.artist_mbid, release_group_mbid: l.release_group_mbid }, l.year ? { year: l.year } : {});
  }
  return links.filter((l) => l.release_group_mbid).length;
}

async function fillIn() {
  if (filling) { stopFill = true; return; }
  const msg = $('mb-msg');
  const btn = $('fill-in');
  // Records not linked yet, by the artist they're filed under (collaborations under their leader).
  const shelf = shelfOf();
  const todo = new Map();
  for (const r of live(data.record)) {
    if (!r.artist_mbid && !/^various( artists)?$/i.test(r.artist)) todo.set(shelf(r), [...(todo.get(shelf(r)) || []), r]);
  }
  if (!todo.size) { msg.textContent = 'Every artist is looked up already.'; return; }
  // Artists with a record from Discogs first: they need no search, which is busy most often.
  const order = [...todo].sort(([, x], [, y]) => Number(y.some((r) => r.discogs_id)) - Number(x.some((r) => r.discogs_id)));
  // An artist already looked up needs no MusicBrainz request.
  const known = new Map(live(data.discography).map((d) => [d.name, d.id]));
  const discos = new Set(known.values());
  for (const r of live(data.record)) if (r.artist_mbid && discos.has(r.artist_mbid) && !known.has(r.artist)) known.set(r.artist, r.artist_mbid);

  filling = true;
  stopFill = false;
  btn.textContent = 'Stop';
  const picks = [];
  let found = 0;
  let linked = 0;
  let missing = 0;
  let i = 0;
  const summary = (head) => [
    head,
    `Found ${found} ${found === 1 ? 'artist' : 'artists'}, placed ${linked} ${linked === 1 ? 'record' : 'records'} in the grid.`,
    picks.length && `${picks.length} to pick below${missing ? `, ${missing} of them not found by name` : ''}.`,
  ].filter(Boolean).join(' ');
  try {
    for (const [name, recs] of order) {
      if (stopFill) break;
      i++;
      msg.textContent = `Looking up ${i} of ${todo.size}: ${name}…`;
      onRetry = (ms) => { msg.textContent = `Looking up ${i} of ${todo.size}: ${name}… MusicBrainz is busy, trying again in ${Math.round(ms / 1000)} s.`; };
      if (known.has(name)) {
        linked += await linkByTitle(recs, data.discography.find((d) => d.id === known.get(name)));
        continue;
      }
      const res = await findArtist(name, recs);
      if (res.artist) {
        found++;
        linked += await keepDiscography(recs, res.artist, res.groups, res.exact);
      } else {
        // Not found at all: Ben searches for it himself below.
        if (!res.cands.length) missing++;
        picks.push({ name, recs, cands: res.cands });
      }
    }
    msg.textContent = summary(stopFill ? `Stopped after ${i - 1} of ${todo.size}; what's done is kept.` : 'Done.');
  } catch (err) {
    if (err.status === 401) signedOut();
    msg.textContent = err.message === 'stopped' ? summary(`Stopped after ${i - 1} of ${todo.size}; what's done is kept.`)
      : err.message === 'musicbrainz'
      ? `MusicBrainz answered ${err.status}. Press Fill in again later; what's done is kept.`
      : problem(err);
  }
  filling = false;
  stopFill = false; // or the picks' own lookups would stop at once
  onRetry = null;
  btn.textContent = 'Fill in discographies';
  renderPicks(picks);
  renderRecords();
}

// Artists the run couldn't decide on: Ben picks the right one, searches for it by name or
// MusicBrainz link, or leaves it.
const MBID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function renderPicks(picks) {
  const box = $('mb-pick');
  box.replaceChildren(...picks.map(({ name, recs, cands }) => {
    const msg = el('span', { class: 'msg' });
    const busy = (on) => { for (const b of item.querySelectorAll('button, input')) b.disabled = on; };
    const choose = async (a, chip) => {
      busy(true);
      if (chip) chip.textContent = `${a.name} · looking up…`;
      try {
        await keepDiscography(recs, a, await mbGroups(a.id));
        item.remove();
        renderRecords();
      } catch (err) {
        msg.textContent = err.message === 'musicbrainz' ? 'MusicBrainz is busy. Try again in a minute.' : problem(err);
        busy(false);
      }
    };
    const chip = (a) => el('button', {
      class: 'chip', type: 'button', text: a.note ? `${a.name} · ${a.note}` : a.name,
      onclick: (e) => choose(a, e.currentTarget),
    });
    const leave = el('button', { class: 'chip', type: 'button', text: 'Leave it', onclick: () => item.remove() });
    const chips = el('div', { class: 'chips' }, cands.map(chip), leave);
    const field = el('input', {
      class: 'input', type: 'search', autocomplete: 'off', enterkeyhint: 'search', spellcheck: 'false',
      placeholder: 'Artist name or MusicBrainz link', 'aria-label': `Find ${name} on MusicBrainz`,
    });
    const find = el('form', {
      class: 'pick__find',
      onsubmit: async (e) => {
        e.preventDefault();
        const v = field.value.trim();
        if (!v) return;
        msg.textContent = '';
        busy(true);
        try {
          const id = v.match(MBID)?.[0];
          if (id) {
            const a = await mb(`artist/${id.toLowerCase()}?`);
            return await choose({ id: a.id, name: a.name });
          }
          const found = await searchArtists(v);
          chips.replaceChildren(...found.map(chip), leave);
          msg.textContent = found.length ? '' : 'Nothing by that name. Paste the artist\'s MusicBrainz link instead.';
        } catch (err) {
          msg.textContent = err.status === 404 ? 'No MusicBrainz artist at that link.'
            : err.message === 'musicbrainz' ? 'MusicBrainz is busy. Try again in a minute.' : problem(err);
        }
        busy(false);
      },
    }, field, el('button', { class: 'chip', type: 'submit', text: 'Search' }));
    const item = el('div', { class: 'pick' },
      el('p', { class: 'pick__q' }, cands.length ? 'Which ' : 'Who is ', el('b', { text: name }), '?'),
      chips, find, msg);
    return item;
  }));
}

// ── Page ───────────────────────────────────────────────────────────────

function render() {
  for (const node of document.querySelectorAll('[data-owner]')) node.hidden = !owner;
  $('sign-in').hidden = owner;
  $('signed-in').hidden = !owner;
  if (owner) $('login').hidden = true;
  renderGear();
  renderRecords();
}

function selectTab(name, focus) {
  for (const tab of document.querySelectorAll('.tab')) {
    const on = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    if (on && focus) tab.focus();
  }
  $('panel-gear').hidden = name !== 'gear';
  $('panel-records').hidden = name !== 'records';
  history.replaceState(null, '', `#${name}`);
}

function wire() {
  document.body.append(el('datalist', { id: 'artists' }), el('datalist', { id: 'genres' }));

  const tabs = [...document.querySelectorAll('.tab')];
  for (const tab of tabs) {
    tab.addEventListener('click', () => selectTab(tab.dataset.tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(tabs.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      selectTab(next.dataset.tab, true);
    });
  }
  const fromHash = () => selectTab(location.hash === '#records' ? 'records' : 'gear');
  fromHash();
  window.addEventListener('hashchange', fromHash);

  $('sign-in').addEventListener('click', () => {
    const show = $('login').hidden;
    $('login').hidden = !show;
    $('sign-in').setAttribute('aria-expanded', String(show));
    if (show) $('password').focus();
  });

  $('login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('login-msg');
    msg.textContent = '';
    $('login-go').disabled = true;
    try {
      const { token: t } = await api('POST', '/login', { password: $('password').value });
      writeToken(t);
      $('password').value = '';
      $('sign-in').setAttribute('aria-expanded', 'false');
      await load();
    } catch (err) {
      msg.textContent = !(err instanceof ApiError) ? problem(err)
        : err.status === 401 ? "That password isn't right."
          : err.status === 429 ? `Too many tries. Wait ${Math.ceil((err.body.retry || 900) / 60)} minutes and try again.`
            : problem(err);
    }
    $('login-go').disabled = false;
  });

  $('sign-out').addEventListener('click', async () => {
    try { await api('POST', '/logout'); } catch { /* the token is dropped here either way */ }
    writeToken(null);
    openGear = null;
    await load();
  });

  $('add-gear').addEventListener('click', () => {
    selectTab('gear');
    openForm($('gear-new'), 'gear', { id: crypto.randomUUID(), category: 'guitar', is_public: 0 }, true);
  });
  $('add-record').addEventListener('click', () => {
    openForm($('record-new'), 'record', {
      id: crypto.randomUUID(), format: 'vinyl', artist: filters.artist, is_public: 1,
    }, true);
  });

  $('import').addEventListener('click', importDiscogs);
  $('fill-in').addEventListener('click', fillIn);
  for (const chip of document.querySelectorAll('[data-view]')) {
    chip.addEventListener('click', () => {
      prefs.view = chip.dataset.view;
      writePrefs();
      renderRecords();
    });
  }

  $('f-artist').addEventListener('change', (e) => { filters.artist = e.target.value; renderRecords(); });
  $('f-q').addEventListener('input', (e) => { filters.q = e.target.value; renderRecords(); });
  for (const chip of document.querySelectorAll('[data-format]')) {
    chip.addEventListener('click', () => {
      filters.format = chip.dataset.format;
      for (const c of document.querySelectorAll('[data-format]')) c.setAttribute('aria-pressed', String(c === chip));
      renderRecords();
    });
  }
}

wire();
load();
