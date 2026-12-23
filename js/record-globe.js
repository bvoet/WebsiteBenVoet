// The colour wall bent into a globe of covers (Collection): round it from red to black, light at
// the north, dark at the south. Give it a push and it runs on; the cover you pick turns to the
// front and comes forward. js/collection.js flies the covers, this knows where they go.

const TAU = Math.PI * 2;
const EYE = 1100; // .flow's perspective (css/collection.css)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** Spots for n covers, evenly over a globe: { lat, lon, row }, going round from the back in strips
 *  from north to south; `lengths` has how many each strip holds and `size` how large a cover may
 *  be, in radii. */
export function globeSpots(n) {
  const rows = Math.max(1, Math.round(Math.sqrt(Math.PI * n) / 2));
  const step = Math.PI / rows;
  const lats = Array.from({ length: rows }, (_, r) => Math.PI / 2 - (r + 0.5) * step);
  const want = lats.map((lat) => (TAU * Math.cos(lat)) / step);
  const counts = want.map((c) => Math.max(1, Math.round(c)));
  // What rounding left over goes to the rows with the most room, or comes off the fullest.
  for (let left = n - counts.reduce((a, b) => a + b, 0); left; left -= Math.sign(left)) {
    const full = (r) => (counts[r] + (left > 0 ? 1 : 0)) / want[r];
    const from = lats.map((_, r) => r).filter((r) => left > 0 || counts[r] > 1);
    if (!from.length) break;
    counts[from.reduce((a, r) => ((left > 0 ? full(r) < full(a) : full(r) > full(a)) ? r : a))] += Math.sign(left);
  }
  const spots = lats.flatMap((lat, row) => Array.from({ length: counts[row] }, (_, i) => ({ lat, row, lon: -Math.PI + ((i + 0.5) * TAU) / counts[row] })))
    .slice(0, n).sort((a, b) => a.lon - b.lon);
  const strips = [];
  for (let i = 0; i < n; i += rows) strips.push(spots.slice(i, i + rows).sort((a, b) => b.lat - a.lat));
  // The few around a pole may lie over each other a little, like tiles on a dome.
  const gap = Math.min(step, ...lats.map((lat, r) => (counts[r] > 4 ? (TAU * Math.cos(lat)) / counts[r] : step)));
  return { spots: strips.flat(), lengths: strips.map((s) => s.length), size: Math.min(0.75, gap * 0.98) };
}

/** `draw` redraws the covers; `picked(i)` hears which spot is in front, -1 for none; `open(i)` a
 *  tap on the cover that's already there. `ready()` says whether it may be turned. */
