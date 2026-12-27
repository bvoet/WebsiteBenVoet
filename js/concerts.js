// Concerts (concerts/): every night Ben was there, as a bill on the wall. The list comes from setlist.fm
// through the Worker in workers/concerts/, which holds the API key.
import { artistKey, leadOf, norm } from '../workers/collection/match.js?v=20261217c';

const WORKER_URL = 'https://benvoet-concerts.voetben.workers.dev';

// Every hall has its own printer: the paper it uses and the one ink besides black. The hall Ben
// went to most has the first.
const PRINTS = [
  ['#f3e2b8', '#bf2d1c'], ['#f2b32c', '#1c1712'], ['#efe5cf', '#1d4282'], ['#ee7a34', '#231410'],
  ['#e9cfc0', '#0d5847'], ['#a5cdc6', '#17323c'], ['#f1c6bf', '#77234f'], ['#e6c087', '#54230f'],
];
// The stage in the photograph (images/things/gig-*.webp, tools/street/gig.py): empty, or a crowd's
// backs, so it's never a picture of who played.
const STAGES = ['mic', 'amps', 'crowd', 'drums', 'beams', 'guitar', 'chair', 'piano', 'lamp'];
const STAGE_OF = [
  [/neil young|afghan whigs/i, 'amps'], [/dylan/i, 'piano'], [/nash|cat stevens/i, 'chair'], [/clapton|knopfler/i, 'guitar'],
  [/byrne/i, 'lamp'], [/waters/i, 'beams'], [/fogerty|de mens/i, 'drums'], [/war on drugs|pink floyd/i, 'crowd'], [/white lies|freebee/i, 'mic'],
];
// The name the way a poster in Tokyo spells it. Someone who isn't here goes without.
const KANA = [
  [/^david byrne/i, 'デイヴィッド・バーン'], [/^eric clapton/i, 'エリック・クラプトン'], [/^neil young/i, 'ニール・ヤング'], [/^graham nash/i, 'グラハム・ナッシュ'],
  [/^john fogerty/i, 'ジョン・フォガティ'], [/^roger waters/i, 'ロジャー・ウォーターズ'], [/^bob dylan/i, 'ボブ・ディラン'], [/afghan whigs/i, 'アフガン・ウィッグス'],
  [/war on drugs/i, 'ウォー・オン・ドラッグス'], [/^white lies/i, 'ホワイト・ライズ'], [/pink floyd/i, 'ピンク・フロイド'], [/knopfler/i, 'ノップラー'],
  [/^admiral freebee/i, 'アドミラル・フリービー'], [/^de mens/i, 'デ・メンス'], [/^van morrison/i, 'ヴァン・モリソン'],
];
const DESIGNS = ['full', 'block', 'tower', 'plain'];
const TEAR = 46; // px of pull before the tape lets go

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

// Everyone who played in one city on one day is on one bill. setlist.fm doesn't say who the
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

// ── Bills ───────────────────────────────────────────────────────────────

let prints = new Map();
const pick = (list, name) => list.find(([who]) => who.test(name))?.[1];

// Blank paper (rendered) with the printing multiplied into it, and the tape over both.
function fill(bill, night, heading = 'span') {
  const [main, ...rest] = night.shows;
  const name = main.artist || 'Unknown artist';
  const [stock, ink] = prints.get(main.venue) || PRINTS[0];
  const stage = pick(STAGE_OF, name) || STAGES[[...name].reduce((n, c) => n + c.codePointAt(0), 0) % STAGES.length];
  bill.classList.add(`bill--${DESIGNS[night.no % DESIGNS.length]}`, `bill--${'abc'[night.no % 3]}`);
  bill.style.setProperty('--stock', stock);
  bill.style.setProperty('--ink', ink);
  // As large as its longest word allows.
  bill.style.setProperty('--long', Math.max(4, ...name.split(/[\s/]+/).map((w) => w.length)));
  bill.style.setProperty('--letters', name.length);

  const print = el('span', 'bill__print');
  const photo = el('span', 'bill__photo');
  const img = el('img');
  img.sizes = 'auto, (max-width: 760px) 45vw, 300px';
  img.loading = 'lazy';
  img.srcset = `../images/things/gig-${stage}-s.webp?v=1 480w, ../images/things/gig-${stage}.webp?v=1 900w`;
  img.alt = '';
  img.decoding = 'async';
  photo.append(img);
  const kana = pick(KANA, name);
  const words = el('span', 'bill__words');
  if (kana) {
    const k = el('span', 'bill__kana', kana);
    k.lang = 'ja';
    k.setAttribute('aria-hidden', 'true');
    k.style.setProperty('--kana', kana.length);
    print.append(photo, k, words);
  } else print.append(photo, words);
  words.append(el(heading, 'bill__artist', name));
  if (rest.length) {
    const names = rest.map((s) => s.artist).filter(Boolean);
    words.append(el('span', 'bill__with', `with ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`));
  }
  const foot = el('span', 'bill__foot');
  if (night.date) {
    const date = el('span', 'bill__date', day(night.date, { day: 'numeric', month: 'short' }));
    date.append(' ', el('span', 'bill__year', night.date.slice(0, 4)));
    foot.append(date);
  }
  foot.append(el('span', 'bill__venue', [oneName(main.venue), oneName(main.city)].filter(Boolean).join(', ')));
  words.append(foot);

  const sheet = el('span', 'bill__sheet');
  sheet.append(el('span', 'bill__paper'), print, el('span', 'bill__tape'), el('span', 'bill__tape'));
  bill.append(sheet);
  return bill;
}

