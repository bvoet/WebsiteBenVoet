// The rack is one heavy block with a synth on each side: switching turns it a quarter, and the
// next panel comes round with all its knobs (css/synthlab.css, .is-turning).

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(0.55, 0, 0.12, 1)';
const MS = 820;
let settle = null; // ends the turn that's on

/** Runs `build()`, which refills `panel`, and turns the old contents away and the new ones in.
 *  `dir` is 1 for a synth further on and -1 for one further back; `below` follows the height. */
export function turn(panel, below, dir, build) {
  settle?.();
  if (reduce.matches || !panel.childElementCount) {
    build();
    return;
  }
  const top = below.getBoundingClientRect().top;
  const { width, height, top: at } = panel.getBoundingClientRect();
  // The old side is the real thing, moved over: nothing to copy, and out of reach.
  const old = document.createElement('div');
  old.className = 'panel panel--old is-built is-turning';
  old.inert = true;
  old.append(...panel.childNodes);
  build();
  panel.after(old);
  panel.classList.add('is-built', 'is-turning');

  const tall = Math.max(height, panel.offsetHeight);
  const eye = Math.min(tall, Math.max(0, innerHeight / 2 - at)); // look at it from mid-window
  const face = (deg) => `perspective(${Math.round(width * 2)}px) translateZ(${-width / 2}px) rotateY(${deg}deg) translateZ(${width / 2}px)`;
  Object.assign(old.style, { top: `${panel.offsetTop}px`, left: `${panel.offsetLeft}px`, width: `${panel.offsetWidth}px` });
  for (const el of [old, panel]) {
    el.style.setProperty('--tall', `${tall}px`);
    el.style.transformOrigin = `50% ${eye}px`;
  }
  const opts = { duration: MS, easing: EASE };
  const runs = [
    old.animate([{ transform: face(0), filter: 'brightness(1)' }, { transform: face(-90 * dir), filter: 'brightness(0.25)' }], { ...opts, fill: 'forwards' }),
    panel.animate([{ transform: face(90 * dir), filter: 'brightness(0.25)' }, { transform: face(0), filter: 'brightness(1)' }], opts),
    below.animate([{ transform: `translateY(${top - below.getBoundingClientRect().top}px)` }, { transform: 'none' }], opts),
  ];
  const done = settle = () => {
    settle = null;
    runs.forEach((a) => a.cancel());
    old.remove();
    panel.classList.remove('is-turning');
    panel.style.transformOrigin = '';
  };
  runs[1].finished.then(() => { if (settle === done) done(); }, () => {});
}
