// The songbook (songbook/): chords, tabs and tunings of Neil Young and Bob Dylan, together or one of
// them. The overview of album covers, an open album and the song sheet. The two books keep their own
// data, covers and chord library (songx/, dylanchords/); BOOKS says where they are.
import { transposeSongText, transposeChord, isChordLine, isChord, splitChordToken } from './transpose.js?v=20261219a';
import { strummable } from './strum.js?v=20261224a';
import { findTabs } from './tab-parse.js?v=20261224a';
import { carry, createStage, spot } from './turn.js?v=20261230k';
import { takesOver } from './through.js?v=20261229p';
import { mountTabs, stopTab, toggleTab } from './tab.js?v=20261224a';
import { parseTuning, STANDARD as STANDARD_TUNING } from './music.js';
import * as neilChords from '../songx/js/chords.js';
import * as dylanChords from '../dylanchords/js/chords.js';

// `id` is the artist in the address (?artist=) and on the switch. The chord libraries differ: Dylan's
// sheets write lower-case bass notes (C/g) and name their tunings (Drop D).
const BOOKS = [
  {
    id: 'neil-young',
    artist: 'Neil Young',
    path: '../songx/',
    cover: (m) => m.mbid && `images/covers/${m.mbid}.jpg`,
    isStudio: (x, album) => !!x.year && !['Unreleased & Rarities', 'Covers & Traditional'].includes(album),
    isUnreleased: (x, album) => album === 'Unreleased & Rarities',
    chords: neilChords,
    emblem: { name: 'Em7', frets: '022030' },
  },
  {
    id: 'bob-dylan',
    artist: 'Bob Dylan',
    path: '../dylanchords/',
    cover: (m) => m.cover,
    isStudio: (x) => x.category === 'studio',
    isUnreleased: (x) => x.category === 'bootleg' || x.category === 'unreleased',
    chords: dylanChords,
    emblem: { name: 'G', frets: '320003' },
  },
];
const PAGE_TITLE = 'Songbook — Ben Voet';
const THEME_KEY = 'songbook_theme';
const ARTIST_KEY = 'songbook_artist';

// The chord library of the book on screen (useBook).
let STANDARD, libraryFingering, parseChordDefs, parseFret, diagramSVG, tuningStrings;

let appData = null; // { songs, albums } of both books; each song and album knows its `book`
let currentArtist = null; // 'all' | a book's id
let currentSong = null;
let currentAlbum = null;
let currentTab = 'album'; // 'album' | 'az'
let currentFilter = 'all'; // 'all' | 'studio' | 'unreleased' | 'cover' | 'latest'
let currentTuning = 'all'; // 'all' | tuning string | 'none'
let transposeDelta = 0;
let fontPx = 0; // set by A−/A+; 0 keeps the sheet's own size (fitted on a phone)
let autoScrollTimer = null;
let autoScrollSpeed = 1;

const MAX_DIAGRAMS = 16;
const ARROW_SVG = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M8.5 2.5 4 7l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>';

// Elements
const searchInput = document.getElementById('search-input');
const searchClearBtn = document.getElementById('search-clear');
const countBadge = document.getElementById('count-badge');
const tabButtons = document.querySelectorAll('.tab-btn');
const headTitleEl = document.querySelector('.book-head__title');
const alphaBar = document.getElementById('alpha-bar');
const albumView = document.getElementById('album-view');
const azView = document.getElementById('az-view');
const searchView = document.getElementById('search-view');
const songViewContainer = document.getElementById('song-view-container');
const mainBrowseArea = document.getElementById('main-browse-area');
const themeToggleBtn = document.getElementById('theme-toggle');
const toastEl = document.getElementById('toast');

// Song View elements
const songTitleEl = document.getElementById('song-title');
const songAlbumBadgeEl = document.getElementById('song-album-badge');
const songMetaGridEl = document.getElementById('song-meta-grid');
const songNotesBoxEl = document.getElementById('song-notes-box');
const songChordsBoxEl = document.getElementById('song-chords-box');
const songChordDefsEl = document.getElementById('song-chord-defs');
const chordsDisplayEl = document.getElementById('chords-display');
const transposeValEl = document.getElementById('transpose-val');
const btnAutoScroll = document.getElementById('btn-autoscroll');
const btnTab = document.getElementById('btn-tab');
const albumDetailView = document.getElementById('album-detail');
const tuningSelect = document.getElementById('tuning-filter');
const chordPop = document.getElementById('chord-pop');
const insertEl = document.getElementById('insert');
const backLabelEl = document.getElementById('back-label');
const sheetTurnEl = document.getElementById('sheet-turn');
const sheetNextEl = document.getElementById('sheet-next');
const PHONE = window.matchMedia('(max-width: 760px)');
const btnTone = document.getElementById('btn-tone');


// The pages are paper; Dark turns the lamp down over them. The head
// script in index.html applies a stored choice before the first paint.
function initTheme() {
  setTheme(document.documentElement.dataset.theme, false);
  themeToggleBtn.addEventListener('click', () => {
    setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light', true);
  });
}

function setTheme(theme, store) {
  if (theme === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  if (store) {
    try { localStorage.setItem(THEME_KEY, theme === 'light' ? 'paper' : 'dark'); } catch { /* storage blocked */ }
  }
  themeToggleBtn.setAttribute('aria-pressed', String(theme !== 'light'));
}

function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2200);
}

// Load Data: both books at once; one that fails doesn't take the other down with it.
async function loadBook(book) {
  const res = await fetch(`${book.path}data/songs.json`);
  if (!res.ok) throw new Error(`${book.artist}: ${res.status}`);
  const data = await res.json();
  let meta = [];
  try {
    const metaRes = await fetch(`${book.path}data/albums.json`);
    if (metaRes.ok) meta = (await metaRes.json()).albums;
  } catch { /* covers and track order are optional */ }
  const byName = new Map(meta.map(m => [m.name, m]));
  const latest = new Set(data.latest_ids || []);
  for (const song of data.songs) Object.assign(song, { book, isLatest: latest.has(song.id) });
  for (const album of data.albums) {
    album.book = book;
    album.meta = byName.get(album.name) || null;
    const cover = album.meta && book.cover(album.meta);
    album.cover = cover ? book.path + cover : null;
  }
  return data;
}

async function loadData() {
  const loaded = await Promise.allSettled(BOOKS.map(loadBook));
  const books = loaded.filter(r => r.status === 'fulfilled').map(r => r.value);
  loaded.forEach((r, i) => {
    if (r.status === 'fulfilled') return;
    console.error('Error loading songs:', r.reason);
    showToast(`${BOOKS[i].artist}'s songs didn't load. Reload to try again.`);
  });
  if (!books.length) {
    mainBrowseArea.innerHTML = '<div class="no-results">The songs didn\'t load. Reload to try again.</div>';
    return;
  }
  const key = (song) => song.title.replace(/^[^\p{L}\p{N}]+/u, '');
  appData = {
    songs: books.flatMap(b => b.songs).sort((a, b) => key(a).localeCompare(key(b))),
    albums: books.flatMap(b => b.albums),
  };
  songsById = new Map(appData.songs.map(song => [song.id, song]));
  // Both books have a "Covers & Traditional": an album's slug has to say whose it is then.
  const names = appData.albums.map(a => albumSlug(a.name));
  appData.albums.forEach((a, i) => {
    a.slug = names.indexOf(names[i]) === names.lastIndexOf(names[i]) ? names[i] : `${a.book.id}-${names[i]}`;
  });
  handleRoute(true);
}

// ─── Whose songs ─────────────────────────────────────────────────────────

const inScope = (x) => currentArtist === 'all' || x.book.id === currentArtist;

