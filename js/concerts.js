// Concerts (concerts/): every night Ben was there, as a ticket. The list comes from setlist.fm
// through the Worker in workers/concerts/, which holds the API key.
import { artistKey, leadOf, norm } from '../workers/collection/match.js?v=20261217c';

const WORKER_URL = 'https://benvoet-concerts.voetben.workers.dev';

// Every venue prints its own tickets: the one Ben went to most has the first colour.
const COLOURS = ['#9a94e0', '#f2c832', '#58b272', '#ee8d35', '#76bcd8', '#ea6b7f', '#cc92c9', '#66b8ac', '#f3ead7', '#c69c6d'];
const TEAR = 34; // px of pull before the stub comes off

// Whose songs have a sheet on this site.
const BOOKS = [
  { path: 'songx', who: /neil young|buffalo springfield|crosby,? stills/i },
  { path: 'dylanchords', who: /bob dylan/i },
];

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const dialog = $('night');
const day = (date, opts) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts });

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

// ── From setlists to nights ─────────────────────────────────────────────

// setlist.fm calls it a cover when the name on the poster differs: Neil Young's own songs are,
// with The Chrome Hearts. The same leader makes it their own.
const leader = (name) => artistKey(leadOf(name) || name);
const others = (song, show) => (song.cover && leader(song.cover) !== leader(show.artist) ? song.cover : '');

// Brussels venues and towns come in two languages: 'Vorst / Forest'.
const oneName = (s) => s.split(' / ')[0];

const songsOf = (show) => show.sets.flatMap((s) => s.songs).filter((s) => !s.tape);

// Everyone who played in one city on one day is on one ticket. setlist.fm doesn't say who the
// headliner was, so it's whoever played most.
function toNights(shows) {
  const nights = new Map();
  for (const show of shows) {
    const key = `${show.date}|${norm(show.city)}`;
    if (!nights.has(key)) nights.set(key, { date: show.date, shows: [] });
    nights.get(key).shows.push(show);
  }
  for (const night of nights.values()) night.shows.sort((a, b) => songsOf(b).length - songsOf(a).length);
  return [...nights.values()].sort((a, b) => b.date.localeCompare(a.date));
}

// How many nights each value was there, most first: [[value, nights]].
function tally(nights, values) {
  const n = new Map();
  for (const night of nights) for (const v of new Set(values(night))) if (v) n.set(v, (n.get(v) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]);
}

// ── Tickets ─────────────────────────────────────────────────────────────

let colours = new Map();

function fill(ticket, night, heading = 'span') {
  const [main, ...rest] = night.shows;
  ticket.style.setProperty('--tk', colours.get(main.venue) || COLOURS[0]);
  const body = el('span', 'ticket__body');
  const name = el(heading, 'ticket__artist', main.artist || 'Unknown artist');
  body.append(name);
  if (rest.length) {
    const names = rest.map((s) => s.artist).filter(Boolean);
    body.append(el('span', 'ticket__with', `with ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`));
  }
  body.append(el('span', 'ticket__venue', [oneName(main.venue), oneName(main.city)].filter(Boolean).join(', ')));

  const bars = el('span', 'ticket__bars');
  bars.setAttribute('aria-hidden', 'true');
  let i = 0;
  main.sets.forEach((set, n) => {
    set.songs.filter((s) => !s.tape).forEach((song, first) => {
      const bar = el('i', `${others(song, main) ? 'is-cover' : ''}${n && !first ? ' is-next' : ''}`);
      bar.style.setProperty('--w', Math.min(8, Math.max(2, Math.round(song.name.length / 4))));
      bar.dataset.i = i++;
      bars.append(bar);
    });
  });
  body.append(bars);

  const stub = el('span', 'ticket__stub');
  if (night.date) {
    stub.append(
      el('span', 'ticket__day', String(Number(night.date.slice(8)))),
      el('span', 'ticket__month', day(night.date, { month: 'short' })),
      el('span', 'ticket__year', night.date.slice(0, 4)),
    );
  }
  ticket.append(body, stub);
  return ticket;
}

