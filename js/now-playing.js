// Landing page: what Ben is listening to on Spotify, written as the last sentence of the
// hero's lead ("Right now I'm listening to <cover> Title by Artist."). While a song plays, the
// cover's colour goes out in a 'nowplaying' event and the strings under the lead hum in it
// (js/strings.js); window.nowPlaying keeps the latest one for a late listener.
// Primary source: a small Cloudflare Worker (workers/now-playing/) that talks to the
// Spotify API in near real time. Fallback: Last.fm scrobbles, which lag behind.
// Neither source needs a secret in this file: the Worker keeps Spotify's, and the
// Last.fm key is public and read-only.

// Set after deploying the Worker, e.g. 'https://benvoet-now-playing.<name>.workers.dev'.
// Empty means: Last.fm only.
const WORKER_URL = 'https://benvoet-now-playing.voetben.workers.dev/';

const LASTFM_USER = 'manassas777';
const LASTFM_KEY = '29bc27c17bfcf66a64f5c02cedb17038';
const LASTFM_API = 'https://ws.audioscrobbler.com/2.0/';
const PROFILE = `https://www.last.fm/user/${LASTFM_USER}`;
// Last.fm's grey star placeholder, served when a track has no artwork.
const NO_ART = '2a96cbd8b46e442fc41c2b86b821562f';

const POLL_SPOTIFY_MS = 10000;
const POLL_LASTFM_MS = 30000;
const TIMEOUT_MS = 8000;

const root = document.getElementById('np');
if (root) init(root);

function init(root) {
  const link = document.getElementById('np-link');
  const img = document.getElementById('np-img');
  const preEl = document.getElementById('np-pre');
  const trackEl = document.getElementById('np-track');
  const byEl = document.getElementById('np-by');
  const artistEl = document.getElementById('np-artist');
  const postEl = document.getElementById('np-post');

  let current = null; // last good result, kept through network hiccups
  let source = WORKER_URL ? 'spotify' : 'lastfm';
  let timer = 0;
  let busy = false;
  let colour = null; // [r, g, b] of the current cover, made bright enough for black
  let colourOf = '';

  img.addEventListener('error', () => {
    img.hidden = true;
  });

  async function fetchTrack() {
    if (WORKER_URL) {
      try {
        const np = parseWorker(await getJson(WORKER_URL));
        source = 'spotify';
        return np;
      } catch {
        // Worker down or Spotify unhappy: fall back to Last.fm below.
      }
    }
    const params = new URLSearchParams({
      method: 'user.getrecenttracks',
      user: LASTFM_USER,
      api_key: LASTFM_KEY,
      format: 'json',
      limit: '1',
    });
    const np = parseLastfm(await getJson(`${LASTFM_API}?${params}`));
    source = 'lastfm';
    return np;
  }

  function render(np) {
    // Nothing to say (never played, or no answer yet): the lead ends at its first sentence.
    if (!np || !np.name) {
      root.hidden = true;
      announce(false);
      return;
    }
    const playing = np.playing;
    root.classList.toggle('is-playing', playing);
    if (playing) {
      preEl.textContent = 'Right now I\u2019m listening to';
      postEl.textContent = '.';
    } else if (np.paused) {
      preEl.textContent = 'I just paused';
      postEl.textContent = '.';
    } else {
      const when = ago(np.when);
      preEl.textContent = 'The last thing I played was';
      postEl.textContent = when ? `, ${when}.` : '.';
    }
    trackEl.textContent = np.name;
    artistEl.textContent = np.artist;
    byEl.hidden = !np.artist;
    setArt(np.art);
    link.href = np.link;
    link.title = np.album ? `${np.name} from ${np.album}` : np.name;
    root.hidden = false;
    announce(playing);
  }

  // Tell the strings whether to hum, and in which colour.
  function announce(playing) {
    const detail = { playing, colour: playing ? colour : null };
    if (detail.colour) root.style.setProperty('--np-c', `rgb(${detail.colour.join(' ')})`);
    window.nowPlaying = detail;
    window.dispatchEvent(new CustomEvent('nowplaying', { detail }));
  }

  function setArt(src) {
    if (img.dataset.src === src) return;
    img.dataset.src = src;
    if (src) {
      img.hidden = false;
      img.src = src;
    } else {
      img.hidden = true;
      img.removeAttribute('src');
    }
    readColour(src);
  }

  // The cover's most vivid colour, from a 16 x 16 copy (both image hosts send CORS headers).
  function readColour(src) {
    colourOf = src;
    colour = null;
    if (!src) return;
    const pic = new Image();
    pic.crossOrigin = 'anonymous';
    pic.referrerPolicy = 'no-referrer';
    pic.onload = () => {
      if (colourOf !== src) return;
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 16;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(pic, 0, 0, 16, 16);
        colour = vivid(g.getImageData(0, 0, 16, 16).data);
      } catch {
        colour = null; // a tainted canvas: the strings hum white
      }
      if (current) announce(current.playing);
    };
    pic.src = src;
  }

  async function tick() {
    clearTimeout(timer);
    if (busy) return;
    busy = true;
    try {
      const np = await fetchTrack();
      current = np;
      render(current);
    } catch {
      render(current);
    }
    busy = false;
    // Only poll while the tab is visible. A playing song is asked about again when it should end.
    if (document.hidden) return;
    let wait = source === 'spotify' ? POLL_SPOTIFY_MS : POLL_LASTFM_MS;
    if (current && current.playing && current.duration) {
      wait = Math.max(1500, Math.min(wait, current.duration - current.progress + 1500));
    }
    timer = setTimeout(tick, wait);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer);
    else tick();
  });

  tick();
}

