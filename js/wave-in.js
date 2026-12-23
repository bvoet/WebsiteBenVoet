// A grid's tiles come in as a wave: the rows in view when it appears, and every row after that
// as it's scrolled to. Within a row they follow each other from left to right. Tiles wait
// without .is-in; --i is a tile's place in its wave. The page's CSS has the move itself.
// Used by js/songbook.js (css/songbook.css), js/lol.js (css/lol.css), js/collection.js
// (css/collection.css) and js/kana.js, whose tiles write themselves: seen(tile, place).

/** Returns the observer; disconnect it when the grid is thrown away. */
export function waveIn(grid, seen) {
  const io = new IntersectionObserver((entries) => {
    let top = null;
    let row = -1;
    let col = 0;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      if (e.boundingClientRect.top === top) col++;
      else { top = e.boundingClientRect.top; row++; col = 0; }
      e.target.style.setProperty('--i', row * 3 + col);
      e.target.classList.add('is-in');
      io.unobserve(e.target);
      seen?.(e.target, row * 3 + col);
    }
  }, { threshold: 0.15 });
  for (const tile of grid.children) io.observe(tile);
  return io;
}