// Pull a bill: it hangs from its tape and swings after you, until the tape lets go and it opens.
function pullable(bill, open) {
  const sheet = bill.firstChild;
  let grip = null;
  const back = () => { grip = null; bill.classList.remove('is-held', 'is-off'); sheet.style.transform = ''; };
  bill.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    grip = { x: e.clientX, y: e.clientY, off: false, moved: false };
  });
  bill.addEventListener('pointermove', (e) => {
    if (!grip) return;
    const dx = e.clientX - grip.x;
    const dy = e.clientY - grip.y;
    const far = Math.hypot(dx, dy);
    if (!grip.moved) {
      if (far < 8) return;
      grip.moved = true;
      bill.setPointerCapture(e.pointerId);
      bill.classList.add('is-held');
    }
    if (far > TEAR) grip.off = true;
    bill.classList.toggle('is-off', grip.off);
    const give = grip.off ? 1 : 0.12;
    sheet.style.transform = `translate(${dx * give}px, ${dy * give}px) rotate(${Math.max(-9, Math.min(9, -dx * 0.06))}deg)`;
  });
  bill.addEventListener('pointerup', () => {
    if (!grip?.moved) { grip = null; return; }
    const { off } = grip;
    grip = null;
    if (off) open();
    else back();
    bill.dataset.pulled = '1'; // the click this pull ends with isn't a click
    setTimeout(() => delete bill.dataset.pulled);
  });
  bill.addEventListener('pointercancel', back);
  bill.addEventListener('dragstart', (e) => e.preventDefault());
  return back;
}

function draw(shows) {
  const nights = toNights(shows);
  const artists = tally(nights, (n) => n.shows.map((s) => s.artist));
  const venues = tally(nights, (n) => n.shows.map((s) => s.venue));
  prints = new Map(tally(nights, (n) => [n.shows[0].venue]).map(([v], i) => [v, PRINTS[i % PRINTS.length]]));
  nights.forEach((n, i) => { n.no = nights.length - 1 - i; }); // counted from the first one, so a new night leaves the old bills as they are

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

  const length = (n) => n.shows.reduce((sum, s) => sum + songsOf(s).length, 0);
  const longest = nights.slice(1).reduce((a, b) => (length(b) > length(a) ? b : a), nights[1]);
  const wall = el('ul', 'wall');
  for (const night of nights) {
    const li = el('li', night === longest ? 'is-long' : '');
    const bill = fill(el('button', 'bill'), night);
    bill.type = 'button';
    const open = () => openNight(night, bill);
    bill.back = pullable(bill, open);
    bill.addEventListener('click', () => { if (!bill.dataset.pulled) open(); });
    li.append(bill);
    wall.append(li);
    io.observe(li);
  }
  $('nights').append(wall);
}

// ── One night ───────────────────────────────────────────────────────────

let opened = null; // the bill on the wall that's open
let leaving = false; // a flight that hasn't changed the page yet: a second click or Escape waits

// The bill itself comes off the wall and lies down next to its setlist.
function fly(from, update, to) {
  const name = (bill, on) => { if (bill) bill.firstChild.style.viewTransitionName = on ? 'bill' : ''; };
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

function openNight(night, bill) {
  if (dialog.open || leaving) return;
  opened = bill;
  const big = fill(el('div', 'bill bill--big'), night, 'h2');
  big.querySelector('h2').id = 'night-title';
  const lists = el('div', 'night__lists');
  night.shows.forEach((show) => lists.append(setlist(show, night.shows.length > 1)));
  $('night-body').replaceChildren(big, lists);
  fly(bill, () => {
    bill.back();
    bill.classList.add('is-open');
    dialog.showModal();
    dialog.scrollTop = 0;
  }, () => (dialog.open ? big : null));
  chords(night, lists);
}

function closeNight() {
  if (!dialog.open || leaving) return;
  const bill = opened;
  dialog.scrollTop = 0;
  fly($('night-body').firstChild, () => {
    dialog.close();
    bill.classList.remove('is-open');
    bill.focus({ preventScroll: true });
  }, () => (dialog.open ? null : bill));
}

const label = (set, sets) => {
  if (set.name) return set.name.replace(/:$/, '');
  if (!set.encore) return '';
  return sets.filter((s) => s.encore).length > 1 ? `Encore ${set.encore}` : 'Encore';
};

// A copied sheet, taped to the floor where the band could see it.
function setlist(show, named) {
  const box = el('section', 'setlist');
  for (let i = 0; i < 4; i++) box.append(el('span', 'setlist__tape'));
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
