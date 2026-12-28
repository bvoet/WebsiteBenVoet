// Concerts (concerts/): every night Ben was there, as a bill on the wall. The list comes from setlist.fm
// through the Worker in workers/concerts/, which holds the API key.
import { artistKey, leadOf, norm } from '../workers/collection/match.js?v=20261217c';
import { carry, createStage, spot } from './turn.js?v=20261229l';
import { frame } from './through.js?v=20261229l';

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
const floor = $('night');
let stage = null; // the camera (js/turn.js)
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
  }
  $('nights').replaceChildren(wall);
  paste();
  stage.resize();
  hang();
}

// As many next to each other as it takes to get them all on the wall between its lead and the floor.
const COLS = { from: 5, w: 2060, h: 2110, gap: 46 };
function paste() {
  const wall = $('nights').firstChild;
  if (!wall) return;
  const cells = [...wall.children].reduce((n, li, i) => n + (i === 0 || li.className ? 4 : 1), 0);
  let n = COLS.from;
  for (;; n++) {
    const w = (COLS.w - COLS.gap * (n - 1)) / n;
    if (Math.ceil(cells / n) * (w * 1.4143 + COLS.gap) - COLS.gap <= COLS.h) break;
  }
  wall.style.setProperty('--cols', n);
}

// They come up off the street in a pile and go on the wall one by one, the first one first.
let hung = false;
function hang() {
  const wall = $('nights').firstChild;
  if (!wall || !stage?.there || hung) return;
  hung = true;
  wall.classList.add('is-up');
  if (calm.matches) return;
  const low = innerHeight + 40;
  [...wall.children].reverse().forEach((li, i) => {
    const r = li.getBoundingClientRect();
    if (r.top > innerHeight) return;
    li.animate([
      { transform: `translate(${(innerWidth / 2 - r.left - r.width / 2) * 0.5}px, ${low - r.top}px) rotate(${i % 2 ? 14 : -11}deg) scale(1.25)` },
      { transform: 'none' },
    ], { duration: 620, delay: i * 55, easing: 'cubic-bezier(0.22, 0.9, 0.3, 1)', fill: 'backwards' });
    li.querySelector('.bill__sheet').animate([{ transform: 'rotateX(30deg)' }, { transform: 'rotateX(-2deg)', offset: 0.5 }, { transform: 'rotateX(4deg)', offset: 0.72 }, { transform: 'none' }], { duration: 900, delay: i * 55 + 480, easing: 'ease-out', fill: 'backwards' });
  });
}

// And down again before you turn away.
async function drop() {
  const wall = $('nights').firstChild;
  if (!wall || calm.matches) return;
  const seen = [...wall.children].filter((li) => li.getBoundingClientRect().top < innerHeight * 2);
  await Promise.all(seen.map((li, i) => li.animate([
    { transform: 'none' },
    { transform: `translateY(${innerHeight * 1.6}px) rotate(${i % 2 ? 24 : -19}deg)` },
  ], { duration: 460, delay: (i * 37) % 130, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)', fill: 'forwards' }).finished));
}

// ── One night ───────────────────────────────────────────────────────────

let opened = null; // the bill on the wall that's open
let busy = false; // on the way there or back
let y = 0; // how far down the wall you were

const flying = (night) => fill(el('div', 'bill bill--flying'), night);

async function openNight(night, bill) {
  if (busy || !stage.there || stage.here !== 'wall') return;
  busy = true;
  opened = { night, bill };
  y = scrollY;
  const from = spot(bill);
  const big = fill(el('div', 'bill bill--big'), night, 'h2');
  big.querySelector('h2').id = 'night-title';
  big.querySelector('h2').tabIndex = -1;
  const lists = el('div', 'night__lists');
  night.shows.forEach((show) => lists.append(setlist(show, night.shows.length > 1)));
  $('night-body').replaceChildren(big, lists);
  chords(night, lists);
  stage.resize(); // as long as this night is
  bill.back();
  bill.classList.add('is-open');
  big.style.visibility = 'hidden';
  const [gone] = await Promise.all([carry(flying(night), from, stage.at('floor', big), { turn: -1.6 }), stage.go('floor')]);
  big.style.visibility = '';
  gone();
  big.querySelector('h2').focus({ preventScroll: true });
  busy = false;
}

async function closeNight() {
  if (busy || !opened || stage.here !== 'floor') return;
  busy = true;
  const { night, bill } = opened;
  const big = $('night-body').firstChild;
  const from = spot(big);
  const r = stage.at('wall', bill);
  const [dx = 0, dy = 0] = (getComputedStyle(bill).translate.match(/-?[\d.]+/g) || []).map(Number); // hung by hand
  r.x += (dx / 100) * bill.offsetWidth;
  r.y += (dy / 100) * bill.offsetHeight;
  r.w *= Number(getComputedStyle(bill).scale) || 1;
  big.style.visibility = 'hidden';
  const down = r.y > innerHeight * 0.8 ? y : 0; // it hangs further down: you follow it there
  const [gone] = await Promise.all([carry(flying(night), from, { ...r, y: r.y - down }, { tilt: 4 }), stage.go('wall').then(() => { if (down) scrollTo({ top: down, behavior: 'smooth' }); })]);
  bill.classList.remove('is-open');
  gone();
  bill.focus({ preventScroll: true });
  opened = null;
  busy = false;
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
addEventListener('keydown', (e) => { if (e.key === 'Escape' && stage.here === 'floor') closeNight(); });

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

stage = createStage($('stage'), {
  shop: 'concerts',
  from: { x: 2.95, z: 14.35, h: 1.6, yaw: 50, f: 900, shift: -98 / 1600 },
  places: {
    wall: {
      cam: { x: 2.45, z: 15.85, h: 1.5, yaw: 90, f: (1600 * 1.39) / 2.2, shift: (1.969 - 1.5) / 2.2 }, d: 1.39,
      geo: { w: 2200, y0: 130, y1: 2450, cy: 1500, mid: 1969 }, under: innerWidth < 760 ? 0 : 40,
      fit: () => (innerWidth < 1000 ? ($('nights').offsetTop + $('nights').offsetHeight + 24) / 2320 : 0),
    },
    floor: {
      cam: { x: 2.36, z: 16.38, h: 0.13 + 1.6, yaw: 90, pitch: -90, f: (1600 * 1.6) / 1.5, shift: 0.912 / 1.5 }, d: 1.6,
      geo: { w: 1500, y0: -1300, y1: 1240, cy: 0, mid: 912 }, plate: 'plate-2',
      fit: () => ($('night-body').offsetHeight + 130) / 2540,
      tall: () => Math.max($('night-body').offsetHeight + 130, innerHeight - 52),
    },
  },
  landed: () => {
    for (const li of $('nights').firstChild?.children || []) for (const a of li.getAnimations()) a.cancel(); // back through the browser: they had come down
    hang(); 
    setTimeout(() => stage.prepare('floor'), 2500);
  },
  leaving: drop,
});
if (!frame) load(); // under the walk the wall is still bare: the posters go up once you're there
