// Collection (collection/): Ben's records and gear, from the collection Worker
// (workers/collection/). Visitors see what is marked public. The records stand on a shelf in the
// shop, spine out (js/record-shelf.js); one you take out turns to its front, with its facts beside
// it and, further down the page, a player and its artist's studio albums, missing ones greyed out. Each
// artist gets a stretch of shelf with gaps for the studio albums that aren't there, the years
// are piles of blocks in the covers' colours, and the gear is drawn. Signed in, everything is
// editable: records, the wishlist (its own spine bay down the left wall of the shop), gear with its maintenance log and known problems. The Worker validates
// every field again; everything it returns goes into the page through textContent.
// Discographies come from MusicBrainz, looked up from this browser (MusicBrainz, like Discogs,
// throttles the Worker's shared Cloudflare IPs) and stored by the Worker; covers come from the
// Cover Art Archive.

import { artistKey, bare, findGroup, kind, leadOf, mainArtist, plain, yearOf } from '../workers/collection/match.js?v=20261217c';
import { waveIn } from './wave-in.js?v=20261224c';
import { gearArt } from './gear-art.js?v=20261226a';
import { apart, takeApart } from './gear-apart.js?v=20261226a';
import { held, photo, pickUp, turns } from './gear-turn.js?v=20261228z';
import { coverColour, wallOrder } from './cover-colour.js?v=20261224b';
import { createShelf, seed } from './record-shelf.js?v=20261230t';
import { recordDeck } from './record-deck.js?v=20261230m';
import { fromSearch } from '../workers/collection/discogs.js?v=20261230l';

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
  wish: [
    ['artist', 'Artist', 'text', { required: true, maxlength: 200, list: 'artist-names' }],
    ['title', 'Title', 'text', { required: true, maxlength: 200 }],
    ['year', 'Released', 'number', { min: 1900, max: 2100 }],
    ['genre', 'Genre', 'text', { maxlength: 60, list: 'genres' }],
    ['notes', 'Notes', 'textarea', { maxlength: 2000, placeholder: 'Which pressing, what to pay… Only you see this.' }],
    ['is_public', 'Show on the site', 'check'],
  ],
};

const $ = (id) => document.getElementById(id);
const data = { gear: [], maintenance: [], issue: [], record: [], wish: [], discography: [] };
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
      Object.assign(data, { gear: all.gear, maintenance: all.maintenance, issue: all.issue, record: all.record, wish: all.wish || [], discography: all.discography || [] });
      owner = true;
    } else {
      const pub = await api('GET', '/public');
      Object.assign(data, { gear: pub.gear, maintenance: [], issue: [], record: pub.record, wish: pub.wish || [], discography: pub.discography || [] });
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
  lookUp();
}

