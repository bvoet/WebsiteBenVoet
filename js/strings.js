// Landing page: six strings across the page, in standard tuning, high e on top.
// Move the pointer (or a finger) across them: a string is pushed along until it slips off
// and rings, drawn as the sum of its first modes so the kink travels like a real one.
// Sound is a Karplus-Strong pluck, off until the visitor turns it on (the button, or
// pressing on the strings, which is playing them). Nothing loads or plays before that.
// While Ben's music plays (js/now-playing.js sends a 'nowplaying' event), the strings hum in
// sympathy, each swelling in turn, tinted with the album cover's colour.

const box = document.getElementById('strings');
if (box) {
  box.hidden = false;
  const canvas = box.querySelector('canvas');
  const ctx2d = canvas.getContext('2d');
  const btn = box.querySelector('.strings__sound');

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NOTES = [329.63, 246.94, 196.0, 146.83, 110.0, 82.41]; // e B G D A E
  const WIDTH = [1, 1.3, 1.7, 2.1, 2.6, 3.1];
  const VIS = [12, 11, 10, 9, 8, 7]; // drawn frequency, Hz: slow enough to see
  const MODES = 12;
  const PUSH = 11; // px a string is pushed before it slips off
  // A ringing string warms from white to a tool colour: Kana, Synth Lab, SongX, Tuner, Dylanchords, Fretboard.
  const HUE = [[255, 55, 95], [255, 159, 10], [255, 214, 10], [48, 209, 88], [100, 210, 255], [191, 90, 242]];

  const strings = NOTES.map((f, i) => ({ i, f, y: 0, held: null, disp: 0, p: 0.5, amps: null, t0: 0, energy: 0 }));
  let W = 0;
  let H = 0;
  let dpr = 1;
  let raf = 0;
  // The sympathetic hum: level eases to 1 while a song plays, 0 when it stops.
  const hum = { on: false, level: 0, colour: [245, 245, 247], t0: performance.now() };
  let seen = true; // the strings are on screen

  const layout = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const pad = H * 0.15;
    strings.forEach((s, i) => { s.y = pad + (i * (H - 2 * pad)) / 5; });
    draw(performance.now());
  };

  // The hum on string s at x: its first two modes, each string swelling on its own slow cycle.
  const humAt = (s, u, now) => {
    const t = (now - hum.t0) / 1000;
    const swell = 0.35 + 0.65 * Math.max(0, Math.sin(t * (0.5 + s.i * 0.13) + s.i * 1.7)) ** 2;
    const amp = hum.level * swell * (1.6 + s.i * 0.75); // the low strings move most
    const f = VIS[s.i] * 0.8;
    return amp * (Math.sin(Math.PI * u) * Math.cos(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * u) * Math.cos(4 * Math.PI * f * t + 1));
  };

  // Displacement of string s at x (px) at time now.
  const shape = (s, x, now) => {
    if (reduce) return 0;
    const u = x / W;
    if (s.held) return s.disp * (u < s.p ? u / s.p : (1 - u) / (1 - s.p));
    const h = hum.level > 0.001 ? humAt(s, u, now) : 0;
    if (!s.amps) return h;
    const t = (now - s.t0) / 1000;
    let d = h;
    for (let n = 1; n <= MODES; n++) {
      d += s.amps[n] * Math.sin(n * Math.PI * u) * Math.cos(2 * Math.PI * n * VIS[s.i] * t) * Math.exp(-t * (2.2 + n * 0.9));
    }
    return d;
  };

  function draw(now) {
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, W, H);
    let busy = false;
    const target = hum.on ? 1 : 0;
    hum.level += (target - hum.level) * (reduce ? 1 : 0.025);
    if (Math.abs(target - hum.level) < 0.002) hum.level = target;
    if (hum.level > 0 && hum.level < 1) busy = true;
    if (hum.level > 0 && !reduce) busy = true;
    const base = [245, 245, 247].map((c, k) => c + (hum.colour[k] - c) * hum.level * 0.85);
    for (const s of strings) {
      if (s.amps) {
        s.energy = Math.abs(s.a0) * Math.exp(-((now - s.t0) / 1000) * 2.2);
        if (s.energy < 0.08) { s.amps = null; s.energy = 0; }
      }
      const glow = s.held ? Math.min(1, Math.abs(s.disp) / PUSH) : Math.min(1, s.energy / PUSH);
      if (s.held || s.amps) busy = true;
      const a = 0.36 + 0.64 * glow + hum.level * 0.3 * (1 - glow);
      const [r, g, b] = HUE[s.i].map((c, k) => Math.round(base[k] + (c - base[k]) * glow));
      ctx2d.strokeStyle = `rgb(${r} ${g} ${b} / ${a})`;
      ctx2d.lineWidth = WIDTH[s.i];
      ctx2d.beginPath();
      const step = s.held || s.amps || (hum.level > 0 && !reduce) ? 8 : W;
      for (let x = 0; x <= W + step - 1; x += step) {
        const xx = Math.min(x, W);
        const yy = s.y + shape(s, xx, now);
        if (x === 0) ctx2d.moveTo(xx, yy);
        else ctx2d.lineTo(xx, yy);
      }
      ctx2d.stroke();
    }
    raf = busy && seen ? requestAnimationFrame(draw) : 0;
  }

  const wake = () => { if (!raf) raf = requestAnimationFrame(draw); };

  const listen = (d) => {
    hum.on = !!(d && d.playing);
    if (d && d.colour) hum.colour = d.colour;
    else if (!hum.on) hum.colour = hum.level > 0 ? hum.colour : [245, 245, 247];
    else hum.colour = [245, 245, 247];
    wake();
  };
  window.addEventListener('nowplaying', (e) => listen(e.detail));
  if (window.nowPlaying) listen(window.nowPlaying);

  // No drawing while the strings are scrolled away.
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (seen) wake();
  }).observe(canvas);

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
      if (s.held) {
        s.p = p;
        if (Math.sign(rel) === s.held.side) release(s, s.disp, 0, false); // let go the way it came
        else if (Math.abs(rel) >= PUSH) release(s, Math.sign(rel) * PUSH, vel, true);
        else s.disp = rel;
        continue;
      }
      if (!last) continue;
      const before = last.y - s.y;
      if (before !== 0 && Math.sign(before) !== Math.sign(rel)) {
        s.p = p;
        if (Math.abs(rel) < PUSH && speed < 1.2) {
          s.held = { side: Math.sign(before) };
          s.disp = rel;
          s.amps = null;
        } else {
          release(s, Math.sign(rel || -before) * PUSH * (0.6 + 0.4 * vel), vel, true);
        }
      }
    }
    last = pt;
    wake();
  };

  const letGo = () => {
    for (const s of strings) if (s.held) release(s, s.disp, 0, false);
    last = null;
  };

  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerleave', letGo);
  canvas.addEventListener('pointercancel', letGo);
  canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') letGo(); });
  canvas.addEventListener('pointerdown', (e) => {
    if (!soundOn()) setSound(true); // pressing on the strings is playing them
    const pt = local(e);
    // A press right on a string picks it.
    const s = strings.find((st) => Math.abs(pt.y - st.y) < 9);
    if (s) {
      s.p = Math.min(0.92, Math.max(0.08, pt.x / W));
      release(s, PUSH * 0.8, 0.7, true);
    }
    last = pt;
  });

  new ResizeObserver(layout).observe(canvas);
  layout();
}
