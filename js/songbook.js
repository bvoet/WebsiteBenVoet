// Chords, tabs and tunings for a songbook (SongX, Dylanchords): the overview of album covers, an
// open album and the song sheet. Each book's own script passes its names, filters and chord library
// to start(); the two index.html files share one structure.
import { transposeSongText, transposeChord, isChordLine, isChord, splitChordToken } from './transpose.js?v=20261219a';
import { strummable } from './strum.js?v=20261224a';
import { findTabs } from './tab-parse.js?v=20261224a';
import { waveIn } from './wave-in.js?v=20261224c';
import { flyTiles, settle } from './cover-tiles.js?v=20261227a';
import { mountTabs, stopTab, toggleTab } from './tab.js?v=20261224a';
import { parseTuning, STANDARD as STANDARD_TUNING } from './music.js';

// Set by start().
let BOOK, ARTIST, BOOK_TITLE, THEME_KEY, STANDARD, isStudio, isUnreleased;
let libraryFingering, parseChordDefs, parseFret, diagramSVG, tuningStrings;

let appData = null;
let albumMeta = null; // data/albums.json: cover ids or paths + official track order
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


// The sheet is dark like the site; the Light button prints it on white paper. The head
// script in index.html applies a stored choice before the first paint.
function initTheme() {
  let stored = null;
  try { stored = localStorage.getItem(THEME_KEY); } catch { /* storage blocked */ }
  setTheme(stored === 'paper' ? 'light' : 'dark', false);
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
  themeToggleBtn.setAttribute('aria-pressed', String(theme === 'light'));
}

function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  setTimeout(() => toastEl.classList.remove('show'), 2200);
}

// Load Data
async function loadData() {
  try {
    const res = await fetch('data/songs.json');
    if (!res.ok) throw new Error('Failed to load songs.json');
    appData = await res.json();
    try {
      const metaRes = await fetch('data/albums.json');
      if (metaRes.ok) albumMeta = await metaRes.json();
    } catch { /* covers and track order are optional */ }
    buildTuningFilter();
    renderAlbumView();
    renderAZView();
    updateCountBadge();
    handleInitialRoute();
  } catch (err) {
    console.error('Error loading songs:', err);
    if (mainBrowseArea) {
      mainBrowseArea.innerHTML = `<div class="no-results">Error loading song database: ${err.message}</div>`;
    }
  }
}

// Route Handling
function handleInitialRoute() {
  const params = new URLSearchParams(window.location.search);
  const songParam = params.get('song');
  const hash = window.location.hash.replace('#', '');
  const targetId = songParam || hash;

  if (targetId && !isNaN(targetId)) {
    const s = appData.songs.find(x => x.id === parseInt(targetId, 10));
    if (s) {
      openSong(s, false);
      return;
    }
  }
  closeSong(false);

  const albumParam = params.get('album');
  const album = albumParam && getAllAlbums().find(a => albumSlug(a.name) === albumParam);
  if (album) openAlbum(album, false);
  else closeAlbum(false);
}

window.addEventListener('popstate', () => {
  handleInitialRoute();
});

// ─── Albums ──────────────────────────────────────────────────────────────

const COVER_URL = (mbid, size = 250) => `https://coverartarchive.org/release-group/${mbid}/front-${size}`;

function albumSlug(name) {
  return name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// Albums from songs.json, enriched with MusicBrainz data when available.
// Grows `from` into whatever `find()` returns after `update()` runs (a same-page view
// transition named `name`). Without support or with reduced motion it just updates.
function morph(from, name, update, find) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
    return;
  }
  from.style.viewTransitionName = name;
  const vt = document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    update();
    const to = find();
    if (to) to.style.viewTransitionName = name;
  });
  vt.finished.finally(() => { const to = find(); if (to) to.style.viewTransitionName = ''; });
}

function getAllAlbums() {
  if (!appData) return [];
  const meta = new Map((albumMeta?.albums || []).map(a => [a.name, a]));
  return appData.albums.map(a => ({ ...a, meta: meta.get(a.name) || null }));
}