// The address of a song, an album or the overview, for the artist on the switch.
function urlFor({ song, album } = {}) {
  const q = new URLSearchParams();
  if (currentArtist !== 'all') q.set('artist', currentArtist);
  if (song) q.set('song', song.id);
  else if (album) q.set('album', album.slug);
  return q.size ? `?${q}` : window.location.pathname;
}

// The chord library and the page's colour (css/site.css) follow the book on screen.
function useBook(book) {
  ({ STANDARD, libraryFingering, parseChordDefs, parseFret, diagramSVG, tuningStrings } = book.chords);
  document.body.dataset.artist = book.id;
}

const scopeBook = () => BOOKS.find(b => b.id === currentArtist) || BOOKS[0];

function setArtist(artist, force = false) {
  if (artist === currentArtist && !force) return;
  currentArtist = artist;
  tabButtons.forEach(btn => {
    if (btn.dataset.artist) setActive(btn, btn.dataset.artist === artist);
  });
  useBook(scopeBook());
  drawEmblem(scopeBook().emblem);
  headTitleEl.textContent = `The ${artist === 'all' ? BOOKS.map(b => b.artist).join(' and ') : scopeBook().artist} songbook`;
  buildTuningFilter();
  rerenderLists();
}

const known = (id) => (BOOKS.some(b => b.id === id) ? id : null);
const artistInUrl = () => known(new URLSearchParams(window.location.search).get('artist'));
function artistLastTime() {
  try { return known(localStorage.getItem(ARTIST_KEY)); } catch { return null; /* storage blocked */ }
}

// Route Handling. A link without an artist shows both, except the bare page, which opens on the
// artist picked last time; a link to the other one's song or album shows both too.
function handleRoute(first = false) {
  if (!appData) return;
  const params = new URLSearchParams(window.location.search);
  let artist = artistInUrl();

  const songId = params.get('song') || window.location.hash.slice(1);
  const song = /^\d+$/.test(songId) ? songById(Number(songId)) : null;
  const slug = params.get('album');
  const album = !song && slug ? appData.albums.find(a => a.slug === slug)
    || appData.albums.find(a => albumSlug(a.name) === slug && (!artist || a.book.id === artist)) : null;

  if (first) artist ||= artistLastTime();
  const item = song || album;
  setArtist(!artist || (item && item.book.id !== artist) ? 'all' : artist, first);
  if (first) history.replaceState(null, '', urlFor({ song, album }));

  if (song) {
    openSong(song, false);
    return;
  }
  closeSong(false);
  if (album) openAlbum(album, false);
  else closeAlbum(false);
}

window.addEventListener('popstate', () => handleRoute());

// ─── Albums ──────────────────────────────────────────────────────────────

const COVER_URL = (mbid, size = 250) => `https://coverartarchive.org/release-group/${mbid}/front-${size}`;

function albumSlug(name) {
  return name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const CALM = window.matchMedia('(prefers-reduced-motion: reduce)');

// Which part of the shop you're at: the case with all the albums, or the table with one open on it.
let stage = null; // the camera (js/turn.js)
const place = () => (currentAlbum || currentSong ? 'table' : 'case');
const linked = () => { const q = new URLSearchParams(location.search); return q.has('song') || q.has('album') || /^#\d+$/.test(location.hash); };
function walk() { queueMicrotask(() => stage?.go(place())); } // once everything that opens or shuts with it has
const toTop = () => { if (stage?.there && stage.here === place()) window.scrollTo({ top: 0, behavior: 'instant' }); }; // else the camera goes there

// A page is turned: the new one swings over from the back of the book.
function turnPage(el, from = 'right') {
  if (CALM.matches || stage?.here !== 'table' || !stage.there) return;
  el.style.transformOrigin = from === 'right' ? '0 40vh' : '100% 40vh';
  el.animate([{ transform: `perspective(2400px) rotateY(${from === 'right' ? 88 : -88}deg)` }, { transform: 'perspective(2400px) rotateY(0deg)' }], { duration: 520, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
}

let songsById = null; // the two books' ids don't overlap

function songById(id) {
  return songsById.get(id);
}

// Songs of an album in tracklist order: [{ n, title, song }] with song = null
// for tracks that aren't transcribed. Songs that aren't on the official
// tracklist come last.
function albumTracks(album) {
  const rows = [];
  const used = new Set();
  for (const t of album.meta?.tracks || []) {
    const song = t.song_id != null ? songById(t.song_id) : null;
    if (song) used.add(song.id);
    rows.push({ n: t.n, disc: t.disc || null, title: t.title, song });
  }
  const rest = album.song_ids
    .filter(id => !used.has(id))
    .map(songById)
    .filter(Boolean)
    .sort((a, b) => a.title.localeCompare(b.title));
  for (const song of rest) rows.push({ n: null, title: song.title, song, extra: true });
  return rows;
}

function albumCover(album, size, cls) {
  const wrap = document.createElement('div');
  wrap.className = `album-cover ${cls || ''}`;
  const fallback = document.createElement('span');
  fallback.className = 'album-cover-fallback';
  fallback.textContent = album.name;
  wrap.appendChild(fallback);
  if (album.cover) {
    // The self-hosted thumbnail first; a larger sleeve loads the archive's art over it.
    const srcs = [album.cover];
    if (size > 250 && album.meta.mbid) srcs.push(COVER_URL(album.meta.mbid, size));
    for (const src of srcs) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.decoding = 'async';
      if (size <= 250) img.loading = 'lazy';
      img.addEventListener('load', () => wrap.classList.add('has-img'));
      img.addEventListener('error', () => img.remove());
      wrap.appendChild(img);
    }
  }
  return wrap;
}

// A cover's main colour as a dark ground for its album page: the strongest hue in the
// thumbnail, deepened, at one fixed luminance so the text on it always reads. Null for a cover
// that's (nearly) black and white.
async function coverTint(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const N = 24;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0, N, N);
  const px = c.getImageData(0, 0, N, N).data;
  const lin = v => (v / 255) ** 2.2;
  const bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]); // chroma, then r g b weighted by it
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d < 24) continue;
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const bin = bins[Math.floor(h * 2) % 12];
    bin[0] += d;
    [r, g, b].forEach((v, k) => { bin[k + 1] += lin(v) * d; });
  }
  const [sum, ...rgb] = bins.reduce((a, b) => (b[0] > a[0] ? b : a));
  if (sum / (N * N) < 8) return null;
  const deep = rgb.map(v => v ** 1.5);
  const y = 0.2126 * deep[0] + 0.7152 * deep[1] + 0.0722 * deep[2];
  return `rgb(${deep.map(v => Math.round(255 * (0.016 * (0.85 * v / y + 0.15)) ** (1 / 2.2))).join(' ')})`;
}

async function tintAlbumPage(album) {
  const tint = album.cover ? await coverTint(album.cover).catch(() => null) : null;
  if (currentAlbum !== album) return; // another album opened meanwhile
  if (tint) document.body.style.setProperty('--cover-tint', tint);
  else document.body.style.removeProperty('--cover-tint');
}