// Saves a row and puts the saved version in place. Returns an error message or ''.
async function save(table, row) {
  try {
    const saved = await api('PUT', `/${table}/${row.id}`, row);
    const i = data[table].findIndex((r) => r.id === saved.id);
    if (i >= 0) Object.assign(data[table][i], saved); // the same row for whoever holds it (a lookup, an open form)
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
    (table === 'record' || table === 'wish') && isNew ? findBar(() => f) : null,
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
    // Another album than the one it was linked to: the Worker, or MusicBrainz, looks again.
    if ((table === 'wish' || (table === 'record' && isNew)) && (values.artist !== row.artist || values.title !== row.title)) values.artist_mbid = values.release_group_mbid = null;
    const same = values.artist === row.artist && values.title === row.title;
    saveBtn.disabled = true;
    msg.textContent = '';
    const err = await save(table, values);
    saveBtn.disabled = false;
    if (err) { msg.textContent = err; return; }
    if (table === 'record' || table === 'wish') {
      if (isNew) fresh.add(row.id);
      if (f.album?.artist === values.artist.trim() && f.album.title === values.title.trim()) picked.set(row.id, f.album);
      else if (!same) picked.delete(row.id);
    }
    onDone(true);
    if (table === 'record' || table === 'wish') lookUp();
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
    f.album = a;
    a.group = groupOf(a.id).catch(() => null); // asked now, so its cover is there sooner
    f.elements.artist.value = a.artist;
    f.elements.title.value = a.title;
    f.elements.year.value = a.year ?? '';
    if (a.genre) f.elements.genre.value = a.genre;
    close();
    input.value = '';
    note.textContent = `${a.artist} – ${a.title}${a.year ? ` (${a.year})` : ''} filled in. ${f.elements.format ? 'Pick the format, then Add.' : 'Then Add.'}`;
    (f.elements.format || f.querySelector('[type=submit]')).focus();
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
let mbTurn = Promise.resolve(); // one request at a time, whoever asks
let filling = false;
let stopFill = false;
let onRetry = null; // the run says when it tries again while MusicBrainz turns requests away

// Waits, but Stop ends the run at once.
async function pause(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end && !stopFill) await sleep(Math.min(250, end - Date.now()));
  if (stopFill) throw new Error('stopped');
}

// MusicBrainz turns away about half of all requests when it's busy, whoever asks and however long
// they wait, so asking again at its own pace of one a second gets through soonest. Fill in
// discographies goes on until Stop; what runs by itself gives up and tries on the next visit.
const MB_GAP = 1100;
function mb(path, tries = filling ? Infinity : 30) {
  const answer = mbTurn.then(() => askMb(path, tries));
  mbTurn = answer.catch(() => {});
  return answer;
}

async function askMb(path, tries) {
  for (let attempt = 0; ; attempt++) {
    await pause(mbLast + MB_GAP - Date.now());
    mbLast = Date.now();
    const res = await fetch(`https://musicbrainz.org/ws/2/${path}&fmt=json`);
    if (res.ok) return res.json();
    if ((res.status === 503 || res.status === 429) && attempt < tries) {
      if (attempt > 2) onRetry?.();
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

// The artist credited on a release or a release group; of several, the one the record's credit
// names first (Neil Young for 'Neil Young & Crazy Horse').
async function artistOf(of, credit) {
  const { artists = [] } = await mb(`artist?${of}`);
  const lead = artistKey(leadOf(credit) || credit);
  const a = artists.length === 1 ? artists[0] : artists.find((x) => artistKey(x.name) === lead);
  return a ? { id: a.id, name: a.name } : null;
}

async function albumOf(release, tries) {
  const page = await mb(`release-group?release=${release}`, tries);
  return page['release-groups']?.[0]?.id || null;
}

// The album a Discogs master release is on MusicBrainz, or null. It knows nearly all of them.
async function groupOf(master) {
  try {
    const url = await mb(`url?resource=${encodeURIComponent(`https://www.discogs.com/master/${master}`)}&inc=release-group-rels`);
    return (url.relations || []).find((x) => x.release_group)?.release_group.id || null;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

const VARIOUS = /^various( artists)?$/i;
const fresh = new Set(); // rows added in this visit
const picked = new Map(); // row → the album picked for it on Discogs, or found there

// A record or wish's album through Discogs: the one picked in the form, else the first of its search
// with this title and artist. Its cover there is shown until our own is in.
async function viaMaster(r) {
  let a = picked.get(r.id);
  if (!a) {
    const [title, name] = [bare(plain(r.title)), artistKey(plain(r.artist))];
    if (!title || !name) return null; // only in Japanese: nothing left to compare
    const holds = (x, y) => ` ${x} `.includes(` ${y} `);
    const hits = await findAlbums(`${VARIOUS.test(r.artist) ? '' : plain(r.artist)} ${plain(r.title)}`).catch(() => []);
    a = hits.find((h) => {
      const by = artistKey(h.artist);
      return bare(h.title) === title && by && (holds(by, name) || holds(name, by));
    });
    if (!a) return null;
    picked.set(r.id, a);
  }
  const group = (await a.group) || await groupOf(a.id);
  if (!group) return null;
  return { group, artist: VARIOUS.test(r.artist) ? null : await artistOf(`release-group=${group}`, r.artist) };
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
  const exact = new Map(recs.filter((r) => r.release_group_mbid).map((r) => [r.id, r.release_group_mbid]));
  // Known, but their albums aren't here yet (it came off the wishlist, say).
  const id = recs.find((r) => r.artist_mbid)?.artist_mbid;
  let artist = null;
  if (id) {
    const a = await mb(`artist/${id}?`);
    artist = { id, name: a.name };
  }
  for (const r of artist ? [] : recs.filter((x) => x.discogs_id).slice(0, 3)) {
    const release = await viaDiscogs(r.discogs_id);
    artist = release && await artistOf(`release=${release}`, r.artist);
    if (artist) break;
  }
  for (const r of artist ? [] : recs.slice(0, 3)) {
    const found = await viaMaster(r);
    if (found) exact.set(r.id, found.group);
    artist = found?.artist;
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
    if (!album && !filling) return { cands: [] }; // Gemini only when asked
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
  for (const r of recs.filter((x) => !x.discogs_id && !exact.has(x.id) && !findGroup(x.title, groups)).slice(0, 10)) {
    const found = await viaMaster(r);
    if (found) exact.set(r.id, found.group);
  }
  return { artist, groups, exact };
}

// Stores an artist's discography and links these records (filed under that artist) to it.
async function keepDiscography(recs, artist, groups, exact) {
  // MusicBrainz calls Tatsuro Yamashita 山下達郎; the shelf keeps the name on his records.
  const latin = (s) => /\p{Script=Latin}/u.test(s);
  const name = !latin(artist.name) && latin(recs[0].artist) ? plain(leadOf(recs[0].artist) || recs[0].artist) : artist.name;
  const d = await api('PUT', `/discography/${artist.id}`, { name, groups });
  data.discography = [...data.discography.filter((x) => x.id !== d.id), d];
  return linkByTitle(recs, d, exact);
}

async function linkByTitle(all, d, exact = new Map()) {
  const recs = all.filter((r) => !(r.artist_mbid && r.release_group_mbid));
  if (!recs.length) return 0;
  const links = recs.map((r) => {
    const own = exact.get(r.id) || r.release_group_mbid; // a cover even when the discography leaves this album out
    const g = own ? d.groups.find((x) => x.id === own) : findGroup(r.title, d.groups);
    return { id: r.id, artist_mbid: d.id, release_group_mbid: g?.id || own || null, year: r.year ? null : yearOf(g) };
  });
  for (let i = 0; i < links.length; i += 200) await api('POST', '/link', { links: links.slice(i, i + 200) });
  for (const [i, r] of recs.entries()) {
    const l = links[i];
    Object.assign(r, { artist_mbid: l.artist_mbid, release_group_mbid: l.release_group_mbid }, l.year ? { year: l.year } : {});
  }
  return links.filter((l) => l.release_group_mbid).length;
}

// Records whose artist's albums aren't here yet.
function unfilled() {
  const here = new Set(live(data.discography).map((d) => d.id));
  return live(data.record).filter((r) => !here.has(r.artist_mbid) && !VARIOUS.test(r.artist));
}

// By itself, after signing in and after every record or wish added: its cover first, then, for a
// record, its artist's albums. Newest first; what isn't found waits for Fill in discographies.
let looking = null; // the row being looked up
const asked = new Set();
const askKey = (r) => `${r.id} ${r.artist} ${r.title}`;

async function lookUp() {
  if (looking || filling) return;
  const next = () => owner && !filling && [
    ...live(data.wish).filter((w) => !w.release_group_mbid),
    ...live(data.record).filter((r) => fresh.has(r.id) && !r.release_group_mbid),
    ...unfilled(),
  ].filter((r) => !asked.has(askKey(r))).sort((a, b) => b.created_at - a.created_at)[0];
  for (let r = next(); r; r = next()) {
    const key = askKey(r);
    asked.add(key);
    looking = r;
    try {
      await lookFor(r, () => !live(data.record).includes(r) && !live(data.wish).includes(r) || askKey(r) !== key);
    } catch (err) {
      if (err.status === 401 && err instanceof ApiError) signedOut();
      if (err.message !== 'musicbrainz' || err.status === 503 || err.status === 429) { asked.delete(key); break; } // busy or offline: next visit
    }
  }
  if (looking) { looking = null; renderRecords(); }
}

async function lookFor(r, gone) {
  if (isWish(r)) {
    const [title, artist] = [plain(r.title), plain(r.artist)];
    const found = await viaMaster(r) || await viaAlbum(title, artist) || await viaArtist(title, artist);
    if (!found || gone()) return;
    await save('wish', { ...r, artist_mbid: found.artist?.id || null, release_group_mbid: found.group });
    renderRecords();
    return;
  }
  let found = null;
  if (!r.release_group_mbid) {
    found = await viaMaster(r);
    if (gone()) return;
    if (found) {
      const l = { artist_mbid: r.artist_mbid || found.artist?.id || null, release_group_mbid: found.group };
      await api('POST', '/link', { links: [{ id: r.id, ...l, year: null }] });
      Object.assign(r, l);
      renderRecords();
    }
  }
  if (!unfilled().includes(r)) return;
  const name = shelf(r);
  const recs = unfilled().filter((x) => x === r || shelf(x) === name && (!x.artist_mbid || x.artist_mbid === r.artist_mbid));
  const d = discoFinder()(r);
  if (d) { await linkByTitle(recs, d); renderRecords(); return; }
  const res = await findArtist(name, recs);
  if (res.artist && !gone()) {
    await keepDiscography(recs, res.artist, res.groups, res.exact);
    renderRecords();
  }
}

async function fillIn() {
  if (filling) { stopFill = true; return; }
  const msg = $('mb-msg');
  const btn = $('fill-in');
  // Records not linked yet, by the artist they're filed under (collaborations under their leader).
  const shelf = shelfOf();
  const todo = new Map();
  for (const r of unfilled()) todo.set(shelf(r), [...(todo.get(shelf(r)) || []), r]);
  // Their artist is here, but not which album they are.
  const loose = live(data.record).filter((r) => !r.release_group_mbid && !unfilled().includes(r));
  if (!todo.size && !loose.length) { msg.textContent = 'Every artist and cover is looked up already.'; return; }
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
      for (const r of recs) asked.add(askKey(r));
      msg.textContent = `Looking up ${i} of ${todo.size}: ${name}…`;
      onRetry = () => { msg.textContent = `Looking up ${i} of ${todo.size}: ${name}… MusicBrainz is busy, asking again.`; };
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
    for (const [n, r] of loose.entries()) {
      if (stopFill) break;
      msg.textContent = `Looking for a cover, ${n + 1} of ${loose.length}: ${plain(r.title)}…`;
      onRetry = null;
      const hit = await viaMaster(r);
      if (!hit || r.release_group_mbid) continue;
      const l = { artist_mbid: r.artist_mbid || hit.artist?.id || null, release_group_mbid: hit.group };
      await api('POST', '/link', { links: [{ id: r.id, ...l, year: null }] });
      Object.assign(r, l);
      linked++;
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
  lookUp(); // what was added meanwhile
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

// ── Records: the shelf ─────────────────────────────────────────────────

// Through the Worker, which keeps the Cover Art Archive's images in KV (the archive takes 1–3 s a cover).
const COVER = (id, size = 250) => `${WORKER_URL}/cover/${id}/${size}`;
const yearOfRecord = (r) => r.year || r.pressing_year || null;
let shelf = () => ''; // the artist a record is filed under
let order = []; // the records in shelf order
let by = 'artist'; // or 'colour'
let only = null; // the one artist on the shelf, with a gap for every studio album that isn't there
let onlyWish = null; // the one artist shown inside the wishlist bay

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
  arrange();
  renderArtists(all);
  renderStats(all);
  const out = bay.open;
  if (out) {
    const r = [...all, ...live(data.wish)].find((x) => x.id === out.id);
    if (r) { bay.refresh(r); fillRecord(r); } else bay.close();
  }
}

function heroText(all) {
  const artists = new Set(all.map(shelf)).size;
  const years = all.map(yearOfRecord).filter(Boolean).sort((a, b) => a - b);
  if (!all.length) return [loadFailed ? "Can't reach the collection right now. Check the connection and try again." : 'No records yet.'];
  // The middle nine tenths, so one reissue of a 1950s side doesn't stretch the range.
  const lo = years[Math.floor(years.length * 0.05)];
  const hi = years[Math.ceil(years.length * 0.95) - 1];
  const span = !years.length ? '.' : lo === hi ? `, from ${lo}.`
    : `, ${lo === years[0] && hi === years.at(-1) ? '' : 'almost all '}from ${lo} to ${hi}.`;
  return [el('b', { text: `${all.length} ${all.length === 1 ? 'record' : 'records'}` }),
    ` by ${artists} ${artists === 1 ? 'artist' : 'artists'}${span}`];
}

const pictures = { cover: (r, size) => COVER(r.release_group_mbid, size), shot: (r) => picked.get(r.id)?.cover || '' };
// One record in your hands at a time, from either bay.
const back = () => { if (bay.open) return; $('record').hidden = true; $('record-body').replaceChildren(); $('record-edit').replaceChildren(); };
const bay = createShelf($('shelf'), {
  ...pictures,
  artistOf: (r) => shelf(r),
  facts: recordFacts,
  wishFacts,
  onOpen: (r) => fillRecord(r),
  onClose: back,
  onArtist: (name, place) => (place === 'wish' ? showWishArtist(name) : showArtist(name)),
  onPlace: () => updatePanel(),
  onPage: (page, pages) => {
    $('more-shelf').hidden = pages < 2;
    $('more-shelf').textContent = page + 1 < pages ? 'Next shelf' : 'First shelf';
    $('more-shelf').onclick = () => bay.turnPage(page + 1 < pages ? 1 : -page);
  },
});

const wishSub = (list) => (list.length ? `${list.length} ${list.length === 1 ? 'record' : 'records'}, waiting to be found.` : 'Nothing on the wishlist yet.');

function updatePanel() {
  const all = live(data.record);
  const allW = wishes();
  const inWish = bay.place === 'wish';
  const q = $('f-q').value.trim().toLocaleLowerCase();
  const found = q ? all.filter((r) => matches(r, q)) : [];
  const wanted = q ? allW.filter((r) => matches(r, q)) : [];
  const one = !inWish && only && artistShelves(all).find((a) => a.name === only);
  const oneW = inWish && onlyWish ? allW.filter((w) => shelf(w) === onlyWish) : null;
  if (!one) only = null;
  if (inWish && onlyWish && !oneW.length) onlyWish = null;

  $('to-wish').hidden = loadFailed || (!allW.length && !owner && !inWish);
  $('to-wish').textContent = inWish ? 'My shelf' : 'Wishlist';
  $('retry').hidden = !loadFailed;
  $('all-records').hidden = inWish ? !onlyWish : !one;
  $('all-records').textContent = inWish ? 'All wishes' : 'All records';
  $('view').hidden = (inWish ? allW.length < 2 || !!onlyWish : all.length < 2 || !!one);
  $('v-artist').setAttribute('aria-pressed', String(by === 'artist'));
  $('v-colour').setAttribute('aria-pressed', String(by === 'colour'));
  $('shelf-title').textContent = inWish ? "The records I'm still after." : 'The records on my shelf.';

  const say = $('hero-sub');
  if (inWish) {
    if (onlyWish) say.replaceChildren(el('b', { text: onlyWish }), `, ${oneW.length} ${oneW.length === 1 ? 'wish' : 'wishes'}`);
    else if (q) say.textContent = `${!wanted.length ? 'Nothing here matches' : wanted.length === 1 ? '1 wish matches' : `${wanted.length} wishes match`} “${$('f-q').value.trim()}”${found.length ? `, ${found.length} on your shelf` : ''}.`;
    else say.textContent = loadFailed ? "Can't reach the collection right now. Check the connection and try again." : wishSub(allW);
    return;
  }
  if (one) say.replaceChildren(el('b', { text: one.name }), one.of ? `, ${one.have} of ${one.of} studio albums` : `, ${one.recs.length} ${one.recs.length === 1 ? 'record' : 'records'}`);
  else if (q) say.textContent = `${!found.length ? 'Nothing here matches' : found.length === 1 ? '1 record matches' : `${found.length} records match`} “${$('f-q').value.trim()}”${wanted.length ? `, ${wanted.length} on the wishlist` : ''}.`;
  else say.replaceChildren(...heroText(all));
}

/** Puts both bays in order (owned records in Bay 1, wishlist in Bay 2). */
let turnNo = 0;
async function arrange(first = false) {
  const turn = ++turnNo;
  try { await bay.ready; } catch { $('hero-sub').textContent = "The shelf didn't load. Reload the page to try again."; return; }
  if (turn !== turnNo) return;
  const all = live(data.record);
  const allW = wishes();
  const q = $('f-q').value.trim().toLocaleLowerCase();
  order = shelfOrder([...all]);
  const wOrder = shelfOrder([...allW]);
  const found = q && order.filter((r) => matches(r, q));
  const wanted = q && wOrder.filter((r) => matches(r, q));
  const one = only && artistShelves(all).find((a) => a.name === only);
  if (!one) only = null;
  if (onlyWish && !allW.some((w) => shelf(w) === onlyWish)) onlyWish = null;
  updatePanel();

  const day = Math.floor(Date.now() / 864e5);
  const pickFronts = (list) => (list.length > 12 ? list.filter((r) => r.release_group_mbid).sort((a, b) => seed(a.id + day) - seed(b.id + day)).slice(0, 2) : []);

  const fronts = one ? [] : pickFronts(order);
  const wFronts = onlyWish ? [] : pickFronts(wOrder);
  let row = one ? null : order.filter((r) => !fronts.includes(r));
  let wRow = onlyWish ? wOrder.filter((w) => shelf(w) === onlyWish) : wOrder.filter((r) => !wFronts.includes(r));
  if (row && q && row.length > 125) row = found.filter((r) => !fronts.includes(r));
  if (q && wRow.length > 125) wRow = wanted.filter((r) => !wFronts.includes(r));

  if (by === 'colour') {
    if (one) bay.set(one.row.map(({ r, title, year }) => (r ? { r } : { title, year })), [], { names: false, first });
    else bay.set(row.map((r) => ({ r })), fronts, { names: false });
    bay.setWish(wRow.map((r) => ({ r })), wFronts, { names: false });
    const card = await bay.colours();
    if (turn !== turnNo) return;
    if (row) row = wallOrder(row, (r) => coverColour([...card(r), 255]), row.map(() => 1));
    wRow = wallOrder(wRow, (r) => coverColour([...card(r), 255]), wRow.map(() => 1));
  }

  if (one) {
    bay.set(one.row.map(({ r, title, year }) => (r ? { r } : { title, year })), [], { names: false, first });
    bay.mark(null);
  } else {
    bay.set(row.map((r) => ({ r })), fronts, { names: by === 'artist', first });
    bay.mark(q ? new Set(found.map((r) => r.id)) : null);
  }
  bay.setWish(wRow.map((r) => ({ r })), wFronts, { names: by === 'artist' && !onlyWish, first });
  bay.markWish(q && !onlyWish ? new Set(wanted.map((r) => r.id)) : null);
}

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
        onclick: () => openRecord(r),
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

const toTop = () => scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });

async function showArtist(name) {
  bay.close();
  $('f-q').value = '';
  only = name;
  toTop();
  if (bay.place !== 'shelf') {
    history.replaceState(null, '', location.pathname + location.search);
    await bay.go('shelf');
  }
  arrange(true);
  $('all-records').focus({ preventScroll: true });
}

async function showWishArtist(name) {
  bay.close();
  $('f-q').value = '';
  onlyWish = name;
  toTop();
  arrange(true);
  $('all-records').focus({ preventScroll: true });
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
    if (e.target === at) openRecord(blocks.get(at));
    else show(e.target);
  });
  pile.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      show(list[at ? clamp(list.indexOf(at) + step, 0, list.length - 1) : 0]);
    } else if (e.key === 'Enter' && at) openRecord(blocks.get(at));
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
// One dialog for a piece of gear, a form or signing in.

const sheet = $('sheet');
const scrim = $('scrim');
const phone = matchMedia('(max-width: 760px)');
let sheetNow = null; // { kind, id }
let sheetAnim = null;
let opener = null;

function lockPage(on) {
  document.body.classList.toggle('is-locked', on);
  for (const n of document.querySelectorAll('main, .nav, .site-bar')) n.inert = on;
}

// Shows the sheet; `from` is the element that gets the focus back.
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
  sheetAnim = spring(0, 1, { response: 0.4, damping: 1, onUpdate: (t) => paintSheet(t) });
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
  sheetNow = null;
  sheet.classList.remove('is-open');
  sheetAnim?.stop();
  sheetAnim = spring(from, 0, {
    v, response: 0.32, damping: 1, onUpdate: (t) => paintSheet(t),
    onDone: () => {
      sheet.hidden = true;
      sheet.style.transform = '';
      $('sheet-body').replaceChildren();
      scrim.classList.remove('is-on');
      scrim.style.opacity = '';
      lockPage(false);
      if (opener?.isConnected && opener !== document.body) opener.focus({ preventScroll: true });
    },
  });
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

// ── A record in your hands ─────────────────────────────────────────────

/** Takes a record off the shelf; whatever is out goes back first. */
async function openRecord(r) {
  toTop();
  if (!bay.has(r.id)) {
    only = null;
    $('f-q').value = '';
    await arrange();
  }
  bay.show(r.id);
}

// What stands beside it.
function recordFacts(r) {
  const facts = [
    ['Released', r.year], ['Label', r.label], ['This pressing', r.pressing_year], ['Genre', r.genre],
    ...(owner ? [['Catalogue no.', r.catno], ['Condition', r.condition], ['Barcode', r.barcode]] : []),
    ['Format', r.format === 'cd' ? 'CD' : ''],
  ].filter(([, v]) => v);
  const down = (id) => $(id).scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  return [
    el('button', { class: 'lpf__artist', type: 'button', text: r.artist, 'aria-label': `Only ${shelf(r)}`, onclick: () => showArtist(shelf(r)) }),
    el('h2', { class: 'lpf__title', text: r.title }),
    el('dl', { class: 'facts' },
      facts.map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: String(v) }))),
      owner && r.notes ? el('div', { class: 'facts__wide' }, el('dt', { text: 'Notes' }), el('dd', { text: r.notes })) : null),
    el('div', { class: 'rec__keys' },
      el('button', { class: 'pill', type: 'button', text: 'Put it back', onclick: () => bay.close() }),
      el('button', { class: 'pill pill--quiet', type: 'button', text: r.format === 'cd' ? 'Other albums' : 'Play it', onclick: () => down('record') }),
      owner ? el('button', { class: 'pill pill--quiet', type: 'button', text: 'Edit', onclick: () => { openForm($('record-edit'), 'record', r, false); down('record'); } }) : null,
      owner && !r.is_public ? el('span', { class: 'tag', text: 'Private' }) : null),
  ];
}

// ── The wishlist ───────────────────────────────────────────────────────

const wishes = () => live(data.wish).sort((a, b) => b.created_at - a.created_at);
const isWish = (r) => data.wish.some((x) => x.id === r.id);

const openWish = (w) => {
  history.replaceState(null, '', '#wishlist');
  return bay.showWish(w.id);
};

function wishFacts(w) {
  const facts = [['Released', w.year], ['Genre', w.genre]].filter(([, v]) => v);
  return [
    el('p', { class: 'lpf__artist lpf__artist--plain', text: w.artist }),
    el('h2', { class: 'lpf__title', text: w.title }),
    facts.length || (owner && w.notes) ? el('dl', { class: 'facts' },
      facts.map(([k, v]) => el('div', {}, el('dt', { text: k }), el('dd', { text: String(v) }))),
      owner && w.notes ? el('div', { class: 'facts__wide' }, el('dt', { text: 'Notes' }), el('dd', { text: w.notes })) : null) : null,
    el('div', { class: 'rec__keys' },
      el('button', { class: 'pill', type: 'button', text: 'Put it back', onclick: () => bay.close() }),
      owner ? el('button', { class: 'pill pill--quiet', type: 'button', text: 'I have it now', onclick: () => gotIt(w) }) : null,
      owner ? el('button', { class: 'pill pill--quiet', type: 'button', text: 'Edit', onclick: () => { openForm($('record-edit'), 'wish', w, false); $('record').scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }); } }) : null,
      owner && !w.is_public ? el('span', { class: 'tag', text: 'Private' }) : null),
  ].filter(Boolean);
}

