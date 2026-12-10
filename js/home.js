// Landing page: a shelf of pressings. js/now-playing.js runs the now-playing row.
//
// Every tool is an album in a sleeve with an obi, and its tracklist is what
// the tool does. Point at a track (hover, focus, tap, ↑/↓ in the list) and
// the tonearm swings to the start of that track's band on the record.
// Switch albums from the shelf, ←/→ or a swipe across the player: the arm
// parks, the obi comes off and the record leaves, the next sleeve arrives,
// its obi slides back on and the arm drops on A1.

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

// iOS only shows :active press states when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

const deck = document.getElementById('deck');
if (deck) initDeck();

function initDeck() {
  const player = document.getElementById('player');
  const platter = document.getElementById('platter');
  const slot = platter.querySelector('.disc-slot');
  const disc = platter.querySelector('.disc');
  const bandsSvg = platter.querySelector('.disc__bands');
  const label = platter.querySelector('.disc__label');
  const pressings = [...document.querySelectorAll('.press__big, .press__small')].map((el) => ({
    el,
    sleeve: el.querySelector('.pressing__sleeve'),
    obi: el.querySelector('.obi'),
    kana: el.querySelector('.obi__kana'),
    latin: el.querySelector('.obi__latin'),
    cat: el.querySelector('.obi__cat'),
  }));
  const arms = [...player.querySelectorAll('.arm__rot')];
  const keys = [...player.querySelectorAll('.player__key')];
  const speeds = [...player.querySelectorAll('.player__speed')];
  const shelfItems = [...document.querySelectorAll('#shelf .shelf__item')];
  const steps = [...document.querySelectorAll('#shelf .shelf__step')];
  const notes = [...document.querySelectorAll('#notes .note')];
  const status = document.getElementById('deck-status');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = 'cubic-bezier(0.23, 1, 0.32, 1)';

  const albums = notes.map((n) => ({
    id: n.dataset.for,
    accent: n.dataset.accent,
    on: n.dataset.on,
    kana: n.dataset.kana,
    latin: n.dataset.latin || n.querySelector('.note__title').textContent,
    cat: n.dataset.cat,
    note: n,
    title: n.querySelector('.note__title').textContent,
    line: n.querySelector('.note__line').textContent,
    href: n.querySelector('.play').getAttribute('href'),
    speed: n.querySelector('.note__meta').dataset.speed,
    rows: [...n.querySelectorAll('.note__tracks a')],
  }));

  // ── Geometry, in the player's 1000 × 740 units ───────────────────────
  // Spindle C, arm pivot P, pivot-to-stylus length L. The grooves run from
  // radius OUT in to IN; tracks are equal bands with a quiet gap between.
  const C = { x: 405, y: 370 };
  const P = { x: 850, y: 150 };
  const L = 500;
  const OUT = 316;
  const IN = 152;
  const GAP = 6;

  function bands(n) {
    const w = (OUT - IN - (n - 1) * GAP) / n;
    return Array.from({ length: n }, (_, i) => {
      const o = OUT - i * (w + GAP);
      return { o, i: o - w };
    });
  }

  // Clockwise turn from the rest (arm pointing straight down) that puts
  // the stylus at radius r. The stylus moves inward as the angle grows.
  function armAngle(r) {
    let lo = 0;
    let hi = 1.1;
    for (let k = 0; k < 32; k++) {
      const m = (lo + hi) / 2;
      const d = Math.hypot(P.x - L * Math.sin(m) - C.x, P.y + L * Math.cos(m) - C.y);
      if (d > r) lo = m;
      else hi = m;
    }
    return (lo * 180) / Math.PI;
  }

  function drawBands(n) {
    const b = bands(n);
    let s = '<circle r="323" fill="none" stroke="rgb(255 255 255 / .07)" stroke-width="1.5"/>';
    let g = '';
    for (let r = OUT - 2; r > IN + 2; r -= 3.5) g += `<circle r="${r.toFixed(1)}"/>`;
    s += `<g fill="none" stroke="rgb(255 255 255 / .045)" stroke-width=".8">${g}</g>`;
    b.forEach((band) => {
      s += `<g class="disc__band" fill="none" stroke-width="2"><circle r="${(band.o - 1).toFixed(1)}"/><circle r="${(band.i + 1).toFixed(1)}"/></g>`;
    });
    for (let k = 1; k < n; k++) {
      const r = b[k].o + GAP / 2;
      s += `<circle r="${r.toFixed(1)}" fill="none" stroke="#050505" stroke-width="${GAP - 1}"/>`;
      s += `<circle r="${(r + GAP / 2).toFixed(1)}" fill="none" stroke="rgb(255 255 255 / .1)" stroke-width="1"/>`;
    }
    s += `<circle r="${IN - 2}" fill="none" stroke="rgb(255 255 255 / .06)" stroke-width="1"/>`;
    bandsSvg.innerHTML = s;
    return [...bandsSvg.querySelectorAll('.disc__band')];
  }

  // ── State ────────────────────────────────────────────────────────────
  let album = 0;
  let track = 0;
  let gen = 0;
  let bandEls = [];
  let rows = [];
  let cursor = null;

  function setArm(deg) {
    arms.forEach((a) => { a.style.transform = `rotate(${deg.toFixed(2)}deg)`; });
  }

  function setSpeed(speed) {
    const is45 = speed === '45';
    keys.forEach((k) => k.classList.toggle('is-on', k.classList.contains(is45 ? 'player__key--45' : 'player__key--33')));
    speeds.forEach((t) => t.classList.toggle('is-on', t.dataset.speed === speed));
    disc.classList.toggle('is-45', is45);
  }

  function needleTo(i) {
    track = i;
    const band = bands(bandEls.length)[i];
    setArm(armAngle(band.o - 6)); // the start of the track
    bandEls.forEach((e, k) => e.classList.toggle('is-on', k === i));
    rows.forEach((a, k) => a.classList.toggle('is-on', k === i));
    moveCursor();
  }

  function moveCursor() {
    const row = rows[track];
    if (!cursor || !row) return;
    const top = row.getBoundingClientRect().top - cursor.parentElement.getBoundingClientRect().top;
    cursor.style.height = `${row.offsetHeight}px`;
    cursor.style.transform = `translateY(${top}px)`;
  }

  function makeCursor(note) {
    const c = document.createElement('span');
    c.className = 'note__cursor';
    c.setAttribute('aria-hidden', 'true');
    note.prepend(c);
    return c;
  }

  // Rows answer the pointer, focus and ↑/↓.
  function wireRows(list) {
    list.forEach((a, k) => {
      a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') needleTo(k); });
      a.addEventListener('pointerdown', (e) => {
        a.dataset.armed = String(e.pointerType === 'mouse' || a.classList.contains('is-on'));
        needleTo(k);
      });
      a.addEventListener('focus', () => needleTo(k));
      a.addEventListener('keydown', (e) => {
        const to = e.key === 'ArrowDown' ? k + 1 : e.key === 'ArrowUp' ? k - 1 : -1;
        if (to < 0 || to >= list.length) return;
        e.preventDefault();
        list[to].focus();
      });
      a.addEventListener('click', (e) => {
        // On touch the first tap shows where the needle lands; the next opens.
        if (a.dataset.armed === 'false') {
          a.dataset.armed = 'true';
          e.preventDefault();
          return;
        }
        markMorph();
      });
    });
  }

  // The sleeve in view morphs into the tool page's header sleeve.
  function markMorph() {
    const shown = pressings.find((p) => p.sleeve.getClientRects().length);
    const el = shown ? shown.sleeve : shelfItems[album]?.querySelector('svg');
    if (el) el.style.viewTransitionName = 'sleeve';
  }

  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    document.querySelectorAll('[style*="view-transition-name"]').forEach((el) => { el.style.viewTransitionName = ''; });
  });

  // ── The shelf switches records ───────────────────────────────────────
  function showAlbum(i) {
    const a = albums[i];
    album = i;
    shelfItems.forEach((s, k) => {
      if (k === i) s.setAttribute('aria-current', 'true');
      else s.removeAttribute('aria-current');
    });
    steps[0].disabled = i === 0;
    steps[1].disabled = i === albums.length - 1;
    platter.href = a.href;
    platter.setAttribute('aria-label', `Open ${a.title}`);
  }

  // The album's notes and colour: they change with the sleeve, not before.
  function showNote(i) {
    const a = albums[i];
    notes.forEach((n, k) => {
      n.hidden = k !== i;
      n.classList.toggle('is-current', k === i);
    });
    rows = a.rows;
    cursor = a.note.querySelector('.note__cursor');
    document.body.style.setProperty('--accent', a.accent);
    document.body.style.setProperty('--on-accent', a.on);
  }

  function loadRecord(i) {
    const a = albums[i];
    label.querySelector('use').setAttribute('href', `images/covers.svg#${a.id}`);
    // Each pressing keeps its own obi colour until its sleeve is swapped.
    pressings.forEach((p) => {
      p.sleeve.querySelector('use').setAttribute('href', `images/covers.svg#${a.id}`);
      p.el.style.setProperty('--accent', a.accent);
      p.el.style.setProperty('--on-accent', a.on);
      p.kana.textContent = a.kana;
      p.kana.style.setProperty('--n', [...a.kana].length);
      p.latin.textContent = a.latin;
      p.cat.textContent = a.cat;
    });
    bandEls = drawBands(a.rows.length);
    setSpeed(a.speed);
  }

  function selectAlbum(i) {
    if (i === album || i < 0 || i >= albums.length) return;
    const g = ++gen;
    showAlbum(i);
    status.textContent = `${albums[i].title}, album ${i + 1} of ${albums.length}`;
    history.replaceState(null, '', `${location.search}#${albums[i].id}`);

    if (reduce.matches) {
      showNote(i);
      loadRecord(i);
      needleTo(0);
      return;
    }

    // Lift and park the arm; the obi comes off, the record and its sleeve leave.
    player.classList.add('is-lifted');
    setArm(0);
    const moving = [slot, ...pressings.flatMap((p) => [p.sleeve, p.obi])];
    moving.forEach((el) => el.getAnimations().forEach((x) => x.cancel()));
    slot.animate(
      [{ opacity: 1, scale: '1' }, { opacity: 0, scale: '0.97' }],
      { duration: 220, delay: 140, easing: 'ease-out', fill: 'forwards' },
    );
    pressings.forEach((p) => {
      p.obi.animate(
        [{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '-70% 0' }],
        { duration: 200, easing: ease, fill: 'forwards' },
      );
      p.sleeve.animate(
        [{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '-5% 0' }],
        { duration: 240, delay: 100, easing: 'ease-out', fill: 'forwards' },
      );
    });

    // The next sleeve arrives and its record slides onto the platter; the
    // obi goes back on as the arm comes over.
    setTimeout(() => {
      if (g !== gen) return;
      showNote(i);
      loadRecord(i);
      moving.forEach((el) => el.getAnimations().forEach((x) => x.cancel()));
      slot.animate(
        [{ opacity: 0, translate: '-24% 0', rotate: '-40deg' }, { opacity: 1, translate: '0 0', rotate: '0deg' }],
        { duration: 520, easing: ease },
      );
      pressings.forEach((p) => {
        p.sleeve.animate(
          [{ opacity: 0, translate: '6% 0' }, { opacity: 1, translate: '0 0' }],
          { duration: 460, easing: ease },
        );
        p.obi.animate(
          [{ opacity: 0, translate: '-70% 0' }, { opacity: 1, translate: '0 0' }],
          { duration: 420, delay: 640, easing: ease, fill: 'backwards' }, // seats as the needle drops
        );
      });
    }, 380);

    // The arm comes over and drops on A1.
    setTimeout(() => { if (g === gen) needleTo(0); }, 820);
    setTimeout(() => { if (g === gen) player.classList.remove('is-lifted'); }, 1400);
  }

  // ── Input ────────────────────────────────────────────────────────────
  function step(dir) {
    selectAlbum(album + dir);
  }

  steps.forEach((b) => b.addEventListener('click', () => step(Number(b.dataset.step))));

  shelfItems.forEach((s, k) => {
    s.addEventListener('click', (e) => {
      if (k === album) { markMorph(); return; } // the one playing opens
      e.preventDefault();
      selectAlbum(k);
    });
  });

  platter.addEventListener('click', (e) => {
    if (swiped) { e.preventDefault(); swiped = false; return; }
    markMorph();
  });

  addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    e.preventDefault();
    step(e.key === 'ArrowLeft' ? -1 : 1);
  });

  // A sideways swipe across the player switches records.
  let sx = 0;
  let sy = 0;
  let swiped = false;
  player.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    sx = e.clientX;
    sy = e.clientY;
    swiped = false;
  });
  player.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    const dx = e.clientX - sx;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(e.clientY - sy) * 1.5) {
      swiped = true;
      step(dx < 0 ? 1 : -1);
    }
  });

  new ResizeObserver(() => moveCursor()).observe(document.getElementById('notes'));

  // ── Start: the arm rests, then drops on the first track ──────────────
  const fromHash = albums.findIndex((a) => `#${a.id}` === location.hash);
  player.classList.add('is-still', 'is-lifted');
  setArm(0);

  albums.forEach((a) => {
    makeCursor(a.note);
    wireRows(a.rows);
  });
  showAlbum(Math.max(0, fromHash));
  showNote(album);
  loadRecord(album);

  requestAnimationFrame(() => {
    player.classList.remove('is-still');
    const drop = () => {
      needleTo(0);
      setTimeout(() => player.classList.remove('is-lifted'), reduce.matches ? 0 : 620);
    };
    if (reduce.matches) drop();
    else setTimeout(drop, 450);
  });
}
