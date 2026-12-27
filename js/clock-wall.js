// The clocks round the Tuner's dial: rendered with nothing on their faces but the numbers
// (tools/street/stage_tuner.py has the same list), their hands are drawn here. They tick, each in its
// own time, tremble when a string sounds, and all swing to the right time once one was in tune.

// x and y from the middle of the bench in millimetres, the radius, a dark face
const CLOCKS = [[-322, 648, 92], [322, 610, 98], [-300, 432, 74], [330, 414, 66], [-520, 552, 104], [540, 682, 80], [556, 478, 96], [-505, 748, 66, 1], [-720, 664, 88], [-700, 446, 82], [756, 590, 92], [740, 760, 58], [936, 668, 84], [930, 456, 72, 1]];

/** svg covers the stage, one unit a millimetre; x0 and y0 are where the middle of the bench is on it. */
export function clockWall(svg, x0, y0) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  svg.innerHTML = CLOCKS.map(([x, y, r, dark]) => `<g class="clock${dark ? ' is-dark' : ''}" transform="translate(${x0 + x} ${y0 - y}) scale(${(r * 0.915) / 196})"><g><path d="M0 20V-88" stroke-width="13"/></g><g><path d="M0 20V-146" stroke-width="8"/></g><g class="clock__s"><path d="M0 0V-150" stroke-width="3.4"/></g><circle r="10"/></g>`).join('');
  const clocks = [...svg.children].map((g, i) => ({ hands: [...g.querySelectorAll(':scope > g')], off: Math.floor((((i * 0.618) % 1) * 12 + 0.7) * 3600) - (Date.now() / 1000), i }));
  const zone = new Date().getTimezoneOffset() * 60;
  const set = (c) => {
    const t = Date.now() / 1000 + c.off;
    [t / 43200, t / 3600, Math.floor(t) / 60].forEach((turns, k) => { c.hands[k].style.transform = `rotate(${(turns - Math.floor(Date.now() / 1000 / 43200)) * 360}deg)`; });
  };
  let shown = false;
  const beat = (c) => { if (shown && !document.hidden) set(c); if (!reduce) setTimeout(beat, 1000 - ((Date.now() + c.off * 1000) % 1000) + 5, c); };
  clocks.forEach(set);
  let agreed = false;
  return {
    /** They only go while you stand in front of them. */
    start() { if (shown) return; shown = true; clocks.forEach(beat); },
    tremble() {
      if (!shown || reduce) return;
      for (const c of clocks) c.hands.forEach((h, k) => h.firstChild.getAnimations().length || h.firstChild.animate([0, 1.4, -1.1, 0.7, -0.4, 0.2, 0].map((d) => ({ transform: `rotate(${d * (k + 1)}deg)` })), 420));
    },
    agree() {
      if (agreed) return;
      agreed = true;
      for (const c of clocks) {
        setTimeout(() => {
          c.off = -zone + Math.round((c.off + zone) / 43200) * 43200; // the short way round
          for (const h of c.hands) h.style.transitionDuration = '1.5s';
          set(c);
          setTimeout(() => { for (const h of c.hands) h.style.transitionDuration = ''; }, 1600);
        }, c.i * 35);
      }
    },
  };
}
