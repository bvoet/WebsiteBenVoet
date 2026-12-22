// Landing page: what Ben is listening to on Spotify. The cover is a big record under the six
// strings, where a guitar's soundhole would be (#np-hole): it spins while the song plays and the
// ring round it fills as the song goes; the caption under the lead (#np) links to the song.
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
  const hole = document.getElementById('np-hole');
  const img = document.getElementById('np-img');
  const statusEl = document.getElementById('np-status');
  const trackEl = document.getElementById('np-track');
  const artistEl = document.getElementById('np-artist');
  const progEl = document.getElementById('np-prog');

  let current = null; // last good result, kept through network hiccups
  let source = WORKER_URL ? 'spotify' : 'lastfm';
  let timer = 0;
  let clock = 0;
  let busy = false;
  let ending = false; // the quick re-ask after a track ends is already set

  img.addEventListener('error', () => {
    img.hidden = true;
    hole.classList.remove('has-art');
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

  function render(np, failed) {
    const playing = !!np && np.playing;
    root.classList.toggle('is-playing', playing);
    hole.classList.toggle('is-playing', playing);

    if (!np) {
      statusEl.textContent = failed ? 'Not connected' : 'Nothing playing';
      trackEl.textContent = '';
      artistEl.textContent = '';
      setArt('');
      root.href = PROFILE;
      root.removeAttribute('title');
      updateProgress();
      return;
    }

    const when = ago(np.when);
    if (playing) statusEl.textContent = 'Now playing';
    else if (np.paused) statusEl.textContent = 'Paused';
    else statusEl.textContent = when ? `Last played · ${when}` : 'Last played';
    trackEl.textContent = np.name || 'Unknown track';
    artistEl.textContent = np.artist;
    setArt(np.art);
    root.href = np.link;
    root.title = np.album ? `${np.name} from ${np.album}` : np.name;
    updateProgress();
  }

  function setArt(src) {
    if (img.dataset.src === src) return;
    img.dataset.src = src;
    hole.classList.toggle('has-art', !!src);
    if (src) {
      img.hidden = false;
      img.src = src;
      // A new record drops onto the spindle (scale, not transform: the spin owns that).
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        img.decode().catch(() => {}).then(() => img.animate(
          [{ opacity: 0, scale: 1.5 }, { opacity: 1, scale: 0.96, offset: 0.7 }, { opacity: 1, scale: 1 }],
          { duration: 700, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
        ));
      }
    } else {
      img.hidden = true;
      img.removeAttribute('src');
    }
  }

  // Progress runs on the local clock between polls.
  function position() {
    if (!current || !current.duration) return 0;
    const run = current.playing ? performance.now() - current.received : 0;
    return Math.min(current.duration, current.progress + run);
  }

  function updateProgress() {
    const on = !!current && current.duration > 0 && (current.playing || current.paused);
    hole.classList.toggle('has-progress', on);
    const pct = on ? (position() / current.duration) * 100 : 0;
    progEl.style.strokeDasharray = `${pct.toFixed(2)} 100`;
    // The track just ended: ask again soon instead of waiting for the next poll.
    if (on && current.playing && position() >= current.duration && !ending) {
      ending = true;
      clearTimeout(timer);
      timer = setTimeout(tick, 1500);
    }
  }

  function startClock() {
    clearInterval(clock);
    if (current && current.playing && current.duration && !document.hidden) {
      clock = setInterval(updateProgress, 1000);
    }
  }

  async function tick() {
    clearTimeout(timer);
    if (busy) return;
    busy = true;
    ending = false;
    try {
      const np = await fetchTrack();
      if (np) np.received = performance.now();
      current = np;
      render(current, false);
    } catch {
      render(current, true);
    }
    busy = false;
    startClock();
    // Only poll while the tab is visible.
    if (!document.hidden) timer = setTimeout(tick, source === 'spotify' ? POLL_SPOTIFY_MS : POLL_LASTFM_MS);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(timer);
      clearInterval(clock);
    } else {
      tick();
    }
  });

  tick();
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
  return /^https:\/\/([\w-]+\.scdn\.co|[\w.-]+\.fastly\.net|[\w.-]+\.last\.fm)\//.test(url)
    ? url.replace('/ab67616d00001e02', '/ab67616d0000b273') // Spotify's 640 px cover for its 300
    : '';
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
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return d === 1 ? '1 day ago' : `${d} days ago`;
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
