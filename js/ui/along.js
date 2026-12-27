// Six synths next to each other: switching takes you along the row. The one you leave stays as it
// was, a picture of itself, and slides out of view while the next one comes in beside it.

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let settle = null; // ends the walk that's on

/** Call it before anything changes; what it returns, once the next one is built, starts the move.
 *  `dir` is 1 for a synth to the right and -1 for one to the left. */
export function along(rig, dir) {
  settle?.();
  if (reduce.matches) return () => {};
  const old = rig.cloneNode(true);
  old.classList.add('rig--old');
  old.inert = true;
  old.removeAttribute('id');
  for (const el of old.querySelectorAll('[id]')) el.removeAttribute('id');
  const now = rig.querySelectorAll('canvas');
  old.querySelectorAll('canvas').forEach((c, i) => { if (now[i].width && now[i].height) c.getContext('2d').drawImage(now[i], 0, 0); });
  const bed = [old, rig].map((r) => r.querySelector('.kbd-scroll'));
  return () => {
    rig.after(old);
    bed[0].scrollLeft = bed[1].scrollLeft;
    const opts = { duration: 1050, easing: 'cubic-bezier(0.65, 0, 0.2, 1)' };
    const runs = [
      old.animate([{ transform: 'none' }, { transform: `translateX(${-100 * dir}%)` }], { ...opts, fill: 'forwards' }),
      rig.animate([{ transform: `translateX(${100 * dir}%)` }, { transform: 'none' }], opts),
    ];
    const done = settle = () => { settle = null; for (const a of runs) a.cancel(); old.remove(); };
    runs[1].finished.then(() => { if (settle === done) done(); }, () => {});
  };
}
