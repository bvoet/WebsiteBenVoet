// Page changes across the site (cross-document view transitions: Chrome, Edge, Safari 18.2+).
// Between two tool pages the new page is pushed in over the old one, in the bar's order of the
// tools; from the street you walk in and back out (css/site.css has the moves). What makes it
// fluid is that the next page is already there: the browser builds it while you point at its
// link (speculation rules, Chrome and Edge), or at least has its HTML (the rest).
// Loaded in every page's <head>, so pagereveal is heard before the first frame.
(() => {
  if (window !== top) { document.documentElement.classList.add('arrived'); return; } // under the walk, on the street's page (js/through.js)
  const TOOLS = ['lab', 'songbook', 'tuner', 'fretboard', 'kana', 'tone', 'collection', 'concerts'];
  const KEY = 'benvoet.accent';
  const LEFT = 'benvoet.left'; // the tool you just left
  const base = new URL('..', document.currentScript.src);
  const root = document.documentElement;
  const toolOf = (url) => {
    try {
      return TOOLS.indexOf(new URL(url).pathname.match(/([^/]+)\/(?:index\.html)?$/)?.[1]);
    } catch {
      return -1;
    }
  };
  const isHome = (url) => !!url && new URL(url).pathname.replace(/index\.html$/, '') === base.pathname;
  // The walk out of a shop onto the street, played by js/street.js.
  const day = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h >= 6.8 && h < 10.2 ? 'dawn-' : ''; }; // as js/street.js has it: a morning in the street
  const DONE = ['tuner', 'fretboard', 'lab', 'tone', 'concerts', 'kana', 'songbook', 'collection']; // js/through.js has both too
  const DAWN = DONE;
  const filmOf = (tool) => new URL(`images/street/out-${day()}${tool}${matchMedia('(min-width: 1100px)').matches ? '' : '-s'}.mp4?v=${(day() ? DAWN : DONE).includes(tool) ? 't1' : '20261226u'}`, base).href;
  window.filmOf = filmOf; // for js/way.js
  const accent = () => getComputedStyle(document.body).getPropertyValue('--accent').trim();

  const LINKS = '.site-bar a[href], a.shop';
  if (HTMLScriptElement.supports?.('speculationrules')) {
    const rules = document.createElement('script');
    rules.type = 'speculationrules';
    rules.textContent = JSON.stringify({ prerender: [{ where: { selector_matches: LINKS }, eagerness: 'moderate' }] });
    document.head.append(rules);
  } else {
    const had = new Set();
    const ahead = (e) => {
      const a = e.target.closest?.(LINKS);
      if (!a || had.has(a.href)) return;
      had.add(a.href);
      fetch(a.href).catch(() => {}); // into the browser's cache; the click tries again anyway
    };
    addEventListener('pointerover', ahead, { passive: true });
    addEventListener('touchstart', ahead, { passive: true });
  }

  // On a tool's page: have the way out ready. At once if you came in from the street (you'll go
  // back that way), else when you point at the home link.
  const here = toolOf(location.href);
  if (here >= 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let asked = false;
    const fetchOut = () => { if (!asked) { asked = true; fetch(filmOf(TOOLS[here])).then((r) => r.blob()).catch(() => { asked = false; }); } };
    addEventListener('load', () => {
      const then = () => setTimeout(() => { if (isHome(window.navigation?.activation?.from?.url || document.referrer) && !navigator.connection?.saveData) fetchOut(); }, 1500);
      if (document.prerendering) document.addEventListener('prerenderingchange', then, { once: true });
      else then();
    });
    for (const type of ['pointerover', 'touchstart']) addEventListener(type, (e) => { if (e.target.closest?.('.site-bar__home')) fetchOut(); }, { passive: true });
  }

  // The room behind the tool, and the way to the shop next door.
  if (here >= 0) {
    const life = () => import(new URL('js/shop-life.js?v=20261229l', base).href).catch(() => {});
    addEventListener('load', () => { if (document.prerendering) document.addEventListener('prerenderingchange', life, { once: true }); else life(); });
  }

  addEventListener('pageswap', (e) => {
    const off = document.body.matches('.is-at-stage:not(.is-in-room)');
    if (here >= 0 && e.viewTransition && isHome(e.activation?.entry?.url)) e.viewTransition.types.add('walk-out'); // so what's on this page slides off by itself
    try {
      if (off) sessionStorage.setItem('benvoet.off', '1');
      if (here >= 0) sessionStorage.setItem(LEFT, TOOLS[here]);
      else sessionStorage.removeItem(LEFT);
      sessionStorage.setItem(KEY, accent());
    } catch {
      // private mode: the mark just changes colour
    }
  });

  addEventListener('pagereveal', (e) => {
    const vt = e.viewTransition;
    if (!vt) return;
    let left = null;
    try {
      left = sessionStorage.getItem(LEFT);
    } catch {
      // nothing stored
    }
    const from = left ? TOOLS.indexOf(left) : toolOf(window.navigation?.activation?.from?.url || document.referrer);
    const to = toolOf(location.href);
    try {
      if (sessionStorage.getItem('benvoet.off') && isHome(location.href)) vt.types.add('walk-off');
      sessionStorage.removeItem('benvoet.off');
    } catch {
      // nothing stored
    }
    let door = null; // you came in from the shop next door (js/shop-life.js)
    try {
      door = sessionStorage.getItem('benvoet.door');
      sessionStorage.removeItem('benvoet.door');
    } catch {
      // nothing stored
    }
    if (door && door === TOOLS[to]) vt.types.add('walk-in');
    else if (from >= 0 && to >= 0 && from !== to) vt.types.add(to > from ? 'slide-next' : 'slide-prev');
    else if (to >= 0 && from < 0) vt.types.add('walk-in');
    else if (isHome(location.href) && from >= 0) {
      vt.types.add('walk-out');
      try { // the way out was on the tool's page (js/way.js): the street only has to take over
        if (sessionStorage.getItem('benvoet.outside') !== null) {
          setTimeout(() => sessionStorage.removeItem('benvoet.outside'), 0);
          window.fromOutside = true;
          return;
        }
      } catch {
        // nothing stored
      }
      // The room you're leaving, just as its page had it, before the street's first frame.
      const tool = TOOLS[from];
      document.querySelector('.walk')?.remove();
      const walk = document.createElement('div');
      walk.className = `walk is-out t-${tool === 'fretboard' ? 'fret' : tool}`;
      walk.dataset.tool = tool;
      walk.dataset.film = filmOf(tool);
      (document.body || root).append(walk);
      document.dispatchEvent(new CustomEvent('walkout', { detail: walk }));
      setTimeout(() => { if (!walk.querySelector('video')) walk.remove(); }, 6000); // the street's script never came
    }
    root.classList.add('arrived'); // stays: the page came in as a whole, its parts don't rise as well

    let old = null;
    try {
      old = sessionStorage.getItem(KEY);
    } catch {
      // nothing stored
    }
    const now = accent();
    const mark = document.querySelector('.site-bar__home');
    if (old && now && old !== now && mark) {
      mark.animate([{ '--mark': old }, { '--mark': now }], { duration: 700, easing: 'ease' });
    }
  });
})();
