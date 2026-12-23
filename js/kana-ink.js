// Ink in water: after a right answer the character lets go into a cloud, and the next one forms out
// of it. take() reads the character on screen, pour() carries its ink to the one that's there now.
// The page never waits for it: the new character is in place from the start and readable at once.

const TIME = 620; // ms, the last wisps included
const DROPS = innerWidth < 700 ? 600 : 1100;
const MARGIN = 70; // how far the cloud may leave the card, px

export function createInk(card, prompt) {
  const canvas = document.createElement('canvas');
  canvas.className = 'card__ink';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;
  card.append(canvas);
  const g = canvas.getContext('2d');
  const blot = softBlot();
  const c = document.createElement('canvas'); // the character, small, to read its shape from
  const q = c.getContext('2d', { willReadFrequently: true });
  let raf = 0;
  let fade = null;

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    fade?.cancel();
    fade = null;
    canvas.hidden = true;
  }

  // Points spread over the character's ink, in the card's own pixels.
  function take() {
    const text = prompt.textContent;
    const box = card.getBoundingClientRect();
    const r = prompt.getBoundingClientRect();
    if (!text || !r.width || !g) return null;
    const css = getComputedStyle(prompt);
    const k = Math.min(1, 120 / r.height); // small is enough to read a shape from
    c.width = Math.ceil(r.width * k) + 2; // clears it too
    c.height = Math.ceil(r.height * k) + 2;
    q.scale(k, k);
    q.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    if ('letterSpacing' in q) q.letterSpacing = css.letterSpacing === 'normal' ? '0px' : css.letterSpacing;
    const m = q.measureText(text);
    const rise = m.fontBoundingBoxAscent;
    q.fillText(text, 0, (r.height - rise - m.fontBoundingBoxDescent) / 2 + rise);
    const { data } = q.getImageData(0, 0, c.width, c.height);
    const ink = [];
    for (let i = 3, p = 0; i < data.length; i += 4, p++) if (data[i] > 120) ink.push(p);
    if (!ink.length) return null;
    const pts = [];
    for (let i = 0; i < DROPS; i++) {
      const p = ink[Math.floor(((i + Math.random()) / DROPS) * ink.length)];
      pts.push({ x: r.left - box.left + (p % c.width) / k, y: r.top - box.top + Math.floor(p / c.width) / k });
    }
    return { pts, size: Math.max(6, Math.sqrt(ink.length / DROPS) / k * 4) };
  }

  function pour(from, colour) {
    stop();
    const to = from && take();
    if (!to) return;
    const box = card.getBoundingClientRect();
    const side = Math.max(0, Math.min(MARGIN, box.left, document.documentElement.clientWidth - box.right)); // never wider than the page
    const w = card.clientWidth + side * 2;
    const h = card.clientHeight + MARGIN * 2;
    canvas.width = w; // one pixel per CSS pixel: a cloud has no sharp edges
    canvas.height = h;
    canvas.style.left = `${-side}px`;
    canvas.style.top = `${-MARGIN}px`;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.hidden = false;

    // Neighbours in the old character stay neighbours in the new one, so it pours across, not explodes.
    const order = (a, b) => a.x + a.y * 0.35 - (b.x + b.y * 0.35);
    from.pts.sort(order);
    to.pts.sort(order);
    const turn = Math.random() * 6.28;
    const drops = from.pts.map((a, i) => ({
      a,
      b: to.pts[i],
      lost: i % 5 === 0, // a wisp: drifts off and thins out
      late: Math.random() * 0.22,
      reach: 0.6 + Math.random() * 0.9,
    }));
    const ends = [colour, getComputedStyle(prompt).color];
    fade = prompt.animate([{ opacity: 0 }, { opacity: 0, offset: 0.1 }, { opacity: 1, offset: 0.48 }, { opacity: 1 }], { duration: TIME });

    const t0 = performance.now();
    const frame = (now) => {
      const t = (now - t0) / TIME;
      if (t >= 1) return stop();
      raf = requestAnimationFrame(frame);
      g.setTransform(1, 0, 0, 1, side, MARGIN);
      g.clearRect(-side, -MARGIN, w, h);
      for (const d of drops) {
        const u = Math.min(1, Math.max(0, (t - d.late * 0.5) / 0.72));
        const e = u * u * (3 - 2 * u);
        const loose = Math.sin(Math.PI * Math.sqrt(u)); // lets go fast, gathers slowly
        const go = d.lost ? e * 0.55 : e;
        let x = d.a.x + (d.b.x - d.a.x) * go;
        let y = d.a.y + (d.b.y - d.a.y) * go;
        // A slow swirl: neighbouring drops turn together, so the cloud curls.
        const s = d.lost ? 1.25 * Math.sqrt(t) : loose;
        const f = Math.sin(x * 0.021 + turn) + Math.cos(y * 0.024 - turn) + Math.sin((x + y) * 0.011 + t * 3);
        x += Math.cos(f * 2.1) * 34 * s * d.reach;
        y += Math.sin(f * 2.1) * 34 * s * d.reach - (d.lost ? 16 * t : 0);
        const size = (from.size + (to.size - from.size) * e) * (1 + 2.2 * s);
        g.globalAlpha = (0.9 / (1 + 11 * s)) * (d.lost ? (1 - t) ** 1.4 : Math.min(1, (1 - t) * 3.2));
        g.drawImage(blot, x - size / 2, y - size / 2, size, size);
      }
      // One ink, its colour going from the right answer's to the character's own.
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = ends[0];
      g.fillRect(-side, -MARGIN, w, h);
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = Math.min(1, t * 1.7);
      g.fillStyle = ends[1];
      g.fillRect(-side, -MARGIN, w, h);
      g.globalCompositeOperation = 'source-over';
    };
    frame(t0);
  }

  return { take, pour, stop };
}

function softBlot() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, '#fff');
  r.addColorStop(0.35, 'rgb(255 255 255 / 0.75)');
  r.addColorStop(1, 'rgb(255 255 255 / 0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 32, 32);
  return c;
}
