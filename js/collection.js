// Collection (collection/): Ben's records and gear, from the collection Worker
// (workers/collection/). Visitors see what is marked public. The records are a cover flow
// (springs, momentum, rubber-banding); a record opens in a sheet that grows out of its cover,
// with its artist's studio albums, owned ones with their cover and missing ones empty. Each
// artist gets a stretch of shelf with gaps for the studio albums that aren't there, the years
// are piles of blocks in the covers' colours, and the gear is drawn. Signed in, everything is
// editable: records, gear with its maintenance log and known problems. The Worker validates
// every field again; everything it returns goes into the page through textContent.
// Discographies come from MusicBrainz, looked up from this browser (MusicBrainz, like Discogs,
// throttles the Worker's shared Cloudflare IPs) and stored by the Worker; covers come from the
// Cover Art Archive.

import { artistKey, bare, findGroup, kind, leadOf, mainArtist, plain, yearOf } from '../workers/collection/match.js?v=20261217c';
import { waveIn } from './wave-in.js?v=20261224c';
import { gearArt } from './gear-art.js?v=20261226a';
import { apart, takeApart } from './gear-apart.js?v=20261226a';
import { held, photo, pickUp, turns } from './gear-turn.js?v=20261227c';
import { coverColour, wallOrder } from './cover-colour.js?v=20261224b';
import { createGlobe, globeSpots } from './record-globe.js?v=20261228a';
import { recordDeck } from './record-deck.js?v=20261226a';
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
    ['artist', 'Artist', 'text', { required: true, maxlength: 200, list: 'artist-names' }],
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
const KINDS = [['studio', 'Studio albums'], ['live', 'Live'], ['compilation', 'Compilations'], ['ep', 'EPs'],
  ['soundtrack', 'Soundtracks'], ['other', 'Other']];

// ── Small helpers ──────────────────────────────────────────────────────

function readToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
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
// Shelf order: a person by surname ('Neil Young' under Y), a band by its name without 'The'.
// Nothing says whether a name is a person, so a name of two or three words that starts with a
// common first name counts as one ('Pink Floyd' and 'Dire Straits' don't); add names as needed.
const FIRST_NAMES = new Set(`al alan albert alex alice andy ann anne art arthur barbara ben bill billy bob bobby bonnie
  bruce buddy carl carly carole cat charles charlie chet chris chuck dan daniel dave david dean dolly don donald doug
  eddie elton elvis emmylou eric etta frank fred gene george glen gordon graham gram greg hank harry ian jack jackson
  jackie james jane janis jeff jerry jim jimi jimmy joan joe john johnny joni josh judy karen keith ken kevin kris
  leonard lou lucinda marvin mark mary michael mick mike nancy neil nick nina norah otis patti paul pete peter phil prince randy
  ray richard rick rickie ricky robert robbie rod ron roy ry sam sandy sheryl stephen steve stevie sufjan suzanne
  ted tom tommy tony townes van warren willie`.split(/\s+/));
const sortArtist = (a) => {
  const name = a.replace(/^the\s+/i, '').toLocaleLowerCase().trim();
  const words = name.split(/\s+/);
  if (/[&,=+/]/.test(name) || words.length < 2 || words.length > 3 || !FIRST_NAMES.has(words[0])) return name;
  return `${words.at(-1)} ${words.slice(0, -1).join(' ')}`;
};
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
  const order = CATEGORIES.map(([v]) => v);
  const gear = live(data.gear).sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category)
    || `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`));
  $('gear-empty').hidden = loadFailed || gear.length > 0;
  $('gear-lede').textContent = gear.length
    ? owner ? 'Click a guitar to pick it up or take it apart, or a name for its maintenance log and known problems.' : 'What the records get played along on. Click a guitar to pick it up or take it apart.'
    : '';
  $('gear-list').replaceChildren(...gear.map(gearColumn));
  if (sheetNow?.kind === 'gear') {
    const g = live(data.gear).find((x) => x.id === sheetNow.id);
    if (g) fillGearSheet(g);
    else closeSheet();
  }
}

