// After a quiz every character you were asked falls down and piles up under the score: white if you
// had it, the accent if you missed it. You can grab one and throw it. js/kana.js starts it.
//
// Each character is a handful of round beads laid over its own ink that keep their shape
// (Müller's shape matching), so characters roll, hook into each other and stack by their real
// outline. makePile() is only the physics; node tools/check_heap.mjs lets it settle.

const STEP = 1 / 240; // s
const MANY = 60; // from here on bigger beads, or a phone can't keep up

/** width, floor: px. add({ beads: [[x, y]…] round its middle, r }, x, y, turn) returns the body. */
export function makePile(width, floor) {
  const bodies = [];
  const pile = { width, floor, bodies, held: null, calm: 0, idle: 0 };
  const pairs = [];

  pile.add = (shape, x, y, turn = 0) => {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const cx = shape.beads.reduce((a, b) => a + b[0], 0) / shape.beads.length;
    const cy = shape.beads.reduce((a, b) => a + b[1], 0) / shape.beads.length;
    const body = { r: shape.r, cx, cy, x, y, turn, beads: [] };
    for (const [bx, by] of shape.beads) {
      const [u, v] = [bx - cx, by - cy];
      const px = x + u * c - v * s;
      const py = y + u * s + v * c;
      body.beads.push({ u, v, x: px, y: py, ox: px, oy: py, body });
    }
    body.reach = Math.max(...body.beads.map((p) => Math.hypot(p.u, p.v))) + body.r;
    bodies.push(body);
    pile.calm = 0;
    pile.idle = 0;
    return body;
  };

  // Which character is under a point, or null.
  pile.at = (x, y, reach = 0) => {
    let best = null;
    let near = Infinity;
    for (const b of bodies) {
      for (const p of b.beads) {
        const d = Math.hypot(p.x - x, p.y - y) - b.r * 1.5 - reach;
        if (d < 0 && d < near) { near = d; best = b; }
      }
    }
    return best;
  };

  // Hold a body by the spot you took it; to = [x, y] moves with the pointer.
  pile.grab = (body, x, y) => {
    const c = Math.cos(-body.turn);
    const s = Math.sin(-body.turn);
    const [dx, dy] = [x - body.x, y - body.y];
    pile.held = { body, u: dx * c - dy * s, v: dx * s + dy * c, to: [x, y] };
    pile.calm = 0;
    pile.idle = 0;
  };
  pile.drop = () => { pile.held = null; pile.calm = 0; pile.idle = 0; };

  // Back to its own shape, wherever its beads have been pushed.
  function gather(b) {
    let x = 0;
    let y = 0;
    for (const p of b.beads) { x += p.x; y += p.y; }
    x /= b.beads.length;
    y /= b.beads.length;
    let dot = 0;
    let cross = 0;
    for (const p of b.beads) {
      dot += p.u * (p.x - x) + p.v * (p.y - y);
      cross += p.u * (p.y - y) - p.v * (p.x - x);
    }
    const turn = Math.atan2(cross, dot);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    for (const p of b.beads) {
      p.x = x + p.u * c - p.v * s;
      p.y = y + p.u * s + p.v * c;
    }
    b.x = x;
    b.y = y;
    b.turn = turn;
  }

  // Friction: a bead that touches something gives up part of its slide along it.
  function rub(p, nx, ny, much, sx = 0, sy = 0) {
    const vx = p.x - p.ox - sx;
    const vy = p.y - p.oy - sy;
    const slide = vx * -ny + vy * nx;
    p.x -= -ny * slide * much;
    p.y -= nx * slide * much;
  }

  // Which characters are close enough to touch, once a step.
  function look() {
    pairs.length = 0;
    const row = [...bodies].sort((a, b) => a.x - a.reach - (b.x - b.reach));
    for (let i = 0; i < row.length; i++) {
      const a = row[i];
      for (let j = i + 1; j < row.length; j++) {
        const b = row[j];
        if (b.x - b.reach > a.x + a.reach) break;
        if (Math.abs(a.y - b.y) < a.reach + b.reach) pairs.push([a, b]);
      }
    }
  }

  function collide() {
    for (const [a, b] of pairs) {
      const min = a.r + b.r;
      const near = (b.reach + a.r) ** 2;
      for (const p of a.beads) {
        if ((p.x - b.x) ** 2 + (p.y - b.y) ** 2 > near) continue;
        for (const q of b.beads) {
          let dx = p.x - q.x;
          let dy = p.y - q.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= min * min) continue;
          const d = Math.sqrt(d2) || 0.01;
          dx /= d;
          dy /= d;
          const push = (min - d) * 0.5;
          p.x += dx * push;
          p.y += dy * push;
          q.x -= dx * push;
          q.y -= dy * push;
          const mx = (p.x - p.ox + q.x - q.ox) / 2;
          const my = (p.y - p.oy + q.y - q.oy) / 2;
          rub(p, dx, dy, 0.6, mx, my);
          rub(q, dx, dy, 0.6, mx, my);
          // Pushed apart, not thrown apart: a pile that keeps paying itself never lies still.
          const off = ((p.x - p.ox - q.x + q.ox) * dx + (p.y - p.oy - q.y + q.oy) * dy) * 0.45;
          if (off > 0) { p.ox += dx * off; p.oy += dy * off; q.ox -= dx * off; q.oy -= dy * off; }
        }
      }
    }
  }

  // One step.
  function step(g) {
    const max = 5200 * STEP;
    if (!pile.held) pile.idle += STEP;
    const drag = 0.9992 - Math.min(0.12, Math.max(0, pile.idle - 2) * 0.03); // the longer it's left alone, the stiffer
    for (const b of bodies) {
      for (const p of b.beads) {
        let vx = (p.x - p.ox) * drag;
        let vy = (p.y - p.oy) * drag + g * STEP * STEP;
        const v = Math.hypot(vx, vy);
        if (v > max) { vx *= max / v; vy *= max / v; }
        p.ox = p.x;
        p.oy = p.y;
        p.x += vx;
        p.y += vy;
      }
    }
    if (pile.held) {
      const { body: b, u, v, to } = pile.held;
      const c = Math.cos(b.turn);
      const s = Math.sin(b.turn);
      const dx = (to[0] - (b.x + u * c - v * s)) * 0.3;
      const dy = (to[1] - (b.y + u * s + v * c)) * 0.3;
      const lever = b.beads.reduce((m, p) => m + p.u * p.u + p.v * p.v, 0) / b.beads.length + 1;
      // Pulled by the spot you hold: it swings round it like something with weight.
      const spin = ((u * c - v * s) * dy - (u * s + v * c) * dx) / lever;
      for (const p of b.beads) {
        const px = p.u * c - p.v * s;
        const py = p.u * s + p.v * c;
        p.x += dx - spin * py * 0.35;
        p.y += dy + spin * px * 0.35;
        p.ox += (p.x - p.ox) * 0.02;
        p.oy += (p.y - p.oy) * 0.02;
      }
    }
    look();
    for (let i = 0; i < 3; i++) {
      collide();
      for (const b of bodies) {
        for (const p of b.beads) {
          if (p.y > pile.floor - b.r) { p.y = pile.floor - b.r; rub(p, 0, -1, 0.85); if (p.y < p.oy) p.oy = p.y; }
          if (p.x < b.r) { p.x = b.r; rub(p, 1, 0, 0.2); }
          if (p.x > pile.width - b.r) { p.x = pile.width - b.r; rub(p, -1, 0, 0.2); }
        }
        gather(b);
      }
    }
    for (const b of bodies) {
      const p = b.beads[0];
      if (Math.hypot(p.x - p.ox, p.y - p.oy) > 9 * STEP) continue;
      for (const q of b.beads) { q.ox += (q.x - q.ox) * 0.4; q.oy += (q.y - q.oy) * 0.4; } // comes to rest
    }
  }

  /** Run s seconds. Returns true once nothing has got anywhere for a while: a wedged character may
      go on trembling by a hair, which nobody sees. */
  pile.run = (s, g = 2600) => {
    for (let t = 0; t < s; t += STEP) {
      if (pile.calm === 0) for (const b of bodies) b.was = [b.x, b.y, b.turn];
      step(g);
      pile.calm += STEP;
      if (pile.calm < 0.4) continue;
      const moved = pile.held || bodies.some((b) => !b.was || Math.hypot(b.x - b.was[0], b.y - b.was[1]) > 1.5 || Math.abs(b.turn - b.was[2]) > 0.03);
      if (!moved || pile.idle > 9) return true; // a squeezed pile creeps on by a hair: enough
      pile.calm = 0;
    }
    return false;
  };
  return pile;
}

