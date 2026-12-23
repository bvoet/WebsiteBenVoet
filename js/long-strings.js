// Landing page: the six strings of the name don't stay behind when you scroll. The letters thin
// out to bare wire (js/strings.js), the wires let go of the page and spread down the window
// behind the tools, and where the years begin (js/years.js) their middles are pulled into the
// depth, so they run along both walls of the tunnel to the year at its far end. A cover that
// passes plucks the string it hangs at. Seen, not heard. All of it follows the scroll, both ways.

const box = document.getElementById('strings');
const years = document.getElementById('years');
if (box?.wireAt && years && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'long-strings' });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const g = canvas.getContext('2d');
  const N = 6;
  const INK = [245, 245, 247];
  const WALLS = [[255, 214, 10], [100, 210, 255]]; // SongX and Dylanchords: whose covers hang there
  const WIDTH = [1, 1.3, 1.7, 2.1, 2.6, 3.1];
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const ease = (u) => u * u * (3 - 2 * u);
  const rings = [[], []]; // per wall and string: when it was plucked

  let W = 0;
  let H = 0;
  let start = 0; // how far the years are from the top of the window when the letters begin to go
  let thinning = 0; // px of scroll that takes
  let raf = 0;
  let clean = true;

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
    tick();
  };

  // A plucked string of a wall: how far off its line it is, u along it, 0..1 from you to the year.
  const swing = (r, u, now) => {
    if (!r) return 0;
    const t = (now - r) / 1000;
    let d = 0;
    for (let n = 1; n <= 3; n++) d += (Math.sin(n * Math.PI * u) * Math.cos(2 * Math.PI * n * 7 * t) * Math.exp(-t * (2.6 + n))) / n;
    return d * 11;
  };

  function draw(now) {
    raf = 0;
    const tunnel = years.querySelector('.years__stage').getBoundingClientRect();
    const at = years.getBoundingClientRect().top;
    const gone = years.hidden || years.classList.contains('is-static') ? 0 : start - at; // px past the start
    const thin = 1 - clamp(gone / thinning);
    box.thin(thin);
    if (!clean) { g.clearRect(0, 0, W, H); clean = true; }
    if (thin > 0 || tunnel.bottom < 0) return;
    clean = false;

    const from = start - thinning;
    const spread = ease(clamp((from - at) / Math.max(1, from - H * 0.55)));
    const pull = ease(clamp((H * 0.72 - at) / (H * 0.72)));
    const hero = box.getBoundingClientRect().top;
    const cx = W / 2;
    const cy = tunnel.top + tunnel.height / 2;
    const depth = 1 / (1 + pull * 60); // how large the far end still is
    let busy = box.isRinging();
    // Clear in front of the year, and quiet behind the tools' names.
    const paint = (rgb, a) => {
      const line = g.createLinearGradient(0, 0, W, 0);
      const c = (k) => `rgb(${rgb} / ${(a * k).toFixed(3)})`;
      const mid = 1 - pull;
      line.addColorStop(0, c(1));
      line.addColorStop(0.22, c(1 - 0.25 * pull));
      line.addColorStop(0.36, c(mid));
      line.addColorStop(0.64, c(mid));
      line.addColorStop(0.78, c(1 - 0.25 * pull));
      line.addColorStop(1, c(1));
      return line;
    };
    for (let i = 0; i < N; i++) {
      const y0 = hero + box.wireAt(i);
      const wall = tunnel.top + tunnel.height * (0.05 + (0.9 * i) / (N - 1));
      const spot = pull > 0 ? wall : H * (0.1 + (0.82 * i) / (N - 1));
      const y = y0 + (spot + (wall - spot) * pull - y0) * spread;
      const far = cy + (y - cy) * depth;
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
          const d = box.wireSwing(i, x / W, now) * (1 - pull) + swing(r, u, now) * (1 - 0.7 * u);
          g.lineTo(x, y + (far - y) * u + d);
        }
        g.stroke();
      }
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

  addEventListener('scroll', tick, { passive: true });
  new ResizeObserver(measure).observe(document.body);
  addEventListener('resize', measure);
  measure();
}