// Pull the stub: the paper gives a little, then it tears and the ticket opens where you let go.
function pullable(ticket, stub, open) {
  let grip = null;
  const back = () => { grip = null; ticket.classList.remove('is-held', 'is-off'); stub.style.transform = ''; };
  stub.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    grip = { x: e.clientX, y: e.clientY, off: false, moved: false };
  });
  stub.addEventListener('pointermove', (e) => {
    if (!grip) return;
    const dx = e.clientX - grip.x;
    const dy = e.clientY - grip.y;
    const far = Math.hypot(dx, dy);
    if (!grip.moved) {
      if (far < 6) return;
      grip.moved = true;
      stub.setPointerCapture(e.pointerId);
      ticket.classList.add('is-held');
    }
    if (far > TEAR) grip.off = true;
    ticket.classList.toggle('is-off', grip.off);
    // Held by its last holes it turns more than it moves.
    const give = grip.off ? 1 : 0.12;
    stub.style.transform = `translate(${dx * give}px, ${dy * give}px) rotate(${Math.max(-14, Math.min(14, dx * 0.16))}deg)`;
  });
  stub.addEventListener('pointerup', () => {
    if (!grip?.moved) { grip = null; return; }
    const { off } = grip;
    grip = null;
    if (off) open();
    else back();
    ticket.dataset.pulled = '1'; // the click this pull ends with isn't a click
    setTimeout(() => delete ticket.dataset.pulled);
  });
  stub.addEventListener('pointercancel', back);
  ticket.addEventListener('dragstart', (e) => e.preventDefault());
  return back;
}

function draw(shows) {
  const nights = toNights(shows);
  const artists = tally(nights, (n) => n.shows.map((s) => s.artist));
  const venues = tally(nights, (n) => n.shows.map((s) => s.venue));
  colours = new Map(tally(nights, (n) => [n.shows[0].venue]).map(([v], i) => [v, COLOURS[i % COLOURS.length]]));

  if (!nights.length) {
    $('lead').textContent = 'No concerts on setlist.fm yet.';
    return;
  }
  const first = nights.findLast((n) => n.date)?.date.slice(0, 4);
  let lead = `${nights.length} ${nights.length === 1 ? 'night' : 'nights'}${first ? ` since ${first}` : ''}`;
  const [top, next] = venues;
  if (top?.[1] > 1) {
    lead += `, ${top[1]} of them at ${oneName(top[0])}`;
    if (next?.[1] === top[1]) lead += ` and ${next[1]} at ${oneName(next[0])}`;
  }
  lead += '.';
  if (artists[0]?.[1] > 1) lead += ` ${artists[0][0]} ${artists[0][1] === 2 ? 'twice' : `${artists[0][1]} times`}.`;
  $('lead').textContent = lead;

  const io = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      e.target.style.setProperty('--i', i);
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    });
  }, { threshold: 0.1 });

  const years = new Map();
  for (const n of nights) years.set(n.date.slice(0, 4), [...(years.get(n.date.slice(0, 4)) || []), n]);
  for (const [year, list] of years) {
    const section = el('section', 'year');
    section.append(el('h2', 'year__no', year || 'No date'));
    const grid = el('ul', 'year__tickets');
    for (const night of list) {
      const li = el('li');
      const ticket = fill(el('button', 'ticket'), night);
      ticket.type = 'button';
      const open = () => openNight(night, ticket);
      const back = pullable(ticket, ticket.lastChild, open);
      ticket.back = back;
      ticket.addEventListener('click', () => { if (!ticket.dataset.pulled) open(); });
      li.append(ticket);
      grid.append(li);
      io.observe(li);
    }
    section.append(grid);
    $('nights').append(section);
  }
}

// ── One night ───────────────────────────────────────────────────────────

let opened = null; // the ticket in the grid that's open
let leaving = false; // a flight that hasn't changed the page yet: a second click or Escape waits

// The ticket and its stub each fly to their own place, so the way there is the tear.
function fly(from, update, to) {
  const name = (ticket, on) => {
    if (!ticket) return;
    ticket.firstChild.style.viewTransitionName = on ? 'ticket' : '';
    ticket.lastChild.style.viewTransitionName = on ? 'stub' : '';
  };
  if (!document.startViewTransition || calm.matches) { update(); return; }
  name(from, true);
  leaving = true;
  const vt = document.startViewTransition(() => {
    leaving = false;
    name(from, false);
    update();
    name(to(), true);
  });
  vt.ready.catch(() => {}); // cut short by the next one
  vt.finished.finally(() => { name(from, false); name(to(), false); });
}

function openNight(night, ticket) {
  if (dialog.open || leaving) return;
  opened = ticket;
  const big = fill(el('div', 'ticket ticket--big'), night, 'h2');
  big.querySelector('h2').id = 'night-title';
  const lists = el('div', 'night__lists');
  let i = 0;
  night.shows.forEach((show, n) => lists.append(setlist(show, n ? null : () => i++, night.shows.length > 1)));
  $('night-body').replaceChildren(big, lists);
  fly(ticket, () => {
    ticket.back();
    ticket.classList.add('is-open');
    dialog.showModal();
    dialog.scrollTop = 0;
  }, () => (dialog.open ? big : null));
  chords(night, lists);
}

