// Landing page: the name is made of guitar strings. Six strings run edge to edge in standard
// tuning, high e on top; each one is thin wire that swells into its slice of "BEN VOET".
// Move the pointer (or a finger) across them: a string is pushed along until it slips off and
// rings, taking its part of the letters with it, drawn as the sum of its first modes.
// Pointing at a tool ('spell' events from js/home.js) makes the same strings spell its name in
// its colour, from the pointer outward. The full stop after the word is the record Ben is
// listening to (js/now-playing.js); it rolls along the strings to the end of each word. Grab it
// and throw it: it bends the strings, breaks through or bounces off, and rolls back to its place.
// Sound is a Karplus-Strong pluck, off until the visitor turns it on (the button, or
// pressing on the strings, which is playing them). Nothing loads or plays before that.

const box = document.getElementById('strings');
if (box) {
  box.hidden = false;
  const canvas = box.querySelector('canvas');
  const ctx2d = canvas.getContext('2d');
  const btn = box.querySelector('.strings__sound');
  const disc = document.getElementById('np-hole');
  const discImg = document.getElementById('np-img');

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NAME = 'BEN VOET';
  const INK = [245, 245, 247];
  const NOTES = [329.63, 246.94, 196.0, 146.83, 110.0, 82.41]; // e B G D A E
  const WIDTH = [1, 1.3, 1.7, 2.1, 2.6, 3.1];
  const VIS = [12, 11, 10, 9, 8, 7]; // drawn frequency, Hz: slow enough to see
  const MODES = 12;
  const PAD = 28; // px above and below the letters, room to swing
  const FILL = [0.58, 0.64, 0.7, 0.77, 0.84, 0.92]; // how much of its lane each string's letters fill: thin to thick, like the mark
  const NODES = 72; // points a swinging string is worked out at
  // A ringing string warms to a tool colour: Kana, Synth Lab, SongX, Tuner, Dylanchords, Fretboard.
  const HUE = [[255, 55, 95], [255, 159, 10], [255, 214, 10], [48, 209, 88], [100, 210, 255], [191, 90, 242]];

  const strings = NOTES.map((f, i) => ({ i, f, y: 0, held: null, disp: 0, p: 0.5, amps: null, t0: 0, energy: 0 }));
  let W = 0; // the canvas
  let H = 0;
  let X0 = 0; // where the page's column starts, and its width
  let CW = 0;
  let lane = 0; // one string's share of the letters' height
  let push = 11; // px a string is pushed before it slips off
  let dpr = 1;
  let raf = 0;
  let prev = 0; // the last frame's time

  // ── The letters: per string and per px of the column, the top and bottom of the ink ──
  let top = new Float32Array(0); // what's drawn now, 0..1 of the lane; both 0.5 is bare string
  let bot = top;
  let vTop = top;
  let vBot = top;
  let toTop = top; // where it's going
  let toBot = top;
  let wait = top; // s before each column starts to change
  let ink = 1; // how much of the letters is left; scrolling on thins them (js/long-strings.js)
  let settled = true;
  let word = '';
  let color = [...INK];
  let toColor = INK;
  const stop = { x: 0, v: 0, to: 0, turn: 0, size: 0 }; // the record
  let ball = null; // the same record while it's in your hand or loose (see The record as a ball)

  const ROWS = 48; // samples per lane
  const family = getComputedStyle(document.body).fontFamily;

  // Set the word as wide as the column allows and as tall as six strings, and read its ink.
  function shapeOf(text) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, CW);
    c.height = ROWS * 6;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = `800 100px ${family}`;
    if ('letterSpacing' in g) g.letterSpacing = '-1px';
    const cap = g.measureText('H').actualBoundingBoxAscent || 72;
    const w = g.measureText(text).width;
    const wide = CW - stop.size * 1.2; // the record ends on the column's edge
    const sx = Math.min(wide / w, (lane * 6) / cap); // never wider than the letter's own proportion
    g.setTransform(sx, 0, 0, c.height / cap, 0, 0);
    g.fillText(text, g.measureText(text[0]).actualBoundingBoxLeft, cap); // the ink, not its side bearing, on the column's edge
    const px = g.getImageData(0, 0, c.width, c.height).data;
    const t = new Float32Array(CW * 6).fill(0.5);
    const b = new Float32Array(CW * 6).fill(0.5);
    let end = 0;
    for (let i = 0; i < 6; i++) {
      for (let x = 0; x < CW; x++) {
        let first = -1;
        let lastRow = -1;
        for (let r = 0; r < ROWS; r++) {
          if (px[((i * ROWS + r) * CW + x) * 4 + 3] > 110) {
            if (first < 0) first = r;
            lastRow = r;
          }
        }
        if (first < 0) continue;
        t[i * CW + x] = first / ROWS;
        b[i * CW + x] = (lastRow + 1) / ROWS;
        end = Math.max(end, x);
      }
    }
    return { t, b, end };
  }

  const parse = (hex) => {
    const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    return m ? [0, 2, 4].map((k) => parseInt(m[1].slice(k, k + 2), 16)) : INK;
  };

  // Spell a word. fromX (px in the window) is where the change starts; now sets it at once.
  function spell(text, hex, fromX = 0, now = false) {
    word = text;
    toColor = parse(hex);
    const s = shapeOf(text);
    toTop = s.t;
    toBot = s.b;
    stop.to = X0 + s.end + stop.size * 0.2;
    if (now || reduce) {
      top = s.t.slice();
      bot = s.b.slice();
      vTop = new Float32Array(CW * 6);
      vBot = new Float32Array(CW * 6);
      color = [...toColor];
      dropBall();
      stop.x = stop.to;
      stop.v = 0;
      settled = true;
      draw(performance.now());
      return;
    }
    wait = new Float32Array(CW);
    for (let x = 0; x < CW; x++) wait[x] = Math.abs(x + X0 - fromX) / 4200; // the change runs along the string
    settled = false;
    wake();
  }

  // Every column is on its own spring, so a new word can start from any half-made one.
  function morph(dt) {
    const K = 260;
    const C = 23;
    let moving = false;
    for (let x = 0; x < CW; x++) {
      if (wait[x] > 0) { wait[x] -= dt; moving = true; continue; }
      for (let j = x; j < CW * 6; j += CW) {
        const dT = toTop[j] - top[j];
        const dB = toBot[j] - bot[j];
        if (dT === 0 && dB === 0 && vTop[j] === 0 && vBot[j] === 0) continue;
        vTop[j] += (K * dT - C * vTop[j]) * dt;
        vBot[j] += (K * dB - C * vBot[j]) * dt;
        top[j] += vTop[j] * dt;
        bot[j] += vBot[j] * dt;
        if (Math.abs(dT) + Math.abs(dB) < 0.004 && Math.abs(vTop[j]) + Math.abs(vBot[j]) < 0.05) {
          top[j] = toTop[j];
          bot[j] = toBot[j];
          vTop[j] = 0;
          vBot[j] = 0;
        } else moving = true;
      }
    }
    for (let k = 0; k < 3; k++) {
      color[k] += (toColor[k] - color[k]) * Math.min(1, dt * 14);
      if (Math.abs(toColor[k] - color[k]) > 0.6) moving = true;
      else color[k] = toColor[k];
    }
    // The record rolls: as far round as it moves along.
    if (ball) { settled = !moving; return; }
    stop.v += (120 * (stop.to - stop.x) - 19 * stop.v) * dt;
    const dx = stop.v * dt;
    stop.x += dx;
    stop.turn += (dx / (stop.size / 2)) * (180 / Math.PI);
    if (Math.abs(stop.to - stop.x) < 0.3 && Math.abs(stop.v) < 4) { stop.x = stop.to; stop.v = 0; } else moving = true;
    settled = !moving;
  }

  // js/six.js carries the strings to and from the other pages: what they spell right now (every
  // fourth column, a character per height), and a blank wire that then writes the name again.
  box.handOver = () => {
    const step = 4;
    const row = (a, i) => {
      let s = '';
      for (let x = 0; x < CW; x += step) s += String.fromCharCode(48 + Math.round(Math.min(1, Math.max(0, 0.5 + (a[i * CW + x] - 0.5) * ink)) * 48));
      return s;
    };
    return {
      x: X0 + canvas.getBoundingClientRect().left, step, T: FILL.map((f) => f * lane), color: `rgb(${color.map(Math.round).join(' ')})`,
      top: strings.map((s) => row(top, s.i)), bot: strings.map((s) => row(bot, s.i)),
    };
  };
  box.takeOver = () => {
    if (reduce) return;
    top = new Float32Array(CW * 6).fill(0.5);
    bot = top.slice();
    vTop = new Float32Array(CW * 6);
    vBot = new Float32Array(CW * 6);
    spell(box.dataset.word || NAME, box.dataset.color, X0); // or the row a phone was scrolled to
  };

  // js/long-strings.js takes the wires along down the page once the letters are gone.
  box.thin = (k) => {
    if (k === ink) return;
    ink = k;
    box.classList.toggle('is-loose', !k);
    wake();
  };
  box.wireAt = (i) => strings[i].y;
  box.wireSwing = (i, u, now) => shape(strings[i], u, now);
  box.isRinging = () => strings.some((s) => s.amps || s.held);

  const layout = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const col = box.parentElement.getBoundingClientRect();
    X0 = Math.round(col.left - canvas.getBoundingClientRect().left);
    CW = Math.round(col.width);
    lane = (H - 2 * PAD) / 6;
    push = Math.min(11, lane * 0.3);
    stop.size = disc.offsetWidth;
    strings.forEach((s, i) => { s.y = PAD + (i + 0.5) * lane; });
    spell(word || box.dataset.word || NAME, word ? `#${toColor.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}` : box.dataset.color, 0, true);
  };

  // Displacement of string s at u (0..1 along it) at time now.
  const shape = (s, u, now) => {
    if (s.held) return s.disp * (u < s.p ? u / s.p : (1 - u) / (1 - s.p));
    if (!s.amps) return 0;
    const t = (now - s.t0) / 1000;
    let d = 0;
    for (let n = 1; n <= MODES; n++) {
      d += s.amps[n] * Math.sin(n * Math.PI * u) * Math.cos(2 * Math.PI * n * VIS[s.i] * t) * Math.exp(-t * (2.2 + n * 0.9));
    }
    return d;
  };

  const bend = new Float32Array(NODES + 1);

  function draw(now) {
    const dt = (now - prev) / 1000;
    if (!settled) morph(Math.min(0.02, Math.max(0.001, dt)));
    prev = now;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, W, H);
    if (ball) fly(Math.min(0.04, Math.max(0.001, dt)), now);
    let busy = !settled || !!ball;
    for (const s of strings) {
      if (s.amps) {
        s.energy = Math.abs(s.a0) * Math.exp(-((now - s.t0) / 1000) * 2.2);
        if (s.energy < 0.08) { s.amps = null; s.energy = 0; }
      }
      const glow = s.held ? Math.min(1, Math.abs(s.disp) / push) : Math.min(1, s.energy / push);
      const live = !reduce && (s.held || s.amps);
      if (s.held || s.amps) busy = true;
      const rgb = HUE[s.i].map((c, k) => Math.round(color[k] + (c - color[k]) * glow)).join(' ');
      if (live) for (let n = 0; n <= NODES; n++) bend[n] = shape(s, n / NODES, now);
      const at = (x) => {
        if (!live) return s.y;
        const f = (x / W) * NODES;
        const n = Math.min(NODES - 1, Math.floor(f));
        return s.y + bend[n] + (bend[n + 1] - bend[n]) * (f - n);
      };

      // The bare string, edge to edge.
      const wire = new Path2D();
      wire.moveTo(0, at(0));
      if (live) for (let n = 1; n <= NODES; n++) wire.lineTo((n / NODES) * W, s.y + bend[n]);
      else wire.lineTo(W, s.y);
      ctx2d.strokeStyle = `rgb(${rgb} / ${0.4 + 0.6 * glow})`;
      ctx2d.lineWidth = WIDTH[s.i];
      ctx2d.stroke(wire);

      // Its slice of the letters.
      const o = s.i * CW;
      const T = lane * FILL[s.i] * ink;
      const up = [];
      const down = [];
      for (let x = 0; x < CW; x++) {
        const t = top[o + x];
        const b = bot[o + x];
        const same = x > 0 && x < CW - 1 && t === top[o + x - 1] && b === bot[o + x - 1] && t === top[o + x + 1] && b === bot[o + x + 1];
        if (same && !(live && x % 10 === 0)) continue;
        const y = at(X0 + x);
        up.push(X0 + x, y + (t - 0.5) * T);
        down.push(X0 + x, y + (b - 0.5) * T);
      }
      ctx2d.beginPath();
      for (let k = 0; k < up.length; k += 2) ctx2d.lineTo(up[k], up[k + 1]);
      for (let k = down.length - 2; k >= 0; k -= 2) ctx2d.lineTo(down[k], down[k + 1]);
      ctx2d.fillStyle = `rgb(${rgb})`;
      ctx2d.fill();
    }
    disc.style.transform = `translate(${stop.x.toFixed(1)}px, ${(ball ? ball.y : 0).toFixed(1)}px)`;
    discImg.style.rotate = `${(stop.turn % 360).toFixed(1)}deg`;
    raf = busy ? requestAnimationFrame(draw) : 0;
  }

  const wake = () => { if (!raf) { prev = performance.now(); raf = requestAnimationFrame(draw); } };

  // ── Sound ────────────────────────────────────────────────────────────
  let ac = null;
  let out = null;
  const bufs = [];
  const ringing = [];

  const pluckBuffer = (f) => {
    const sr = ac.sampleRate;
    const n = Math.round(sr * 3);
    const N = Math.max(2, Math.round(sr / f - 0.5)); // the averaging adds half a sample
    const b = ac.createBuffer(1, n, sr);
    const y = b.getChannelData(0);
    let prev = 0;
    for (let k = 0; k < N; k++) {
      const r = Math.random() * 2 - 1;
      y[k] = (r + prev) * 0.5; // a softer pick
      prev = r;
    }
    const rho = f < 150 ? 0.9965 : 0.995;
    for (let k = N; k < n; k++) y[k] = rho * 0.5 * (y[k - N] + y[k - N - 1 < 0 ? 0 : k - N - 1]);
    return b;
  };

  const setSound = (on) => {
    if (on && !ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5000;
      out = ac.createGain();
      out.gain.value = 0.45;
      out.connect(lp).connect(ac.destination);
    }
    if (on) ac.resume();
    else ac?.suspend();
    btn.setAttribute('aria-pressed', String(on));
    btn.title = on ? 'Turn off sound' : 'Turn on sound';
    btn.querySelector('span').textContent = btn.title;
  };

  const soundOn = () => btn.getAttribute('aria-pressed') === 'true';

  const play = (s, vel) => {
    if (!ac || !soundOn()) return;
    bufs[s.i] ||= pluckBuffer(s.f);
    const t = ac.currentTime;
    const old = ringing[s.i];
    if (old) { // the new pick stops the old note, like a real string
      old.g.gain.setTargetAtTime(0, t, 0.008);
      old.src.stop(t + 0.08);
    }
    const src = ac.createBufferSource();
    src.buffer = bufs[s.i];
    const g = ac.createGain();
    g.gain.value = 0.25 + 0.75 * vel;
    src.connect(g).connect(out);
    src.start(t);
    src.onended = () => { if (ringing[s.i]?.src === src) ringing[s.i] = null; g.disconnect(); };
    ringing[s.i] = { src, g };
  };

  btn.addEventListener('click', () => setSound(!soundOn()));
  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) ac.suspend();
    else if (soundOn()) ac.resume();
  });

  // ── Playing ──────────────────────────────────────────────────────────
  const release = (s, amp, vel, sound) => {
    const p = s.p;
    s.held = null;
    s.disp = 0;
    s.a0 = amp;
    s.t0 = performance.now();
    s.amps = [0];
    for (let n = 1; n <= MODES; n++) {
      s.amps[n] = (amp * 2 * Math.sin(n * Math.PI * p)) / (n * n * Math.PI * Math.PI * p * (1 - p));
    }
    if (sound) play(s, vel);
    wake();
  };

  let last = null; // the previous pointer position and time

  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp };
  };

  const move = (e) => {
    const pt = local(e);
    const p = Math.min(0.92, Math.max(0.08, pt.x / W));
    const speed = last ? Math.abs(pt.y - last.y) / Math.max(1, pt.t - last.t) : 0; // px/ms
    const vel = Math.min(1, Math.max(0.2, speed / 1.6));
    for (const s of strings) {
      const rel = pt.y - s.y;
      if (s.held?.ball) continue; // the record has it
      if (s.held) {
        s.p = p;
        if (Math.sign(rel) === s.held.side) release(s, s.disp, 0, false); // let go the way it came
        else if (Math.abs(rel) >= push) release(s, Math.sign(rel) * push, vel, true);
        else s.disp = rel;
        continue;
      }
      if (!last) continue;
      const before = last.y - s.y;
      if (before !== 0 && Math.sign(before) !== Math.sign(rel)) {
        s.p = p;
        if (Math.abs(rel) < push && speed < 1.2) {
          s.held = { side: Math.sign(before) };
          s.disp = rel;
          s.amps = null;
        } else {
          release(s, Math.sign(rel || -before) * push * (0.6 + 0.4 * vel), vel, true);
        }
      }
    }
    last = pt;
    wake();
  };

  const letGo = () => {
    for (const s of strings) if (s.held && !s.held.ball) release(s, s.disp, 0, false);
    last = null;
  };

  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerleave', letGo);
  canvas.addEventListener('pointercancel', letGo);
  const press = (e) => {
    if (!soundOn()) setSound(true); // pressing on the strings is playing them
    const pt = local(e);
    // A press right on a string picks it.
    const s = strings.find((st) => Math.abs(pt.y - st.y) < lane / 2);
    if (s) {
      s.p = Math.min(0.92, Math.max(0.08, pt.x / W));
      release(s, push * 0.8, 0.7, true);
    }
    last = pt;
  };
  // A finger may only be scrolling the page past, so it plays on a tap, not on the way down.
  let tap = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') press(e);
    else tap = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10) press(e);
    letGo();
  });

  // ── The record as a ball ─────────────────────────────────────────────
  // Every string is a trampoline to it. A string bends round the record's edge up to `give` px;
  // a slow record is thrown back, a fast one pushes past and leaves it ringing. After a moment
  // the strings let go one by one, so it always comes down, and it rolls home along the bottom.

  // 'above' or 'below' the string, or 'through': the string runs behind it.
  const sideOf = (s, y) => (y + ball.r <= s.y ? 'above' : y - ball.r >= s.y ? 'below' : 'through');

  function catchBall(held) {
    const r = canvas.getBoundingClientRect();
    const size = stop.size;
    const rest = r.height - parseFloat(getComputedStyle(disc).bottom) - size / 2; // its middle, on the baseline
    ball = {
      x: stop.x + size / 2, y: ball ? ball.y : 0, vx: 0, vy: 0, r: size / 2, rest, held, free: 0,
      g: Math.max(1500, lane * 42), give: lane * 0.95, sides: ball?.sides || [],
    };
    ball.k = (2 * ball.g * lane * 2.1) / ball.give ** 2; // it takes a fall of two lanes to break through
    if (!ball.sides.length) ball.sides = strings.map((s) => sideOf(s, rest + ball.y));
    settled = false;
    wake();
  }

  function dropBall() {
    if (!ball) return;
    for (const s of strings) if (s.held?.ball) release(s, s.disp, 0, false);
    ball = null;
    disc.classList.remove('is-held');
  }

  // One small step against string s. Returns the push it gives back, px/s².
  function touch(s, y, vy, tired) {
    const side = ball.sides[s.i];
    const now = sideOf(s, y);
    if (side === 'through') {
      ball.sides[s.i] = now;
      return 0;
    }
    if (now === side) { // not reaching it, or thrown clear again
      if (s.held?.ball) release(s, s.disp, 0, false);
      return 0;
    }
    const disp = side === 'above' ? y + ball.r - s.y : y - ball.r - s.y;
    s.p = Math.min(0.97, Math.max(0.03, ball.x / W));
    if (Math.abs(disp) > ball.give * tired) { // it slips off and rings
      ball.sides[s.i] = now;
      release(s, Math.sign(disp) * Math.min(Math.abs(disp), ball.give), Math.min(1, 0.3 + Math.abs(vy) / 2600), true);
      return 0;
    }
    s.held = { ball: true };
    s.amps = null;
    s.disp = disp;
    return -ball.k * disp - 2.5 * vy;
  }

  function fly(dt, now) {
    const b = ball;
    const before = b.x;
    if (b.held) {
      const [tx, ty] = b.held;
      const dy = ty - b.y;
      const n = Math.max(1, Math.ceil(Math.abs(dy) / (b.give / 3))); // never past a string unseen
      for (let i = 1; i <= n; i++) {
        b.y += dy / n;
        b.x = before + ((tx - before) * i) / n;
        for (const s of strings) touch(s, b.rest + b.y, dy / dt, 1);
      }
    } else {
      b.free += dt;
      const tired = Math.min(1, Math.max(0, 1 - (b.free - 1.5) / 0.9));
      const home = stop.to + b.r;
      const pull = Math.min(1, Math.max(0, (b.free - 0.35) / 1.1));
      const steps = Math.ceil(dt / 0.002);
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        let ay = b.g;
        for (const s of strings) ay += touch(s, b.rest + b.y, b.vy, tired);
        b.vy += ay * h;
        b.vx += pull * (Math.max(-2600, Math.min(2600, 16 * (home - b.x))) - 7.5 * b.vx) * h;
        b.x += b.vx * h;
        b.y += b.vy * h;
        if (b.x < b.r || b.x > W - b.r) { // the edges of the window
          b.x = b.x < b.r ? b.r : W - b.r;
          b.vx *= -0.62;
        }
        if (b.y > 0) { // the baseline: the low E takes the knock
          b.y = 0;
          if (b.vy > 160 && !strings[5].held) {
            strings[5].p = Math.min(0.97, Math.max(0.03, b.x / W));
            release(strings[5], Math.min(lane * 0.3, b.vy / 90), Math.min(0.8, b.vy / 2600), true);
          }
          b.vy = b.vy > 90 ? b.vy * -0.42 : 0;
        }
      }
      if (b.y > -0.5 && Math.abs(b.vy) < 30 && Math.abs(home - b.x) < 0.5 && Math.abs(b.vx) < 6) {
        dropBall();
        stop.x = stop.to;
        stop.v = 0;
        return;
      }
    }
    stop.x = b.x - b.r;
    stop.v = 0;
    stop.turn += ((b.x - before) / b.r) * (180 / Math.PI);
  }

  const trail = []; // the last moments of the drag, for the speed it's thrown at
  let grab = null;
  disc.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    disc.setPointerCapture(e.pointerId);
    catchBall(null);
    ball.held = [ball.x, ball.y];
    grab = { id: e.pointerId, dx: ball.x - e.clientX, dy: ball.y - e.clientY, x: e.clientX, y: e.clientY, far: false };
    trail.length = 0;
    trail.push([e.timeStamp, e.clientX, e.clientY]);
    disc.classList.add('is-held');
  });
  disc.addEventListener('pointermove', (e) => {
    if (e.pointerId !== grab?.id || !ball?.held) return;
    trail.push([e.timeStamp, e.clientX, e.clientY]);
    while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
    if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) > 6) grab.far = true;
    const x = Math.min(W - ball.r, Math.max(ball.r, e.clientX + grab.dx));
    const y = e.clientY + grab.dy;
    ball.held = [x, y > 0 ? (y * 40) / (40 + y) : y]; // the baseline gives a little, no more
  });
  const throwIt = (e) => {
    if (e.pointerId !== grab?.id) return;
    const tap = !grab.far && e.type === 'pointerup';
    grab = null;
    disc.classList.remove('is-held');
    if (!ball?.held) return;
    const [t0, x0, y0] = trail[0];
    const t = Math.max(8, e.timeStamp - t0) / 1000;
    ball.held = null;
    if (reduce) { // no flight: it's simply back
      dropBall();
      stop.x = stop.to;
      wake();
      return;
    }
    const cap = (v, max) => Math.min(max, Math.max(-max, v));
    ball.vx = cap((e.clientX - x0) / t, 4200);
    // Over the top of the window and back is fine, but not for long.
    ball.vy = Math.max(-Math.sqrt(2 * ball.g * (Math.max(lane * 4, e.clientY + innerHeight * 0.12))), cap((e.clientY - y0) / t, 4200));
    if (tap) { // a tap makes it hop, and like a tap on a string it turns the sound on
      if (!soundOn()) setSound(true);
      ball.vx = 0;
      ball.vy = -Math.sqrt(2 * ball.g * lane * 9);
    }
    wake();
  };
  disc.addEventListener('pointerup', throwIt);
  disc.addEventListener('pointercancel', throwIt);

  // Scrolling past drags the strings: a quick flick sets them ringing, low E first. Seen,
  // not heard: sound stays for the visitor's own strums.
  let lastY = scrollY;
  let lastT = performance.now();
  let rung = 0;
  addEventListener('scroll', () => {
    const now = performance.now();
    const v = (scrollY - lastY) / Math.max(1, now - lastT); // px/ms
    lastY = scrollY;
    lastT = now;
    if (reduce || now - rung < 180 || Math.abs(v) < 0.6) return;
    const r = canvas.getBoundingClientRect();
    if (ink && (r.bottom < 0 || r.top > innerHeight)) return;
    rung = now;
    const amp = Math.sign(v) * Math.min(push, 3 + Math.abs(v) * 3);
    [...strings].reverse().forEach((s, k) => setTimeout(() => {
      if (s.held) return;
      s.p = 0.5;
      release(s, amp * (0.7 + 0.3 * Math.random()), 0, false);
    }, k * 18));
  }, { passive: true });

  // A tool's name (js/home.js), or none for Ben's own.
  box.addEventListener('spell', (e) => {
    const { word: w, color: c, x, string } = e.detail;
    if ((w || NAME) === word) return;
    spell(w || NAME, c, x);
    const s = strings[string];
    if (w && s && !s.held && !reduce) { // and one string answers, heard if the sound is on
      s.p = Math.min(0.92, Math.max(0.08, x / W));
      release(s, push * 0.7, 0.4, true);
    }
  });

  new ResizeObserver(layout).observe(canvas);
  layout();
  box.parentElement.classList.add('is-strung'); // the h1 steps back to screen readers (css/home.css)
  // Again in the right face, once Inter is in (Apple devices have theirs already).
  document.fonts?.load('800 100px Inter').then(layout, () => {});
}