// Beads on a character's ink, read from a drawing of it: { beads, r }. What the ink closes in is
// filled too, or they'd stick their arms through each other. grid: beads down a character.
export function beadsOf(alpha, w, h, scale, grid = 5) {
  const n = Math.max(3, Math.round((grid * w) / h));
  const cell = w / n;
  const rows = Math.max(1, Math.round(h / cell));
  const on = Array.from({ length: rows }, () => Array(n).fill(false));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < n; i++) {
      let ink = 0;
      let all = 0;
      for (let y = Math.floor(j * cell); y < Math.min(h, (j + 1) * cell); y += 2) {
        for (let x = Math.floor(i * cell); x < (i + 1) * cell; x += 2) {
          all++;
          if (alpha(x, y) > 90) ink++;
        }
      }
      on[j][i] = ink > all * 0.08;
    }
  }
  const beads = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < n; i++) {
      const shut = on[j].slice(0, i).some(Boolean) && on[j].slice(i + 1).some(Boolean) && on.slice(0, j).some((r) => r[i]) && on.slice(j + 1).some((r) => r[i]);
      if (on[j][i] || shut) beads.push([((i + 0.5) * cell - w / 2) / scale, ((j + 0.5) * cell - h / 2) / scale]);
    }
  }
  return beads.length > 1 ? { beads, r: (cell / scale) * 0.5 } : { beads: [[-w / scale / 5, 0], [w / scale / 5, 0]], r: h / scale / 5 };
}

