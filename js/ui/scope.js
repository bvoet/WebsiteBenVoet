// Phosphor-style oscilloscope / spectrum display on a canvas. While something sounds, every wave
// that was on it stays behind and slides back towards a horizon, so playing draws a landscape.

const ROWS = 30; // waves kept, front to horizon
const EVERY = 70; // ms between them
const POINTS = 120; // across one of them
const GROUND = '#0c0c0d'; // the display's own (css/synthlab.css): a ridge hides what's behind it
const still = matchMedia('(prefers-reduced-motion: reduce)');

export class Scope {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.mode = 'scope'; // scope | spectrum
    this.analyser = null;
    this.grip = null; // 0-1: where the wave is being held (js/ui/stretch.js)
    this.raf = 0;
    this.rows = []; // { at, pts }, newest first
    this.land = 0; // 0: the line at rest, halfway up; 1: a landscape behind it
    this.now = 0;
    this._resize = this._resize.bind(this);
    new ResizeObserver(this._resize).observe(canvas);
    this._resize();
    this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
  }

  setAnalyser(a) {
    this.analyser = a;
    this.time = new Float32Array(a.fftSize);
    this.freq = new Uint8Array(a.frequencyBinCount);
  }

  toggleMode() {
    this.mode = this.mode === 'scope' ? 'spectrum' : 'scope';
    this.rows.length = 0;
    this.land = 0;
    return this.mode;
  }

  _resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.round(r.width * dpr));
    this.h = Math.max(1, Math.round(r.height * dpr));
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.dpr = dpr;
  }

  _colors() {
    const cs = getComputedStyle(this.canvas);
    return {
      trace: cs.getPropertyValue('--lcd-fg').trim() || '#9dff8a',
      grid: cs.getPropertyValue('--lcd-grid').trim() || 'rgba(120,255,120,.12)',
    };
  }

  _loop(now = 0) {
    this.raf = requestAnimationFrame(this._loop);
    if (document.hidden) return;
    this.dt = Math.min(50, now - this.now);
    this.now = now;
    const { g, w, h } = this;
    if (!this._c) this._c = this._colors();
    const { trace, grid } = this._c;

    g.clearRect(0, 0, w, h);

    // Graticule: it makes way for the landscape.
    g.globalAlpha = 1 - this.land;
    g.strokeStyle = grid;
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 1; i < 8; i++) {
      const x = Math.round((i * w) / 8) + 0.5;
      g.moveTo(x, 0);
      g.lineTo(x, h);
    }
    for (let i = 1; i < 4; i++) {
      const y = Math.round((i * h) / 4) + 0.5;
      g.moveTo(0, y);
      g.lineTo(w, y);
    }
    g.stroke();
    g.globalAlpha = 1;

    g.strokeStyle = trace;
    g.fillStyle = trace;
    g.lineWidth = 1.6 * this.dpr;
    g.shadowColor = trace;
    g.shadowBlur = 6 * this.dpr;

    if (!this.analyser) {
      g.beginPath();
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
      g.shadowBlur = 0;
      return;
    }

    if (this.mode === 'scope') this._drawScope();
    else this._drawSpectrum();
    g.shadowBlur = 0;
  }

  _drawScope() {
    const { g, w, h, time } = this;
    this.analyser.getFloatTimeDomainData(time);
    // Trigger on a rising zero crossing for a stable picture.
    const span = Math.floor(time.length / 2);
    let start = 0;
    for (let i = 1; i < span; i++) {
      if (time[i - 1] < 0 && time[i] >= 0) {
        start = i;
        break;
      }
    }
    this._landscape(start, span);

    // The wave itself, always the full width: stretching it (js/ui/stretch.js) counts on that.
    const base = this._base();
    const amp = h * (0.9 - 0.45 * this.land);
    g.beginPath();
    for (let i = 0; i < span; i++) {
      const x = (i / (span - 1)) * w;
      const y = base - time[start + i] * amp;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
    if (this.grip != null && this.grip <= 1) {
      const y = base - time[start + Math.round(this.grip * (span - 1))] * amp;
      g.beginPath();
      g.arc(this.grip * w, y, 5 * this.dpr, 0, 2 * Math.PI);
      g.fill();
    }
  }

  // Halfway up at rest; further down with a landscape behind it.
  _base() {
    return this.h * (0.5 + 0.26 * this.land);
  }

  _landscape(start, span) {
    const { g, w, h, time, rows, now } = this;
    let peak = 0;
    for (let i = 0; i < span; i += 4) peak = Math.max(peak, Math.abs(time[start + i]));
    const loud = peak > 0.012 && !still.matches;
    if (loud && (!rows.length || now - rows[0].at >= EVERY)) {
      const pts = new Float32Array(POINTS);
      for (let i = 0; i < POINTS; i++) {
        const u = i / (POINTS - 1);
        // The mean of its stretch, so a buzz becomes a hill.
        const from = start + Math.floor((i / POINTS) * span);
        const to = start + Math.floor(((i + 1) / POINTS) * span);
        let v = 0;
        for (let k = from; k < to; k++) v += time[k] / (to - from);
        // Flat at both ends and mostly upwards: hills on a plain.
        pts[i] = (v > 0 ? v : v * 0.25) * Math.sin(Math.PI * u) ** 1.6;
      }
      rows.unshift({ at: now, pts });
    }
    while (rows.length && now - rows.at(-1).at > ROWS * EVERY) rows.pop();
    this.land += ((loud || rows.length > 3 ? 1 : 0) - this.land) * (1 - Math.exp(-this.dt / 220));
    if (this.land < 0.002) this.land = 0;

    const base = this._base();
    const horizon = h * 0.2;
    const blur = g.shadowBlur;
    g.shadowBlur = 0;
    for (let r = rows.length - 1; r >= 0; r--) {
      const back = (now - rows[r].at) / (ROWS * EVERY); // 0 at the front, 1 at the horizon
      const s = 1 / (1 + back * 1.9);
      const y0 = horizon + ((base - horizon) * (s - 1 / 2.9)) / (1 - 1 / 2.9);
      const width = w * (0.3 + 0.7 * s);
      const x0 = (w - width) / 2;
      const amp = h * 0.74 * s;
      g.beginPath();
      for (let i = 0; i < POINTS; i++) {
        const x = x0 + (i / (POINTS - 1)) * width;
        const y = y0 - rows[r].pts[i] * amp;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.globalAlpha = 1;
      g.fillStyle = GROUND;
      g.fill();
      g.globalAlpha = Math.min(1, (1 - back) * 1.5) * (0.25 + 0.6 * s) * this.land;
      g.lineWidth = Math.max(1, 1.5 * this.dpr * s);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.fillStyle = g.strokeStyle;
    g.lineWidth = 1.6 * this.dpr;
    g.shadowBlur = blur;
  }

  _drawSpectrum() {
    const { g, w, h, freq } = this;
    this.analyser.getByteFrequencyData(freq);
    const nyq = this.analyser.context.sampleRate / 2;
    const fMin = 30;
    const fMax = Math.min(18000, nyq);
    const bars = Math.max(24, Math.floor(w / (6 * this.dpr)));
    const bw = w / bars;
    for (let b = 0; b < bars; b++) {
      const f0 = fMin * Math.pow(fMax / fMin, b / bars);
      const f1 = fMin * Math.pow(fMax / fMin, (b + 1) / bars);
      const i0 = Math.floor((f0 / nyq) * freq.length);
      const i1 = Math.max(i0 + 1, Math.floor((f1 / nyq) * freq.length));
      let m = 0;
      for (let i = i0; i < i1 && i < freq.length; i++) m = Math.max(m, freq[i]);
      const bh = (m / 255) * h * 0.95;
      g.fillRect(b * bw + 1, h - bh, Math.max(1, bw - 2 * this.dpr), bh);
    }
  }
}