function renderAlbumView() {
  if (!albumView || !appData) return;
  const filteredAlbums = getFilteredAlbums();

  albumView.innerHTML = '';
  if (filteredAlbums.length === 0) {
    albumView.innerHTML = '<div class="no-results">No albums match this filter.</div>';
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'cover-grid';

  filteredAlbums.forEach((album) => {
    const songs = album.song_ids.map(songById).filter(Boolean);
    const count = songs.filter(matchesTuning).length;

    const card = document.createElement('a');
    card.className = 'cover-card';
    card.href = urlFor({ album });
    card.dataset.album = album.slug;
    card.appendChild(albumCover(album, 250));

    const info = document.createElement('span');
    info.className = 'cover-info';
    const name = document.createElement('span');
    name.className = 'cover-name';
    name.textContent = album.name;
    const meta = document.createElement('span');
    meta.className = 'cover-meta';
    meta.textContent = [album.year, `${count} song${count === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
    info.append(name, ...whose(album, 'cover-artist'), meta);
    card.appendChild(info);

    card.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return; // allow open in new tab
      e.preventDefault();
      takeOut(album, card);
    });
    grid.appendChild(card);
  });

  // Another choice of them: they're put back on the boards (css/songbook.css).
  // Not the first ones of a page that takes over from the film: they stand there already.
  if (stage?.there && stage.here === 'case' && (laid || !takesOver('songbook'))) grid.classList.add('is-put');
  laid = true;
  albumView.appendChild(grid);
}

let laid = false;
let caseY = 0; // how far down the case you were when you took one out
let taking = false;

// Out of the case and down on the table, where it opens.
async function takeOut(album, card) {
  if (taking) return;
  taking = true;
  caseY = window.scrollY;
  const cover = card.querySelector('.album-cover');
  const from = spot(cover);
  openAlbum(album, true);
  const sleeve = albumDetailView.querySelector('.insert__sleeve');
  sleeve.classList.add('is-coming');
  cover.style.visibility = 'hidden';
  const copy = albumCover(album, 250, 'is-carried');
  const [gone] = await Promise.all([carry(copy, from, stage.at('table', sleeve.querySelector('.album-cover--large'))), stage.go('table')]);
  sleeve.classList.remove('is-coming');
  gone();
  cover.style.visibility = '';
  taking = false;
  if (sleeve.isConnected) unfold();
}

// With both artists on the page, whose album or song this is.
function whose(x, cls) {
  if (currentArtist !== 'all') return [];
  const who = document.createElement('span');
  who.className = cls;
  who.textContent = x.book.artist;
  return [who];
}

// The gatefold: the inside, with the tracklist on it, swings out from behind the cover
// (css/songbook.css). Only when it's opened from the grid, not each time it's drawn again.
function unfold() {
  const sleeve = albumDetailView.querySelector('.insert__sleeve');
  sleeve.classList.add('is-unfolding');
  sleeve.querySelector('.insert__inside').addEventListener('animationend', (e) => {
    if (e.target === e.currentTarget && !e.pseudoElement) sleeve.classList.remove('is-unfolding');
  });
}

// Back in the case: it folds shut and goes to its place on the board.
async function shutAlbum() {
  const album = currentAlbum;
  const sleeve = albumDetailView.querySelector('.insert__sleeve');
  if (!sleeve || currentSong || taking || CALM.matches) { closeAlbum(true); return; }
  taking = true;
  if (window.scrollY > 2) { window.scrollTo({ top: 0, behavior: 'smooth' }); await new Promise((ok) => setTimeout(ok, 350)); }
  sleeve.classList.remove('is-unfolding');
  sleeve.classList.add('is-folding');
  await Promise.allSettled(sleeve.querySelector('.insert__inside').getAnimations().map((a) => a.finished));
  taking = false;
  if (currentAlbum !== album || currentSong) return; // gone somewhere else meanwhile
  const from = spot(sleeve.querySelector('.album-cover--large'));
  sleeve.classList.add('is-coming');
  closeAlbum(true);
  const cover = albumView.offsetHeight && albumView.querySelector(`.cover-card[data-album="${album.slug}"] .album-cover`);
  if (!cover) return;
  taking = true;
  const to = stage.at('case', cover);
  const down = to.y > innerHeight * 0.8 ? caseY : 0; // it stands further down: you follow it there
  cover.style.visibility = 'hidden';
  const [gone] = await Promise.all([carry(albumCover(album, 250, 'is-carried'), from, { ...to, y: to.y - down }, { tilt: 4 }), stage.go('case').then(() => { if (down) window.scrollTo({ top: down, behavior: 'smooth' }); })]);
  cover.style.visibility = '';
  gone();
  cover.closest('a').focus({ preventScroll: true });
  taking = false;
}

function openAlbum(album, pushState = true) {
  if (currentSong) closeSong(false);
  document.body.classList.remove('has-song');
  songViewContainer.hidden = true;
  currentAlbum = album;
  useBook(album.book);
  if (pushState) history.pushState(null, '', urlFor({ album }));
  renderAlbumDetail();
  showInsert();
  document.title = `${album.name} — ${album.book.artist}`;
  toTop();
}

// The insert: the album's sleeve and tracklist, and the song's sheet beside it.
function showInsert() {
  document.body.classList.add('is-insert');
  walk();
}

function hideInsert() {
  document.body.classList.remove('is-insert');
  walk(); // what's on the table stays there until you're gone
}

// Back to browsing from an open album or song (search, A–Z, Albums).
function leaveInsert() {
  if (!document.body.classList.contains('is-insert')) return;
  closeSong(false);
  closeAlbum(false);
  history.pushState(null, '', urlFor());
}

function closeAlbum(pushState = true) {
  currentAlbum = null;
  if (!currentSong) {
    hideInsert();
    useBook(scopeBook());
    document.title = PAGE_TITLE;
  }
  if (pushState) history.pushState(null, '', urlFor());
}

function renderAlbumDetail() {
  const album = currentAlbum;
  if (!album || !albumDetailView) return;
  albumDetailView.innerHTML = '';

  const sleeve = document.createElement('div');
  sleeve.className = 'insert__sleeve';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'album-back';
  back.innerHTML = ARROW_SVG;
  back.append('All albums');
  back.addEventListener('click', shutAlbum);
  const h = document.createElement('h2');
  h.className = 'album-detail-title';
  h.textContent = album.name;
  const sub = document.createElement('p');
  sub.className = 'album-detail-sub';
  const rows = albumTracks(album);
  const have = rows.filter(r => r.song && !r.extra).length;
  const total = album.meta?.tracks?.length || 0;
  sub.textContent = [album.book.artist, album.year, total ? `${have} of ${total} tracks transcribed` : `${rows.length} songs`].filter(Boolean).join(' · ');
  // A record's worth of tracks fits on the inside of its sleeve; a box set's runs on below it.
  sleeve.classList.toggle('is-tight', rows.length > 10 && rows.length <= 14);
  sleeve.classList.toggle('is-long', rows.length > 14);
  tintAlbumPage(album);

  const list = document.createElement('ol');
  list.className = 'tracklist';
  list.setAttribute('aria-label', `${album.name} tracklist`);
  let lastDisc = null;
  let lastSide = null;
  let extrasHeading = false;
  for (const r of rows) {
    if (r.disc && r.disc !== lastDisc) {
      const d = document.createElement('li');
      d.className = 'tracklist-disc';
      d.textContent = `Disc ${r.disc}`;
      list.appendChild(d);
      lastDisc = r.disc;
    }
    if (r.extra && !extrasHeading && total) {
      const d = document.createElement('li');
      d.className = 'tracklist-disc';
      d.textContent = 'Also filed under this album';
      list.appendChild(d);
      extrasHeading = true;
    }
    const li = document.createElement('li');
    li.className = 'track';
    const side = /^([A-Z])\d/.exec(r.n || '')?.[1];
    if (side && lastSide && side !== lastSide) li.classList.add('is-side');
    if (side) lastSide = side;
    const num = document.createElement('span');
    num.className = 'track-num';
    num.textContent = r.n || '';
    li.appendChild(num);
    if (r.song) {
      if (!matchesTuning(r.song)) li.classList.add('is-dim');
      const link = createSongLink(r.song);
      if (r.song === currentSong) {
        li.classList.add('is-current');
        link.setAttribute('aria-current', 'true');
      }
      li.appendChild(link);
    } else {
      li.classList.add('is-missing');
      const t = document.createElement('span');
      t.className = 'track-title';
      t.textContent = r.title;
      li.appendChild(t);
    }
    list.appendChild(li);
  }

  const inside = document.createElement('div');
  inside.className = 'insert__inside';
  inside.append(h, sub, list);
  sleeve.append(back, albumCover(album, 500, 'album-cover--large'), inside);
  albumDetailView.append(sleeve);
}

// ─── Tuning filter ───────────────────────────────────────────────────────

const TUNING_NAMES = {
  EADGBE: 'Standard',
  DADGBE: 'Drop D',
  DADGBD: 'Double drop D',
  DGCFAD: 'D standard',
  CGCFAD: 'Drop C',
  EbAbDbGbBb: 'E♭ standard',
};

// Dylan's sheets name a tuning where Neil's spell it: one entry in the filter for both.
const TUNING_SPELLED = { Standard: 'EADGBE', 'Drop D': 'DADGBE', 'Double Drop D': 'DADGBD', 'Drop C': 'CGCFAD' };

function songTuning(song) {
  return TUNING_SPELLED[song.tuning] || song.tuning || 'none';
}

function matchesTuning(song) {
  return currentTuning === 'all' || songTuning(song) === currentTuning;
}

function buildTuningFilter() {
  if (!tuningSelect || !appData) return;
  const counts = new Map();
  for (const s of appData.songs.filter(inScope)) counts.set(songTuning(s), (counts.get(songTuning(s)) || 0) + 1);
  const order = [...counts.keys()].sort((a, b) => {
    if (a === 'none') return 1;
    if (b === 'none') return -1;
    return counts.get(b) - counts.get(a);
  });
  tuningSelect.innerHTML = '';
  const all = document.createElement('option');
  all.value = 'all';
  all.textContent = 'All tunings';
  tuningSelect.appendChild(all);
  for (const t of order) {
    const o = document.createElement('option');
    o.value = t;
    const label = t === 'none' ? 'Not specified' : (TUNING_NAMES[t] ? `${TUNING_NAMES[t]} (${t})` : t);
    o.textContent = `${label} · ${counts.get(t)}`;
    tuningSelect.appendChild(o);
  }
  if (!counts.has(currentTuning)) currentTuning = 'all';
  tuningSelect.value = currentTuning;
}

// Render A-Z View
function renderAZView() {
  if (!azView || !appData) return;
  const filteredSongs = getFilteredSongs();

  azView.innerHTML = '';
  if (filteredSongs.length === 0) {
    azView.innerHTML = '<div class="no-results">No songs match this filter.</div>';
    return;
  }

  // Group by first letter
  const groups = {};
  filteredSongs.forEach(s => {
    let first = s.title.replace(/^['"“‘]+/, '').charAt(0).toUpperCase();
    if (!/[A-Z]/.test(first)) first = '#';
    if (!groups[first]) groups[first] = [];
    groups[first].push(s);
  });

  const sortedLetters = Object.keys(groups).sort((a, b) => {
    if (a === '#') return -1;
    if (b === '#') return 1;
    return a.localeCompare(b);
  });

  // Render Alphabet jump bar
  if (alphaBar) {
    alphaBar.innerHTML = '';
    sortedLetters.forEach(l => {
      const btn = document.createElement('a');
      btn.className = 'alpha-btn';
      btn.href = `#letter-${l}`;
      btn.textContent = l;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const sec = document.getElementById(`letter-${l}`);
        if (sec) sec.scrollIntoView({ behavior: 'smooth' });
      });
      alphaBar.appendChild(btn);
    });
  }

  sortedLetters.forEach(l => {
    const sec = document.createElement('div');
    sec.className = 'letter-section';
    sec.id = `letter-${l}`;

    const heading = document.createElement('h2');
    heading.className = 'letter-heading';
    heading.textContent = l;
    sec.appendChild(heading);

    const grid = document.createElement('div');
    grid.className = 'song-grid';

    groups[l].forEach(song => {
      grid.appendChild(createSongLink(song, whose(song, 'song-who')));
    });

    sec.appendChild(grid);
    azView.appendChild(sec);
  });
}

