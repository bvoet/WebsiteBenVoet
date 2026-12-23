// The colour a record cover reads as, for the colour wall on the Collection page: its strongest
// hue, how light it is, and whether it has a colour at all.

// sRGB bytes → OKLab's lightness, chroma and hue, which sort the way eyes do.
function oklch(r, g, b) {
  const [R, G, B] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459945 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, c), (Math.atan2(c, a) * 180 / Math.PI + 360) % 360];
}

const BINS = 24;

/** px: RGBA bytes. Returns { h: 0-360, or null without a colour of its own; l: 0-1 }. */
export function coverColour(px) {
  const n = px.length / 4;
  const bins = Array.from({ length: BINS }, () => [0, 0, 0]); // chroma, and its direction
  let light = 0;
  let chroma = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [l, c, h] = oklch(px[i], px[i + 1], px[i + 2]);
    light += l / n;
    chroma += c / n;
    if (c < 0.03) continue;
    const bin = bins[Math.floor(h / 360 * BINS) % BINS];
    bin[0] += c;
    bin[1] += c * Math.cos(h * Math.PI / 180);
    bin[2] += c * Math.sin(h * Math.PI / 180);
  }
  if (chroma < 0.035) return { h: null, l: light };
  // The strongest hue with its neighbours, so one that straddles two bins isn't split.
  const near = (k) => [bins[(k + BINS - 1) % BINS], bins[k], bins[(k + 1) % BINS]];
  const weight = (k) => near(k).reduce((sum, b) => sum + b[0], 0);
  const best = bins.reduce((a, _, k) => (weight(k) > weight(a) ? k : a), 0);
  const [x, y] = near(best).reduce(([u, v], b) => [u + b[1], v + b[2]], [0, 0]);
  return { h: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360, l: light };
}

/**
 * Orders things for the wall: around the colour circle from crimson to pink, then the covers
 * without a colour, white to black. Each line (a column, or a row on a phone; `lengths` has how
 * many each holds) then runs light to dark, so the colour changes one way and the light the other.
 */
export function wallOrder(items, colourOf, lengths) {
  const key = (x) => { const { h, l } = colourOf(x); return h == null ? 1000 + (1 - l) * 100 : (h + 5) % 360; };
  const sorted = [...items].sort((a, b) => key(a) - key(b));
  let i = 0;
  return lengths.flatMap((n) => sorted.slice(i, i += n).sort((a, b) => colourOf(b).l - colourOf(a).l));
}