function gearColumn(g) {
  const long = g.category === 'guitar' || g.category === 'bass';
  const art = long
    ? el('button', { class: 'g__pic', type: 'button', 'aria-label': turns(g) ? `Pick up the ${g.model}` : `Take the ${g.model} apart`, onclick: () => { const apartNow = () => takeApart(g, art.firstElementChild); if (turns(g)) pickUp(g, art.firstElementChild, apartNow); else apartNow(); } })
    : el('div', { class: 'g__pic' });
  const shot = photo(g);
  if (shot) art.append(el('img', { loading: 'lazy', ...shot, alt: '', decoding: 'async', onerror: () => { art.innerHTML = gearArt(g); } }));
  else art.innerHTML = gearArt(g); // our own drawing (js/gear-art.js), none of the row's text in it
  const body = [
    el('h3', { text: g.model }),
    el('p', { class: 'g__facts', text: [g.make, g.year, g.finish].filter(Boolean).join(', ') }),
  ];
  const cls = `g${long ? ' g--long' : ''}`;
  if (!owner) return el('div', { class: cls }, art, body);

  const flags = [];
  const strings = lastStrings(g.id);
  if (strings) {
    const d = daysSince(strings.date);
    flags.push(el('span', { class: 'flag', text: `Strings ${d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`}` }));
  } else if (long) {
    flags.push(el('span', { class: 'flag', text: 'No string change logged' }));
  }
  const problems = live(data.issue).filter((i) => i.gear_id === g.id && i.status === 'open');
  if (problems.length) {
    const bad = problems.some((p) => p.severity === 'high');
    flags.push(el('span', { class: `flag${bad ? ' flag--bad' : ''}`, text: `${problems.length} problem${problems.length > 1 ? 's' : ''}` }));
  }
  if (!g.is_public) flags.push(el('span', { class: 'flag', text: 'Private' }));
  const text = [body, flags.length ? el('div', { class: 'g__flags' }, flags) : null];
  const log = (e) => openGearSheet(g, e.currentTarget);
  // A guitar's drawing comes apart, so its log opens from the name under it.
  return long
    ? el('div', { class: cls }, art, el('button', { class: 'g__log', type: 'button', onclick: log }, text))
    : el('button', { class: cls, type: 'button', onclick: log }, art, text);
}

function lastStrings(gearId) {
  return live(data.maintenance)
    .filter((m) => m.gear_id === gearId && m.type === 'strings')
    .sort((a, b) => b.date.localeCompare(a.date))[0];
}

function openGearSheet(g, from) {
  showSheet({ kind: 'gear', id: g.id }, from, true);
  fillGearSheet(g);
}

function fillGearSheet(g) {
  const facts = [
    ['Type', label(CATEGORIES, g.category)], ['Year', g.year], ['Finish', g.finish], ['Serial number', g.serial],
    ['Strings', g.strings], ['Tuning', g.tuning], ['On the site', g.is_public ? 'Yes' : 'No'],
  ].filter(([, v]) => v);
  const editSlot = el('div');
  $('sheet-body').replaceChildren(
    el('h2', { class: 'sheet__h', id: 'sheet-title', text: `${g.make} ${g.model}` }),
    el('p', { class: 'sheet__sub', text: label(CATEGORIES, g.category) }),
    el('dl', { class: 'facts' },
      facts.map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: String(v) }))),
      g.notes ? el('div', { class: 'facts__wide' }, el('dt', { text: 'Notes' }), el('dd', { text: g.notes })) : null),
    el('div', { class: 'detail__keys' },
      el('button', { class: 'pill pill--quiet', type: 'button', text: 'Edit', onclick: () => openForm(editSlot, 'gear', g, false) })),
    editSlot,
    logSection(g),
    issueSection(g));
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

const byDate = (a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.title.localeCompare(b.title);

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

// ── Motion ─────────────────────────────────────────────────────────────
// Springs in Apple's terms (damping ratio and response, in seconds), stepped on rAF so any of
// them can be caught mid-flight and retargeted from where it is, at the speed it has.

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function spring(from, to, { v = 0, response = 0.4, damping = 1, onUpdate, onDone }) {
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
      onUpdate(to, 0);
      onDone?.();
      return;
    }
    onUpdate(x, vel);
    id = requestAnimationFrame(step);
  };
  if (reduce) {
    onUpdate(to, 0);
    onDone?.();
    return { stop() {}, v: 0 };
  }
  id = requestAnimationFrame(step);
  return { stop() { cancelAnimationFrame(id); }, get v() { return vel; } };
}

const project = (v, d = 0.998) => (v / 1000) * d / (1 - d); // where a flick comes to rest
const rubber = (o, dim, c = 0.55) => (o * dim * c) / (dim + c * Math.abs(o));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ── Records: the cover flow ────────────────────────────────────────────

// Through the Worker, which keeps the Cover Art Archive's images in KV (the archive takes 1–3 s a cover).
const COVER = (id, size = 250) => `${WORKER_URL}/cover/${id}/${size}`;
const yearOfRecord = (r) => r.year || r.pressing_year || null;
const flow = $('flow');
const covers = new Map(); // record id → its cover element, kept across renders
let shelf = () => '';
let order = []; // the records in the flow, in shelf order
let pos = 0; // the flow's position, in records (fractional while moving)
let tgt = 0;
let anim = null;
let flowH = 0;
let cw = 0;
let G = 0;
let S = 0;
let shown = -1;
let landed = false;

function shelfOrder(records) {
  return records.sort((a, b) => sortArtist(shelf(a)).localeCompare(sortArtist(shelf(b)))
    || (yearOfRecord(a) || 9999) - (yearOfRecord(b) || 9999) || a.title.localeCompare(b.title));
}

function matches(r, q) {
  return !q || [r.artist, shelf(r), r.title, r.label, r.genre, r.catno, String(yearOfRecord(r) || '')]
    .some((v) => v && v.toLocaleLowerCase().includes(q));
}

function renderRecords() {
  shelf = shelfOf();
  const all = live(data.record);
  const byName = (a, b) => sortArtist(a).localeCompare(sortArtist(b));
  $('artist-names').replaceChildren(...[...new Set(all.map((r) => r.artist))].sort(byName).map((a) => el('option', { value: a })));
  $('genres').replaceChildren(...[...new Set(all.map((r) => r.genre).filter(Boolean))].sort().map((g) => el('option', { value: g })));
  renderHero(all);
  renderFlow(all);
  renderArtists(all);
  renderStats(all);
  if (sheetNow?.kind === 'record') {
    const r = all.find((x) => x.id === sheetNow.id);
    if (r) fillRecordSheet(r);
    else closeSheet();
  }
}

function renderHero(all) {
  const artists = new Set(all.map(shelf)).size;
  const years = all.map(yearOfRecord).filter(Boolean).sort((a, b) => a - b);
  const sub = $('hero-sub');
  if (!all.length) {
    sub.textContent = loadFailed ? '' : 'No records yet.';
    return;
  }
  // The middle nine tenths, so one reissue of a 1950s side doesn't stretch the range.
  const lo = years[Math.floor(years.length * 0.05)];
  const hi = years[Math.ceil(years.length * 0.95) - 1];
  const span = !years.length ? '.' : lo === hi ? `, from ${lo}.`
    : `, ${lo === years[0] && hi === years.at(-1) ? '' : 'almost all '}from ${lo} to ${hi}.`;
  sub.replaceChildren(el('b', { text: `${all.length} ${all.length === 1 ? 'record' : 'records'}` }),
    ` by ${artists} ${artists === 1 ? 'artist' : 'artists'}${span}`);
}

function coverEl(r) {
  const art = el('div', { class: 'c__art' });
  const refl = el('div', { class: 'c__refl', 'aria-hidden': 'true' });
  const node = el('div', { class: 'c', 'data-id': r.id }, art, refl);
  node.paint = () => {
    const placeholder = () => {
      const ph = () => el('div', { class: 'ph' }, el('b', { text: r.title }), el('span', { text: r.artist }));
      art.replaceChildren(ph());
      refl.replaceChildren(ph());
      node.src = null;
    };
    if (!r.release_group_mbid) return placeholder();
    const src = COVER(r.release_group_mbid);
    if (node.src === src) return;
    node.src = src;
    // crossorigin, so the colour wall can read the same download.
    const img = el('img', { crossorigin: 'anonymous', src, alt: '', draggable: 'false', decoding: 'async' });
    img.addEventListener('error', placeholder, { once: true });
    art.replaceChildren(img);
    refl.replaceChildren(el('img', { crossorigin: 'anonymous', src, alt: '', draggable: 'false', decoding: 'async' }));
  };
  node.painted = false;
  return node;
}

let flowIn = false;
function renderFlow(all) {
  const q = $('f-q').value.trim().toLocaleLowerCase();
  const was = order[Math.round(pos)]?.id;
  order = shelfOrder(all.filter((r) => matches(r, q)));
  const keep = new Set(order.map((r) => r.id));
  for (const [id, node] of covers) {
    if (keep.has(id)) continue;
    covers.delete(id);
    // A record the search drops falls out of the flow instead of vanishing.
    if (reduce || node.style.visibility === 'hidden') { node.remove(); continue; }
    node.falling = true;
    node.style.pointerEvents = 'none';
    node.animate([{ translate: '0 0', opacity: 1 }, { translate: '0 60vh', opacity: 0 }], {
      duration: 520, delay: Math.random() * 120, easing: 'cubic-bezier(0.55, 0, 1, 0.45)', fill: 'forwards',
    }).onfinish = () => node.remove();
  }
  order.forEach((r, i) => {
    let node = covers.get(r.id);
    const sig = [r.release_group_mbid, r.title, r.artist].join('|');
    if (node && node.sig !== sig) { node.remove(); node = null; } // edited: draw it again
    if (!node) {
      node = coverEl(r);
      node.sig = sig;
      covers.set(r.id, node);
    }
    node.index = i;
    node.classList.toggle('is-private', owner && !r.is_public);
    if (owner && !r.is_public && !node.querySelector('.c__tag')) node.prepend(el('span', { class: 'c__tag', text: 'Private' }));
    if (!(owner && !r.is_public)) node.querySelector('.c__tag')?.remove();
    flow.append(node); // in shelf order
  });
  // The first time the shelf fills, the records fly in from the right, nearest first. The
  // translate property, so the flow's own transforms stay untouched.
  if (!flowIn && order.length && !reduce) {
    flowIn = true;
    for (const node of covers.values()) {
      if (node.index > 12) continue;
      node.animate([{ translate: '80vw 0', opacity: 0 }, { translate: '0 0', opacity: 1 }], {
        duration: 1100, delay: 120 + node.index * 70, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards',
      });
    }
  }

  const n = order.length;
  const i = order.findIndex((r) => r.id === was);
  if (i >= 0) pos = tgt = i;
  else pos = tgt = clamp(Math.round(pos), 0, Math.max(0, n - 1));
  anim?.stop();
  shown = -1;
  flow.hidden = !n;
  $('scrub').hidden = n < 2;
  $('hint').hidden = !n;
  $('view').hidden = all.length < 2;
  measure();
  if (wallOn || w) relayWall();
  else draw();
  if (!n) {
    $('cap-t').textContent = q ? 'Nothing on the shelf matches.' : loadFailed ? "Can't reach the collection right now." : all.length ? '' : 'No records yet.';
    $('cap-a').textContent = q ? `Nothing by that artist, title, label or genre: “${$('f-q').value.trim()}”.` : loadFailed ? 'Check the connection and try again.' : '';
  }
  $('retry').hidden = !loadFailed;
  ticks();

  // The first time: the shelf sweeps in and comes to rest in the middle.
  if (n && !landed) {
    landed = true;
    const end = Math.floor(n / 2);
    pos = Math.max(0, end - 14);
    tgt = end;
    draw();
    setTimeout(() => settle(0, end), 200);
  }
}

function measure() {
  const grown = flow.style.height; // the wall's; the covers are sized by the flow's own height
  flow.style.height = '';
  flowH = flow.clientHeight;
  flow.style.height = grown;
  cw = Math.round(flowH * 0.6);
  G = cw * 0.66;
  S = cw * 0.2;
  flow.style.setProperty('--cw', `${cw}px`);
  flow.style.setProperty('--ct', `${flowH * 0.06}px`);
}

function draw() {
  if (!S) return;
  const n = order.length;
  const lim = Math.max(5, Math.ceil(flow.clientWidth / 2 / S));
  for (const node of flow.children) {
    if (node.falling) continue;
    const d = node.index - pos;
    const a = Math.abs(d);
    if (a > lim && !w) { node.style.visibility = 'hidden'; continue; }
    if (!node.painted && (w || a < lim + 1)) { node.painted = true; node.paint(); }
    node.style.visibility = node.hiddenForSheet ? 'hidden' : '';
    const s = Math.sign(d);
    const m = Math.min(a, 1);
    const x = a < 1 ? d * G : s * (G + (Math.min(a, lim) - 1) * S);
    if (w) { drawTile(node, x, -m * 180, -s * m * 64, a > lim ? 0 : a > lim - 1 ? lim - a : 1, 1000 - Math.round(Math.min(a, 99) * 10)); continue; }
    node.style.transform = `translate3d(${x}px, 0, ${-m * 180}px) rotateY(${-s * m * 64}deg)`;
    node.style.zIndex = 1000 - Math.round(a * 10);
    node.style.opacity = a > lim - 1 ? Math.max(0, lim - a) : 1;
  }
  if (w) flow.style.height = `${flowH + (wallH + (globeH - wallH) * clamp(b, 0, 1) - flowH) * w}px`;
  const idx = clamp(Math.round(pos), 0, n - 1);
  if (n && idx !== shown && !wallOn) {
    shown = idx;
    caption(order[idx]);
  }
  const f = n > 1 ? clamp(pos / (n - 1), 0, 1) : 0;
  $('scrub-knob').style.left = `${f * 100}%`;
  $('scrub-fill').style.width = `${f * 100}%`;
}

function caption(r) {
  $('cap-t').textContent = r.title;
  $('cap-a').textContent = [r.artist, yearOfRecord(r)].filter(Boolean).join(', ');
  const cap = $('cap');
  for (const a of cap.getAnimations()) a.cancel();
  if (!reduce) cap.animate([{ opacity: 0.35, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
}

// Comes to rest on `target`, or where a flick at `v` (records a second) would carry it.
function settle(v = 0, target) {
  anim?.stop();
  const n = order.length;
  if (!n) return;
  // A flick carries at most a dozen records, however hard it is.
  const t = clamp(target ?? Math.round(pos + clamp(project(v * S) / S, -12, 12)), 0, n - 1);
  v = clamp(v, -40, 40);
  tgt = t;
  anim = spring(pos, t, { v, response: 0.42, damping: Math.abs(v) > 2 ? 0.82 : 1, onUpdate: (x) => { pos = x; draw(); } });
}

// Goes to a record, keeping the speed the flow already has (a held arrow key glides).
function goTo(i) {
  settle(anim?.v || 0, i);
}

// The scrubber's labels: the artists with the most records, where there's room for them.
function ticks() {
  const sc = $('scrub');
  for (const t of sc.querySelectorAll('.scrub__tick')) t.remove();
  const n = order.length;
  const width = sc.clientWidth;
  if (n < 2 || !width) return;
  const first = new Map();
  const count = new Map();
  order.forEach((r, i) => {
    const a = shelf(r);
    if (!first.has(a)) first.set(a, i);
    count.set(a, (count.get(a) || 0) + 1);
  });
  const placed = [];
  const short = (a) => {
    const name = a.replace(/^the\s+/i, '');
    return name.length > 14 && name.includes(' ') ? name.split(/\s+/).map((w) => w[0]).join('').toUpperCase() : name;
  };
  for (const a of [...count.keys()].sort((x, y) => count.get(y) - count.get(x)).slice(0, 10)) {
    const x = (first.get(a) / (n - 1)) * width;
    const text = short(a);
    const half = text.length * 3.4 + 10;
    if (x - half < -20 || x + half > width + 20) continue;
    if (placed.some((p) => Math.abs(p.x - x) < p.half + half)) continue;
    placed.push({ x, half });
    sc.append(el('span', { class: 'scrub__tick', style: `left: ${(x / width) * 100}%`, text }));
  }
}

function wireFlow() {
  let drag = null;
  // The flow leans slightly toward the cursor: the view's vanishing point follows it.
  if (!reduce && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    flow.addEventListener('pointermove', (e) => {
      if (ball) return;
      const r = flow.getBoundingClientRect();
      flow.style.perspectiveOrigin = `${(35 + 30 * (e.clientX - r.left) / r.width).toFixed(1)}% ${(35 + 30 * (e.clientY - r.top) / r.height).toFixed(1)}%`;
    });
    flow.addEventListener('pointerleave', () => { flow.style.perspectiveOrigin = ''; });
  }
  flow.addEventListener('pointerdown', (e) => {
    flow.classList.add('is-pointer');
    if (e.button > 0 || wallOn) return;
    anim?.stop();
    flow.setPointerCapture(e.pointerId);
    drag = { x0: e.clientX, p0: pos, hist: [[e.clientX, e.timeStamp]], moved: false, target: e.target.closest('.c') };
  });
  flow.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x0;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      flow.classList.add('is-drag');
    }
    const max = order.length - 1;
    let p = drag.p0 - dx / S;
    if (p < 0) p = -rubber(-p * S, flow.clientWidth) / S;
    if (p > max) p = max + rubber((p - max) * S, flow.clientWidth) / S;
    pos = p;
    draw();
    drag.hist.push([e.clientX, e.timeStamp]);
    if (drag.hist.length > 6) drag.hist.shift();
  });
  flow.addEventListener('pointerup', (e) => {
    if (!drag) return;
    flow.classList.remove('is-drag');
    const h = drag.hist;
    const dt = Math.max(1, h.at(-1)[1] - h[0][1]);
    const v = (-(h.at(-1)[0] - h[0][0]) / dt) * 1000 / S; // records a second
    const { moved, target } = drag;
    drag = null;
    if (!moved && target) {
      if (target.index === Math.round(pos)) openRecord(order[target.index], target);
      else goTo(target.index);
      return;
    }
    // A flick stopped before letting go carries no speed.
    settle(e.timeStamp - h.at(-1)[1] > 80 ? 0 : v);
  });
  flow.addEventListener('pointercancel', () => {
    if (!drag) return;
    drag = null;
    flow.classList.remove('is-drag');
    settle();
  });
  let wheelT = 0;
  flow.addEventListener('wheel', (e) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!d || !order.length || wallOn) return;
    e.preventDefault();
    anim?.stop();
    pos = clamp(pos + (d / S) * 0.6, -0.3, order.length - 0.7);
    draw();
    clearTimeout(wheelT);
    wheelT = setTimeout(() => settle(), 90);
  }, { passive: false });
  flow.addEventListener('keydown', (e) => {
    flow.classList.remove('is-pointer');
    const n = order.length;
    if (!n) return;
    if (wallOn) { wallKey(e); return; }
    const step = { ArrowRight: 1, ArrowLeft: -1, PageDown: 5, PageUp: -5 }[e.key];
    if (step) {
      e.preventDefault();
      goTo(clamp(tgt + step, 0, n - 1));
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      goTo(e.key === 'Home' ? 0 : n - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const i = clamp(Math.round(pos), 0, n - 1);
      openRecord(order[i], covers.get(order[i].id));
    }
  });

  const sc = $('scrub');
  let scrubbing = false;
  const at = (x) => {
    const r = sc.getBoundingClientRect();
    return clamp((x - r.left) / r.width, 0, 1) * (order.length - 1);
  };
  sc.addEventListener('pointerdown', (e) => {
    scrubbing = true;
    sc.setPointerCapture(e.pointerId);
    anim?.stop();
    pos = at(e.clientX);
    draw();
  });
  sc.addEventListener('pointermove', (e) => {
    if (!scrubbing) return;
    pos = at(e.clientX);
    draw();
  });
  const done = () => {
    if (!scrubbing) return;
    scrubbing = false;
    settle();
  };
  sc.addEventListener('pointerup', done);
  sc.addEventListener('pointercancel', done);

  let resizeT = 0;
  let width = innerWidth;
  addEventListener('resize', () => {
    // A phone's address bar coming and going while you scroll down the wall changes nothing in it.
    if (w && !lines.wide && innerWidth === width) return;
    width = innerWidth;
    measure();
    if (wallOn) layWall();
    draw();
    clearTimeout(resizeT);
    resizeT = setTimeout(ticks, 150);
  });
}

// ── The colour wall ────────────────────────────────────────────────────
// The same covers, flown out of the flow into one wall from red round to black. w goes from 0
// (the flow) to 1 (the wall) on one spring, so it can be turned back halfway; draw() places
// every cover between its two spots. Picking one folds the wall with that record in front.

let wallOn = false;
let w = 0;
let wAnim = null;
let wallH = 0;
let tiles = []; // the records in wall order
let tile = 0; // px
let lines = { starts: [], wide: true }; // where each line of covers starts, and whether they're columns
let cur = -1; // the tile pointed at
let ball = false; // the wall is bent into a globe (js/record-globe.js), b says how far
let b = 0;
let bAnim = null;
let globeH = 0;
let round = []; // the records in the globe's order
const globe = createGlobe(flow, {
  reduce,
  draw: () => draw(),
  ready: () => ball && b > 0.9,
  picked: (i) => (i >= 0 ? caption(round[i]) : point(-1)),
  open: (i) => openRecord(round[i], covers.get(round[i].id)),
});
const colours = new Map(); // release group → its colour
const reading = new Map(); // release group → the promise of it
const PAPER = { h: null, l: 0.91 }; // a record without a cover
const colourOf = (r) => colours.get(r.release_group_mbid) || PAPER;

const readColours = (records) => Promise.all(records.map(({ release_group_mbid: id }) => {
  if (!id) return null;
  if (!reading.has(id)) {
    reading.set(id, (async () => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = COVER(id);
      try {
        await img.decode();
        const N = 32;
        const g = el('canvas', { width: N, height: N }).getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, N, N);
        colours.set(id, coverColour(g.getImageData(0, 0, N, N).data));
      } catch { /* no cover: it hangs with the paper ones */ }
    })());
  }
  return reading.get(id);
}));

// Works out the tiles: on a wide window the whole wall fits the screen and the colours run left
// to right; on a tall one they run down the page.
function layWall() {
  const n = order.length;
  const W = flow.clientWidth;
  const top = flow.offsetTop - $('view').offsetTop;
  const room = innerHeight - 52 - 12 - top - 60; // the bar, the switch and the caption's strip
  const max = Math.min(cw, 220);
  const wide = W > innerHeight;
  let cols = Math.min(n, Math.max(Math.ceil(W / max), Math.floor(W / 72))); // on a phone, tiles a thumb can hit
  let rows = Math.ceil(n / cols);
  if (wide) {
    // The most rows that fit, as long as they still fill the width; more on a low window, so
    // the tiles stay large enough to hit.
    rows = 1;
    for (let r = 2; r <= n; r++) {
      const size = W / Math.ceil(n / r);
      if (size > max || (r * size > room && W / Math.ceil(n / rows) >= 56)) break;
      rows = r;
    }
    cols = Math.ceil(n / rows);
  }
  tile = Math.min(max, W / cols);
  // Columns share what's missing from the bottom row, so none is left with a single cover.
  const lengths = wide ? Array.from({ length: cols }, (_, c) => Math.floor(n / cols) + (c < n % cols ? 1 : 0))
    : Array.from({ length: rows }, (_, r) => Math.min(cols, n - r * cols));
  const starts = lengths.map((_, k) => lengths.slice(0, k).reduce((a, b) => a + b, 0));
  lines = { starts, wide };
  tiles = wallOrder(order, colourOf, lengths);
  const left = (W - cols * tile) / 2;
  tiles.forEach((r, i) => {
    const node = covers.get(r.id);
    const line = starts.findLastIndex((s) => s <= i);
    const [col, row] = wide ? [line, i - starts[line]] : [i - starts[line], line];
    node.wi = i;
    node.wx = left + (col + 0.5) * tile - W / 2;
    node.wy = (row + 0.5) * tile - flowH * 0.06 - cw / 2;
    // A lifted tile grows inward from the wall's edge.
    node.style.setProperty('--o', `${cols > 1 ? (col / (cols - 1)) * 100 : 50}% ${rows > 1 ? (row / (rows - 1)) * 100 : 50}%`);
  });
  wallH = rows * tile;
  // The same records on a globe that fits between the switch and the caption.
  const spots = globeSpots(n);
  const front = round[globe.sel];
  round = wallOrder(order, colourOf, spots.lengths);
  round.forEach((r, i) => { covers.get(r.id).gi = i; });
  globeH = clamp(room, 300, Math.max(320, W * 0.96));
  globe.lay(spots, globeH, flowH * 0.06 + cw / 2);
  if (ball && front && round[globe.sel] !== front) globe.pick(round.indexOf(front));
}

// A cover on its way between the flow (x, z, turn) and its tile; the reds leave first.
function drawTile(node, x, z, turn, alpha, depth) {
  const u = clamp(w * 1.5 - (node.wi / tiles.length) * 0.5, 0, 1);
  const t = u * u * (3 - 2 * u);
  const k = 1 + ((tile - 2) / cw - 1) * t;
  if (b) {
    globe.place(node, node.gi, { x: x + (node.wx - x) * t, y: node.wy * t, z: z * (1 - t), turn: turn * (1 - t), k },
      b, cw, alpha + (1 - alpha) * Math.min(1, t * 4));
    return;
  }
  node.style.visibility = node.hiddenForSheet ? 'hidden' : '';
  node.style.opacity = alpha + (1 - alpha) * Math.min(1, t * 4);
  node.style.zIndex = w === 1 ? 1 : depth;
  node.style.transform = w === 1 ? `translate(${node.wx}px, ${node.wy}px) scale(${k})`
    : `translate3d(${x + (node.wx - x) * t}px, ${node.wy * t}px, ${z * (1 - t)}px) rotateY(${turn * (1 - t)}deg) scale(${k})`;
}

function moveWall(to) {
  wAnim?.stop();
  flow.classList.remove('is-still');
  wAnim = spring(w, to, {
    v: wAnim?.v || 0, response: 0.95, damping: 1,
    onUpdate: (x) => { w = clamp(x, 0, 1); if (w) draw(); },
    onDone: () => {
      flow.classList.toggle('is-still', to === 1 && !ball && !b);
      if (to) return;
      flow.style.height = '';
      document.body.classList.remove('is-wall');
      draw();
      ticks(); // the scrubber had no width while the wall was up
    },
  });
  if (reduce) flow.animate([{ opacity: 0 }, { opacity: 1 }], 250);
}

// Bends the wall into a globe, or flattens it again.
function bend(to) {
  bAnim?.stop();
  flow.classList.remove('is-still');
  flow.style.perspectiveOrigin = '';
  globe.settle(b);
  let pushed = !to;
  bAnim = spring(b, to, {
    v: bAnim?.v || 0, response: to ? 1.25 : 0.85, damping: 1,
    onUpdate: (x) => {
      b = clamp(x, 0, 1);
      if (!pushed && b > 0.9) { pushed = true; globe.push(2.7); } // it comes in from the greens and runs on to the reds
      if (w) draw();
    },
    onDone: () => {
      if (!to && w === 1 && wallOn) flow.classList.add('is-still');
      draw();
    },
  });
}

const wallTop = () => $('view').offsetTop - 52 - 12;

function wallButtons() {
  $('v-shelf').setAttribute('aria-pressed', String(!wallOn));
  $('v-colour').setAttribute('aria-pressed', String(wallOn && !ball));
  $('v-globe').setAttribute('aria-pressed', String(wallOn && ball));
  if (wallOn) flow.removeAttribute('aria-roledescription');
  else flow.setAttribute('aria-roledescription', 'carousel');
  flow.setAttribute('aria-label', ball ? 'Records on a globe. Use the arrow keys to turn it, Enter to open the one in front and Escape to go back to the shelf.'
    : wallOn ? 'Records by colour. Use the arrow keys to browse, Enter to bring one to the front and Escape to go back to the shelf.'
    : 'Records. Use the arrow keys to browse and Enter to open one.');
}

async function openWall(asBall) {
  if (!order.length || (wallOn && ball === asBall)) return;
  ball = asBall;
  document.body.classList.toggle('is-globe', ball);
  if (wallOn) { // from the one to the other
    wallButtons();
    point(-1);
    if (w) {
      bend(ball ? 1 : 0);
      scrollTo({ top: wallTop(), behavior: reduce ? 'auto' : 'smooth' });
    }
    return;
  }
  wallOn = true;
  wallButtons();
  anim?.stop();
  const all = live(data.record);
  const late = readColours(all);
  let done = false;
  late.then(() => { done = true; });
  const slow = setTimeout(() => { if (wallOn) { $('cap-t').textContent = 'Reading the colours…'; $('cap-a').textContent = '\u00a0'; } }, 250);
  await Promise.race([late, sleep(3000)]);
  clearTimeout(slow);
  if (!wallOn) return;
  document.body.classList.add('is-wall');
  measure();
  layWall();
  point(-1);
  if (ball) bend(1);
  moveWall(1);
  scrollTo({ top: wallTop(), behavior: reduce ? 'auto' : 'smooth' });
  if (!done) late.then(() => { if (wallOn) relayWall(); }); // covers that took longer find their place
}

/** Back to the flow, with record r in front if there is one. */
function foldWall(r) {
  if (!wallOn) return;
  wallOn = false;
  ball = false;
  document.body.classList.remove('is-globe');
  wallButtons();
  point(-1);
  if (r) pos = tgt = order.indexOf(r);
  shown = -1;
  if (!w) { draw(); return; }
  // From far down a tall wall: jump up to the flow and hold the tiles where they were on screen.
  const up = scrollY - wallTop();
  if (b) bend(0);
  else if (up > 0) {
    for (const x of tiles) covers.get(x.id).wy -= up;
    scrollTo({ top: wallTop(), behavior: 'instant' });
  }
  draw();
  moveWall(0);
}

// The wall changed while it's up (a search, a late cover): every tile glides to its new place.
function relayWall() {
  if (!order.length) { tiles = []; return; }
  if (order.some((r) => r.release_group_mbid && !reading.has(r.release_group_mbid))) {
    readColours(order).then(() => { if (wallOn) relayWall(); });
  }
  const r = tiles[cur];
  const was = new Map([...covers].map(([id, node]) => [id, node.style.transform]));
  layWall();
  point(r ? tiles.indexOf(r) : -1);
  if (ball && globe.sel < 0 && $('f-q').value.trim()) globe.pick(0); // what you searched for faces you
  if (!w) return;
  draw();
  if (reduce || w < 1) return;
  for (const [id, node] of covers) {
    const from = was.get(id);
    if (from === node.style.transform) continue;
    node.animate(from ? [{ transform: from }, { transform: node.style.transform }] : [{ opacity: 0 }, { opacity: 1 }],
      { duration: 450, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  }
}

// Lifts a tile and names it.
function point(i) {
  if (i === cur && i >= 0) return;
  covers.get(tiles[cur]?.id)?.classList.remove('is-cur');
  flow.querySelector('.is-cur')?.classList.remove('is-cur');
  cur = i;
  if (!wallOn) return;
  if (i >= 0) {
    covers.get(tiles[i].id).classList.add('is-cur');
    caption(tiles[i]);
  } else if (ball && globe.sel >= 0) {
    caption(round[globe.sel]);
  } else if (tiles.length) {
    $('cap-t').textContent = ball ? 'Give it a push, or pick a record' : 'Pick a record to bring it forward';
    $('cap-a').textContent = '';
  }
}

function wallKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); foldWall(); return; }
  if (!ball && (e.key === 'Enter' || e.key === ' ') && cur >= 0) { e.preventDefault(); foldWall(tiles[cur]); return; }
  if (ball) {
    const i = globe.sel;
    if ((e.key === 'Enter' || e.key === ' ') && i >= 0) { e.preventDefault(); openRecord(round[i], covers.get(round[i].id)); return; }
    const by = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!by) return;
    e.preventDefault();
    globe.pick(globe.next(i, ...by));
    return;
  }
  const { starts, wide } = lines;
  const along = { [wide ? 'ArrowDown' : 'ArrowRight']: 1, [wide ? 'ArrowUp' : 'ArrowLeft']: -1 }[e.key];
  const across = { [wide ? 'ArrowRight' : 'ArrowDown']: 1, [wide ? 'ArrowLeft' : 'ArrowUp']: -1 }[e.key];
  if (!along && !across && e.key !== 'Home' && e.key !== 'End') return;
  e.preventDefault();
  const last = tiles.length - 1;
  let to = e.key === 'End' ? last : e.key === 'Home' || cur < 0 ? 0 : cur + (along || 0);
  if (across && cur >= 0) {
    const line = starts.findLastIndex((s) => s <= cur);
    if (!(line + across in starts)) return;
    to = Math.min(starts[line + across] + cur - starts[line], (starts[line + across + 1] ?? tiles.length) - 1);
  }
  if (to < 0 || to > last) return;
  point(to);
  covers.get(tiles[cur].id).scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

function wireWall() {
  $('v-shelf').addEventListener('click', () => foldWall());
  $('v-colour').addEventListener('click', () => openWall(false));
  $('v-globe').addEventListener('click', () => openWall(true));
  // Only someone about to look at it loads every cover.
  for (const type of ['pointerenter', 'focus']) for (const id of ['v-colour', 'v-globe']) $(id).addEventListener(type, () => readColours(live(data.record)));
  // Moves only: covers that fly or scroll under a still mouse aren't pointed at.
  flow.addEventListener('pointermove', (e) => {
    if (!wallOn || w < 1 || e.pointerType !== 'mouse' || e.buttons) return;
    const node = e.target.closest('.c');
    if (node && !node.falling) point(node.wi);
  });
  flow.addEventListener('pointerleave', (e) => { if (wallOn && e.pointerType === 'mouse') point(-1); });
  flow.addEventListener('click', (e) => {
    const node = e.target.closest('.c');
    if (wallOn && !ball && w > 0.8 && node && !node.falling) foldWall(tiles[node.wi]);
  });
}

// ── Artists ────────────────────────────────────────────────────────────

// The discography a shelf artist's records are linked to (or named like), or null.
function discoFinder() {
  const discos = new Map(live(data.discography).map((d) => [d.id, d]));
  const named = new Map(live(data.discography).map((d) => [d.name, d]));
  return (r) => (r.artist_mbid ? discos.get(r.artist_mbid) : named.get(shelf(r))) || null;
}

// Which of a discography's albums these records are: release group id → records, and the rest.
// `all`: every record, so one filed under another artist still counts here when its album is in
// this discography too (a joint album like The Basement Tapes, filed under Dylan, counts for The Band).
function placeIn(d, recs, all = []) {
  const owned = new Map();
  const loose = [];
  const ids = new Set(d.groups.map((g) => g.id));
  for (const r of recs) {
    const id = r.release_group_mbid || (r.artist_mbid ? null : findGroup(r.title, d.groups)?.id);
    if (id && ids.has(id)) owned.set(id, [...(owned.get(id) || []), r]);
    else loose.push(r);
  }
  for (const r of all) {
    if (!recs.includes(r) && ids.has(r.release_group_mbid)) owned.set(r.release_group_mbid, [...(owned.get(r.release_group_mbid) || []), r]);
  }
  return { owned, loose };
}

function artistShelves(all) {
  const discoOf = discoFinder();
  const byArtist = new Map();
  for (const r of all) byArtist.set(shelf(r), [...(byArtist.get(shelf(r)) || []), r]);
  return [...byArtist].map(([name, recs]) => {
    const d = recs.map(discoOf).find(Boolean) || null;
    const mine = d ? recs.filter((r) => discoOf(r) === d) : recs;
    const studio = d ? d.groups.filter((g) => kind(g) === 'studio') : [];
    const { owned } = d ? placeIn(d, mine, all) : { owned: new Map() };
    const missing = studio.filter((g) => !owned.has(g.id));
    // In the order they came out: the records on the shelf, and a gap for each studio album that isn't.
    const row = [
      ...recs.map((r) => ({ r, title: r.title, year: r.year || r.pressing_year || 0 })),
      ...missing.map((g) => ({ title: g.title, year: Number((g.date || '').slice(0, 4)) || 9999 })),
    ].sort((a, b) => a.year - b.year);
    return { name, recs, row, have: studio.length - missing.length, of: studio.length };
  }).sort((a, b) => b.recs.length - a.recs.length || sortArtist(a.name).localeCompare(sortArtist(b.name)));
}

// Each artist's part of the shelf: their records as covers, squeezed until you point at one, and
// a thin gap for every studio album that isn't there. The more records, the wider the shelf.
let artsIn = null;
function renderArtists(all) {
  $('arts').replaceChildren(...artistShelves(all).map((a) => {
    const n = a.recs.length;
    const count = a.of ? `${a.have} of ${a.of} studio ${a.of === 1 ? 'album' : 'albums'}` : `${n} ${n === 1 ? 'record' : 'records'}`;
    const say = el('span', { class: 'ar__say', text: count });
    const row = el('div', { class: 'ar__row' }, a.row.map(({ r, title, year }) => {
      const words = `${title}${year && year < 9999 ? `, ${year}` : ''}`;
      if (!r) return el('i', { class: 'ar__gap', 'data-say': `Missing: ${words}` });
      const cover = el('button', {
        class: 'ar__c', type: 'button', tabindex: '-1', 'data-say': words, 'aria-label': `Open ${words}`,
        onclick: (e) => openRecord(r, e.currentTarget),
      }, el('span', { text: title }));
      if (r.release_group_mbid) {
        const img = el('img', { crossorigin: 'anonymous', src: COVER(r.release_group_mbid), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
        img.addEventListener('error', () => img.remove(), { once: true });
        cover.append(img);
      }
      return cover;
    }));
    // Pointing along the row names what's there and what isn't.
    row.addEventListener('pointerover', (e) => {
      const words = e.pointerType === 'mouse' && e.target.closest('[data-say]')?.dataset.say;
      if (words) say.textContent = words;
    });
    row.addEventListener('pointerleave', () => { say.textContent = count; });
    return el('li', { class: `ar${n >= 12 ? ' ar--full' : n >= 4 ? ' ar--half' : ''}` },
      el('button', { class: 'ar__name', type: 'button', 'aria-label': `${a.name}: ${count}. Show in the shelf.`, onclick: () => showArtist(a.name) }, a.name),
      say, row);
  }));
  // They come in as a wave the first time only, not after every change.
  if (artsIn) { artsIn.disconnect(); for (const li of $('arts').children) li.classList.add('is-in', 'is-still'); }
  artsIn = waveIn($('arts'));
}

function showArtist(name) {
  if ($('f-q').value && !order.some((r) => shelf(r) === name)) {
    $('f-q').value = '';
    renderRecords();
  }
  const i = order.findIndex((r) => shelf(r) === name);
  if (i < 0) return;
  if (wallOn) {
    foldWall(order[i]);
    flow.focus({ preventScroll: true });
    return;
  }
  scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  setTimeout(() => goTo(i), reduce ? 0 : 250);
  flow.focus({ preventScroll: true });
}

// Every record as a block in the colour of its cover, piled on the year it first came out.
// Pointing at one (or the arrow keys) names it, a click opens it.
function renderStats(all) {
  const count = (list, keyOf) => {
    const m = new Map();
    for (const x of list) if (keyOf(x)) m.set(keyOf(x), (m.get(keyOf(x)) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  };
  const dated = all.filter((r) => r.year).sort((a, b) => a.year - b.year || shelf(a).localeCompare(shelf(b)));
  $('numbers').hidden = dated.length < 2;
  if (dated.length < 2) return;
  const [[best, most]] = count(dated, (r) => r.year);
  const [genre] = count(all, (r) => r.genre);
  const from = dated[0].year;
  const to = dated.at(-1).year;

  const blocks = new Map();
  const cols = [];
  let empty = 0;
  for (let y = from; y <= to; y++) {
    const recs = dated.filter((r) => r.year === y);
    empty = recs.length ? 0 : empty + 1;
    if (empty > 3) continue;
    if (empty === 3) { // a long silence takes one gap, not a column a year
      cols.splice(-2, 2, el('div', { class: 'yr yr--skip' }));
      continue;
    }
    cols.push(el('div', { class: `yr${y % 10 ? '' : ' yr--ten'}${y === best ? ' yr--best' : ''}` },
      recs.map((r, i) => {
        const b = el('i', { class: 'yr__b', style: `--i: ${cols.length + i * 2}` });
        blocks.set(b, r);
        return b;
      }),
      el('span', { class: 'yr__n', text: y })));
  }

  const lead = [
    el('b', { text: `${most} from ${best}.` }),
    el('span', { text: `The fullest year of ${all.length} records from ${from} to ${to}.${genre ? ` ${genre[1]} of them are ${genre[0].toLowerCase()}.` : ''}` }),
  ];
  const say = el('div', { class: 'pile__say', 'aria-live': 'polite' }, lead);
  const list = [...blocks.keys()];
  let at = null;
  const show = (b) => {
    if (b === at) return;
    at?.classList.remove('is-on');
    at = b;
    b?.classList.add('is-on');
    const r = blocks.get(b);
    say.replaceChildren(...(r ? [
      r.release_group_mbid ? el('img', { crossorigin: 'anonymous', src: COVER(r.release_group_mbid), alt: '' }) : null,
      el('b', { text: r.title }), el('span', { text: `${r.artist}, ${r.year}` }),
    ].filter(Boolean) : lead));
  };
  const pile = el('div', {
    class: 'pile', tabindex: '0', role: 'group',
    'aria-label': `${dated.length} records by the year they came out. Use the arrow keys to browse and Enter to open one.`,
  }, el('div', { class: 'pile__cols' }, cols));
  pile.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse' && blocks.has(e.target)) show(e.target); });
  pile.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') show(null); });
  pile.addEventListener('focusout', () => show(null));
  pile.addEventListener('click', (e) => { // a finger's first tap names the block, the second opens it
    if (!blocks.has(e.target)) return;
    if (e.target === at) openRecord(blocks.get(at), pile);
    else show(e.target);
  });
  pile.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      show(list[at ? clamp(list.indexOf(at) + step, 0, list.length - 1) : 0]);
    } else if (e.key === 'Enter' && at) openRecord(blocks.get(at), pile);
  });
  $('stats').replaceChildren(say, pile);

  // The colours come from the covers, once the section is near.
  const paint = () => readColours(dated).then(() => {
    for (const [b, r] of blocks) {
      const { h, l } = colourOf(r);
      b.style.background = `oklch(${clamp(l, 0.34, 0.9)} ${h == null ? 0 : 0.13} ${h ?? 0})`;
    }
  });
  if (pilesSeen) { paint(); return; }
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting || !pile.isConnected) return;
    io.disconnect();
    pilesSeen = true;
    paint();
  }, { rootMargin: '400px' });
  io.observe(pile);
}
let pilesSeen = false;

// ── The sheet ──────────────────────────────────────────────────────────
// One dialog for a record, a piece of gear, a form or signing in. A record's sheet grows out of
// its cover in the flow (the cover flies into the sheet) and goes back into it when closed.

const sheet = $('sheet');
const scrim = $('scrim');
const phone = matchMedia('(max-width: 760px)');
let sheetNow = null; // { kind, id }
let sheetAnim = null;
let fly = null;
let opener = null;

function lockPage(on) {
  document.body.classList.toggle('is-locked', on);
  for (const n of document.querySelectorAll('main, .nav, .site-bar')) n.inert = on;
}

// Shows the sheet; `from` is the element it grows out of (for a record, the morph does that).
function showSheet(what, from, narrow = false) {
  const again = !!sheetNow;
  sheetNow = what;
  opener = from || document.activeElement;
  sheet.classList.toggle('sheet--narrow', narrow);
  sheet.hidden = false;
  sheet.scrollTop = 0;
  scrim.classList.add('is-on');
  lockPage(true);
  if (again) return;
  sheetAnim?.stop();
  sheet.classList.remove('is-open');
  requestAnimationFrame(() => sheet.classList.add('is-open'));
  if (what.kind !== 'record') {
    sheetAnim = spring(0, 1, { response: 0.4, damping: 1, onUpdate: (t) => paintSheet(t) });
  }
  setTimeout(() => (sheet.querySelector('input:not([type=checkbox]):not([type=file])') || $('close')).focus({ preventScroll: true }), 30);
}

// The sheet and scrim at t (0 closed, 1 open). The sheet is opaque by a third of the way, so
// the page never shows through it.
function paintSheet(t, dy = 0) {
  scrim.style.opacity = t;
  sheet.style.opacity = clamp(t * 3, 0, 1);
  sheet.style.transform = phone.matches
    ? `translateY(${(1 - t) * 30 + dy}%)`
    : `translateY(${(1 - t) * 24}px) scale(${0.97 + 0.03 * t})`;
}

// `from` is where the sheet is (a pull has already moved it); a pulled sheet slides away.
function closeSheet(v = 0, from = 1) {
  if (!sheetNow) return;
  const was = sheetNow;
  sheetNow = null;
  sheet.classList.remove('is-open');
  sheetAnim?.stop();
  const done = () => {
    fly?.remove();
    fly = null;
    for (const node of covers.values()) node.hiddenForSheet = false;
    draw();
    sheet.hidden = true;
    sheet.style.transform = '';
    $('sheet-body').replaceChildren();
    scrim.classList.remove('is-on');
    scrim.style.opacity = '';
    lockPage(false);
    if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
    else if (was.kind === 'record') flow.focus({ preventScroll: true });
  };
  // A record goes back into its cover, if that cover is on screen.
  const cover = was.kind === 'record' && covers.get(was.id);
  const slot = $('d-slot');
  const back = from === 1 && cover && slot && cover.style.visibility !== 'hidden' && onScreen(cover);
  if (back) {
    const src = slot.getBoundingClientRect();
    flyFrom(slot);
    slot.classList.add('is-hidden');
    $('d-vin').style.transform = '';
    cover.hiddenForSheet = true;
    draw();
    const dst = cover.querySelector('.c__art').getBoundingClientRect();
    sheetAnim = spring(1, 0, {
      v, response: 0.42, damping: 1,
      onUpdate: (t) => { placeFly(dst, src, t); paintSheet(t); },
      onDone: done,
    });
  } else {
    sheetAnim = spring(from, 0, { v, response: 0.32, damping: 1, onUpdate: (t) => paintSheet(t), onDone: done });
  }
}

function onScreen(node) {
  const r = node.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
}

// A copy of a cover that flies between the flow and the sheet, scaled from the sheet's size.
function flyFrom(node) {
  fly?.remove();
  const img = node.querySelector('img');
  fly = el('div', { class: 'fly', 'aria-hidden': 'true' },
    img ? el('img', { ...(img.crossOrigin && { crossorigin: img.crossOrigin }), src: img.currentSrc || img.src, alt: '' }) : node.querySelector('.ph')?.cloneNode(true));
  const slot = $('d-slot');
  fly.style.width = `${slot.offsetWidth}px`;
  fly.style.height = `${slot.offsetHeight}px`;
  document.body.append(fly);
}

// Puts the flying cover between `from` (t = 0) and `to` (t = 1); sizes are scaled from `to`'s.
function placeFly(from, to, t) {
  const x = from.left + (to.left - from.left) * t;
  const y = from.top + (to.top - from.top) * t;
  const s = (from.width + (to.width - from.width) * t) / $('d-slot').offsetWidth;
  fly.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
}

function wireSheet() {
  $('close').addEventListener('click', () => closeSheet());
  scrim.addEventListener('click', () => closeSheet());
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheetNow && !e.defaultPrevented) closeSheet();
  });
  // On a phone the sheet is pulled down to close it.
  let pull = null;
  sheet.addEventListener('pointerdown', (e) => {
    if (!phone.matches || e.pointerType === 'mouse' || sheet.scrollTop > 0 || !sheetNow) return;
    if (e.target.closest('button, a, input, select, textarea, label, summary, .disc')) return;
    pull = { y0: e.clientY, hist: [[e.clientY, e.timeStamp]], on: false };
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!pull) return;
    let dy = e.clientY - pull.y0;
    if (!pull.on) {
      if (dy < -6) { pull = null; return; } // scrolling up through the sheet
      if (dy < 8) return;
      pull.on = true;
      sheet.setPointerCapture(e.pointerId);
      sheetAnim?.stop();
    }
    if (dy < 0) dy = -rubber(-dy, 300);
    sheet.style.transform = `translateY(${dy}px)`;
    pull.hist.push([e.clientY, e.timeStamp]);
    if (pull.hist.length > 6) pull.hist.shift();
  });
  const letGo = (e) => {
    if (!pull) return;
    const { on, hist, y0 } = pull;
    pull = null;
    if (!on) return;
    const v = ((hist.at(-1)[0] - hist[0][0]) / Math.max(1, hist.at(-1)[1] - hist[0][1])) * 1000;
    const dy = e.clientY - y0;
    if (dy + project(v, 0.99) > 160) {
      const h = sheet.offsetHeight;
      // Carry on from where the finger left it: t in the sheet's own terms.
      const t0 = clamp(1 - dy / (h * 0.3), 0, 1);
      paintSheet(t0);
      closeSheet(-v / (h * 0.3), t0);
    } else {
      sheetAnim = spring(dy, 0, { v, response: 0.35, damping: 0.85, onUpdate: (x) => { sheet.style.transform = `translateY(${x}px)`; } });
    }
  };
  sheet.addEventListener('pointerup', letGo);
  sheet.addEventListener('pointercancel', letGo);
}

// ── A record's sheet ───────────────────────────────────────────────────

function openRecord(r, from) {
  const cover = from?.classList?.contains('c') ? from : null;
  const wasOpen = !!sheetNow;
  const morph = !wasOpen && cover && !reduce;
  showSheet({ kind: 'record', id: r.id }, cover ? flow : from);
  fillRecordSheet(r);
  // The facts come in once the cover has landed.
  if (!reduce && !wasOpen) {
    [...sheet.querySelectorAll('.rec__artist, .rec__title, .facts > div, .rec__keys')].forEach((n, k) => n.animate(
      [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
      { duration: 420, delay: (morph ? 380 : 140) + k * 45, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' },
    ));
  }
  if (!morph) {
    sheetAnim?.stop();
    if (wasOpen) paintSheet(1);
    else sheetAnim = spring(0, 1, { response: 0.4, damping: 1, onUpdate: (t) => paintSheet(t) });
    springVinyl();
    return;
  }
  // The cover flies from the flow into the sheet; the record slides out of it once it lands.
  const slot = $('d-slot');
  slot.classList.add('is-hidden');
  cover.hiddenForSheet = true;
  const src = cover.querySelector('.c__art').getBoundingClientRect();
  draw();
  flyFrom(cover);
  sheetAnim?.stop();
  sheetAnim = spring(0, 1, {
    response: 0.5, damping: 1,
    onUpdate: (t) => { placeFly(src, $('d-slot').getBoundingClientRect(), t); paintSheet(t); },
    onDone: () => {
      slot.classList.remove('is-hidden');
      fly?.remove();
      fly = null;
      cover.hiddenForSheet = false;
      draw();
      springVinyl();
    },
  });
}

function springVinyl() {
  const vin = $('d-vin');
  if (!vin) return;
  const out = phone.matches ? 30 : 38;
  spring(0, 1, { response: 0.55, damping: 0.78, onUpdate: (t) => { vin.style.transform = `translateX(${t * out}%)`; } });
}

function fillRecordSheet(r) {
  const id = r.release_group_mbid;
  const sleeve = el('div', { class: 'rec__sleeve', id: 'd-slot' });
  if (id) {
    sleeve.style.background = `#2c2c2e url("${COVER(id)}") center / cover`;
    const img = el('img', { src: COVER(id, 500), alt: `Cover of ${r.title}`, decoding: 'async' });
    img.addEventListener('error', () => {
      if (img.src.endsWith('/500')) img.src = COVER(id);
      else img.replaceWith(el('div', { class: 'ph' }, el('b', { text: r.title }), el('span', { text: r.artist })));
    });
    sleeve.append(img);
  } else {
    sleeve.append(el('div', { class: 'ph' }, el('b', { text: r.title }), el('span', { text: r.artist })));
  }
  if (sheet.querySelector('#d-slot.is-hidden')) sleeve.classList.add('is-hidden'); // mid-morph
  const hole = el('i');
  if (id) hole.style.backgroundImage = `url("${COVER(id)}")`;
  const vinyl = el('div', { class: 'vin', id: 'd-vin', 'aria-hidden': 'true' }, hole);
  const prev = $('d-vin')?.style.transform;
  if (prev) vinyl.style.transform = prev;

  const facts = [
    ['Released', r.year], ['Label', r.label], ['This pressing', r.pressing_year], ['Genre', r.genre],
    ...(owner ? [['Catalogue no.', r.catno], ['Condition', r.condition], ['Barcode', r.barcode]] : []),
    ['Format', r.format === 'cd' ? 'CD' : ''],
  ].filter(([, v]) => v);
  const editSlot = el('div');
  const meta = el('div', { class: 'rec__meta' },
    el('p', { class: 'rec__artist', text: r.artist }),
    el('h2', { class: 'rec__title', id: 'sheet-title', text: r.title }),
    el('dl', { class: 'facts' },
      facts.map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: String(v) }))),
      owner && r.notes ? el('div', { class: 'facts__wide' }, el('dt', { text: 'Notes' }), el('dd', { text: r.notes })) : null),
    owner ? el('div', { class: 'rec__keys' },
      el('button', { class: 'pill pill--quiet', type: 'button', text: 'Edit', onclick: () => openForm(editSlot, 'record', r, false) }),
      r.is_public ? null : el('span', { class: 'tag', text: 'Private' })) : null,
    editSlot);

  $('sheet-body').replaceChildren(
    el('div', { class: 'rec' }, el('div', { class: 'rec__art' }, vinyl, sleeve), meta),
    ...(r.format === 'cd' ? [] : [recordDeck(id ? COVER(id, 500) : '')].filter(Boolean)),
    el('div', { class: 'rec__more' }, discography(r)));
}