function songById(id) {
  return appData.songs.find(s => s.id === id);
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
  if (album.meta?.cover) {
    const img = document.createElement('img');
    img.src = album.meta.cover;
    img.alt = `${album.name} cover`;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('load', () => wrap.classList.add('has-img'));
    img.addEventListener('error', () => img.remove());
    wrap.appendChild(img);
  } else if (album.meta?.mbid) {
    // The self-hosted 250 px thumbnail first; a larger sleeve loads the archive's art over it.
    const srcs = [`images/covers/${album.meta.mbid}.jpg`];
    if (size > 250) srcs.push(COVER_URL(album.meta.mbid, size));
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
  const src = album.meta?.cover || (album.meta?.mbid && `images/covers/${album.meta.mbid}.jpg`);
  const tint = src ? await coverTint(src).catch(() => null) : null;
  if (currentAlbum !== album) return null; // another album opened meanwhile
  if (tint) document.body.style.setProperty('--cover-tint', tint);
  else document.body.style.removeProperty('--cover-tint');
  return tint;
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
    card.href = `?album=${albumSlug(album.name)}`;
    card.appendChild(albumCover(album, 250));

    const info = document.createElement('span');
    info.className = 'cover-info';
    const name = document.createElement('span');
    name.className = 'cover-name';
    name.textContent = album.name;
    const meta = document.createElement('span');
    meta.className = 'cover-meta';
    meta.textContent = [album.year, `${count} song${count === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
    info.append(name, meta);
    card.appendChild(info);

    card.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return; // allow open in new tab
      e.preventDefault();
      wallY = window.scrollY;
      if (breakOpen(album, card)) return;
      // Without its picture the cover just grows into the album's sleeve, and the sleeve folds open.
      morph(card.querySelector('.album-cover'), 'sleeve', () => {
        openAlbum(album, true);
        unfold();
      }, () => document.querySelector('.album-cover--large'));
    });
    grid.appendChild(card);
  });

  albumView.appendChild(grid);
  wave?.disconnect();
  wave = waveIn(grid);
}

let wave = null; // brings the covers in (css/songbook.css)
let wallY = 0; // where the grid was when an album opened
let tinted = null; // promise of the open album's colour

// The cover breaks into tiles that lay the page's colour and put the cover together again, large
// (js/cover-tiles.js); then the sleeve folds open. False when there's no picture to break.
function breakOpen(album, card) {
  const img = card.querySelector('.album-cover img');
  if (!img?.complete || !img.naturalWidth || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const small = card.querySelector('.album-cover').getBoundingClientRect();
  const go = () => {
    openAlbum(album, true);
    document.body.classList.add('is-tiling');
    const sleeve = albumDetailView.querySelector('.insert__sleeve');
    const cover = sleeve.querySelector('.album-cover--large');
    sleeve.classList.add('is-tiled');
    unfold();
    cover.style.visibility = 'hidden';
    flyTiles({
      img, small, large: cover.getBoundingClientRect(), tint: tinted,
      landed() { cover.style.visibility = ''; },
      done: untile,
    });
  };
  // The grid fades out behind them.
  if (document.startViewTransition) document.startViewTransition(go);
  else go();
  return true;
}

// Back to the grid the same way: the page's colour lifts off it and is the small cover again.
function flyHome(album) {
  const cover = albumDetailView.querySelector('.album-cover--large');
  const img = cover?.querySelector('img');
  if (!img?.complete || !img.naturalWidth) return false;
  const large = cover.getBoundingClientRect();
  const tint = getComputedStyle(document.body).backgroundColor;
  closeAlbum(true);
  window.scrollTo({ top: wallY, behavior: 'auto' });
  document.body.classList.add('is-tiling');
  const place = gridCover(album);
  if (!place) { untile(); return true; }
  place.style.visibility = 'hidden';
  flyTiles({
    img, small: place.getBoundingClientRect(), large, tint, home: true,
    done() { place.style.visibility = ''; untile(); },
  });
  return true;
}

const gridCover = (album) => albumView.querySelector(`.cover-card[href="?album=${albumSlug(album.name)}"] .album-cover`);

// The page takes over the colour the tiles laid, without its usual fade.
function untile() {
  document.body.style.transition = 'none';
  document.body.classList.remove('is-tiling');
  void getComputedStyle(document.body).backgroundColor;
  document.body.style.transition = '';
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

// Back to the grid: it folds shut and the cover goes back to its place.
async function shutAlbum() {
  const album = currentAlbum;
  const sleeve = albumDetailView.querySelector('.insert__sleeve');
  if (!sleeve || currentSong || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    closeAlbum(true);
    window.scrollTo({ top: wallY, behavior: 'auto' });
    return;
  }
  if (sleeve.classList.contains('is-folding')) return;
  sleeve.classList.remove('is-unfolding');
  sleeve.classList.add('is-folding');
  await Promise.allSettled(sleeve.querySelector('.insert__inside').getAnimations().map((a) => a.finished));
  if (currentAlbum !== album || currentSong) return; // gone somewhere else meanwhile
  if (flyHome(album)) return;
  morph(sleeve.querySelector('.album-cover--large'), 'sleeve', () => {
    closeAlbum(true);
    window.scrollTo({ top: wallY, behavior: 'auto' });
  }, () => gridCover(album));
}

function openAlbum(album, pushState = true) {
  settle();
  if (currentSong) closeSong(false);
  currentAlbum = album;
  if (pushState) history.pushState({ album: album.name }, '', `?album=${albumSlug(album.name)}`);
  renderAlbumDetail();
  showInsert();
  document.title = `${album.name} — ${BOOK}`;
  window.scrollTo({ top: 0, behavior: 'auto' });
}

// The insert: the album's sleeve and tracklist, and the song's sheet beside it.
function showInsert() {
  insertEl.hidden = false;
  mainBrowseArea.hidden = true;
  document.body.classList.add('is-insert');
}

function hideInsert() {
  insertEl.hidden = true;
  mainBrowseArea.hidden = false;
  document.body.classList.remove('is-insert', 'has-song');
}

// Back to browsing from an open album or song (search, A–Z, Albums).
function leaveInsert() {
  if (!document.body.classList.contains('is-insert')) return;
  closeSong(false);
  closeAlbum(false);
  history.pushState(null, '', window.location.pathname);
}

function closeAlbum(pushState = true) {
  settle();
  currentAlbum = null;
  document.body.style.removeProperty('--cover-tint'); // the next album starts black
  albumDetailView.innerHTML = '';
  if (!currentSong) {
    // The covers that were in view are simply there again.
    albumView.querySelectorAll('.cover-card.is-in').forEach((c) => c.classList.add('is-here'));
    hideInsert();
    document.title = BOOK_TITLE;
  }
  if (pushState) history.pushState(null, '', window.location.pathname);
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
  sub.textContent = [album.year, total ? `${have} of ${total} tracks transcribed` : `${rows.length} songs`].filter(Boolean).join(' · ');
  // A record's worth of tracks fits on the inside of its sleeve; a box set's runs on below it.
  sleeve.classList.toggle('is-tight', rows.length > 10 && rows.length <= 14);
  sleeve.classList.toggle('is-long', rows.length > 14);
  tinted = tintAlbumPage(album);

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

function songTuning(song) {
  return song.tuning || 'none';
}

function matchesTuning(song) {
  return currentTuning === 'all' || songTuning(song) === currentTuning;
}

function buildTuningFilter() {
  if (!tuningSelect || !appData) return;
  const counts = new Map();
  for (const s of appData.songs) counts.set(songTuning(s), (counts.get(songTuning(s)) || 0) + 1);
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
      grid.appendChild(createSongLink(song));
    });

    sec.appendChild(grid);
    azView.appendChild(sec);
  });
}

// Helper: create a song link element
function createSongLink(song) {
  const a = document.createElement('a');
  a.className = 'song-link';
  a.href = `?song=${song.id}`;

  const titleSpan = document.createElement('span');
  titleSpan.textContent = song.title;
  a.appendChild(titleSpan);

  if (song.tag) {
    const tagSpan = document.createElement('span');
    tagSpan.className = `song-tag ${song.tag.toLowerCase()}`;
    tagSpan.textContent = song.tag;
    a.appendChild(tagSpan);
  }

  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // allow open in new tab
    e.preventDefault();
    // The title flies from the list into the sheet's heading.
    morph(titleSpan, 'song-title', () => openSong(song, true), () => songTitleEl);
  });

  return a;
}

// Filter helpers
function getFilteredSongs() {
  if (!appData) return [];
  let list = appData.songs;

  if (currentFilter === 'studio') {
    list = list.filter(s => isStudio(s, s.album));
  } else if (currentFilter === 'unreleased') {
    list = list.filter(s => isUnreleased(s, s.album));
  } else if (currentFilter === 'cover') {
    list = list.filter(s => s.tag === 'cover' || s.album === 'Covers & Traditional');
  } else if (currentFilter === 'latest') {
    const latestIds = new Set(appData.latest_ids || []);
    list = list.filter(s => latestIds.has(s.id));
  }

  return list.filter(matchesTuning);
}

function getFilteredAlbums() {
  if (!appData) return [];
  let list = getAllAlbums();
  if (currentTuning !== 'all') {
    list = list.filter(a => a.song_ids.some(id => {
      const song = songById(id);
      return song && matchesTuning(song);
    }));
  }

  if (currentFilter === 'studio') {
    list = list.filter(a => isStudio(a, a.name));
  } else if (currentFilter === 'unreleased') {
    list = list.filter(a => isUnreleased(a, a.name));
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
  albumView.classList.remove('active');
  albumView.style.display = 'none';
  azView.classList.remove('active');
  azView.style.display = 'none';
  if (alphaBar) alphaBar.style.display = 'none';

  searchView.classList.add('active');
  searchView.style.display = 'block';

  // Search in title, album, body, chords, notes
  const results = appData.songs.filter(matchesTuning).filter(s => {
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
    const item = createSongLink(s);
    grid.appendChild(item);
  });

  searchView.appendChild(grid);
  if (countBadge) countBadge.textContent = `${results.length} found`;
}

function updateCountBadge() {
  if (!countBadge || !appData) return;
  const count = getFilteredSongs().length;
  countBadge.textContent = `${count} songs`;
}

// Tab Switching
function switchTab(tab) {
  leaveInsert();
  currentTab = tab;
  tabButtons.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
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

function rerenderLists() {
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
  settle();
  currentSong = song;
  transposeDelta = 0;
  stopAutoScroll();

  if (pushState) {
    history.pushState({ songId: song.id }, '', `?song=${song.id}`);
  }

  document.title = `${song.title} — ${BOOK}`;
  btnTone.href = `../tone/?q=${encodeURIComponent(`${ARTIST} – ${song.title}`)}`;
  currentAlbum = getAllAlbums().find(a => a.song_ids.includes(song.id)) || null;

  songTitleEl.textContent = song.title;
  const row = currentAlbum ? albumTracks(currentAlbum).find(r => r.song === song) : null;
  const side = row?.n && /^\d+$/.test(row.n) ? `Track ${row.n}` : row?.n;
  songAlbumBadgeEl.textContent = [song.album, song.year, side].filter(Boolean).join(' · ');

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
  window.scrollTo({ top: 0, behavior: 'auto' });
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
  document.body.classList.remove('has-song');
  songViewContainer.hidden = true;
  if (currentAlbum) {
    renderAlbumDetail();
    document.title = `${currentAlbum.name} — ${BOOK}`;
  } else {
    hideInsert();
    document.title = BOOK_TITLE;
  }
  if (pushState) {
    history.pushState(null, '', currentAlbum ? `?album=${albumSlug(currentAlbum.name)}` : window.location.pathname);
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
// A chord out of the book, large beside its title, to strum. From the landing page the six
// strings come down into it (js/six.js).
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
      thumb.hidden = !on;
      if (!on) return;
      thumb.style.width = `${on.offsetWidth}px`;
      thumb.style.transform = `translateX(${on.offsetLeft}px)`;
    };
    place();
    requestAnimationFrame(() => group.classList.add('is-ready')); // no slide on the first placement
    new MutationObserver(place).observe(group, { subtree: true, attributes: true, attributeFilter: ['class'] });
    addEventListener('resize', place);
    document.fonts?.ready.then(place);
  }

  // Tabs
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.tab) {
        switchTab(btn.dataset.tab);
      } else if (btn.dataset.filter) {
        tabButtons.forEach(b => {
          if (b.dataset.filter) b.classList.remove('active');
        });
        btn.classList.add('active');
        switchFilter(btn.dataset.filter);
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

// cfg: { book, artist (for the Tone Match link), title (the overview's tab title), themeKey,
// isStudio(songOrAlbum, albumName), isUnreleased(songOrAlbum, albumName), chords (the book's chords.js) }.
export function start(cfg) {
  ({ book: BOOK, artist: ARTIST, title: BOOK_TITLE, themeKey: THEME_KEY, isStudio, isUnreleased } = cfg);
  ({ STANDARD, libraryFingering, parseChordDefs, parseFret, diagramSVG, tuningStrings } = cfg.chords);
  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    drawEmblem(cfg.emblem);
    setupEvents();
    loadData();
  });
}