// The most vivid pixel group of an RGBA buffer, lifted so it reads on black.
function vivid(px) {
  let best = null;
  let bestScore = -1;
  for (let k = 0; k < px.length; k += 4) {
    const r = px[k] / 255;
    const g = px[k + 1] / 255;
    const b = px[k + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const score = sat * (0.35 + max);
    if (score > bestScore) { bestScore = score; best = [r, g, b]; }
  }
  if (!best || bestScore < 0.12) return null; // a grey cover: hum white
  // To HSL, then at least 60% saturation and 62% lightness.
  const [r, g, b] = best;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  h = (h * 60 + 360) % 360;
  const s = Math.max(0.6, d / (1 - Math.abs(max + min - 1) || 1));
  const l = Math.max(0.62, (max + min) / 2);
  const c = (1 - Math.abs(2 * l - 1)) * Math.min(1, s);
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r1, g1, b1].map((v) => Math.round((v + m) * 255));
}

async function getJson(url) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(to);
  }
}

// The Worker's record, validated (or null if nothing was ever played).
function parseWorker(d) {
  if (!d || typeof d !== 'object' || d.error) throw new Error('Bad response');
  if (d.empty) return null;
  return {
    name: text(d.name),
    // Spotify credits everyone (engineers too): name the first two when the Worker lists them.
    artist: Array.isArray(d.artists) && d.artists.length
      ? d.artists.slice(0, 2).map(text).filter(Boolean).join(' and ')
      : text(d.artist),
    album: text(d.album),
    art: safeArt(d.art),
    link: safeLink(d.link),
    playing: d.playing === true,
    paused: d.paused === true,
    progress: num(d.progress),
    duration: num(d.duration),
    when: num(d.when),
  };
}

// Last.fm's recent-tracks response, validated (or null if empty).
function parseLastfm(data) {
  if (!data || typeof data !== 'object' || data.error) throw new Error('Bad response');
  const t = [].concat((data.recenttracks && data.recenttracks.track) || [])[0];
  if (!t || typeof t !== 'object') return null;
  const images = Array.isArray(t.image) ? t.image : [];
  const big = images.find((i) => i && i.size === 'extralarge') || images[images.length - 1];
  const uts = Number(t.date && t.date.uts);
  return {
    name: text(t.name),
    artist: text(t.artist),
    album: text(t.album),
    art: safeArt(text(big)),
    link: safeLink(t.url),
    playing: !!(t['@attr'] && t['@attr'].nowplaying === 'true'),
    paused: false,
    progress: 0,
    duration: 0,
    when: Number.isFinite(uts) && uts > 0 ? uts * 1000 : 0,
  };
}

function text(v) {
  let s = '';
  if (typeof v === 'string') s = v;
  else if (v && typeof v['#text'] === 'string') s = v['#text'];
  return s.trim().slice(0, 200);
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function safeArt(url) {
  if (typeof url !== 'string' || url.includes(NO_ART)) return '';
  return /^https:\/\/([\w-]+\.scdn\.co|[\w.-]+\.fastly\.net|[\w.-]+\.last\.fm)\//.test(url) ? url : '';
}

function safeLink(url) {
  if (typeof url !== 'string') return PROFILE;
  return /^https:\/\/(open\.spotify\.com|www\.last\.fm)\//.test(url) ? url : PROFILE;
}

function ago(ms) {
  if (!ms) return '';
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 90) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'an hour ago' : `${h} hours ago`;
  const d = Math.round(h / 24);
  if (d < 7) return d === 1 ? 'yesterday' : `${d} days ago`;
  return `on ${new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
}
