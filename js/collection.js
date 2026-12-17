// Collection (collection/): Ben's gear and records, from the collection Worker
// (workers/collection/). Visitors see what is marked public. After signing in,
// everything is editable here: gear with its maintenance log and known problems,
// and records (vinyl and CD). The Worker validates every field again; everything
// it returns goes into the page through textContent.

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
const data = { gear: [], maintenance: [], issue: [], record: [] };
let token = readToken();
let owner = false;
let loadFailed = false; // keeps the empty-list lines hidden when the Worker is unreachable
let openGear = null; // the gear item whose details are open
const filters = { artist: '', format: '', q: '' };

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
      Object.assign(data, { gear: all.gear, maintenance: all.maintenance, issue: all.issue, record: all.record });
      owner = true;
    } else {
      const pub = await api('GET', '/public');
      Object.assign(data, { gear: pub.gear, maintenance: [], issue: [], record: pub.record });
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

  requestAnimationFrame(() => f.querySelector('input:not([type=checkbox]), select')?.focus());
  return f;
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

function renderRecords() {
  const all = live(data.record);
  $('n-records').textContent = all.length || '';

  // Artist filter and the form's suggestions.
  const artists = [...new Set(all.map((r) => r.artist))].sort((a, b) => sortArtist(a).localeCompare(sortArtist(b)));
  if (filters.artist && !artists.includes(filters.artist)) filters.artist = '';
  $('f-artist').replaceChildren(el('option', { value: '', text: 'Every artist' }),
    artists.map((a) => el('option', { value: a, text: a })));
  $('f-artist').value = filters.artist;
  $('artists').replaceChildren(...artists.map((a) => el('option', { value: a })));
  $('genres').replaceChildren(...[...new Set(all.map((r) => r.genre).filter(Boolean))].sort().map((g) => el('option', { value: g })));

  const q = filters.q.trim().toLocaleLowerCase();
  const shown = all.filter((r) => (!filters.artist || r.artist === filters.artist)
    && (!filters.format || r.format === filters.format)
    && (!q || [r.artist, r.title, r.label, r.genre, r.catno].some((v) => v && v.toLocaleLowerCase().includes(q))));

  const vinyl = shown.filter((r) => r.format === 'vinyl').length;
  const artistCount = new Set(shown.map((r) => r.artist)).size;
  $('tally').textContent = shown.length
    ? `${shown.length} ${shown.length === 1 ? 'record' : 'records'} · ${vinyl} vinyl · ${shown.length - vinyl} CD · ${artistCount} ${artistCount === 1 ? 'artist' : 'artists'}`
    : '';
  $('record-empty').hidden = loadFailed || shown.length > 0;
  $('record-empty').textContent = all.length ? 'No records match.' : 'No records yet.';

  const byArtist = new Map();
  for (const r of shown) byArtist.set(r.artist, [...(byArtist.get(r.artist) || []), r]);
  const list = $('record-list');
  list.replaceChildren();
  for (const artist of [...byArtist.keys()].sort((a, b) => sortArtist(a).localeCompare(sortArtist(b)))) {
    const rows = byArtist.get(artist).sort((a, b) => (a.year || a.pressing_year || 9999) - (b.year || b.pressing_year || 9999) || a.title.localeCompare(b.title));
    list.append(el('section', { class: 'group' },
      el('h2', { class: 'group__title' }, artist, el('span', { class: 'group__n', text: rows.length })),
      el('ul', { class: 'rows' }, rows.map(recordRow))));
  }
}

function recordRow(r) {
  const parts = [
    // Until the discography view fills the original year, an imported record shows its pressing's.
    el('span', { class: 'row__year', text: r.year || r.pressing_year || '' }),
    el('span', { class: 'row__name', text: r.title }),
    el('span', { class: `fmt fmt--${r.format}`, text: label(FORMATS, r.format) }),
    el('span', { class: 'row__meta', text: [r.label, r.genre].filter(Boolean).join(' · ') }),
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
