// TU-6: a chromatic guitar tuner. Microphone → analyser → autocorrelation.
// The microphone is never connected to the speakers.

import { SHARP, TUNINGS, STANDARD, parseTuning, tuningLabel, pitchClass, mtof, ftom, octaveOf } from './music.js';
import { detectPitch } from './pitch.js?v=20261216a';
import { startRound } from './tuner-ear.js?v=20261224a';
import { createSand } from './tuner-sand.js?v=20261227c';
import { clockRoom } from './room.js?v=20261228a';
import { clockWall } from './clock-wall.js?v=20261227a';
import { createStage } from './turn.js?v=20261228f';

const $ = (id) => document.getElementById(id);
const els = {
  screen: $('screen'), ticks: $('ticks'), zone: $('zone'), needle: $('needle'),
  note: $('note'), oct: $('oct'), cents: $('cents'), freq: $('freq'), hint: $('hint'),
  flat: $('flag-flat'), ok: $('flag-ok'), sharp: $('flag-sharp'),
  strings: $('strings'), power: $('power'), powerText: $('power-text'), powerLed: $('power-led'),
  tuning: $('tuning'), a4: $('a4'), a4Down: $('a4-down'), a4Up: $('a4-up'), auto: $('auto'), status: $('status'),
  ear: $('ear'), peg: $('peg'),
};

const STORE_KEY = 'benvoet.tuner';
const A4_MIN = 430;
const A4_MAX = 450;
const IN_TUNE = 3; // cents
const DRIFT = 6; // cents: how far a string in tune may wander before the green drains away
const HOLD = 500; // ms in tune before it counts
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ─── State ───────────────────────────────────────────────────────────────

const state = {
  tuningId: 'EADGBE', // or 'chromatic'
  tuning: STANDARD,
  a4: 440,
  lock: null, // locked string index, or null for auto
  reading: null, // { freq, midi, cents, string, at }
  tuned: new Set(), // strings that have been held in tune
};

function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (Number.isInteger(s.a4) && s.a4 >= A4_MIN && s.a4 <= A4_MAX) state.a4 = s.a4;
    if (s.tuning === 'chromatic' || parseTuning(s.tuning)) state.tuningId = s.tuning;
  } catch { /* storage blocked or corrupt */ }
  // A ?tuning= link (e.g. from the songbook) wins over the saved one.
  const fromUrl = new URLSearchParams(location.search).get('tuning');
  if (fromUrl && parseTuning(fromUrl)) state.tuningId = fromUrl;
  state.tuning = state.tuningId === 'chromatic' ? null : parseTuning(state.tuningId);
}

function saveSettings() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ tuning: state.tuningId, a4: state.a4 }));
  } catch { /* storage blocked */ }
}

// ─── Meter drawing ───────────────────────────────────────────────────────

const CX = 200;
const CY = 200;
const SWEEP = 118; // degrees either side for ±50 cents

const angleFor = (cents) => (Math.max(-50, Math.min(50, cents)) / 50) * SWEEP;
function polar(deg, r) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
}