function closeNight() {
  if (!dialog.open || leaving) return;
  const ticket = opened;
  dialog.scrollTop = 0;
  fly($('night-body').firstChild, () => {
    dialog.close();
    ticket.classList.remove('is-open');
    ticket.focus({ preventScroll: true });
  }, () => (dialog.open ? null : ticket));
}

const label = (set, sets) => {
  if (set.name) return set.name.replace(/:$/, '');
  if (!set.encore) return '';
  return sets.filter((s) => s.encore).length > 1 ? `Encore ${set.encore}` : 'Encore';
};

// `next` numbers the songs that are bars on the ticket.
function setlist(show, next, named) {
  const box = el('section', 'setlist');
  if (named) box.append(el('h3', 'setlist__artist', show.artist));
  const about = [show.tour, show.info].filter(Boolean).join('. ');
  if (about) box.append(el('p', 'setlist__about', about));
  let count = 0;
  for (const set of show.sets) {
    if (!set.songs.length) continue;
    const title = label(set, show.sets);
    if (title) box.append(el('h4', 'setlist__set', title));
    const ol = el('ol');
    ol.start = count + 1;
    for (const song of set.songs) {
      const li = el('li');
      li.append(el('span', 'song__name', song.name || 'Unknown song'));
      if (song.tape) li.className = 'is-tape';
      else {
        count++;
        if (next) li.dataset.i = next();
        li.dataset.song = song.name;
        li.dataset.by = song.cover || show.artist;
      }
      const note = [others(song, show) && `by ${song.cover}`, song.with && `with ${song.with}`, song.tape && 'from tape', song.info].filter(Boolean).join(', ');
      if (note) li.append(' ', el('span', 'song__note', note));
      ol.append(li);
    }
    box.append(ol);
  }
  if (!show.sets.some((s) => s.songs.length)) box.append(el('p', 'setlist__about', 'Nobody wrote down the setlist.'));
  if (/^https:\/\/www\.setlist\.fm\//.test(show.url)) {
    const a = el('a', 'setlist__source', named ? `${show.artist} on setlist.fm` : 'This night on setlist.fm');
    a.href = show.url;
    box.append(a);
  }
  return box;
}

// Point at a song and its bar lights up, and the other way round.
for (const type of ['pointerover', 'pointerout']) {
  dialog.addEventListener(type, (e) => {
    const i = e.target.closest?.('[data-i]')?.dataset.i;
    if (i === undefined) return;
    dialog.querySelectorAll(`[data-i="${i}"]`).forEach((x) => x.classList.toggle('is-lit', type === 'pointerover'));
    dialog.querySelector('.ticket__bars').classList.toggle('has-lit', type === 'pointerover');
  });
}

// ── Chord sheets ────────────────────────────────────────────────────────

const sheets = new Map(); // path → Promise of a Map: title → song id

function sheetsOf(path) {
  if (!sheets.has(path)) {
    sheets.set(path, fetch(`../${path}/data/albums.json`).then((r) => r.json()).then(({ albums }) => {
      const ids = new Map();
      for (const t of albums.flatMap((a) => a.tracks || [])) if (t.song_id && !ids.has(norm(t.title))) ids.set(norm(t.title), t.song_id);
      return ids;
    }).catch(() => { sheets.delete(path); return new Map(); })); // no links this time
  }
  return sheets.get(path);
}

async function chords(night, lists) {
  for (const { path, who } of BOOKS) {
    const songs = [...lists.querySelectorAll('[data-by]')].filter((li) => who.test(li.dataset.by));
    if (!songs.length) continue;
    const ids = await sheetsOf(path);
    for (const li of songs) {
      const id = ids.get(norm(li.dataset.song));
      if (!id) continue;
      const a = el('a', 'song__chords', 'Chords');
      a.href = `../songbook/?song=${id}`;
      a.setAttribute('aria-label', `Chords of ${li.dataset.song}`);
      li.append(' ', a);
    }
  }
}

$('close').addEventListener('click', closeNight);
dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeNight(); });
dialog.addEventListener('click', (e) => { if (e.target === dialog) closeNight(); });

// ── The list ────────────────────────────────────────────────────────────

async function load() {
  $('again').hidden = true;
  $('lead').textContent = 'Getting the list from setlist.fm…';
  try {
    const res = await fetch(WORKER_URL);
    const data = await res.json();
    if (!res.ok) throw new Error(`${data.error} ${data.status || ''}`);
    draw(data.concerts);
  } catch (err) {
    console.warn('Concerts:', err.message);
    $('lead').textContent = 'The list of concerts can’t be reached right now.';
    $('again').hidden = false;
  }
}

$('again').addEventListener('click', load);
load();