/** The pile on the page. canvas: over the results, under its buttons. */
export function createHeap(canvas) {
  const g = canvas.getContext('2d');
  let pile = null;
  let dpr = 1;
  let H = 0;
  let raf = 0;
  let last = 0;
  let queue = []; // still to fall: { at (s), body maker }
  let clock = 0;

  const size = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    H = canvas.clientHeight;
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(H * dpr);
  };

  function draw() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (const b of pile.bodies) {
      const c = Math.cos(b.turn) * dpr;
      const s = Math.sin(b.turn) * dpr;
      g.setTransform(c, s, -s, c, b.x * dpr, b.y * dpr);
      g.drawImage(b.art.img, -b.cx - b.art.w / 2, -b.cy - b.art.h / 2, b.art.w, b.art.h);
    }
  }

  function frame(now) {
    const dt = Math.min(1 / 30, (now - last) / 1000);
    last = now;
    clock += dt;
    while (queue.length && queue[0].at <= clock) queue.shift().fall();
    const still = pile.run(dt) && !queue.length;
    draw();
    raf = still ? 0 : requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && pile) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    pile = null;
    queue = [];
    canvas.hidden = true;
  }

  // A character, drawn once: its picture and its beads.
  function cut(char, font, px, colour, grid) {
    const k = 2;
    const c = document.createElement('canvas');
    const q = c.getContext('2d', { willReadFrequently: true });
    const css = `${font.weight} ${px * k}px ${font.family}`;
    q.font = css;
    const m = q.measureText(char);
    const l = Math.ceil(m.actualBoundingBoxLeft) + 2;
    const up = Math.ceil(m.actualBoundingBoxAscent) + 2;
    c.width = Math.max(4, l + Math.ceil(m.actualBoundingBoxRight) + 2);
    c.height = Math.max(4, up + Math.ceil(m.actualBoundingBoxDescent) + 2);
    q.font = css;
    q.fillStyle = colour;
    q.fillText(char, l, up);
    const { data } = q.getImageData(0, 0, c.width, c.height);
    const shape = beadsOf((x, y) => data[(y * c.width + x) * 4 + 3], c.width, c.height, k, grid);
    return { shape, img: c, w: c.width / k, h: c.height / k };
  }

  /** chars: [{ char, ok }]; font: { weight, family }; colours: { ok, miss }. */
  async function pour(chars, font, colours) {
    stop();
    const mine = (pile = makePile(0, 0));
    const text = chars.map((c) => c.char).join('');
    await Promise.race([document.fonts?.load(`${font.weight} 60px ${font.family}`, text).catch(() => {}), new Promise((r) => setTimeout(r, 800))]);
    if (pile !== mine) return; // on to something else meanwhile
    canvas.hidden = false;
    size();
    pile.width = canvas.clientWidth;
    pile.floor = H - 2;
    // Big when there are few, small enough to see over when there are many.
    const px = Math.max(26, Math.min(136, pile.width * 0.24, Math.sqrt((Math.min(pile.width, 900) * H * 0.42) / chars.length)));
    const made = new Map();
    const spread = Math.min(pile.width * 0.62, px + Math.sqrt(chars.length) * px * 0.4);
    clock = 0;
    const gap = Math.min(0.09, 2.6 / chars.length);
    queue = chars.map(({ char, ok }, i) => ({
      at: i * gap,
      fall() {
        const id = char + ok;
        if (!made.has(id)) made.set(id, cut(char, font, px, ok ? colours.ok : colours.miss, chars.length < MANY ? 5 : 4));
        const art = made.get(id);
        const x = pile.width / 2 + (Math.random() - 0.5) * spread;
        const body = pile.add(art.shape, x, -px * (0.8 + Math.random()), (Math.random() - 0.5) * 2.4);
        body.art = art;
      },
    }));
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { // it just lies there
      for (const q of queue.splice(0)) { q.fall(); pile.run(gap); }
      for (let i = 0; i < 12 && !pile.run(0.25); i++);
      draw();
    } else wake();
  }

  // ── Digging in it ──
  const spot = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  let finger = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button || !pile || finger !== null) return;
    const p = spot(e);
    const body = pile.at(...p, e.pointerType === 'mouse' ? 2 : 10);
    if (!body) return;
    finger = e.pointerId;
    canvas.setPointerCapture(finger);
    pile.grab(body, ...p);
    canvas.style.cursor = 'grabbing';
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pile) return;
    const p = spot(e);
    if (e.pointerId === finger && pile.held) { pile.held.to = p; wake(); } else if (e.pointerType === 'mouse') canvas.style.cursor = pile.at(...p, 2) ? 'grab' : '';
  });
  const let_go = (e) => {
    if (e.pointerId !== finger) return;
    finger = null;
    canvas.style.cursor = '';
    pile?.drop();
    wake();
  };
  canvas.addEventListener('pointerup', let_go);
  canvas.addEventListener('pointercancel', let_go);
  // A finger on a character moves it; anywhere else it scrolls the page.
  canvas.addEventListener('touchstart', (e) => {
    if (pile?.at(...spot(e.changedTouches[0]), 10)) e.preventDefault();
  }, { passive: false });

  new ResizeObserver(() => {
    if (!pile || canvas.hidden || (canvas.width === Math.round(canvas.clientWidth * dpr) && canvas.height === Math.round(canvas.clientHeight * dpr))) return;
    const drop = canvas.clientHeight - H;
    const over = canvas.clientWidth - pile.width;
    size();
    pile.width = canvas.clientWidth;
    pile.floor = H - 2;
    for (const b of pile.bodies) for (const p of b.beads) { p.x += over / 2; p.ox += over / 2; p.y += drop; p.oy += drop; }
    pile.calm = 0;
    draw();
    wake();
  }).observe(canvas);

  return { pour, stop, get pile() { return pile; } };
}
