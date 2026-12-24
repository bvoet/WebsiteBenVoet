// Landing page: take the browser window by its title bar and shake it. The bar is the box, and
// what's on the page hangs loose in it: every part is dragged behind by its own weight and swings
// back, the name's strings with it, and a good shake knocks the record off its place
// (box.jolt in js/strings.js). No browser says when its window moves, so its place is looked at
// 20 times a second, and every frame only while something swings. Phones have no window to move.

const box = document.getElementById('strings');
if (box?.jolt && matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const FAR = 70; // px anything swings out at most
  const KNOCK = 1500; // px/s, the speed that knocks the record loose
  const parts = [...document.querySelectorAll('.hero__info, .np, .tool, .years__head, .lane, .foot > *')].map((el, i) => {
    const own = (i * 0.618) % 1; // no two alike
    return { el, x: 0, y: 0, vx: 0, vy: 0, w: 8.5 + 6 * own, slack: 0.45 + 0.4 * (1 - own) };
  });
  for (const { el } of parts) el.style.transformOrigin = '50% 0'; // they hang
  const soft = (v) => FAR * Math.tanh(v / FAR);

  let raf = 0;
  let prev = 0;
  let still = 0; // s since the window last moved
  let speed = [0, 0]; // of the window, px/s
  let knocked = 0;
  const place = () => [screenX, screenY, outerWidth, outerHeight];
  let was = place();

  // How far the window went since the last look. Not when it changed size: then it was snapped,
  // maximised or pulled at an edge.
  const moved = () => {
    const now = place();
    const d = now[2] === was[2] && now[3] === was[3] ? [now[0] - was[0], now[1] - was[1]] : [0, 0];
    was = now;
    return Math.hypot(...d) > 900 ? [0, 0] : d;
  };

  function tick(now) {
    const dt = Math.min(0.04, Math.max(0.001, (now - prev) / 1000));
    prev = now;
    const [dx, dy] = moved();
    still = dx || dy ? 0 : still + dt;
    const k = Math.min(1, dt / 0.04); // the window moves in steps: its speed is smoothed over a few
    const next = [speed[0] + (dx / dt - speed[0]) * k, speed[1] + (dy / dt - speed[1]) * k];
    const hard = Math.hypot(...next) > KNOCK && now - knocked > 700;
    if (hard) knocked = now;
    if (dx || dy || Math.hypot(...speed) > 1) box.jolt(dx, dy, next[0] - speed[0], next[1] - speed[1], hard);
    speed = still > 0.3 ? [0, 0] : next;

    let busy = still < 0.3;
    const n = Math.ceil(dt / 0.004);
    const h = dt / n;
    for (const p of parts) {
      p.x = soft(p.x - dx * p.slack);
      p.y = soft(p.y - dy * p.slack);
      for (let i = 0; i < n; i++) {
        p.vx += (-p.w * p.w * p.x - 0.3 * p.w * p.vx) * h;
        p.vy += (-p.w * p.w * p.y - 0.3 * p.w * p.vy) * h;
        p.x += p.vx * h;
        p.y += p.vy * h;
      }
      if (Math.abs(p.x) + Math.abs(p.y) + (Math.abs(p.vx) + Math.abs(p.vy)) / 20 < 0.3) {
        p.x = p.y = p.vx = p.vy = 0;
        p.el.style.translate = p.el.style.rotate = '';
      } else {
        busy = true;
        p.el.style.translate = `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`;
        p.el.style.rotate = `${(p.x * -0.11).toFixed(2)}deg`; // hanging, so its foot lags behind
      }
    }
    raf = busy ? requestAnimationFrame(tick) : 0;
  }

  setInterval(() => {
    if (raf || document.hidden || (screenX === was[0] && screenY === was[1])) return;
    prev = performance.now() - 16;
    still = 0;
    raf = requestAnimationFrame(tick);
  }, 50);
}
