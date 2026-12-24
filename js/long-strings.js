// Landing page: the six strings of the name don't stay behind when you scroll. The letters thin
// out to bare wire (js/strings.js), the wires let go of the page and spread down the window
// behind the tools, and where the years begin (js/years.js) their middles are pulled into the
// depth, so they run along both walls of the tunnel to the year at its far end. A cover that
// passes plucks the string it hangs at. After the last year they come back out of the depth and
// swell into the B that is the site's mark, edge to edge; your pointer can strum it. Seen, not
// heard. All of it follows the scroll, both ways.

const box = document.getElementById('strings');
const years = document.getElementById('years');
const end = document.getElementById('end');
if (box?.wireAt && years && end && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'long-strings' });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const g = canvas.getContext('2d');
  const N = 6;
  const INK = [245, 245, 247];
  const WALLS = [[255, 214, 10], [100, 210, 255]]; // Neil Young and Bob Dylan: whose covers hang there
  const WIDTH = [1, 1.3, 1.7, 2.1, 2.6, 3.1];
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const ease = (u) => u * u * (3 - 2 * u);
  const rings = [[], []]; // per wall and string: when it was plucked
  const strums = []; // the same for the strings of the B, which run from edge to edge
  // The mark's strings on its 24-unit grid, top and height (css/site.css); its shape is #end's own.
  const BANDS = [[0, 2], [4, 2], [8, 2], [12, 3], [16, 3], [20, 4]];
  const [cuts, shape] = [...end.querySelectorAll('path')].map((p) => new Path2D(p.getAttribute('d')));
  const foot = document.querySelector('.foot');

  let W = 0;
  let H = 0;
  let start = 0; // how far the years are from the top of the window when the letters begin to go
  let thinning = 0; // px of scroll that takes
  let raf = 0;
  let clean = true;
  let stuck = 0; // where both stages stick, under the bar
  let far = 1; // px of scroll from the last year to the end of the page
  let B = null; // { unit, x, y, runs }: where it stands and what each string has of it
  let formed = false;
  let pinned = true; // not in a window too low for it: there #end just stands in the page
  let color = '';

  // What every string has of the letter: runs of columns, each with where its ink begins and ends.
  const cast = (unit) => {
    const size = unit * 24;
    const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const o = c.getContext('2d', { willReadFrequently: true });
    o.scale(unit, unit);
    o.clip(cuts);
    o.fill(shape);
    const { data } = o.getImageData(0, 0, size, size);
    const alpha = (x, y) => data[(y * size + x) * 4 + 3] / 255;
    return BANDS.map(([y, h]) => {
      const runs = [];
      for (let x = 0; x < size; x++) {
        let a = y * unit;
        let b = (y + h) * unit - 1;
        while (a <= b && alpha(x, a) < 0.02) a++;
        while (b > a && alpha(x, b) < 0.02) b--;
        if (a > b) continue;
        const mid = (y + h / 2) * unit;
        if (runs.at(-1)?.at(-1).x !== x - 1) runs.push([]);
        runs.at(-1).push({ x, a: a + 1 - alpha(x, a) - mid, b: b + alpha(x, b) - mid });
      }
      return runs;
    });
  };

  const measure = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = document.documentElement.clientWidth;
    H = innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const top = years.getBoundingClientRect().top + scrollY;
    const css = getComputedStyle(box);
    if (css.position === 'sticky') { // a phone: they spell the tools until the last one has gone by
      const stage = box.parentElement.getBoundingClientRect();
      const end = stage.bottom + scrollY - box.offsetHeight - parseFloat(css.top);
      thinning = H * 0.1;
      start = top - end + thinning;
    } else {
      thinning = H * 0.17;
      start = top - H * 0.04;
    }
    end.style.setProperty('--foot', `${foot.offsetHeight}px`);
    const stage = end.firstElementChild;
    pinned = getComputedStyle(stage).position === 'sticky';
    stuck = parseFloat(getComputedStyle(stage).top) || 0;
    far = Math.max(1, document.documentElement.scrollHeight - H - (end.getBoundingClientRect().top + scrollY - H));
    const unit = Math.max(4, Math.floor(Math.min((stage.offsetHeight * 0.9) / 24, (W * 0.9) / 18.5)));
    B = {
      unit,
      x: Math.round(W / 2 - 12.25 * unit), // the letter's own middle
      y: Math.round(stuck + (stage.offsetHeight - 24 * unit) / 2),
      runs: B?.unit === unit ? B.runs : cast(unit),
    };
    color = getComputedStyle(document.body).getPropertyValue('--accent');
    tick();
  };

  // A plucked string of a wall: how far off its line it is, u along it, 0..1 from you to the year.
  const swing = (r, u, now) => {
    if (!r || now < r) return 0; // its turn is still to come
    const t = (now - r) / 1000;
    let d = 0;
    for (let n = 1; n <= 3; n++) d += (Math.sin(n * Math.PI * u) * Math.cos(2 * Math.PI * n * 7 * t) * Math.exp(-t * (2.6 + n))) / n;
    return d * 11 * Math.min(1, t * 30);
  };

  function draw(now) {
    raf = 0;
    const tunnel = years.querySelector('.years__stage').getBoundingClientRect();
    const at = years.getBoundingClientRect().top;
    const gone = years.hidden || years.classList.contains('is-static') ? 0 : start - at; // px past the start
    const thin = 1 - clamp(gone / thinning);
    end.classList.toggle('is-drawn', pinned && gone > 0);
    box.thin(thin);
    if (!clean) { g.clearRect(0, 0, W, H); clean = true; }
    if (thin > 0) return;
    clean = false;

    const q = pinned ? clamp((H - end.getBoundingClientRect().top) / far) : 0; // from the last year to the end of the page
    const out = ease(clamp(q / 0.6)); // out of the depth
    const swell = clamp((q - 0.42) / 0.5);
    if (formed !== swell > 0.92) { // it's there: a strum down the six
      formed = !formed;
      if (formed) for (let i = 0; i < N; i++) strums[i] = now + i * 45;
    }

    const from = start - thinning;
    const spread = ease(clamp((from - at) / Math.max(1, from - H * 0.55)));
    const pull = ease(clamp((H * 0.72 - at) / (H * 0.72)));
    const hero = box.getBoundingClientRect().top;
    const cx = W / 2;
    const top = pinned ? Math.max(tunnel.top, stuck) : tunnel.top; // the last year leaves, the strings stay
    const cy = top + tunnel.height / 2;
    const deep = pull * (1 - out);
    const depth = 1 / (1 + deep * 60); // how large the far end still is
    let busy = box.isRinging();
    const bend = (u) => u + u * (1 - u) * out; // straight to the far end, a bow once it opens
    // Clear in front of the year, and quiet behind the tools' names.
    const paint = (rgb, a) => {
      const line = g.createLinearGradient(0, 0, W, 0);
      const c = (k) => `rgb(${rgb} / ${(a * k).toFixed(3)})`;
      const mid = 1 - deep;
      line.addColorStop(0, c(1));
      line.addColorStop(0.22, c(1 - 0.25 * deep));
      line.addColorStop(0.36, c(mid));
      line.addColorStop(0.64, c(mid));
      line.addColorStop(0.78, c(1 - 0.25 * deep));
      line.addColorStop(1, c(1));
      return line;
    };
    for (let i = 0; i < N; i++) {
      const y0 = hero + box.wireAt(i);
      const wall = top + tunnel.height * (0.05 + (0.9 * i) / (N - 1));
      const spot = pull > 0 ? wall : H * (0.1 + (0.82 * i) / (N - 1));
      const [bandTop, band] = BANDS[i];
      const own = B.y + (bandTop + band / 2) * B.unit;
      const walled = y0 + (spot + (wall - spot) * pull - y0) * spread;
      const y = walled + (own - walled) * out;
      const hole = cy + (y - cy) * depth;
      g.lineWidth = WIDTH[i];
      for (const side of [0, 1]) {
        const r = rings[side][i];
        const loud = r ? Math.exp(-((now - r) / 1000) * 2.6) : 0;
        if (r && loud < 0.03) rings[side][i] = 0;
        if (loud) busy = true;
        g.strokeStyle = paint(INK.map((c, k) => Math.round(c + (WALLS[side][k] - c) * loud)).join(' '), 0.3 + 0.55 * loud);
        g.beginPath();
        const M = 40;
        for (let k = 0; k <= M; k++) {
          const u = k / M;
          const x = side ? W - u * cx : u * cx;
          const d = box.wireSwing(i, x / W, now) * (1 - pull) + swing(r, u, now) * (1 - 0.7 * u) + swing(strums[i], x / W, now);
          g.lineTo(x, y + (hole - y) * bend(u) + d);
        }
        g.stroke();
      }
      if (strums[i]) {
        if (now - strums[i] > 1400) strums[i] = 0;
        else busy = true;
      }
      const k = clamp(swell * 1.25 - 0.05 * i);
      if (!k) continue;
      g.fillStyle = color;
      g.globalAlpha = clamp(0.3 + k * 1.6);
      for (const run of B.runs[i]) {
        const at = (c, edge, wire) => {
          const s = ease(clamp(k * 1.7 - 0.7 * (c.x / (12 * B.unit) - 1) ** 2)); // from its middle outward
          const x = B.x + c.x;
          return y + (hole - y) * bend(Math.min(x, W - x) / cx) + wire + (edge - wire) * s + swing(strums[i], x / W, now);
        };
        g.beginPath();
        const [a, z] = [run[0], run.at(-1)];
        g.moveTo(B.x + a.x, at(a, a.a, -WIDTH[i] / 2));
        for (const c of run) g.lineTo(B.x + c.x + 0.5, at(c, c.a, -WIDTH[i] / 2));
        g.lineTo(B.x + z.x + 1, at(z, z.a, -WIDTH[i] / 2));
        g.lineTo(B.x + z.x + 1, at(z, z.b, WIDTH[i] / 2));
        for (let n = run.length - 1; n >= 0; n--) g.lineTo(B.x + run[n].x + 0.5, at(run[n], run[n].b, WIDTH[i] / 2));
        g.lineTo(B.x + a.x, at(a, a.b, WIDTH[i] / 2));
        g.fill();
      }
      g.globalAlpha = 1;
    }
    if (busy) tick();
  }
  const tick = () => { if (!raf) raf = requestAnimationFrame(draw); };

  // A cover goes by: y is where it hangs, from the middle of the tunnel, as a share of its height.
  years.addEventListener('pass', (e) => {
    const { side, y } = e.detail;
    let best = 0;
    for (let i = 1; i < N; i++) if (Math.abs((0.9 * i) / (N - 1) - 0.45 - y) < Math.abs((0.9 * best) / (N - 1) - 0.45 - y)) best = i;
    rings[side][best] = performance.now();
    tick();
  });

  // The B can be strummed: your pointer plucks every string it crosses.
  let was = null;
  end.addEventListener('pointermove', (e) => {
    const y = e.clientY;
    if (was !== null && formed) {
      BANDS.forEach(([t, h], i) => {
        const at = B.y + (t + h / 2) * B.unit;
        if ((was - at) * (y - at) < 0 && !(performance.now() - strums[i] < 240)) strums[i] = performance.now();
      });
      tick();
    }
    was = y;
  });
  end.addEventListener('pointerleave', () => { was = null; });

  addEventListener('scroll', tick, { passive: true });
  new ResizeObserver(measure).observe(document.body);
  addEventListener('resize', measure);
  measure();
}