// The artist's studio albums, owned ones with their cover, and any record not among them.
function discography(r) {
  const all = live(data.record);
  const name = shelf(r);
  const d = discoFinder()(r);
  const discoOf = discoFinder();
  const mine = all.filter((x) => shelf(x) === name || (d && discoOf(x) === d));
  if (!d) {
    const others = shelfOrder(mine.filter((x) => x.id !== r.id));
    return others.length ? [
      el('h3', { class: 'more__h', text: `Also by ${name}` }),
      el('p', { class: 'more__sub', text: owner ? 'Not looked up on MusicBrainz yet. Fill in discographies, under By artist, finds their albums.' : `${mine.length} records on the shelf.` }),
      el('ol', { class: 'disc' }, others.map((x) => albumTile(x.title, yearOfRecord(x), x.release_group_mbid, x))),
    ] : [];
  }
  const { owned, loose } = placeIn(d, mine.filter((x) => discoOf(x) === d || !x.artist_mbid), all);
  const studio = d.groups.filter((g) => kind(g) === 'studio');
  const have = studio.filter((g) => owned.has(g.id)).length;
  const slots = d.groups.filter((g) => kind(g) === 'studio' || owned.has(g.id)).sort(byDate);
  const out = [
    el('h3', { class: 'more__h', text: studio.length ? `${have} of ${studio.length} ${d.name} studio albums` : `${d.name} on the shelf` }),
    el('p', { class: 'more__sub', text: have < studio.length ? 'The grey ones are still to find.' : studio.length ? 'Every one of them.' : '' }),
    el('ol', { class: 'disc' }, slots.map((g) => {
      const recs = owned.get(g.id);
      const rec = recs?.find((x) => x.id === r.id) || recs?.[0];
      return albumTile(g.title, yearOf(g), g.id, rec, kind(g) === 'studio' ? '' : label(KINDS, kind(g)), recs?.some((x) => x.id === r.id));
    })),
  ];
  if (loose.length) {
    out.push(el('p', { class: 'note-line', text: loose.length === 1 ? 'Also on the shelf, not in the grid:' : `Also on the shelf, ${loose.length} not in the grid:` }),
      el('ul', { class: 'rows' }, loose.map((x) => linkRow(x, d))));
  }
  if (owner && owned.size) {
    const fix = el('details', { class: 'fix' }, el('summary', { text: 'Change which album a record is' }));
    fix.addEventListener('toggle', () => {
      if (fix.open && fix.children.length === 1) {
        fix.append(el('ul', { class: 'rows' }, [...owned.values()].flat().sort((a, b) => a.title.localeCompare(b.title)).map((x) => linkRow(x, d))));
      }
    });
    out.push(fix);
  }
  return out;
}

