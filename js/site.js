// Page changes across the site (cross-document view transitions: Chrome, Edge, Safari 18.2+).
// Between two tool pages the old page slides out sideways, in the bar's order of the tools,
// and the bar's mark crossfades from the old tool's colour to the new one (css/site.css).
// A landing page flooded with a tool's colour (js/home.js) drains into the new page's mark.
// Loaded in every page's <head>, so pagereveal is heard before the first frame.
(() => {
  const TOOLS = ['lab', 'songx', 'dylanchords', 'tuner', 'fretboard', 'kana', 'lol', 'tone', 'collection'];
  const KEY = 'benvoet.accent';
  const FLOOD = 'benvoet.flood';
  const toolOf = (url) => {
    try {
      return TOOLS.indexOf(new URL(url).pathname.match(/([^/]+)\/(?:index\.html)?$/)?.[1]);
    } catch {
      return -1;
    }
  };
  const accent = () => getComputedStyle(document.body).getPropertyValue('--accent').trim();

  addEventListener('pageswap', () => {
    try {
      sessionStorage.setItem(KEY, accent());
      if (document.body.classList.contains('is-flooded')) sessionStorage.setItem(FLOOD, '1');
    } catch {
      // private mode: the mark just changes colour
    }
  });

  addEventListener('pagereveal', (e) => {
    let flooded = null;
    try {
      flooded = sessionStorage.getItem(FLOOD);
      sessionStorage.removeItem(FLOOD);
    } catch {
      // nothing stored
    }
    const vt = e.viewTransition;
    if (!vt) return;
    const from = toolOf(window.navigation?.activation?.from?.url || document.referrer);
    const to = toolOf(location.href);
    if (from >= 0 && to >= 0 && from !== to) vt.types.add(to > from ? 'slide-next' : 'slide-prev');
    if (flooded && from < 0 && to >= 0) vt.types.add('drain');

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
