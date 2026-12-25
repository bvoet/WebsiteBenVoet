// Page changes across the site (cross-document view transitions: Chrome, Edge, Safari 18.2+).
// Between two tool pages the new page is pushed in over the old one, in the bar's order of the
// tools; from the street you walk in and back out (css/site.css has the moves). What makes it
// fluid is that the next page is already there: the browser builds it while you point at its
// link (speculation rules, Chrome and Edge), or at least has its HTML (the rest).
// Loaded in every page's <head>, so pagereveal is heard before the first frame.
(() => {
  const TOOLS = ['lab', 'songbook', 'tuner', 'fretboard', 'kana', 'tone', 'collection', 'concerts'];
  const KEY = 'benvoet.accent';
  const root = document.documentElement;
  const toolOf = (url) => {
    try {
      return TOOLS.indexOf(new URL(url).pathname.match(/([^/]+)\/(?:index\.html)?$/)?.[1]);
    } catch {
      return -1;
    }
  };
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

  addEventListener('pageswap', () => {
    try {
      sessionStorage.setItem(KEY, accent());
    } catch {
      // private mode: the mark just changes colour
    }
  });

  addEventListener('pagereveal', (e) => {
    const vt = e.viewTransition;
    if (!vt) return;
    const from = toolOf(window.navigation?.activation?.from?.url || document.referrer);
    const to = toolOf(location.href);
    if (from >= 0 && to >= 0 && from !== to) vt.types.add(to > from ? 'slide-next' : 'slide-prev');
    else if (to >= 0 && from < 0) vt.types.add('walk-in');
    else if (to < 0 && from >= 0) vt.types.add('walk-out');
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