function drawScale() {
  let s = '';
  for (let c = -50; c <= 50; c += 5) {
    const major = c % 25 === 0;
    const [x1, y1] = polar(angleFor(c), major ? 144 : 151);
    const [x2, y2] = polar(angleFor(c), 162);
    s += `<line class="meter__tick${major ? ' is-major' : ''}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    if (major) {
      const [tx, ty] = polar(angleFor(c), 126);
      const label = c === 0 ? '0' : c > 0 ? `+${c}` : `−${-c}`;
      s += `<text class="meter__num" x="${tx.toFixed(1)}" y="${(ty + 6).toFixed(1)}" text-anchor="middle">${label}</text>`;
    }
  }
  els.ticks.innerHTML = s;
  const [ax, ay] = polar(angleFor(-IN_TUNE), 156);
  const [bx, by] = polar(angleFor(IN_TUNE), 156);
  els.zone.setAttribute('d', `M${ax.toFixed(1)} ${ay.toFixed(1)} A156 156 0 0 1 ${bx.toFixed(1)} ${by.toFixed(1)}`);
}

let needleCents = 0;
let needleTarget = 0;

function animateNeedle() {
  const k = reduceMotion ? 1 : 0.25;
  needleCents += (needleTarget - needleCents) * k;
  if (Math.abs(needleTarget - needleCents) < 0.05) needleCents = needleTarget;
  // A CSS transform, so it shares one pivot (css/tuner.css) with the load sweep's `rotate`.
  els.needle.style.transform = `rotate(${angleFor(needleCents).toFixed(2)}deg)`;
}

// ─── UI ──────────────────────────────────────────────────────────────────

function buildTuningSelect() {
  els.tuning.innerHTML = '';
  const add = (parent, value, text) => {
    const o = document.createElement('option');
    o.value = value;
    o.textContent = text;
    parent.appendChild(o);
  };
  add(els.tuning, 'chromatic', 'Chromatic · any note');
  const group = document.createElement('optgroup');
  group.label = 'Guitar';
  for (const t of TUNINGS) add(group, t.id, `${t.songx ? '★ ' : ''}${tuningLabel(t)}`);
  if (state.tuning && !TUNINGS.some((t) => t.id === state.tuningId)) {
    add(group, state.tuningId, `From link · ${state.tuning.names.join(' ')}`);
  }
  els.tuning.appendChild(group);
  els.tuning.value = state.tuningId;
}

function buildStrings() {
  els.strings.innerHTML = '';
  els.strings.hidden = !state.tuning;
  els.auto.hidden = !state.tuning;
  if (!state.tuning) return;
  state.tuning.names.forEach((name, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'string';
    b.dataset.i = String(i);
    const oct = octaveOf(state.tuning.midi[i]);
    b.innerHTML = `<span class="string__tag"><span class="string__no">${6 - i}</span><span class="string__note">${name}<sub>${oct}</sub></span><span class="string__check" aria-hidden="true"></span></span><svg class="string__wire" viewBox="0 0 100 14" preserveAspectRatio="none" aria-hidden="true"><path d="M0 7H100" /></svg>`;
    b.style.setProperty('--gauge', `${(4.2 - i * 0.5).toFixed(1)}px`);
    b.setAttribute('aria-label', `String ${6 - i}, ${name}${oct}: play reference tone`);
    els.strings.appendChild(b);
  });
  renderStrings();
}

function renderStrings() {
  const active = ear ? ear.i : state.lock ?? state.reading?.string ?? null;
  for (const b of els.strings.children) {
    const i = Number(b.dataset.i);
    b.classList.toggle('is-target', i === active);
    b.classList.toggle('is-locked', i === state.lock);
    b.classList.toggle('is-tuned', state.tuned.has(i));
  }
  els.auto.setAttribute('aria-pressed', String(state.lock == null));
}

// Each button has its string running through it. It swings while its reference tone rings, or
// while the tuner hears you play it.
const ringing = new Map(); // string index → when it was last struck
let ringId = 0;

// A string tuned below standard hangs slack in its button, the lower the slacker; at pitch or
// above it's straight. Another tuning lets it sag there, or pulls it tight with a tremble.
const slack = [0, 1, 2, 3, 4, 5].map(() => ({ at: 0, v: 0, to: 0, k: 0, c: 0 }));
let lastDraw = 0;

function setSlack(was) { // the pitches before, or nothing: straight to rest
  slack.forEach((s, i) => {
    const below = STANDARD.midi[i] - state.tuning.midi[i];
    const to = Math.min(20, Math.max(0, below * 4.5));
    const up = was && state.tuning.midi[i] > was[i];
    if (to !== s.to || up) [s.k, s.c] = to > s.to ? [150, 8] : [2600, 13]; // floppy down, taut up
    if (up && to === s.to) s.v = 280; // already straight: only the tremble
    s.to = to;
    if (!was || reduceMotion) { s.at = to; s.v = 0; }
  });
  lastDraw = performance.now();
  if (!ringId) ringId = requestAnimationFrame(drawRings);
}

// The sand on the page behind it all jumps into that string's figure (js/tuner-sand.js).
const sand = createSand($('sand'));
clockRoom(); // in the room you come in on (js/room.js)
const clocks = clockWall($('clocks'), 1100, 800); // round the dial

function ring(i) {
  sand.strike(i);
  clocks.tremble();
  ringing.set(i, performance.now());
  if (!ringId) ringId = requestAnimationFrame(drawRings);
}

function drawRings(now) {
  const dt = Math.min(48, Math.max(0, now - lastDraw)) / 1000;
  lastDraw = now;
  let busy = false;
  for (const b of els.strings.children) {
    const i = Number(b.dataset.i);
    const s = slack[i];
    for (let left = dt; left > 0; left -= 0.004) { // small steps: the taut spring is stiff
      const h = Math.min(0.004, left);
      s.v += (s.k * (s.to - s.at) - s.c * s.v) * h;
      s.at += s.v * h;
    }
    if (Math.abs(s.to - s.at) < 0.05 && Math.abs(s.v) < 1) { s.at = s.to; s.v = 0; }

    const amp = ringing.has(i) ? 6 * Math.exp(-Math.max(0, now - ringing.get(i)) / 700) : 0; // the tone's own decay
    const rings = amp >= 0.15;
    if (!rings) ringing.delete(i);
    b.classList.toggle('is-ringing', rings);
    // One arch with the string on its end points, slow enough to see; lower strings slower.
    const swing = rings && !reduceMotion ? amp * Math.sin((2 * Math.PI * (7 + i) * now) / 1000) : 0;
    b.querySelector('.string__wire path').setAttribute('d', `M0 7Q50 ${(7 + 2 * Math.min(25, s.at + swing)).toFixed(2)} 100 7`);
    busy ||= rings || s.at !== s.to || s.v !== 0;
  }
  if (!busy) ringing.clear();
  ringId = busy ? requestAnimationFrame(drawRings) : 0;
}

function renderA4() {
  els.a4.textContent = `A4 ${state.a4} Hz`;
  els.a4Down.disabled = state.a4 <= A4_MIN;
  els.a4Up.disabled = state.a4 >= A4_MAX;
}

function noteName(midi) {
  const pc = ((midi % 12) + 12) % 12;
  // Use the tuning's own spelling (Eb, not D#) when the note is one of its strings.
  const own = state.tuning?.names.find((n) => pitchClass(n) === pc);
  return own || SHARP[pc];
}

let inTuneSince = 0;

function render() {
  if (ear) { renderEar(); return; }
  const r = state.reading;
  const live = r && performance.now() - r.at < 900;
  els.screen.classList.toggle('is-live', !!live);
  els.screen.classList.toggle('is-hold', !!r && !live && running());
  els.screen.classList.toggle('is-idle', !r || !running());

  if (!r || !running()) {
    needleTarget = 0;
    flood(false);
    els.note.textContent = '♮'; // neither flat nor sharp: nothing heard yet
    els.oct.textContent = '';
    els.cents.innerHTML = '&nbsp;';
    els.freq.innerHTML = '&nbsp;';
    els.hint.textContent = running() ? 'Play a string' : 'Start the tuner and play a string';
    setFlags(null);
    renderStrings();
    return;
  }

  const nearest = Math.round(r.midi);
  els.note.textContent = noteName(nearest);
  els.oct.textContent = String(octaveOf(nearest));
  els.freq.textContent = `${r.freq.toFixed(1)} Hz`;
  const c = Math.round(r.cents);
  els.cents.textContent = `${c > 0 ? '+' : c < 0 ? '−' : '±'}${Math.abs(c)}¢`;
  needleTarget = live ? r.cents : needleTarget;

  const ok = Math.abs(r.cents) <= IN_TUNE;
  let hint;
  if (state.tuning) {
    const s = r.string;
    const target = `${state.tuning.names[s]}${octaveOf(state.tuning.midi[s])}`;
    if (ok) hint = `String ${6 - s} · ${target} · in tune`;
    else if (Math.abs(r.cents) >= 50) hint = `String ${6 - s} · ${target} · tune ${r.cents < 0 ? 'up' : 'down'} ${Math.abs(r.cents / 100).toFixed(1)} semitones`;
    else hint = `String ${6 - s} · ${target} · tune ${r.cents < 0 ? 'up ↑' : 'down ↓'}`;
  } else {
    hint = ok ? 'In tune' : r.cents < 0 ? 'Flat · tune up ↑' : 'Sharp · tune down ↓';
  }
  els.hint.textContent = live ? hint : 'Play a string';

  // A string counts as tuned once it has stayed in tune for half a second.
  if (live && ok) {
    if (!inTuneSince) inTuneSince = performance.now();
    if (performance.now() - inTuneSince > HOLD) {
      if (state.tuning) state.tuned.add(r.string);
      flood(true);
    }
  } else {
    inTuneSince = 0;
    if (!live || Math.abs(r.cents) > DRIFT) flood(false);
  }
  setFlags(live ? r.cents : null);
  renderStrings();
}

// Held in tune, a green light spreads over the wall from the needle's hub, so you can see it from
// across the room (css/tuner.css).
function flood(on) {
  if (on === document.body.classList.contains('is-in-tune')) return;
  if (!on) clocks.agree(); // as the green drains, so you see them do it
  document.body.classList.toggle('is-in-tune', on);
}

function setFlags(cents) {
  const on = cents != null;
  // Landing in tune: the note jumps once, so you feel the lock without staring at the needle.
  const lock = on && Math.abs(cents) <= IN_TUNE;
  if (lock && !els.ok.classList.contains('is-on') && !reduceMotion) {
    els.note.parentElement.animate([{ scale: 1 }, { scale: 1.22 }, { scale: 1 }], { duration: 420, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
  }
  els.ok.classList.toggle('is-on', on && Math.abs(cents) <= IN_TUNE);
  // The further out, the faster the flat or sharp mark pulses (css/tuner.css).
  if (on) {
    const rate = `${Math.max(0.22, 1.2 - Math.min(50, Math.abs(cents)) / 50).toFixed(2)}s`;
    els.flat.style.setProperty('--rate', rate);
    els.sharp.style.setProperty('--rate', rate);
  }
  els.flat.classList.toggle('is-on', on && cents < -IN_TUNE);
  els.sharp.classList.toggle('is-on', on && cents > IN_TUNE);
}

function showStatus(text) {
  els.status.hidden = !text;
  els.status.textContent = text || '';
}

// ─── Audio ───────────────────────────────────────────────────────────────

let ctx = null;
let analyser = null;
let buf = null;
let input = null; // MediaStreamSource or test-tone node feeding the analyser
let stream = null;
let testNodes = [];

/** Create the context inside the user gesture (synchronous). */
function ensureCtx() {
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    ctx = new Ctx({ latencyHint: 'interactive' });
    analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0;
    buf = new Float32Array(analyser.fftSize);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}

const running = () => !!input;

function setPower(on) {
  els.ear.textContent = 'Tune by ear';
  els.ear.setAttribute('aria-pressed', 'false');
  // Starting up, the string buttons light in order, low E to high e.
  if (on && els.power.getAttribute('aria-pressed') !== 'true' && !reduceMotion) {
    [...els.strings.children].forEach((b, k) => b.animate(
      [{ filter: 'brightness(1.9)' }, {}],
      { duration: 520, delay: k * 70, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'backwards' },
    ));
  }
  els.power.setAttribute('aria-pressed', String(on));
  els.powerText.textContent = on ? 'Stop' : 'Start tuner';
  els.powerLed.classList.toggle('is-on', on);
}

async function startMic() {
  showStatus('');
  try {
    ensureCtx();
  } catch {
    showStatus('Audio is not available in this browser.');
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    showStatus('This browser does not allow microphone access here. Open the page over https in a current browser.');
    return;
  }
  els.hint.textContent = 'Waiting for the microphone…';
  let mic;
  try {
    // Voice processing would eat sustained notes, so switch it all off.
    mic = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (err) {
    const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
    showStatus(denied
      ? 'Microphone access was blocked. Allow it in the address bar, then press Start tuner again.'
      : 'No microphone found. Plug one in (or use the built-in mic) and try again.');
    render();
    return;
  }
  stopEar(); // the mic would hear the strings and give the answer away
  stopInput();
  stream = mic;
  input = ctx.createMediaStreamSource(stream);
  input.connect(analyser); // analyser only: never to the speakers
  setPower(true);
  startLoop();
}

function stopInput() {
  if (input) input.disconnect();
  input = null;
  for (const n of testNodes) {
    try { n.stop?.(); } catch { /* already stopped */ }
    n.disconnect();
  }
  testNodes = [];
  if (stream) for (const t of stream.getTracks()) t.stop();
  stream = null;
}

function stop() {
  stopInput();
  state.reading = null;
  recent.length = 0;
  setPower(false);
  render();
}

/** Reference tone for a string: a soft plucked triangle at the target pitch. */
function playReference(i) {
  try {
    ensureCtx();
  } catch {
    return;
  }
  const f = mtof(state.tuning.midi[i], state.a4);
  const t = ctx.currentTime + 0.01;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.22, t + 0.01);
  out.gain.setTargetAtTime(0.0001, t + 0.05, 0.7);
  out.connect(ctx.destination);
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = Math.min(4000, f * 6);
  tone.connect(out);
  for (const [type, mult, level] of [['triangle', 1, 1], ['sine', 2, 0.25]]) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f * mult;
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(tone);
    o.start(t);
    o.stop(t + 3);
    o.onended = () => g.disconnect();
  }
  setTimeout(() => {
    tone.disconnect();
    out.disconnect();
  }, 3200);
}

// ─── By ear ──────────────────────────────────────────────────────────────

let ear = null; // { i: the string, midi, round, cents: the answer, null until you check }

function startEar(i) {
  try {
    ensureCtx();
  } catch {
    showStatus('Audio is not available in this browser.');
    return;
  }
  stopInput();
  showStatus('');
  state.reading = null;
  const midis = (state.tuning || STANDARD).midi;
  // The string you picked first, then always another one than last time.
  i ??= (ear ? null : state.lock) ?? ((ear?.i ?? Math.floor(Math.random() * 6)) + 1 + Math.floor(Math.random() * 5)) % 6;
  ear?.round.stop();
  els.peg.removeAttribute('hidden');
  ear = { i, midi: midis[i], cents: null, round: startRound(ctx, els.peg, mtof(midis[i], state.a4)) };
  sand.sound(i); // always as loud: it mustn't tell how far off you are
  startLoop();
  render();
}

function checkEar() {
  ear.cents = Math.round(ear.round.cents);
  ear.round.stop(1.6); // long enough to hear what you settled on
  sand.hush();
  render();
}

function stopEar() {
  if (!ear) return;
  ear.round.stop();
  sand.hush();
  ear = null;
  els.screen.classList.remove('is-ear');
  els.peg.setAttribute('hidden', '');
  setPower(false);
  render();
}

// While you turn, nothing on the page says how far off you are.
function renderEar() {
  const { i, midi, cents } = ear;
  const done = cents != null;
  els.screen.classList.remove('is-hold', 'is-idle');
  els.screen.classList.add('is-live');
  els.screen.classList.toggle('is-ear', !done);
  els.note.textContent = noteName(midi);
  els.oct.textContent = String(octaveOf(midi));
  els.freq.innerHTML = '&nbsp;';
  els.cents.innerHTML = done ? `${cents > 0 ? '+' : cents < 0 ? '−' : '±'}${Math.abs(cents)}¢` : '&nbsp;';
  const ok = done && Math.abs(cents) <= IN_TUNE;
  els.hint.textContent = !done ? 'Turn the peg until the wobble stops'
    : ok ? `In tune by ear${cents ? `, ${Math.abs(cents)} ${Math.abs(cents) === 1 ? 'cent' : 'cents'} off` : ', dead on'}`
      : `${Math.abs(cents)} cents ${cents < 0 ? 'flat' : 'sharp'}`;
  needleTarget = done ? cents : 0;
  setFlags(cents);
  flood(ok);
  els.power.removeAttribute('aria-pressed');
  els.powerText.textContent = done ? 'Next string' : 'Check';
  els.ear.textContent = 'Stop';
  els.ear.setAttribute('aria-pressed', 'true');
  renderStrings();
  if (state.tuning) els.strings.children[i].classList.toggle('is-tuned', ok);
}

els.ear.addEventListener('click', () => {
  if (ear) stopEar();
  else { setPower(false); startEar(); }
});

// Median of the last few readings keeps the needle calm.
const recent = [];
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1];
};

function analyse() {
  analyser.getFloatTimeDomainData(buf);
  const f = detectPitch(buf, ctx.sampleRate);
  if (!f) return;
  // A new note (more than a semitone away) starts a fresh history.
  if (recent.length && Math.abs(12 * Math.log2(f / median(recent))) > 0.8) recent.length = 0;
  recent.push(f);
  if (recent.length > 5) recent.shift();
  const freq = median(recent);
  const midi = ftom(freq, state.a4);

  let string = null;
  let cents;
  if (state.tuning) {
    string = state.lock;
    if (string == null) {
      let bestD = Infinity;
      state.tuning.midi.forEach((m, i) => {
        const d = Math.abs(midi - m);
        if (d < bestD) {
          bestD = d;
          string = i;
        }
      });
    }
    cents = 100 * (midi - state.tuning.midi[string]);
  } else {
    cents = 100 * (midi - Math.round(midi));
  }
  state.reading = { freq, midi, cents, string, at: performance.now() };
  if (string != null) ring(string);
  else sand.strike(Math.round(midi)); // chromatic: a figure per note
}

let loopOn = false;
let lastAnalyse = 0;

function startLoop() {
  if (loopOn) return;
  loopOn = true;
  const frame = (now) => {
    if (!running() && !ear && needleCents === needleTarget) {
      loopOn = false;
      return;
    }
    if (running() && now - lastAnalyse > 45) {
      lastAnalyse = now;
      analyse();
      render();
    }
    animateNeedle();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// ─── Events ──────────────────────────────────────────────────────────────

els.power.addEventListener('click', () => {
  if (ear) { if (ear.cents == null) checkEar(); else startEar(); }
  else if (running()) stop();
  else startMic();
});

els.tuning.addEventListener('change', () => {
  stopEar();
  const v = els.tuning.value;
  const was = state.tuning?.midi;
  state.tuningId = v === 'chromatic' || parseTuning(v) ? v : 'EADGBE';
  state.tuning = state.tuningId === 'chromatic' ? null : parseTuning(state.tuningId);
  state.lock = null;
  state.reading = null;
  state.tuned.clear();
  recent.length = 0;
  saveSettings();
  const url = new URL(location.href);
  if (state.tuning) url.searchParams.set('tuning', state.tuningId);
  else url.searchParams.delete('tuning');
  window.history.replaceState(null, '', url.pathname + url.search);
  buildStrings();
  if (state.tuning) setSlack(was); // from Chromatic the strings only just appear
  render();
});

function stepA4(d) {
  state.a4 = Math.max(A4_MIN, Math.min(A4_MAX, state.a4 + d));
  recent.length = 0;
  if (ear) ear.round.tune(mtof(ear.midi, state.a4));
  saveSettings();
  renderA4();
}
els.a4Down.addEventListener('click', () => stepA4(-1));
els.a4Up.addEventListener('click', () => stepA4(1));

els.auto.addEventListener('click', () => {
  state.lock = null;
  renderStrings();
});

els.strings.addEventListener('click', (e) => {
  const b = e.target.closest('.string');
  if (!b) return;
  const i = Number(b.dataset.i);
  if (ear) { startEar(i); return; }
  if (state.lock === i) {
    state.lock = null; // second tap: back to auto
  } else {
    state.lock = i;
    playReference(i);
    ring(i);
  }
  recent.length = 0;
  renderStrings();
});

// Release the microphone when the tab is hidden or closed.
function pause() {
  stopEar();
  if (!running()) return;
  stop();
  showStatus('Paused while the page was in the background. Press Start tuner to continue.');
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('pagehide', pause);

// ─── Start ───────────────────────────────────────────────────────────────

loadSettings();
drawScale();
buildTuningSelect();
buildStrings();
if (state.tuning) setSlack();
renderA4();
render();
animateNeedle();

// The camera turns from the room to the wall on the left (js/turn.js, tools/street/stage_tuner.py).
const stage = createStage($('stage'), {
  shop: 'tuner',
  from: { x: -7, z: 9.35, h: 1.6, yaw: 90, f: 900, shift: -98 / 1600 },
  places: {
    bench: {
      cam: { x: -7.72, z: 9.31, h: 1.32, yaw: 180, f: 2560 / 2.2, shift: -0.09 / 2.2 }, d: 1.6,
      geo: { w: 2200, y0: -80, y1: 800, cy: 450 }, under: 36,
      fit: (w, h) => Math.min(w / 412, Math.max(h < 440 || matchMedia('(pointer: fine)').matches ? 0.62 : 0.78, h / 846)),
    },
  },
  straight: () => new URLSearchParams(location.search).has('tuning'), // from a song: straight to work
  landed: () => clocks.start(),
  leaving: async () => { stopEar(); if (running()) stop(); },
});

// Test hook: feed a known tone through the same analyser path.
window.tunerLab = {
  stage,
  testTone(freq, { type = 'sawtooth', second = 0 } = {}) {
    ensureCtx();
    stopEar();
    stopInput();
    const mix = ctx.createGain();
    mix.gain.value = 0.3;
    const parts = [[type, 1, 1]];
    if (second) parts.push(['sine', 2, second]);
    for (const [t, mult, level] of parts) {
      const o = ctx.createOscillator();
      o.type = t;
      o.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.value = level;
      o.connect(g).connect(mix);
      o.start();
      testNodes.push(o, g);
    }
    testNodes.push(mix);
    mix.connect(analyser);
    input = mix;
    recent.length = 0;
    setPower(true);
    startLoop();
  },
  stop,
  get state() {
    return state;
  },
  get ear() {
    return ear;
  },
};
