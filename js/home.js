// Landing page. The motion lives in CSS (scroll-linked, see css/home.css);
// js/now-playing.js runs the now-playing capsule.

// Footer year.
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

// iOS only shows :active press states when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

// Tiles: a soft light on the glass follows the pointer (css/home.css reads
// --mx/--my). Only for a real mouse or trackpad, and not under reduced motion.
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (finePointer && !reduceMotion) {
  for (const tile of document.querySelectorAll('.tile a')) {
    tile.addEventListener('pointermove', (e) => {
      const r = tile.getBoundingClientRect();
      tile.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`);
      tile.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
    });
  }
}