// Found: it becomes a record, leaves the wishlist, and glides back to Bay 1.
function gotIt(w) {
  const { artist, title, year, genre, artist_mbid, release_group_mbid, is_public } = w;
  sheetForm('Add it to the shelf', 'record', { id: crypto.randomUUID(), format: 'vinyl', artist, title, year, genre, artist_mbid, release_group_mbid, is_public }, async () => {
    history.replaceState(null, '', location.pathname + location.search);
    const err = await remove('wish', w.id);
    if (err) setStatus(`It's on the shelf, but still on the wishlist too. ${err}`);
  });
}

// An album of an artist whose discography isn't here has no cover until MusicBrainz says which
// album it is. That can take a while when it's busy, so it happens after saving.
// MusicBrainz knows Tatsuro Yamashita as 山下達郎: only a search without a field looks at other names too.
async function viaArtist(title, artist) {
  const { artists: [a, b] = [] } = await mb(`artist?query=${encodeURIComponent(artist.replace(/[^\p{L}\p{N}]+/gu, ' '))}&limit=2`);
  const g = a?.score >= 95 && !(b?.score >= 90) && findGroup(title, await mbGroups(a.id));
  return g ? { artist: { id: a.id, name: a.name }, group: g.id } : null;
}

// Under the shelf: the shopkeeper puts it on, and the artist's other albums.
function fillRecord(r) {
  const box = $('record-body');
  const same = box.dataset.id === r.id && !$('record').hidden && box.querySelector('.deck'); // it goes on playing after an edit
  const id = r.release_group_mbid;
  const cover = id ? COVER(id, 500) : picked.get(r.id)?.cover || '';
  const deck = same || (r.format === 'cd' || isWish(r) ? null : recordDeck(cover));
  if (same && cover) same.wear(cover);
  if (box.dataset.id !== r.id) $('record-edit').replaceChildren(); // a lookup coming in leaves an open form alone
  box.dataset.id = r.id;
  const more = el('div', { class: 'rec__more' }, discography(r));
  if (same) box.querySelector('.rec__more').replaceWith(more);
  else box.replaceChildren(...[deck, more].filter(Boolean));
  $('record').hidden = !owner && !deck && !more.childElementCount;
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
      el('p', { class: 'more__sub', text: owner ? (looking && !isWish(looking) && shelf(looking) === name ? 'Looking up their albums…' : 'Their albums aren’t looked up yet. Fill in discographies, under By artist, finds them.') : `${mine.length} records on the shelf.` }),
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
      return albumTile(g.title, yearOf(g), g.id, rec, kind(g) === 'studio' ? '' : label(KINDS, kind(g)), recs?.some((x) => x.id === r.id), rec ? null : wishKey(d, g));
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

// Under an album that isn't on the shelf: that it's wanted, or, signed in, the button that says so.
function wishKey(d, g) {
  if (live(data.wish).some((w) => w.release_group_mbid === g.id)) return el('span', { class: 'kind', text: 'On the wishlist' });
  if (!owner) return null;
  const key = el('button', { class: 'disc__wish', type: 'button', text: 'Add to wishlist', 'aria-label': `Add ${g.title} to the wishlist` });
  key.addEventListener('click', async () => {
    key.disabled = true;
    const err = await save('wish', { id: crypto.randomUUID(), artist: d.name, title: g.title, year: yearOf(g), artist_mbid: d.id, release_group_mbid: g.id, is_public: 1 });
    if (err) { key.textContent = err; key.disabled = false; return; }
    key.replaceWith(el('span', { class: 'kind', text: 'On the wishlist' }));
    arrange();
  });
  return key;
}

function albumTile(title, year, coverId, rec, note = '', here = false, wish = null) {
  const sq = el('span', { class: 'sq' });
  if (coverId) {
    const img = el('img', { crossorigin: 'anonymous', src: COVER(coverId), alt: '', loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', () => img.remove(), { once: true });
    sq.append(img);
  }
  const text = [sq, title, year ? `, ${year}` : '', note ? el('span', { class: 'kind', text: note }) : null];
  const cls = `${rec ? 'is-owned' : 'is-missing'}${here ? ' is-here' : ''}`;
  if (!rec || here) return el('li', { class: cls }, el('div', {}, text), wish);
  return el('li', { class: cls }, el('button', {
    type: 'button', 'aria-label': `Open ${title}`,
    onclick: () => openRecord(rec),
  }, text));
}

// ── Forms and signing in, in the sheet ─────────────────────────────────

function sheetForm(title, table, row, saved = null) {
  showSheet({ kind: 'form' }, document.activeElement, true);
  const f = form(table, row, {
    isNew: true,
    onDone: async (changed) => {
      if (changed) await saved?.();
      closeSheet();
      if (!changed) return;
      render();
      if (table === 'record') openRecord(row);
      if (table === 'wish') openWish(row);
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
  $('v-artist').addEventListener('click', () => { by = 'artist'; bay.close(); arrange(); });
  $('v-colour').addEventListener('click', () => { by = 'colour'; bay.close(); arrange(); });
  $('all-records').addEventListener('click', () => { if (bay.place === 'wish') onlyWish = null; else only = null; bay.close(); arrange(true); });
  wireSheet();

  $('sign-in').addEventListener('click', openLogin);
  $('sign-out').addEventListener('click', async () => {
    try { await api('POST', '/logout'); } catch { /* the token is dropped here either way */ }
    writeToken(null);
    await load();
  });
  $('retry').addEventListener('click', () => {
    $('hero-sub').textContent = 'Loading the records…';
    $('retry').hidden = true;
    load();
  });
  $('add-gear').addEventListener('click', () => sheetForm('Add gear', 'gear', { id: crypto.randomUUID(), category: 'guitar', is_public: 0 }));
  $('add-record').addEventListener('click', () => sheetForm('Add a record', 'record', { id: crypto.randomUUID(), format: 'vinyl', is_public: 1 }));
  $('add-wish').addEventListener('click', () => sheetForm('Add to the wishlist', 'wish', { id: crypto.randomUUID(), is_public: 1 }));
  $('to-wish').addEventListener('click', async () => {
    const next = bay.place === 'wish' ? 'shelf' : 'wish';
    history.replaceState(null, '', next === 'wish' ? '#wishlist' : location.pathname + location.search);
    toTop();
    await bay.go(next);
    updatePanel();
  });
  addEventListener('hashchange', () => {
    const next = location.hash === '#wishlist' ? 'wish' : 'shelf';
    if (bay.place !== next) bay.go(next).then(updatePanel);
  });
  $('fill-in').addEventListener('click', fillIn);

  let searchT = 0;
  $('f-q').addEventListener('input', () => {
    clearTimeout(searchT);
    searchT = setTimeout(() => {
      if (scrollY > 80) toTop();
      only = null;
      onlyWish = null;
      bay.close();
      arrange();
    }, 120);
  });
  $('f-q').addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!bay.focusFirst()) {
        const other = bay.place === 'wish' ? 'shelf' : 'wish';
        await bay.go(other);
        bay.focusFirst(other);
      }
    }
    if (e.key === 'Escape' && e.target.value) { e.preventDefault(); e.target.value = ''; arrange(); }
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

  // For checks: window.collectionLab.open(i) takes the i-th record off the shelf.
  window.collectionLab = {
    get order() { return order; }, bay,
    open: (i) => openRecord(order[i]), close: () => bay.close(),
    go: (place) => bay.go(place),
    get apart() { return apart(); },
  };
}

wire();
load();
