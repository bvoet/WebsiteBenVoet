// Landing page: what Ben is listening to on Spotify. The cover is a small record, the full stop
// after his name (#np-hole; js/strings.js rolls it along the strings): it spins while the song
// plays and the ring round it fills as the song goes; the caption under it (#np) links to
// the song.
// A small Cloudflare Worker (workers/now-playing/) asks Spotify and keeps its secrets; when
// Spotify doesn't answer it gives the last song it knew.

const WORKER_URL = 'https://benvoet-now-playing.voetben.workers.dev/';
const PROFILE = 'https://www.last.fm/user/manassas777'; // where the link goes without a song

const POLL_MS = 10000;
const RETRY_MS = 30000;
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
  let timer = 0;
  let clock = 0;
  let busy = false;
  let ending = false; // the quick re-ask after a track ends is already set

  img.addEventListener('error', () => {
    img.hidden = true;
    hole.classList.remove('has-art');
  });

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
    let wait = POLL_MS;
    try {
      const np = parseWorker(await getJson(WORKER_URL));
      if (np) np.received = performance.now();
      current = np;
      render(current, false);
    } catch {
      wait = RETRY_MS;
      render(current, true);
    }
    busy = false;
    startClock();
    // Only poll while the tab is visible.
    if (!document.hidden) timer = setTimeout(tick, wait);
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

function text(v) {
  return typeof v === 'string' ? v.trim().slice(0, 200) : '';
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function safeArt(url) {
  if (typeof url !== 'string') return '';
  return /^https:\/\/[\w-]+\.scdn\.co\//.test(url) ? url : '';
}

function safeLink(url) {
  if (typeof url !== 'string') return PROFILE;
  return /^https:\/\/open\.spotify\.com\//.test(url) ? url : PROFILE;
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