function albumTile(title, year, coverId, rec, note = '', here = false) {
  const sq = el('span', { class: 'sq' });
  if (coverId) {
    const img = el('img', { crossorigin: 'anonymous', src: COVER(coverId), alt: '', loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', () => img.remove(), { once: true });
    sq.append(img);
  }
  const text = [sq, title, year ? `, ${year}` : '', note ? el('span', { class: 'kind', text: note }) : null];
  const cls = `${rec ? 'is-owned' : 'is-missing'}${here ? ' is-here' : ''}`;
  if (!rec || here) return el('li', { class: cls }, el('div', {}, text));
  return el('li', { class: cls }, el('button', {
    type: 'button', 'aria-label': `Open ${title}`,
    onclick: () => {
      fillRecordSheet(rec);
      sheetNow = { kind: 'record', id: rec.id };
      sheet.scrollTop = 0;
      const i = order.findIndex((x) => x.id === rec.id);
      if (i >= 0) goTo(i);
      $('close').focus({ preventScroll: true });
    },
  }, text));
}

// ── Forms and signing in, in the sheet ─────────────────────────────────

function sheetForm(title, table, row) {
  showSheet({ kind: 'form' }, document.activeElement, true);
  const f = form(table, row, {
    isNew: true,
    onDone: (changed) => {
      closeSheet();
      if (!changed) return;
      render();
      if (table === 'record') {
        const i = order.findIndex((x) => x.id === row.id);
        if (i >= 0) {
          scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
          goTo(i);
        }
      }
    },
  });
  $('sheet-body').replaceChildren(el('h2', { class: 'sheet__h', id: 'sheet-title', text: title }), f);
}

function openLogin() {
  showSheet({ kind: 'login' }, $('sign-in'), true);
  const msg = el('p', { class: 'msg', role: 'status', 'aria-live': 'polite' });
  const pw = el('input', { class: 'input', id: 'password', type: 'password', autocomplete: 'current-password', required: true });
  const go = el('button', { class: 'pill', type: 'submit', text: 'Sign in' });
  const f = el('form', { class: 'login' },
    el('label', { class: 'field', for: 'password' }, el('span', { class: 'field__label', text: 'Password' }), pw),
    go, msg);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = '';
    go.disabled = true;
    try {
      const { token: t } = await api('POST', '/login', { password: pw.value });
      writeToken(t);
      pw.value = '';
      closeSheet();
      await load();
    } catch (err) {
      msg.textContent = !(err instanceof ApiError) ? problem(err)
        : err.status === 401 ? "That password isn't right."
          : err.status === 429 ? `Too many tries. Wait ${Math.ceil((err.body.retry || 900) / 60)} minutes and try again.`
            : problem(err);
    }
    go.disabled = false;
  });
  $('sheet-body').replaceChildren(
    el('h2', { class: 'sheet__h', id: 'sheet-title', text: 'Sign in' }),
    el('p', { class: 'sheet__sub', text: 'To add and edit gear and records.' }),
    f);
  setTimeout(() => pw.focus(), 30);
}

