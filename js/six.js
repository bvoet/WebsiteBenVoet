// The six strings run through the tool pages: go from one tool to the next and the strings of
// the page you leave (the fretboard's neck, the tuner's six keys, a chord diagram in the
// songbook, the line on Synth Lab's display) become the strings of the page you open. From a
// page that has none in view they come out of the name in the bar. The landing page takes no
// part: there you walk in through a shop's door (js/street.js).
//
// It needs cross-document view transitions (as js/site.js does): the page you leave notes where
// its strings are, and the next one draws them on a canvas over the page from there to its own,
// which wait unseen until they land. Loaded in every page's <head>, after js/site.js, so the
// first frame already has them.
(() => {
  const KEY = 'benvoet.six';
  const N = 40; // points a string is drawn at
  const MOVE = 760; // ms a string takes, and how much later the next one starts
  const LATER = 34;
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (s) => document.querySelector(s);
  const isHome = () => !!$('body.t-home');

  // ── Where a page's strings are ──
  // Six of { a: [x, y], b: [x, y], w, color }, high e first; null when there are none in view.

  const hline = (r, w, color) => ({ a: [r.left, r.top + r.height / 2], b: [r.right, r.top + r.height / 2], w, color });
  const vline = (r, w, color) => ({ a: [r.left + r.width / 2, r.top], b: [r.left + r.width / 2, r.bottom], w, color });
  const inView = (r) => r.width + r.height > 4 && r.bottom > 40 && r.top < innerHeight - 20 && r.right > 0 && r.left < innerWidth;

  const FINDERS = [
    // The fretboard's neck: flat with the high e on top, or upright on a phone.
    () => {
      const els = [...document.querySelectorAll('.neck__string')].reverse();
      const up = !!$('.neck.is-vertical');
      return els.map((el) => {
        const r = el.getBoundingClientRect();
        return (up ? vline : hline)(r, up ? r.width : r.height, getComputedStyle(el).backgroundColor);
      });
    },
    // The tuner's keys, low E on the left.
    () => [...document.querySelectorAll('.string__wire')].reverse().map((el) => {
      const s = getComputedStyle(el);
      return hline(el.getBoundingClientRect(), parseFloat(s.strokeWidth) || 1, s.stroke);
    }),
    // The songbook's diagram.
    () => [...document.querySelectorAll('.book-head__chord .string')].reverse().map((el) => {
      const m = el.getScreenCTM();
      const s = getComputedStyle(el);
      const { x, y, height } = el.getBBox();
      return { a: [x * m.a + m.e, y * m.d + m.f], b: [x * m.a + m.e, (y + height) * m.d + m.f], w: parseFloat(s.strokeWidth) * m.a, color: s.stroke };
    }),
    // Synth Lab's display: all six on its one line.
    () => {
      const el = $('#scope');
      if (!el) return [];
      const r = el.getBoundingClientRect();
      return Array.from({ length: 6 }, () => hline(r, 2, getComputedStyle(el).color));
    },
  ];

  const own = () => {
    for (const find of FINDERS) {
      const six = find();
      if (six.length !== 6) continue;
      const box = { left: Math.min(...six.map((s) => s.a[0])), top: Math.min(...six.map((s) => s.a[1])), right: Math.max(...six.map((s) => s.b[0])), bottom: Math.max(...six.map((s) => s.b[1])) };
      return inView({ ...box, width: box.right - box.left, height: box.bottom - box.top + 5 }) ? six : null;
    }
    return null;
  };

  // Where the strings leave from on a page that has none of its own: the home link in the bar.
  const mark = () => {
    const el = $('.site-bar__home');
    const r = el.getBoundingClientRect();
    const color = getComputedStyle(el).getPropertyValue('--mark');
    return [[2, 3], [6, 3], [10, 4], [14, 4], [18, 4], [22, 4]].map(([y, w]) => ({
      a: [r.left + 5, r.top + r.height / 2 - 12 + y], b: [r.left + 19, r.top + r.height / 2 - 12 + y], w, color,
    }));
  };

  // ── Leaving ──

  addEventListener('pageswap', (e) => {
    try {
      sessionStorage.removeItem(KEY);
      if (!e.viewTransition || reduce.matches) return;
      if (isHome()) return; // you walked in from the street
      const lines = own();
      sessionStorage.setItem(KEY, JSON.stringify({
        t: Date.now(), wound: !lines, lines: lines || mark(),
      }));
      // The page slides away without its strings: the next one draws them from here.
      if (lines) root.classList.add('six-on');
    } catch {
      // private mode: the pages just crossfade
    }
  });

  // ── Arriving ──

  const read = () => {
    try {
      const s = JSON.parse(sessionStorage.getItem(KEY));
      sessionStorage.removeItem(KEY);
      const ok = s && Date.now() - s.t < 5000 && s.lines?.length === 6
        && s.lines.every((l) => [...l.a, ...l.b, l.w].every(Number.isFinite) && typeof l.color === 'string');
      return ok ? s : null;
    } catch {
      return null;
    }
  };

  const ease = (u) => (u < 0.5 ? 8 * u ** 4 : 1 - (-2 * u + 2) ** 4 / 2);
  const clamp = (u) => Math.min(1, Math.max(0, u));
  let stopLast = null;

  function fly(from) {
    stopLast?.();
    const canvas = document.createElement('canvas');
    canvas.className = 'six';
    canvas.setAttribute('aria-hidden', 'true');
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    const g = canvas.getContext('2d');
    root.append(canvas);
    const { wound } = from; // they come out of the name in the bar, if this page has any
    root.classList.add('six-on');
    if (!wound) root.classList.add('six-in'); // stays: this page came in with its strings
    let start = 0;
    let to = null;
    let toMark = false;
    let landed = 0;
    let raf = 0;

    const end = () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', end);
      canvas.remove();
      root.classList.remove('six-on', 'six-mark');
      stopLast = null;
    };
    stopLast = end;
    addEventListener('resize', end);

    const draw = (now) => {
      start ||= now;
      const t = now - start;
      // The page's own strings may still be built by its script: wait for them a little.
      const mine = own();
      if (wound && !mine && !to) { // nothing to show yet, and nothing ever if this page has none
        if (t > 420) end();
        else raf = requestAnimationFrame(draw);
        return;
      }
      if (mine) { to = mine; toMark = false; } else if (t > 420) { end(); return; } // no strings here, and no mark to wind into: they're gone
      root.classList.toggle('six-mark', toMark);
      const lead = mine || t > 420 ? t - (draw.found ??= mine ? Math.max(90, t) : t) : 0;

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, innerWidth, innerHeight);
      from.lines.forEach((A, i) => {
        const B = to?.[i] || A;
        const u = to ? (lead - i * LATER) / MOVE : 0;
        const c = ease(clamp(u));
        g.strokeStyle = c === 0 ? A.color : c === 1 ? B.color : `color-mix(in srgb, ${B.color} ${(c * 100).toFixed(1)}%, ${A.color})`;
        g.lineWidth = A.w + (B.w - A.w) * c;
        // The middle follows a moment after the ends, so a moving string bows, and it rings
        // a little when it's there.
        const over = Math.max(0, (u - 1) * MOVE) / 1000;
        const len = Math.hypot(B.b[0] - B.a[0], B.b[1] - B.a[1]);
        const swing = u > 1 && !toMark ? Math.min(5, len / 40) * Math.sin(over * 70) * Math.exp(-over * 14) : 0;
        g.beginPath();
        for (let k = 0; k <= N; k++) {
          const s = k / N;
          const belly = Math.sin(Math.PI * s);
          const e = ease(clamp(u - 0.12 * belly * (u < 1 ? 1 - clamp(u) * 0.6 : 0)));
          const at = (L, j) => L.a[j] + (L.b[j] - L.a[j]) * s;
          let x = at(A, 0) + (at(B, 0) - at(A, 0)) * e;
          let y = at(A, 1) + (at(B, 1) - at(A, 1)) * e;
          if (swing) {
            x += ((B.b[1] - B.a[1]) / len) * swing * belly;
            y += ((B.b[0] - B.a[0]) / len) * swing * belly;
          }
          if (k) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
      });

      // Down: the page's own strings take over.
      if (!landed && to && lead > MOVE + 5 * LATER + (toMark ? 0 : 260)) {
        landed = now;
        root.classList.remove('six-on', 'six-mark');
        canvas.animate({ opacity: [1, 0] }, { duration: 160, fill: 'forwards' });
      }
      if (landed && now - landed > 170) end();
      else raf = requestAnimationFrame(draw);
    };
    draw(performance.now());
  }

  addEventListener('pagereveal', (e) => {
    root.classList.remove('six-on', 'six-mark'); // left on by pageswap when Back brings this page back
    const from = read();
    if (!e.viewTransition || !from || isHome() || reduce.matches) return;
    fly(from);
  });
})();