// Helper: create a song link element
function createSongLink(song, who = []) {
  const a = document.createElement('a');
  a.className = 'song-link';
  a.href = urlFor({ song });

  const titleSpan = document.createElement('span');
  titleSpan.textContent = song.title;
  a.append(titleSpan, ...who);

  if (song.tag) {
    const tagSpan = document.createElement('span');
    tagSpan.className = `song-tag ${song.tag.toLowerCase()}`;
    tagSpan.textContent = song.tag;
    a.appendChild(tagSpan);
  }

  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // allow open in new tab
    e.preventDefault();
    if (taking) return;
    const was = currentSong;
    const back = was && currentAlbum && currentAlbum.song_ids.includes(song.id) && albumTracks(currentAlbum).findIndex((r) => r.song === song) < albumTracks(currentAlbum).findIndex((r) => r.song === was);
    openSong(song, true);
    turnPage(songViewContainer, back ? 'left' : 'right');
    if (!was) turnPage(albumDetailView, 'left');
  });

  return a;
}

// Filter helpers
function getFilteredSongs() {
  if (!appData) return [];
  let list = appData.songs.filter(inScope);

  if (currentFilter === 'studio') {
    list = list.filter(s => s.book.isStudio(s, s.album));
  } else if (currentFilter === 'unreleased') {
    list = list.filter(s => s.book.isUnreleased(s, s.album));
  } else if (currentFilter === 'cover') {
    list = list.filter(s => s.tag === 'cover' || s.album === 'Covers & Traditional');
  } else if (currentFilter === 'latest') {
    list = list.filter(s => s.isLatest);
  }

  return list.filter(matchesTuning);
}

function getFilteredAlbums() {
  if (!appData) return [];
  let list = appData.albums.filter(inScope);
  if (currentArtist === 'all') {
    // The two shelves run into one, by year; what has no year comes last.
    const year = (a) => parseInt(a.year, 10) || Infinity;
    list.sort((a, b) => (year(a) === year(b) ? 0 : year(a) - year(b)));
  }
  if (currentTuning !== 'all') {
    list = list.filter(a => a.song_ids.some(id => {
      const song = songById(id);
      return song && matchesTuning(song);
    }));
  }

  if (currentFilter === 'studio') {
    list = list.filter(a => a.book.isStudio(a, a.name));
  } else if (currentFilter === 'unreleased') {
    list = list.filter(a => a.book.isUnreleased(a, a.name));
  } else if (currentFilter === 'cover') {
    list = list.filter(a => a.name === 'Covers & Traditional');
  }

  return list;
}