// ── Page ───────────────────────────────────────────────────────────────

function render() {
  for (const node of document.querySelectorAll('[data-owner]')) node.hidden = !owner;
  $('sign-in').hidden = owner;
  $('sign-out').hidden = !owner;
  renderGear();
  renderRecords();
}

function wire() {
  document.body.append(el('datalist', { id: 'artist-names' }), el('datalist', { id: 'genres' }));
  wireFlow();
  wireWall();
  wireSheet();

  $('sign-in').addEventListener('click', openLogin);
  $('sign-out').addEventListener('click', async () => {
    try { await api('POST', '/logout'); } catch { /* the token is dropped here either way */ }
    writeToken(null);
    await load();
  });
  $('retry').addEventListener('click', () => {
    $('cap-t').textContent = '\u00a0';
    $('cap-a').textContent = 'Loading the shelf…';
    $('retry').hidden = true;
    load();
  });
  $('add-gear').addEventListener('click', () => sheetForm('Add gear', 'gear', { id: crypto.randomUUID(), category: 'guitar', is_public: 0 }));
  $('add-record').addEventListener('click', () => sheetForm('Add a record', 'record', { id: crypto.randomUUID(), format: 'vinyl', is_public: 1 }));
  $('fill-in').addEventListener('click', fillIn);

  let searchT = 0;
  $('f-q').addEventListener('input', () => {
    clearTimeout(searchT);
    searchT = setTimeout(() => {
      if (scrollY > flow.offsetTop) scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      renderRecords();
    }, 120);
  });
  $('f-q').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && order.length) flow.focus({ preventScroll: true });
    if (e.key === 'Escape' && e.target.value) { e.target.value = ''; renderRecords(); }
  });

  // Sections rise in once, as they scroll into view.
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -12% 0px' });
  for (const node of document.querySelectorAll('.s')) {
    node.classList.add('rise');
    io.observe(node);
  }

  // For checks: window.collectionLab.open(i) opens the i-th record of the flow.
  window.collectionLab = {
    get order() { return order; }, get pos() { return pos; }, goTo,
    get wall() { return { on: wallOn, w, tiles, size: tile, cur, ball, b, round }; },
    globe,
    open: (i) => openRecord(order[i], covers.get(order[i].id)), close: () => closeSheet(),
    get apart() { return apart(); },
  };
}

wire();
load();