export function createGlobe(flow, { draw, picked, open, ready, reduce }) {
  let spots = [];
  let size = 0.3;
  let R = 0;
  let mid = 0; // its middle, from where a cover lies by itself
  let yaw = 0;
  let pitch = 0;
  let vYaw = 0;
  let vPitch = 0;
  let aim = null; // { yaw, pitch } it's turning to
  let sel = -1;
  let ups = []; // how far each cover has come forward
  let drag = null;
  let raf = 0;
  let last = 0;

  function step(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!drag) {
      for (let t = dt; t > 0; t -= 1 / 240) {
        const h = Math.min(t, 1 / 240);
        if (aim) {
          vYaw += (70 * (aim.yaw - yaw) - 16.7 * vYaw) * h;
          vPitch += (70 * (aim.pitch - pitch) - 16.7 * vPitch) * h;
        } else {
          vYaw *= 1 - 0.85 * h;
          vPitch *= 1 - 4 * h;
        }
        yaw += vYaw * h;
        pitch = clamp(pitch + vPitch * h, -1.45, 1.45);
      }
    }
    let moving = Math.abs(vYaw) > 0.03 || Math.abs(vPitch) > 0.03 || (aim && Math.abs(aim.yaw - yaw) + Math.abs(aim.pitch - pitch) > 0.002);
    ups = ups.map((u, i) => {
      const to = i === sel ? 1 : 0;
      if (Math.abs(to - u) < 0.004) return to;
      moving = true;
      return u + (to - u) * (1 - Math.exp(-dt * 8));
    });
    if (!moving) {
      if (aim) ({ yaw, pitch } = aim);
      vYaw = vPitch = 0;
      aim = null;
    }
    draw();
    if (moving && !drag) raf = requestAnimationFrame(step);
  }
  const run = () => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(step);
  };

  /** Turns spot i to the front and brings it forward; -1 puts the one there back. */
  function pick(i) {
    sel = i;
    picked(i);
    if (i >= 0) {
      const { lat, lon } = spots[i];
      const to = -lon;
      aim = { yaw: to + Math.round((yaw - to) / TAU) * TAU, pitch: clamp(-lat, -1.45, 1.45) };
    }
    if (reduce) {
      if (aim) ({ yaw, pitch } = aim);
      aim = null;
      ups = spots.map((_, k) => (k === sel ? 1 : 0));
      draw();
    } else run();
  }

  function lay(to, height, restY) {
    ({ spots, size } = to);
    R = Math.min(height * 0.47, flow.clientWidth * 0.44);
    mid = height / 2 - restY;
    if (ups.length !== spots.length) {
      sel = -1;
      ups = spots.map(() => 0);
    }
  }

  /** Cover i on its way (e: 0..1) from { x, y, z, turn, k } to its spot; `side` is its own width. */
  function place(node, i, from, e, side, alpha) {
    const { lat, lon } = spots[i];
    const up = ups[i];
    const a = Math.max(e, 0.02); // the wall curls: a globe so large it's flat, closing to its own size
    const round = R / a;
    const [sa, ca] = [Math.sin((lon + yaw) * a), Math.cos((lon + yaw) * a)];
    const [sb, cb] = [Math.sin(lat * a), Math.cos(lat * a)];
    const [sp, cp] = [Math.sin(pitch * e), Math.cos(pitch * e)];
    const out = 1 + 0.32 * up;
    const x0 = round * cb * sa * out;
    const y0 = -round * sb * out;
    const z0 = (round * (cb * ca - 1) + R) * out;
    const x = from.x + (x0 - from.x) * e;
    const y = from.y + (mid + y0 * cp - z0 * sp - from.y) * e;
    const z = from.z + (y0 * sp + z0 * cp - R * 0.5 - from.z) * e;
    const k = from.k + (((size * R) / side) * (1 + 1.1 * up) - from.k) * e;
    // Does it face you? The far side stays out of sight.
    const [ny, nz] = [-sb * cp - cb * ca * sp, -sb * sp + cb * ca * cp];
    const [ex, ey, ez] = [-x, mid - y, EYE - z];
    const facing = (cb * sa * ex + ny * ey + nz * ez) / Math.hypot(ex, ey, ez);
    node.style.visibility = node.hiddenForSheet || (e > 0.6 && facing < 0) ? 'hidden' : '';
    const dim = sel >= 0 ? 1 - 0.35 * ups[sel] * (1 - up) : 1;
    node.style.opacity = alpha * (1 - e + e * dim * clamp(0.3 + 0.9 * facing, 0, 1));
    node.style.zIndex = Math.round(2000 + z);
    node.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateX(${(pitch * e).toFixed(4)}rad) `
      + `rotateY(${((lon + yaw) * e + (from.turn * Math.PI / 180) * (1 - e)).toFixed(4)}rad) rotateX(${(lat * e).toFixed(4)}rad) scale(${k.toFixed(4)})`;
  }

  flow.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || drag || !ready()) return;
    cancelAnimationFrame(raf);
    raf = 0;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch, hist: [[e.clientX, e.clientY, e.timeStamp]], node: e.target.closest('.c'), moved: false };
    vYaw = vPitch = 0;
    aim = null;
    flow.setPointerCapture(e.pointerId);
  });
  flow.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      drag.moved = true;
      flow.classList.add('is-drag');
      if (sel >= 0) { sel = -1; picked(-1); }
    }
    yaw = drag.yaw + dx / (R * 1.2);
    pitch = clamp(drag.pitch - dy / (R * 1.2), -1.45, 1.45);
    drag.hist.push([e.clientX, e.clientY, e.timeStamp]);
    if (drag.hist.length > 6) drag.hist.shift();
    run();
  });
  const drop = (e) => {
    if (drag?.id !== e.pointerId) return;
    const { moved, node, hist } = drag;
    drag = null;
    flow.classList.remove('is-drag');
    if (!moved) {
      const i = node && !node.falling && e.type === 'pointerup' ? node.gi : -1;
      if (i >= 0 && i === sel) open(i);
      else if (i !== sel) pick(i);
      else run();
      return;
    }
    const [a, b] = [hist[0], hist.at(-1)];
    const dt = Math.max(8, b[2] - a[2]) / 1000;
    if (e.timeStamp - b[2] < 80 && !reduce) {
      vYaw = clamp((b[0] - a[0]) / dt / (R * 1.2), -14, 14);
      vPitch = clamp(-(b[1] - a[1]) / dt / (R * 1.2), -5, 5);
    }
    if (reduce) { ups = ups.map(() => 0); draw(); } else run();
  };
  flow.addEventListener('pointerup', drop);
  flow.addEventListener('pointercancel', drop);

  return {
    lay,
    place,
    pick,
    get sel() { return sel; },
    get yaw() { return yaw; },
    /** A push, in radians a second. */
    push(v) { if (!reduce) { vYaw = v; run(); } },
    /** Before it's bent or flattened, e as in place(): no turns left over, nothing forward. */
    settle(e) {
      cancelAnimationFrame(raf);
      raf = 0;
      vYaw = vPitch = 0;
      aim = null;
      sel = -1;
      if (e < 0.01) { yaw = pitch = 0; ups = ups.map(() => 0); return; }
      if (e > 0.99) yaw -= Math.round(yaw / TAU) * TAU;
      if (reduce) ups = ups.map(() => 0);
      else run();
    },
    /** The spot next to i: along its row, or the nearest in the row above or below. */
    next(i, along, down) {
      if (i < 0) return spots.reduce((a, s, k) => (Math.hypot(s.lat + pitch, Math.sin((s.lon + yaw) / 2) * 2) < Math.hypot(spots[a].lat + pitch, Math.sin((spots[a].lon + yaw) / 2) * 2) ? k : a), 0);
      const { row, lon } = spots[i];
      const from = spots.map((s, k) => ({ ...s, k })).filter((s) => s.row === row + down).sort((a, b) => a.lon - b.lon);
      if (!from.length) return i;
      if (along) return from[(from.findIndex((s) => s.k === i) + along + from.length) % from.length].k;
      return from.reduce((a, s) => (Math.abs(Math.sin((s.lon - lon) / 2)) < Math.abs(Math.sin((a.lon - lon) / 2)) ? s : a)).k;
    },
  };
}