// Search handling
function handleSearch(q) {
  q = q.trim().toLowerCase();
  if (!q) {
    searchClearBtn.style.display = 'none';
    searchView.classList.remove('active');
    searchView.style.display = 'none';
    if (currentTab === 'album') {
      albumView.classList.add('active');
      albumView.style.display = 'block';
      if (alphaBar) alphaBar.style.display = 'none';
    } else {
      azView.classList.add('active');
      azView.style.display = 'block';
      if (alphaBar) alphaBar.style.display = 'flex';
    }
    updateCountBadge();
    return;
  }

  searchClearBtn.style.display = 'block';
  if (!appData) return; // searched again once the songs are in (rerenderLists)
  albumView.classList.remove('active');
  albumView.style.display = 'none';
  azView.classList.remove('active');
  azView.style.display = 'none';
  if (alphaBar) alphaBar.style.display = 'none';

  searchView.classList.add('active');
  searchView.style.display = 'block';

  // Search in title, album, body, chords, notes
  const results = appData.songs.filter(s => inScope(s) && matchesTuning(s)).filter(s => {
    return s.title.toLowerCase().includes(q) ||
      (s.album && s.album.toLowerCase().includes(q)) ||
      (s.written_by && s.written_by.toLowerCase().includes(q)) ||
      (s.body && s.body.toLowerCase().includes(q)) ||
      (s.notes && s.notes.toLowerCase().includes(q));
  });

  searchView.innerHTML = '';
  const info = document.createElement('div');
  info.className = 'search-results-info';
  info.textContent = `Found ${results.length} song${results.length === 1 ? '' : 's'} matching "${q}":`;
  searchView.appendChild(info);

  if (results.length === 0) {
    const noRes = document.createElement('div');
    noRes.className = 'no-results';
    noRes.textContent = 'No matching songs found. Try a different title, lyric, or chord.';
    searchView.appendChild(noRes);
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'song-grid';

  results.forEach(s => {
    const item = createSongLink(s, whose(s, 'song-who'));
    grid.appendChild(item);
  });

  searchView.appendChild(grid);
  if (countBadge) countBadge.textContent = `${results.length} found`;
}

function updateCountBadge() {
  if (!countBadge || !appData) return;
  const count = getFilteredSongs().length;
  countBadge.textContent = `${count.toLocaleString('en')} songs`;
}

function setActive(btn, on) {
  btn.classList.toggle('active', on);
  btn.setAttribute('aria-pressed', String(on));
}

// Tab Switching
function switchTab(tab) {
  leaveInsert();
  currentTab = tab;
  tabButtons.forEach(btn => {
    if (btn.dataset.tab) setActive(btn, btn.dataset.tab === tab);
  });

  if (searchInput.value.trim()) {
    handleSearch(searchInput.value);
    return;
  }

  if (tab === 'album') {
    albumView.classList.add('active');
    albumView.style.display = 'block';
    azView.classList.remove('active');
    azView.style.display = 'none';
    if (alphaBar) alphaBar.style.display = 'none';
  } else {
    albumView.classList.remove('active');
    albumView.style.display = 'none';
    azView.classList.add('active');
    azView.style.display = 'block';
    if (alphaBar) alphaBar.style.display = 'flex';
  }
}

// Filter Switching
function switchFilter(filter) {
  currentFilter = filter;
  rerenderLists();
}

// Picked on the switch: remembered for the next visit, and in the address.
function pickArtist(artist) {
  setArtist(artist);
  history.replaceState(null, '', urlFor());
  try { localStorage.setItem(ARTIST_KEY, artist); } catch { /* storage blocked */ }
}

function rerenderLists() {
  if (!appData) return; // a filter clicked before the songs are in applies once they are
  renderAlbumView();
  renderAZView();
  if (currentAlbum) renderAlbumDetail();
  updateCountBadge();
  if (searchInput.value.trim()) {
    handleSearch(searchInput.value);
  }
}

// Open Song View
function openSong(song, pushState = true) {
  currentSong = song;
  transposeDelta = 0;
  stopAutoScroll();

  useBook(song.book);

  if (pushState) history.pushState(null, '', urlFor({ song }));

  document.title = `${song.title} — ${song.book.artist}`;
  btnTone.href = `../tone/?q=${encodeURIComponent(`${song.book.artist} – ${song.title}`)}`;
  currentAlbum = appData.albums.find(a => a.song_ids.includes(song.id)) || null;

  songTitleEl.textContent = song.title;
  const row = currentAlbum ? albumTracks(currentAlbum).find(r => r.song === song) : null;
  const side = row?.n && /^\d+$/.test(row.n) ? `Track ${row.n}` : row?.n;
  songAlbumBadgeEl.textContent = [song.book.artist, song.album, song.year, side].filter(Boolean).join(' · ');

  songMetaGridEl.innerHTML = '';
  if (song.written_by) addMetaItem('Written by', song.written_by);
  if (song.tuning) addMetaItem('Tuning', song.tuning);
  if (song.capo) addMetaItem('Capo', song.capo);
  songMetaGridEl.append(btnTone); // the chips row is rebuilt per song

  songNotesBoxEl.textContent = song.notes || '';
  songNotesBoxEl.hidden = !song.notes;

  renderTransposedBody();
  backLabelEl.textContent = currentAlbum ? currentAlbum.name : 'Songs';
  document.body.classList.add('has-song');
  songViewContainer.hidden = false;
  if (currentAlbum) renderAlbumDetail();
  renderTurn();
  showInsert();
  fitSheet();
  toTop();
  revealCurrentTrack();
}

// The album column scrolls on its own: keep the open track on screen.
function revealCurrentTrack() {
  albumDetailView.querySelector('.track.is-current')?.scrollIntoView({ block: 'nearest' });
}

// The neighbouring transcribed tracks, so the next song is one tap away
// where the tracklist is hidden.
function renderTurn() {
  const rows = currentAlbum ? albumTracks(currentAlbum).filter(r => r.song) : [];
  const i = rows.findIndex(r => r.song === currentSong);
  const prev = i > 0 ? rows[i - 1] : null;
  const next = i >= 0 && i < rows.length - 1 ? rows[i + 1] : null;
  sheetTurnEl.replaceChildren(...[prev && turnLink(prev, 'prev'), next && turnLink(next, 'next')].filter(Boolean));
  sheetTurnEl.hidden = !prev && !next;
  sheetNextEl.replaceChildren(...(next ? [turnLink(next, 'next')] : []));
}

function turnLink(r, dir) {
  const a = createSongLink(r.song);
  a.className = `turn turn--${dir}`;
  a.innerHTML = ARROW_SVG;
  const label = document.createElement('span');
  label.className = 'turn__label';
  const k = document.createElement('span');
  k.className = 'sr-only';
  k.textContent = dir === 'next' ? 'Next track: ' : 'Previous track: ';
  label.appendChild(k);
  const t = document.createElement('span');
  t.className = 'turn__title';
  if (r.n) {
    const n = document.createElement('b');
    n.textContent = r.n;
    t.append(n, ' ');
  }
  t.append(r.song.title);
  label.appendChild(t);
  a.appendChild(label);
  return a;
}

function addMetaItem(label, val) {
  const chip = document.createElement('span');
  chip.className = 'fact';
  const l = document.createElement('span');
  l.textContent = label;
  chip.append(l, String(val));
  songMetaGridEl.appendChild(chip);
}

// The song's chords, drawn: its own fingerings when it lists them,
// otherwise every chord in the sheet that has a known shape.
function renderDiagrams() {
  songChordDefsEl.innerHTML = '';
  songChordDefsEl.classList.remove('is-moved');
  const shown = new Map(); // name as shown -> name in the original key
  const notes = [];
  for (const d of currentSong.chord_defs || []) {
    const m = /^\s*([^:\s]+)\s*:\s*[xX0-9A-Fa-f]{6}(?:\s|$)/.exec(d);
    if (m) shown.set(transposeDelta ? transposeChord(m[1], transposeDelta) : m[1], m[1]);
    else if (d.trim()) notes.push(d.trim());
  }
  if (!shown.size) {
    for (const el of chordsDisplayEl.querySelectorAll('.chord')) {
      if (!shown.has(el.dataset.chord)) shown.set(el.dataset.chord, el.dataset.orig || el.dataset.chord);
    }
  }
  const strings = songIsStandard(currentSong) ? null : tuningStrings(currentSong.tuning);
  let capoNote = '';
  for (const [name, orig] of shown) {
    if (songChordDefsEl.childElementCount >= MAX_DIAGRAMS) break;
    const f = fingering(name, orig, transposeDelta);
    if (!f) continue;
    if (/capo/.test(f.note)) capoNote = f.note;
    const fig = document.createElement('figure');
    fig.className = 'diagram';
    fig.style.setProperty('--i', songChordDefsEl.childElementCount); // the pop (css/songbook.css)
    fig.innerHTML = diagramSVG(f.frets, { strings });
    fig.dataset.orig = orig;
    drawCapo(fig, f);
    const cap = document.createElement('figcaption');
    cap.textContent = name;
    fig.prepend(cap);
    songChordDefsEl.appendChild(fig);
    playable(fig.querySelector('svg'), f, name);
  }
  songChordsBoxEl.querySelectorAll('.diagrams__note').forEach((n) => n.remove());
  if (songChordDefsEl.querySelector('.is-playable')) notes.push('Tap a chord to strum it, or drag across its strings.');
  // Under the diagrams, so changing key doesn't push them down.
  for (const text of [capoNote && `${capoNote.replace('Same shape, capo', 'Capo')} for the song's own shapes.`, notes.join(' ')]) {
    if (!text) continue;
    const p = document.createElement('p');
    p.className = 'diagrams__note';
    p.textContent = text;
    songChordsBoxEl.appendChild(p);
  }
  songChordsBoxEl.hidden = !songChordDefsEl.childElementCount && !notes.length;
}

// The song's own shape at another key: a capo in the drawing, and the fret it's on.
function drawCapo(fig, f) {
  const at = Number(/capo (\d+)/.exec(f.note)?.[1] || 0);
  const pos = fig.querySelector('.pos');
  fig.dataset.fret = String(at || parseInt(pos?.textContent, 10) || 1);
  fig.dataset.capo = String(at);
  if (!at || pos) return; // drawn from higher up, the top line isn't the capo's fret: the note says it
  fig.querySelector('svg').insertAdjacentHTML('beforeend',
    `<rect class="capo" x="16" y="19" width="82" height="8" rx="4"/><text class="capo-at" x="11" y="27" text-anchor="end">${at}</text>`);
}

// ─── The hand moves ──────────────────────────────────────────────────────
// Changing key, every finger in the diagrams slides from where it was to its new place; one that
// isn't needed lifts off over the nut, a new one comes down from it. A shape that stays the same
// under a capo has its neck pass underneath instead.

const FINGERS = ':is(circle, rect).dot:not(.is-leaving)';
const middle = (d) => (d.tagName === 'rect'
  ? { x: Number(d.getAttribute('x')) + Number(d.getAttribute('width')) / 2, y: Number(d.getAttribute('y')) + 5 }
  : { x: Number(d.getAttribute('cx')), y: Number(d.getAttribute('cy')) });

function handsNow() {
  const hands = new Map();
  for (const fig of songChordDefsEl.querySelectorAll('.diagram')) {
    hands.set(fig.dataset.orig, {
      fret: Number(fig.dataset.fret),
      name: fig.querySelector('figcaption').textContent,
      fingers: [...fig.querySelectorAll(FINGERS)].map((d) => {
        const m = new DOMMatrix(getComputedStyle(d).transform); // still on its way: from there
        const at = middle(d);
        return { d, barre: d.tagName === 'rect', x: at.x + m.e, y: at.y + m.f };
      }),
    });
  }
  return hands;
}

function moveHands(before, delta) {
  songChordDefsEl.classList.add('is-moved'); // no pop: these diagrams were already here
  const ease = { duration: 520, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'backwards' };
  [...songChordDefsEl.querySelectorAll('.diagram')].forEach((fig, n) => {
    const was = before.get(fig.dataset.orig);
    if (!was) return;
    const svg = fig.querySelector('svg');
    const delay = Math.min(n, 12) * 18;
    const old = [...was.fingers];
    const fresh = [...fig.querySelectorAll(FINGERS)].map((d) => ({ d, barre: d.tagName === 'rect', ...middle(d) }));
    // Each finger takes the nearest place: closest pairs first, a barre only to a barre.
    const pairs = fresh.flatMap((b) => old.filter((a) => a.barre === b.barre).map((a) => ({ a, b, far: Math.hypot(a.x - b.x, a.y - b.y) })))
      .sort((p, q) => p.far - q.far);
    const done = new Set();
    for (const { a, b } of pairs) {
      if (done.has(a) || done.has(b)) continue;
      done.add(a).add(b);
      if (a.x === b.x && a.y === b.y) continue;
      const wide = b.barre ? ` scaleX(${a.d.getAttribute('width') / b.d.getAttribute('width')})` : '';
      b.d.style.transformOrigin = `${b.x}px ${b.y}px`;
      b.d.animate([{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px)${wide}` }, { transform: 'none' }], { ...ease, delay });
    }
    const nut = 22;
    for (const b of fresh) {
      if (!done.has(b)) b.d.animate([{ transform: `translateY(${nut - b.y}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { ...ease, delay });
    }
    for (const a of old) {
      if (done.has(a)) continue;
      const ghost = a.d.cloneNode();
      ghost.classList.add('is-leaving');
      ghost.style.transform = '';
      svg.append(ghost);
      const at = middle(a.d);
      const start = `translate(${a.x - at.x}px, ${a.y - at.y}px)`;
      ghost.animate([{ transform: start, opacity: 1 }, { transform: `translate(${a.x - at.x}px, ${nut - at.y}px)`, opacity: 0 }], { ...ease, delay, fill: 'both' }).onfinish = () => ghost.remove();
    }
    // Further up the neck: the frets pass under the hand.
    if (was.fret !== Number(fig.dataset.fret)) {
      const from = Number(fig.dataset.fret) > was.fret ? 18 : -18;
      svg.querySelectorAll('.fret').forEach((l, k) => l.animate(
        [{ transform: `translateY(${from}px)`, opacity: k === (from > 0 ? 5 : 0) ? 0 : 1 }, { transform: 'none', opacity: 1 }], { ...ease, delay }));
      svg.querySelector('.pos, .capo-at')?.animate([{ opacity: 0, transform: `translateY(${from / 2}px)` }, { opacity: 1, transform: 'none' }], { ...ease, delay });
      if (was.fret === 1) svg.querySelector('.capo')?.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { ...ease, delay });
    }
    const cap = fig.querySelector('figcaption');
    if (cap.textContent !== was.name) {
      cap.animate([{ opacity: 0, transform: `translateY(${delta > 0 ? 0.7 : -0.7}em)` }, { opacity: 1, transform: 'none' }],
        { duration: 280, delay, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' });
    }
  });
}

function renderTransposedBody() {
  if (!currentSong) return;
  hideChordPop(true);
  const rawBody = currentSong.body || '';
  const transposed = transposeSongText(rawBody, transposeDelta);

  // Chords become hover targets; the original name is kept for the song's own fingerings.
  const origLines = rawBody.split('\n');
  const lines = transposed.split('\n');
  const tabs = findTabs(origLines, openStrings());
  const inTab = new Map(tabs.flatMap((t) => [0, 1, 2, 3, 4, 5].map((k) => [t.line + k, k])));
  const formattedHtml = lines.map((line, li) => {
    if (inTab.has(li)) {
      const k = inTab.get(li);
      return `${k === 0 ? '<span class="tab">' : ''}${escapeHtml(origLines[li].trimEnd())}${k === 5 ? '</span>' : ''}`;
    }
    const hdrMatch = line.trim().match(/^===\s*(.*?)\s*===$/);
    if (hdrMatch) {
      return `<span class="section-header">${escapeHtml(hdrMatch[1])}</span>`;
    }
    if (isChordLine(line)) {
      const origTokens = (origLines[li] || '').split(/\s+/).filter(Boolean);
      let k = 0;
      return line.split(/(\s+)/).map(tok => {
        if (!tok || /^\s+$/.test(tok)) return tok;
        const orig = splitChordToken(origTokens[k++] || '')[1];
        const [pre, core, post] = splitChordToken(tok);
        if (core && isChord(core)) {
          return `${escapeHtml(pre)}<span class="chord" data-chord="${escapeHtml(core)}" data-orig="${escapeHtml(orig)}">${escapeHtml(core)}</span>${escapeHtml(post)}`;
        }
        return escapeHtml(tok);
      }).join('');
    }
    if (/^(INTRO|VERSE|CHORUS|BRIDGE|OUTRO|SOLO|RIFF):?/i.test(line.trim())) {
      return `<span class="section-header">${escapeHtml(line)}</span>`;
    }
    return escapeHtml(line);
  }).join('\n');

  chordsDisplayEl.innerHTML = formattedHtml;
  mountTabs(chordsDisplayEl, tabs, transposeDelta, btnTab); // the numbers stay, the pitch follows the key
  renderDiagrams();
  fitSheet();
  if (transposeValEl) {
    transposeValEl.textContent = transposeDelta === 0 ? '0' : (transposeDelta > 0 ? `+${transposeDelta}` : `${transposeDelta}`);
    transposeValEl.classList.toggle('is-shifted', transposeDelta !== 0);
  }
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Close Song View
function closeSong(pushState = true) {
  currentSong = null;
  stopAutoScroll();
  stopTab();
  hideChordPop(true);
  if (currentAlbum) {
    document.body.classList.remove('has-song');
    songViewContainer.hidden = true;
    renderAlbumDetail();
    document.title = `${currentAlbum.name} — ${currentAlbum.book.artist}`;
  } else {
    hideInsert();
    useBook(scopeBook());
    document.title = PAGE_TITLE;
  }
  if (pushState) {
    history.pushState(null, '', urlFor({ album: currentAlbum }));
  }
}

// Transpose Buttons
function changeTranspose(delta) {
  const hands = handsNow();
  transposeDelta += delta;
  if (transposeDelta > 11) transposeDelta = -11;
  if (transposeDelta < -11) transposeDelta = 11;
  renderTransposedBody();
  // The chord names roll to the new key, up or down with the transpose, and the fingers move.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    moveHands(hands, delta);
    chordsDisplayEl.querySelectorAll('.chord').forEach((c, k) => c.animate(
      [{ opacity: 0, transform: `translateY(${delta > 0 ? 0.7 : -0.7}em)` }, { opacity: 1, transform: 'none' }],
      { duration: 280, delay: Math.min(k, 40) * 6, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' },
    ));
  }
}

function resetTranspose() {
  const hands = handsNow();
  const back = -transposeDelta;
  transposeDelta = 0;
  renderTransposedBody();
  if (back && !matchMedia('(prefers-reduced-motion: reduce)').matches) moveHands(hands, back);
}

// Font Size: A−/A+ step from whatever size the sheet has now, and stick across songs.
function changeFontSize(delta) {
  const now = parseFloat(getComputedStyle(chordsDisplayEl).fontSize);
  fontPx = Math.max(10, Math.min(28, now + delta * 2));
  chordsDisplayEl.style.fontSize = `${fontPx}px`;
}

// On a phone the sheet's own size shrinks until its longest line fits, down to 11px;
// below that it scrolls sideways.
function fitSheet() {
  if (fontPx) return;
  chordsDisplayEl.style.fontSize = '';
  if (!PHONE.matches || !chordsDisplayEl.clientWidth) return;
  const cs = getComputedStyle(chordsDisplayEl);
  const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const room = chordsDisplayEl.clientWidth - pad;
  const need = chordsDisplayEl.scrollWidth - pad;
  if (need <= room) return;
  chordsDisplayEl.style.fontSize = `${Math.max(11, Math.floor(parseFloat(cs.fontSize) * room / need * 10) / 10)}px`;
}

// Auto Scroll
function toggleAutoScroll() {
  if (autoScrollTimer) {
    stopAutoScroll();
  } else {
    startAutoScroll();
  }
}

function startAutoScroll() {
  if (autoScrollTimer) clearInterval(autoScrollTimer);
  btnAutoScroll.setAttribute('aria-pressed', 'true');
  btnAutoScroll.textContent = 'Pause';

  autoScrollTimer = setInterval(() => {
    window.scrollBy(0, autoScrollSpeed);
    if ((window.innerHeight + window.scrollY) >= document.body.offsetHeight - 5) {
      stopAutoScroll();
    }
  }, 45);
}

function stopAutoScroll() {
  if (autoScrollTimer) {
    clearInterval(autoScrollTimer);
    autoScrollTimer = null;
  }
  if (btnAutoScroll) {
    btnAutoScroll.setAttribute('aria-pressed', 'false');
    btnAutoScroll.textContent = 'Auto scroll';
  }
}

// Copy chords
function copyChords() {
  if (!currentSong) return;
  const transposed = transposeSongText(currentSong.body, transposeDelta);
  const textToCopy = `${currentSong.title}\nAlbum: ${currentSong.album} ${currentSong.year ? '(' + currentSong.year + ')' : ''}\n\n${transposed}`;
  navigator.clipboard.writeText(textToCopy).then(() => {
    showToast('Chords copied to clipboard!');
  }).catch(() => {
    showToast('Failed to copy to clipboard.');
  });
}

// ─── Chord diagrams on hover / tap ──────────────────────────────────────

let popTarget = null;
let popPinned = false;

function songIsStandard(song) {
  return !song.tuning || song.tuning === STANDARD;
}

// Which fingering to show for a chord element, and why.
function fingeringFor(el) {
  if (!currentSong) return null;
  return fingering(el.dataset.chord, el.dataset.orig || el.dataset.chord, transposeDelta);
}

function fingering(name, orig, delta) {
  const defs = parseChordDefs(currentSong.chord_defs);
  if (delta === 0 && defs.has(orig)) return { frets: defs.get(orig), note: 'From this song' };
  if (songIsStandard(currentSong)) {
    const lib = libraryFingering(name);
    if (lib) return { frets: lib.frets, note: lib.bassNote ? `Bass note ${lib.bassNote}` : '' };
  }
  if (defs.has(orig)) {
    const capo = ((delta % 12) + 12) % 12;
    return { frets: defs.get(orig), note: capo ? `Same shape, capo ${capo}` : 'From this song' };
  }
  return null;
}

// The song's open strings, or null when its tuning isn't six readable notes.
// A chord out of the book, large beside its title, to strum.
function drawEmblem({ name, frets }) {
  const box = document.getElementById('book-chord');
  box.innerHTML = diagramSVG(frets);
  const cap = document.createElement('figcaption');
  cap.textContent = name;
  box.append(cap);
  strummable(box.querySelector('svg'), [...frets].map(parseFret).map((v, i) => (v == null ? null : [40, 45, 50, 55, 59, 64][i] + v)), name);
}

function openStrings() {
  return songIsStandard(currentSong) ? STANDARD_TUNING : parseTuning(tuningStrings(currentSong.tuning)?.join(''));
}

// Tap a diagram to hear it, in the song's tuning and at the key on screen: a shape shown with a
// capo sounds that much higher. A tuning we can't read stays a drawing.
function playable(svg, f, name) {
  const t = openStrings();
  if (!t) return;
  const capo = Number(/capo (\d+)/.exec(f.note)?.[1] || 0);
  strummable(svg, [...f.frets].map(parseFret).map((v, i) => (v == null ? null : t.midi[i] + v + capo)), name);
}

function showChordPop(el, pinned = false) {
  if (!chordPop) return;
  const f = fingeringFor(el);
  const name = el.dataset.chord;
  const standard = songIsStandard(currentSong);
  const strings = standard ? null : tuningStrings(currentSong.tuning);

  chordPop.innerHTML = '';
  const title = document.createElement('div');
  title.className = 'chord-pop-name';
  title.textContent = name;
  chordPop.appendChild(title);

  if (f) {
    const box = document.createElement('div');
    box.innerHTML = diagramSVG(f.frets, { strings });
    chordPop.appendChild(box.firstElementChild);
    if (pinned) playable(chordPop.querySelector('svg'), f, name);
    const code = document.createElement('div');
    code.className = 'chord-pop-code';
    code.textContent = f.frets;
    chordPop.appendChild(code);
  }
  const notes = [];
  if (f?.note) notes.push(f.note);
  if (!standard) notes.push(`Tuning ${currentSong.tuning}`);
  if (!f) notes.push(standard ? 'No diagram for this chord' : 'No fingering for this tuning');
  if (notes.length) {
    const n = document.createElement('div');
    n.className = 'chord-pop-note';
    n.textContent = notes.join(' · ');
    chordPop.appendChild(n);
  }

  popTarget = el;
  popPinned = pinned;
  chordPop.classList.toggle('is-pinned', pinned);
  chordPop.hidden = false;
  positionChordPop();
}

function positionChordPop() {
  if (!popTarget || chordPop.hidden) return;
  const r = popTarget.getBoundingClientRect();
  const w = chordPop.offsetWidth;
  const h = chordPop.offsetHeight;
  let left = r.left + r.width / 2 - w / 2;
  left = Math.max(8, Math.min(window.innerWidth - w - 8, left));
  let top = r.bottom + 8;
  if (top + h > window.innerHeight - 8) top = r.top - h - 8;
  chordPop.style.left = `${Math.round(left)}px`;
  chordPop.style.top = `${Math.round(Math.max(8, top))}px`;
}

function hideChordPop(force = false) {
  if (!chordPop || (popPinned && !force)) return;
  chordPop.hidden = true;
  popTarget = null;
  popPinned = false;
}

function setupChordPop() {
  for (const host of [chordsDisplayEl]) {
    if (!host) continue;
    host.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target.closest('.chord');
      if (el && el !== popTarget && !popPinned) showChordPop(el);
    });
    host.addEventListener('pointerout', (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target.closest('.chord');
      if (el && !el.contains(e.relatedTarget)) hideChordPop();
    });
    // Tap (touch) or click pins the diagram until you tap elsewhere.
    host.addEventListener('click', (e) => {
      const el = e.target.closest('.chord');
      if (!el) return;
      e.stopPropagation();
      if (popPinned && popTarget === el) hideChordPop(true);
      else showChordPop(el, true);
    });
  }
  document.addEventListener('click', (e) => {
    if (!chordPop.contains(e.target)) hideChordPop(true);
  });
  // Follow the chord while the page scrolls (also during auto-scroll).
  window.addEventListener('scroll', () => {
    if (popTarget && !popTarget.isConnected) hideChordPop(true);
    else positionChordPop();
  }, { passive: true });
  window.addEventListener('resize', () => hideChordPop(true));
  PHONE.addEventListener('change', fitSheet);
  document.fonts?.ready.then(fitSheet);
}

// Event Listeners
function setupEvents() {
  setupChordPop();

  if (tuningSelect) {
    tuningSelect.addEventListener('change', () => {
      currentTuning = tuningSelect.value;
      rerenderLists();
      tuningSelect.blur();
    });
  }

  // Search
  searchInput.addEventListener('input', (e) => {
    if (e.target.value.trim()) leaveInsert();
    handleSearch(e.target.value);
  });

  searchClearBtn.addEventListener('click', () => {
    searchInput.value = '';
    handleSearch('');
    searchInput.focus();
  });

  // Shortcut key '/' to focus search
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
      // A short flash shows where the key went.
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        searchInput.animate([{ boxShadow: '0 0 0 6px var(--accent)' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 450, easing: 'ease-out' });
      }
    } else if (e.key === 'Escape') {
      if (currentSong) {
        closeSong(true);
      } else if (currentAlbum) {
        shutAlbum();
      } else if (searchInput.value) {
        searchInput.value = '';
        handleSearch('');
      }
    }
  });

  // The segmented controls' grey thumb slides to the chosen segment.
  for (const group of new Set([...tabButtons].map((b) => b.parentElement))) {
    const thumb = document.createElement('span');
    thumb.className = 'seg-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    group.prepend(thumb);
    group.classList.add('has-thumb');
    const place = () => {
      const on = group.querySelector('.tab-btn.active');
      if (!on?.offsetWidth) return; // the bar's own is hidden while an album is open
      thumb.style.width = `${on.offsetWidth}px`;
      thumb.style.transform = `translateX(${on.offsetLeft}px)`;
    };
    place();
    requestAnimationFrame(() => group.classList.add('is-ready')); // no slide on the first placement
    new MutationObserver(place).observe(group, { subtree: true, attributes: true, attributeFilter: ['class'] });
    new ResizeObserver(place).observe(group);
  }

  // Tabs
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.tab) {
        switchTab(btn.dataset.tab);
      } else if (btn.dataset.filter) {
        tabButtons.forEach(b => {
          if (b.dataset.filter) setActive(b, b === btn);
        });
        switchFilter(btn.dataset.filter);
      } else {
        pickArtist(btn.dataset.artist);
      }
    });
  });

  // Song view buttons
  document.getElementById('btn-back-to-browse').addEventListener('click', () => closeSong(true));
  document.getElementById('btn-transpose-down').addEventListener('click', () => changeTranspose(-1));
  document.getElementById('btn-transpose-up').addEventListener('click', () => changeTranspose(1));
  document.getElementById('btn-transpose-reset').addEventListener('click', () => resetTranspose());
  document.getElementById('btn-font-down').addEventListener('click', () => changeFontSize(-1));
  document.getElementById('btn-font-up').addEventListener('click', () => changeFontSize(1));
  btnAutoScroll.addEventListener('click', toggleAutoScroll);
  btnTab.addEventListener('click', toggleTab);
  document.getElementById('btn-copy').addEventListener('click', copyChords);
  document.getElementById('btn-print').addEventListener('click', () => window.print());

  // Stop autoscroll on user scroll gesture
  window.addEventListener('wheel', () => stopAutoScroll(), { passive: true });
  window.addEventListener('touchmove', () => stopAutoScroll(), { passive: true });
}

initTheme();
setArtist(artistInUrl() || artistLastTime() || 'all');
setupEvents();
// ─── The shop ────────────────────────────────────────────────────────────

stage = createStage(document.getElementById('stage'), {
  shop: 'songbook',
  from: { x: -5.175, z: 14.4, h: 1.6, yaw: 0, f: 900, shift: -98 / 1600 },
  places: {
    case: {
      cam: { x: -5.63, z: 14.695, h: 1.6, yaw: -90, f: (1600 * 1.35) / 1.4, shift: (1.93375 - 1.6) / 1.4 }, d: 1.35,
      geo: { w: 1400, y0: 2240 - 40000, y1: 2240, cy: 1600, mid: 1933.75 }, under: innerWidth < 760 ? 0 : 24,
      fit: (w) => (w < 760 ? w / 500 : w < 1100 ? w / 900 : 0),
      tall: () => Math.max(mainBrowseArea.offsetTop + mainBrowseArea.offsetHeight + 40, innerHeight - 52),
    },
    table: {
      cam: { x: -5.2, z: 15.25, h: 0.8 + 1.15, yaw: 0, pitch: -90, f: (1600 * 1.15) / 1.3, shift: 0.335 / 1.3 }, d: 1.15,
      geo: { w: 1300, y0: 620 - 60000, y1: 620, cy: 0, mid: 335 }, plate: 'plate-2',
      fit: () => 0.9,
      tall: () => Math.max(insertEl.offsetTop + insertEl.offsetHeight + 60, innerHeight - 52),
    },
  },
  start: () => (linked() ? 'table' : 'case'),
  straight: linked, // from a link: straight to the page
  landed: (turned, name) => {
    if (appData && name !== place()) { walk(); return; }
    if (name === 'case') { document.body.style.removeProperty('--cover-tint'); albumDetailView.textContent = ''; document.body.classList.remove('has-song'); songViewContainer.hidden = true; }
    setTimeout(() => stage.prepare(name === 'case' ? 'table' : 'case'), 2500);
  },
});
for (const el of [mainBrowseArea, insertEl]) new ResizeObserver(() => { if (stage.there) stage.lay(); }).observe(el);

loadData();
