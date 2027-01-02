// Cloudflare Worker for the Tone Match page (tone/).
// Takes a song or a described sound plus which guitar, asks Google Gemini for
// settings on a Fender Mustang Micro Plus and a Valeton GP-200, and returns
// the JSON. Gemini picks from the models the page can send to the units, so
// every block carries the model's id. The prompt is built here, so the Worker can't be used as an open
// Gemini proxy: the page only sends { q, guitar }.
//
// Secret (Worker → Settings → Variables and Secrets, type "Secret"):
//   GEMINI_API_KEY   from Google AI Studio, in a project WITHOUT billing
// Optional plain variable:
//   GEMINI_MODEL     defaults to gemini-3.5-flash-lite
// See README.md here. No secrets live in this file.
//
// shortcut: no per-IP rate limit; the free tier's own quota is the ceiling
// (worst case it runs out for the day). Add a Cloudflare rate-limit rule if
// strangers start using it.

const ALLOWED_ORIGINS = [
  'https://benvoet.be',
  'https://www.benvoet.be',
  'https://bvoet.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

const GUITARS = {
  lp: 'Epiphone Les Paul Standard (two humbuckers, Bigsby B7 vibrato)',
  tele: 'Fender American Vintage II Telecaster Thinline (semi-hollow, single coils)',
  '': 'not specified',
};

// The same question twice costs one Gemini call (a repeat answers in ~0.1 s).
const CACHE_DAYS = 7;
const API = 'https://generativelanguage.googleapis.com/v1beta/interactions';
// Flash-Lite answers in 3-6 s; the Flash models took 30-55 s on the free tier
// even with thinking low. The second model is the fallback when the first is
// overloaded (503).
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
// Synth Lab tries gemini-helium first for deeper music knowledge, then falls back to Flash-Lite.
const SYNTH_MODELS = ['gemini-helium', ...MODELS];
const LOOKUP_UA = { 'User-Agent': 'benvoet.be-synth-match/1.0 (https://benvoet.be)' };
const TIMBRE_WORDS = new Set([
  'warm', 'dark', 'bright', 'lush', 'analog', 'digital', 'vintage', 'retro', 'modern',
  '80s', '70s', '90s', 'synth', 'lead', 'pad', 'bass', 'brass', 'strings', 'organ',
  'piano', 'ep', 'bell', 'bells', 'pluck', 'mallet', 'keys', 'chord', 'chords', 'arp',
  'acid', '303', '808', '909', 'dx7', 'hammond', 'vox', 'farfisa', 'moog', 'minimoog',
  'prophet', 'juno', 'oberheim', 'saw', 'sawtooth', 'square', 'pulse', 'triangle', 'sine',
  'fm', 'subtractive', 'additive', 'wavetable', 'vocoder', 'drum', 'drums', 'kit', 'beat',
  'kick', 'snare', 'hat', 'reverb', 'delay', 'chorus', 'drive', 'distortion', 'filter',
  'lfo', 'mono', 'poly', 'ambient', 'funky', 'soft', 'heavy', 'clean', 'dry', 'wet',
  'deep', 'fat', 'thick', 'thin', 'glassy', 'airy', 'metallic', 'woody', 'punchy',
  'snappy', 'dreamy', 'space', 'tone', 'sound', 'patch', 'with', 'and', 'for', 'the',
  'a', 'an', 'of', 'in', 'on', 'like',
]);
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'of', 'in', 'on', 'by', 'from', 'synth', 'lead', 'pad', 'bass',
  'organ', 'piano', 'keyboard', 'tone', 'sound', 'song', 'intro', 'solo', 'chorus',
  'riff', 'part', 'drums', 'beat',
]);

function normalizeText(s) {
  return String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function isTimbreOnly(q) {
  const toks = normalizeText(q).split(' ').filter(Boolean);
  return toks.length > 0 && toks.every((t) => TIMBRE_WORDS.has(t) || /^\d+$/.test(t));
}

function matchesTrack(q, track) {
  const toks = normalizeText(q).split(' ').filter((t) => t && !STOP_WORDS.has(t));
  if (!toks.length) return false;
  const hay = normalizeText(`${track.artist?.name || ''} ${track.title || ''} ${track.album?.title || ''}`);
  const compact = hay.replace(/\s+/g, '');
  const qCompact = toks.join('');
  if (qCompact.length >= 5 && compact.includes(qCompact)) return true;
  const matched = toks.filter((t) => hay.includes(t) || compact.includes(t)).length;
  return matched / toks.length >= 0.6;
}

function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 32768) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
  }
  return btoa(chunks.join(''));
}

async function lookupSong(q) {
  if (isTimbreOnly(q)) return { track: null, audio: null, wiki: '' };
  let track = null;
  try {
    const res = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=3`, {
      headers: LOOKUP_UA,
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const data = await res.json();
      track = (Array.isArray(data?.data) ? data.data : []).find((t) => t && matchesTrack(q, t)) || null;
    }
  } catch {
    track = null;
  }

  const wikiQ = track ? `${track.artist?.name || ''} ${track.title || ''} synthesizer` : `${q} song synthesizer`;
  const [audio, wiki] = await Promise.all([
    (async () => {
      if (!track?.preview) return null;
      try {
        const res = await fetch(track.preview, { headers: LOOKUP_UA, signal: AbortSignal.timeout(3500) });
        if (!res.ok) return null;
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 10000 || buf.byteLength > 600000) return null;
        return toBase64(buf);
      } catch {
        return null;
      }
    })(),
    (async () => {
      try {
        const res = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(wikiQ)}&srlimit=2&format=json`, {
          headers: LOOKUP_UA,
          signal: AbortSignal.timeout(2000),
        });
        if (!res.ok) return '';
        const data = await res.json();
        const items = Array.isArray(data?.query?.search) ? data.query.search : [];
        const text = items
          .map((item) => `${String(item.title || '')}: ${String(item.snippet || '').replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'")}`.trim())
          .filter(Boolean)
          .join(' | ');
        return text.slice(0, 450);
      } catch {
        return '';
      }
    })(),
  ]);

  return {
    track: track ? { artist: track.artist?.name || '', title: track.title || '', album: track.album?.title || '' } : null,
    audio,
    wiki,
  };
}

function previousSynth(p) {
  if (!p || typeof p !== 'object' || typeof p.synth !== 'string' || !(p.synth in SYNTHS)) return null;
  const specs = SYNTHS[p.synth].params;
  const patch = {};
  if (p.patch && typeof p.patch === 'object') {
    for (const [k, v] of Object.entries(p.patch)) {
      if (!(k in specs)) continue;
      const spec = specs[k];
      if (spec === 'wave') {
        if (typeof v === 'string' && SYNTH_SHAPES.includes(v.trim())) patch[k] = v.trim();
      } else if (typeof spec[0] === 'string') {
        const sv = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
        if (spec.includes(sv)) patch[k] = sv;
      } else {
        const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.trim()) : NaN;
        if (Number.isFinite(n)) patch[k] = Math.min(spec[1], Math.max(spec[0], n));
      }
    }
  }
  const name = typeof p.name === 'string' ? p.name.trim().replace(/\s+/g, ' ').slice(0, 32) : 'Current patch';
  return { synth: p.synth, name: name || 'Current patch', patch };
}

// The models the page can send to each unit, the same lists as js/tone-devices.js (check.mjs compares them).
// CATALOG START
const GP200 = [
  ["00000000","PRE","COMP","Ross Compressor",[["Sustain",0,20,0,100],["Volume",1,50,0,100]]],
  ["00000001","PRE","COMP4","Keeley C4 4-knob compressor",[["Sustain",0,20,0,100],["Attack",1,60,0,100],["Volume",2,50,0,100],["Clipping",3,10,0,100]]],
  ["00000014","PRE","Micro Boost","MXR M133 Micro Amp",[["Gain",0,50,0,100]]],
  ["0000000a","PRE","AC Boost","Xotic AC Booster",[["Gain",0,29,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Treble",3,50,0,100]]],
  ["0000000b","PRE","B-Boost","Xotic BB Preamp",[["Gain",0,20,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Treble",3,50,0,100]]],
  ["00000019","PRE","FAT BB","Fulltone Fat Boost",[["Bass",0,50,0,100],["Treble",1,50,0,100],["Volume",2,20,0,100],["Low Cut",3,0,["OFF","ON"]]]],
  ["0000001a","PRE","Boost","Xotic EP Booster",[["Gain",0,20,0,100],["+3dB",1,1,["OFF","ON"]],["Bright",2,1,["OFF","ON"]]]],
  ["05000008","WAH","C-Wah","Dunlop CryBaby (Classic 60's)",[["Range",0,50,0,100],["Q",1,50,0,100],["Volume",2,50,0,100],["Position",3,50,0,100]]],
  ["05000001","WAH","V-Wah","VOX V846",[["Range",0,50,0,100],["Q",1,50,0,100],["Volume",2,50,0,100],["Position",3,50,0,100]]],
  ["03000000","DST","Green OD","Ibanez TS-808 Tube Screamer",[["Gain",0,40,0,100],["Tone",1,70,0,100],["Volume",2,50,0,100]]],
  ["03000001","DST","OD 9","Ibanez TS9 Tube Screamer",[["Gain",0,40,0,100],["Tone",1,70,0,100],["Volume",2,50,0,100]]],
  ["03000006","DST","Super OD","Boss SD-1 Super Overdrive",[["Gain",0,50,0,100],["Tone",1,50,0,100],["Volume",2,50,0,100]]],
  ["03000009","DST","Blues OD","Boss BD-2 Blues Driver",[["Gain",0,40,0,100],["Tone",1,60,0,100],["Volume",2,50,0,100]]],
  ["03000014","DST","Penesas","Klon Centaur (Gold Overdrive)",[["Gain",0,40,0,100],["Tone",1,50,0,100],["Volume",2,50,0,100]]],
  ["0300001e","DST","Timmy OD","Paul Cochrane Timmy overdrive",[["Gain",0,40,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Treble",3,50,0,100],["Mode",4,1,["I","II","III"]]]],
  ["0300000e","DST","Blues Master","Marshall BluesBreaker",[["Gain",0,60,0,100],["Tone",1,50,0,100],["Volume",2,50,0,100]]],
  ["0300000a","DST","Force","Fulltone OCD",[["Gain",0,40,0,100],["Tone",1,60,0,100],["Volume",2,50,0,100],["Mode",3,1,["LP","HP"]]]],
  ["03000010","DST","TaiChi OD","Hermida Zendrive",[["Gain",0,40,0,100],["Tone",1,30,0,100],["Volume",2,50,0,100],["Voice",3,60,0,100]]],
  ["03000022","DST","Lazaro","Electro-Harmonix Big Muff Pi fuzz/distortion pedal",[["Sustain",0,40,0,100],["Tone",1,50,0,100],["Volume",2,50,0,100]]],
  ["03000024","DST","Red Haze","Dallas-Arbiter Fuzz Face",[["Fuzz",0,50,0,100],["Volume",1,50,0,100]]],
  ["03000026","DST","Sora Fuzz","Sola Sound Tone Bender",[["Fuzz",0,50,0,100],["Volume",1,50,0,100]]],
  ["03000029","DST","Plustortion","MXR M104 Distortion +",[["Gain",0,50,0,100],["Volume",1,50,0,100]]],
  ["0300002a","DST","SM Dist","Boss DS-1 Distortion",[["Gain",0,50,0,100],["Tone",1,50,0,100],["Volume",2,50,0,100]]],
  ["0300002b","DST","Darktale","ProCo The Rat (early LM308 op-amp version)",[["Gain",0,50,0,100],["Filter",1,50,0,100],["Volume",2,50,0,100]]],
  ["0300002d","DST","Chief","Marshall Guv'nor",[["Gain",0,50,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Middle",3,50,0,100],["Treble",4,50,0,100]]],
  ["07000001","AMP","Tweedy","Fender Tweed Deluxe",[["Gain",0,30,0,100],["Tone",1,50,0,100],["Volume",2,50,0,100]]],
  ["07000003","AMP","Bellman 59N","Fender '59 Bassman",[["Gain",0,30,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000004","AMP","Dark Twin","Fender '65 Twin Reverb",[["Gain",0,35,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Middle",3,40,0,100],["Treble",4,60,0,100],["Bright",5,1,["OFF","ON"]]]],
  ["07000005","AMP","Dark DLX","Fender Deluxe Reverb",[["Gain",0,30,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Treble",3,50,0,100]]],
  ["07000009","AMP","Dark Vibra","Fender Vibroverb",[["Gain",0,30,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Treble",3,50,0,100],["Bright",4,1,["OFF","ON"]]]],
  ["0700000d","AMP","Silver Twin","Fender Silverface Twin Reverb",[["Gain",0,40,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Middle",3,50,0,100],["Treble",4,50,0,100]]],
  ["07000011","AMP","Foxy 30N","VOX AC30HW (Clean)",[["Gain",0,30,0,100],["Tone Cut",1,50,0,100],["Volume",2,50,0,100],["Bright",3,0,["OFF","ON"]]]],
  ["07000027","AMP","Foxy 30TB","VOX AC30HW (Drive)",[["Gain",0,30,0,100],["Tone Cut",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Treble",4,50,0,100],["Char",5,0,["Cool","Hot"]]]],
  ["07000014","AMP","J-120 CL","Roland JC-120 Jazz Chorus solid state combo",[["Gain",0,50,0,100],["Bass",1,50,0,100],["Middle",2,50,0,100],["Treble",3,50,0,100],["Bright",4,0,["OFF","ON"]]]],
  ["07000015","AMP","Match CL","Matchless Chieftain 212 combo (Clean)",[["Gain",0,35,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000048","AMP","Match OD","Matchless Chieftain 212 combo (Overdrive)",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["0700001b","AMP","Z38 CL","Dr. Z Maz 38 Sr. combo (Clean)",[["Gain",0,35,0,100],["Tone Cut",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000049","AMP","Z38 OD","Dr. Z Maz 38 Sr. combo (Overdrive)",[["Gain",0,30,0,100],["Tone Cut",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["0700004b","AMP","Bad-KT OD","Bad Cat Hot Cat 30 (Overdrive)",[["Gain",0,30,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Edge",4,50,0,100],["Treble",5,50,0,100]]],
  ["0700002b","AMP","UK 45+","Marshall JTM45",[["Gain",0,45,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["0700002f","AMP","UK 50JP","Marshall JMP50 (Jumper normal to Channel 2)",[["Gain 1",0,40,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100],["Gain 2",6,50,0,100]]],
  ["07000030","AMP","UK SLP","Marshall 1959HW",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000035","AMP","UK 800","Marshall JCM800",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["0700004e","AMP","UK 900","Marshall JCM900",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000039","AMP","Mess2C+ 1","Mesa/Boogie Mark II C+",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000055","AMP","Mess4 LD","Mesa/Boogie Mark IV (Lead channel)",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000068","AMP","Mess DualV","Mesa/Boogie Dual Rectifier (Vintage mode)",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000069","AMP","Mess DualM","Mesa/Boogie Dual Rectifier (Modern mode)",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000047","AMP","Solo100 OD","Soldano SLO100 (Crunch)",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000059","AMP","Solo100 LD","Soldano SLO100 (Overdrive)",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["0700003e","AMP","Juice30 OD","Orange AD30 (Dirty channel)",[["Gain",0,30,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Middle",3,50,0,100],["Treble",4,50,0,100]]],
  ["07000053","AMP","Juice R100","Orange Rockerverb 100 (Dirty channel)",[["Gain",0,50,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Middle",3,50,0,100],["Treble",4,50,0,100]]],
  ["0700005e","AMP","Flagman+ 2","Friedman BE 100 Deluxe Brown Eye Channel",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["0700005a","AMP","EV 51","Peavey 5150 (LEAD channel)",[["Gain",0,50,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Middle",3,50,0,100],["Treble",4,50,0,100],["Presence",5,50,0,100]]],
  ["0700006a","AMP","Dizz VH+","Diezel VH4 — Channel 3 (Distortion)",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["0700005f","AMP","Eagle 120","ENGL Savage 120 Amplifier",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["0700006d","AMP","Bog RedV","Bogner XTC red channel",[["Gain",0,50,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000019","AMP","L-Star CL","Mesa/Boogie Lone Star (Clean)",[["Gain",0,40,0,100],["Presence",1,50,0,100],["Volume",2,50,0,100],["Bass",3,50,0,100],["Middle",4,50,0,100],["Treble",5,50,0,100]]],
  ["07000028","AMP","SUPDual OD","Supro Dual-Tone 1624T (CH2 dirty tone)",[["Gain 1",0,50,0,100],["Tone 1",1,50,0,100],["Gain 2",2,50,0,100],["Tone 2",3,50,0,100],["Volume",4,50,0,100]]],
  ["0700007c","AMP","Knights OD","Grindrod Pendragon PG20C (Overdrive)",[["Gain",0,30,0,100],["Volume",1,50,0,100],["Bass",2,50,0,100],["Middle",3,50,0,100],["Treble",4,50,0,100]]],
  ["0000001b","NR","Gate 1","ISP Decimator noise gate",[["Threshold",0,20,0,100]]],
  ["0a00000b","CAB","TWD LUX","Fender Tweed Deluxe 1x12 cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000003","CAB","DARK LUX","Vintage Fender Deluxe 1x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000004","CAB","DARK VIT","Vintage Fender Vibrolux 1x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000014","CAB","TWD SUP","Fender Tweed 2x10\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a00001e","CAB","Bellman 2","Fender '59 Bassman 4x10\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000012","CAB","Dark Twin","Fender '65 Twin Reverb",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000008","CAB","FOXY 1","Vintage VOX AC15 1x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a00000f","CAB","FOXY 2","Vintage VOX AC30 2x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000011","CAB","J-120","Roland Jazz Chorus 2x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000010","CAB","Match","Matchless Chieftain 2x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000009","CAB","D STAR","Mesa/Boogie Lonestar 1x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000007","CAB","Bad-KT","Bad Cat Hot Cat 1x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000017","CAB","SUP","Supro 1624T 2x12 cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000022","CAB","UK GRN 2","Vintage Marshall 4x12\" cabinet with Celestion Greenback speakers",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a00001f","CAB","UK LD","Marshall 1960AV 4x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000030","CAB","UK 75","Marshall 4x12\" cabinet with Celestion G12T-75 speakers",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000024","CAB","Mess","Mesa/Boogie Rectifier 4x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000025","CAB","Bog","Bogner 4x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000023","CAB","EV","Peavey 6505 4x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000026","CAB","Eagle","ENGL 4x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000028","CAB","Solo","Soldano 4x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a000029","CAB","Juice","Orange PPC412 4x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a00002a","CAB","H-WAY","Vintage Hiwatt SE4123 4x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a00002e","CAB","Dizz","Diezel 4x12\" cabinet",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["0a00001d","CAB","Blue SK","Custom 2x12\" cabinet with Celestion Alnico Blue speakers",[["Volume",1,50,0,100],["Low Cut",5,19,19,2000],["High Cut",6,20001,2000,20001]]],
  ["01000035","EQ","Guitar EQ 1","",[["125Hz",0,0,-50,50],["400Hz",1,0,-50,50],["800Hz",2,0,-50,50],["1.6kHz",3,0,-50,50],["4kHz",4,0,-50,50],["Volume",5,50,0,100]]],
  ["04000001","MOD","G-Chorus","Boss CE-2 Chorus Ensemble",[["Depth",0,50,0,100],["Rate",1,0.5,0.1,10],["Volume",2,50,0,100],["Sync",3,0,["OFF","ON"]]]],
  ["04000002","MOD","C-Chorus","Boss DC-2 Dimension C",[["Mode",0,0,["1","2","3","4"]]]],
  ["04000000","MOD","A-Chorus","",[["Depth",0,50,0,100],["Rate",1,0.5,0.1,10],["Tone",2,50,0,100],["Sync",3,0,["OFF","ON"]]]],
  ["04000011","MOD","Jet","",[["Depth",0,50,0,100],["Rate",1,0.5,0.1,10],["Pre Delay",2,50,0,100],["Feedback",3,50,0,100],["Sync",4,0,["OFF","ON"]]]],
  ["04000019","MOD","O-Phase","MXR M101 Phase 90",[["Rate",0,0.5,0.1,10],["Sync",1,0,["OFF","ON"]]]],
  ["0400001a","MOD","G-Phase","Boss PH-1 Phaser — BBD-based green phase pedal",[["Depth",0,50,0,100],["Rate",1,0.5,0.1,10],["Sync",2,0,["OFF","ON"]]]],
  ["0400001b","MOD","S-Phase","Electro-Harmonix Small Stone",[["Color",0,0,["Warm","Sharp"]],["Rate",1,0.5,0.1,10],["Sync",2,0,["OFF","ON"]]]],
  ["0400001f","MOD","M-Vibe","Voodoo Lab Micro Vibe",[["Depth",0,50,0,100],["Rate",1,0.5,0.1,10],["Sync",2,0,["OFF","ON"]]]],
  ["04000020","MOD","Vibe","Shin-Ei Uni-Vibe classic phase shifter (chorus)",[["Depth",0,50,0,100],["Rate",1,0.5,0.1,10],["Volume",2,50,0,100],["Mode",3,0,["Chorus","Vibrato"]],["Sync",4,0,["OFF","ON"]]]],
  ["04000021","MOD","O-Trem","Demeter TRM-1 Tremulator",[["Depth",0,50,0,100],["Rate",1,0.5,0.1,10],["Sync",2,0,["OFF","ON"]]]],
  ["04000026","MOD","Sine Trem","",[["Depth",0,50,0,100],["Rate",1,0.5,0.1,10],["Volume",2,50,0,100],["Sync",3,0,["OFF","ON"]]]],
  ["04000028","MOD","Bias Trem","",[["Depth",0,50,0,100],["Rate",1,0.5,0.1,10],["Volume",2,50,0,100],["Sync",3,0,["OFF","ON"]],["Bias",4,50,0,100]]],
  ["04000017","MOD","Vibrato","",[["Depth",0,50,0,100],["Rate",1,0.5,0.1,10],["Volume",2,50,0,100],["Sync",3,0,["OFF","ON"]]]],
  ["0b000000","DLY","Pure","",[["Mix",0,20,0,100],["Time",1,500,20,4000],["Feedback",2,50,0,100],["Sync",3,0,["OFF","ON"]],["Trail",4,0,["OFF","ON"]]]],
  ["0b000001","DLY","Analog","",[["Mix",0,20,0,100],["Time",1,500,20,4000],["Feedback",2,50,0,100],["Sync",3,0,["OFF","ON"]],["Trail",4,0,["OFF","ON"]]]],
  ["0b000002","DLY","Tape","Roland RE-201 Space Echo",[["Mix",0,20,0,100],["Time",1,500,20,4000],["Feedback",2,50,0,100],["Sync",3,0,["OFF","ON"]],["Trail",4,0,["OFF","ON"]]]],
  ["0b000005","DLY","Slapback","",[["Mix",0,20,0,100],["Time",1,150,20,300],["Feedback",2,50,0,100],["Sync",3,0,["OFF","ON"]]]],
  ["0b000004","DLY","Ping Pong","",[["Mix",0,20,0,100],["Time",1,500,20,4000],["Feedback",2,50,0,100],["Sync",3,0,["OFF","ON"]],["Trail",4,0,["OFF","ON"]]]],
  ["0b00000d","DLY","Sweet Echo","",[["Mix",0,20,0,100],["Time",1,500,20,4000],["Feedback",2,30,0,100],["Sync",3,0,["OFF","ON"]],["Trail",4,0,["OFF","ON"]]]],
  ["0b000012","DLY","999 Echo","Maxon AD900 Analog Delay",[["Mix",0,20,0,100],["Time",1,500,20,4000],["Feedback",2,30,0,100],["Sync",3,0,["OFF","ON"]],["Trail",4,0,["OFF","ON"]]]],
  ["0b000014","DLY","Vintage Rack","",[["Mix",0,20,0,100],["Time",1,500,20,4000],["Feedback",2,50,0,100],["Mod",3,50,0,100],["Tone",4,50,0,100],["Sync",5,0,["OFF","ON"]],["Trail",6,0,["OFF","ON"]]]],
  ["0c000000","RVB","Room","",[["Mix",0,30,0,100],["Pre Delay",1,50,0,100],["Decay",2,50,0,100],["Trail",3,0,["OFF","ON"]]]],
  ["0c000001","RVB","Hall","",[["Mix",0,30,0,100],["Pre Delay",1,50,0,100],["Decay",2,50,0,100],["Trail",3,0,["OFF","ON"]]]],
  ["0c000003","RVB","Plate","EMT 140 plate reverb",[["Mix",0,30,0,100],["Decay",1,50,0,100],["High Damp",2,50,0,100],["Trail",3,0,["OFF","ON"]]]],
  ["0c000004","RVB","Spring","Roland RE-201 Space Echo spring reverb",[["Mix",0,30,0,100],["Decay",1,50,0,100],["Tone",2,50,0,100],["Trail",3,0,["OFF","ON"]]]],
  ["0c000011","RVB","Amp Spring","",[["Mix",0,25,0,100],["Pre Delay",1,0,0,300],["Decay",2,50,0,100],["Low Damp",3,50,0,100],["Hi Damp",4,50,0,100],["Mod",5,50,0,100],["Trail",6,0,["OFF","ON"]]]],
  ["0c000009","RVB","Shimmer","",[["Mix",0,30,0,100],["Pre Delay",1,50,0,100],["Decay",2,50,0,100],["Lo End",3,0,-50,50],["Hi End",4,0,-50,50],["Trail",5,0,["OFF","ON"]]]],
  ["0c000002","RVB","Church","",[["Mix",0,30,0,100],["Pre Delay",1,50,0,100],["Decay",2,50,0,100],["Trail",3,0,["OFF","ON"]]]],
  ["0c00000b","RVB","Studio","",[["Mix",0,25,0,100],["Pre Delay",1,0,0,300],["Decay",2,50,0,100],["Low Damp",3,50,0,100],["Hi Damp",4,50,0,100],["Mod",5,50,0,100],["Trail",6,0,["OFF","ON"]]]],
];

const MUSTANG = [
  ["ACD_LargeOverdrive","STOMP","Overdrive",[["Gain","gain"],["Level","level"],["Bass","lowtone"],["Middle","midtone"],["Treble","hightone"]]],
  ["ACD_Greenbox","STOMP","Greenbox",[["Gain","gain"],["Tone","tone"],["Level","outputlevel"],["Mix","mix"]]],
  ["ACD_MythicDrive","STOMP","Mythic Drive",[["Gain","gain"],["Treble","treble"],["Output","output"]]],
  ["ACD_Blackbox","STOMP","Blackbox",[["Gain","gain"],["Tone","tone"],["Level","outputlevel"]]],
  ["ACD_VariFuzz","STOMP","Vari Fuzz",[["Gain","gain"],["Level","level"]]],
  ["ACD_BigFuzzGT","STOMP","Big fuzz",[["Gain","gain"],["Tone","tone"],["Level","outputlevel"]]],
  ["ACD_Octobot","STOMP","Octobot",[["Octave Down","octdown"],["Octave Up","octup"],["Level","level"]]],
  ["ACD_CompressorSimple","STOMP","Compressor",[]],
  ["ACD_Sustain","STOMP","Sustain",[["Sensitivity","sensitivity"],["Output","output"]]],
  ["ACD_MustangFiveBandEq1","STOMP","Five-band EQ",[["Low","low"],["Low Mid","lowmid"],["Middle","mid"],["High Mid","highmid"],["High","high"],["Gain","gain"]]],
  ["ACD_EcFilter","STOMP","Envelope filter",[["Level","level"],["Threshold","threshold"],["Damping","dampingcoef"]]],
  ["ACD_ChorusSine","MOD","Chorus",[["Rate","ratehz"],["Depth","depth"],["Level","wetlvl"]]],
  ["ACD_FlangerTriangle","MOD","Flanger",[["Rate","ratehz"],["Depth","depth"],["Phase","lrphase"],["Level","wetlvl"],["Feedback","fdbklvl"]]],
  ["ACD_PhaserFender","MOD","Phaser",[["Rate","ratehz"],["Depth","depth"],["Feedback","feedbacklvl"],["Level","wetlvl"]]],
  ["ACD_Vibratone","MOD","Vibratone",[["Rate","ratehz"],["Depth","depth"],["Level","wetlvl"],["Feedback","fdbklvl"]]],
  ["ACD_TremoloSine","MOD","Tremolo",[["Rate","ratehz"],["Level","wetlvl"]]],
  ["ACD_TremoloHarmonic","MOD","Harmonic tremolo",[["Rate","ratehz"],["Intensity","intensity"]]],
  ["ACD_BoilerPlateMono","DLY","Mono delay",[["Time","delaytime"],["Feedback","feedback"],["Mix","mix"]]],
  ["ACD_BoilerPlateTapeLite","DLY","Tape delay",[["Time","dlytime"],["Feedback","feedback"],["Level","wetlvl"],["Wow","wowlevel"]]],
  ["ACD_ModDelay","DLY","Mod Delay",[["Time","dlytime"],["Feedback","feedback"],["Mix","mix"],["Mod Rate","modratehz"],["Mod Depth","moddepth"]]],
  ["ACD_BoilerPlateReverse","DLY","Reverse delay",[["Time","time"],["Feedback","feedback"],["Level","level"],["Chase","chase"]]],
  ["ACD_FenderLargeHall","RVB","Large hall",[["Decay","decay"],["Dwell","dwell"],["Tone","tone"],["Level","wetlvl"]]],
  ["ACD_FenderSmallRoom","RVB","Small room",[["Decay","decay"],["Dwell","dwell"],["Tone","tone"],["Level","wetlvl"]]],
  ["ACD_Spring65","RVB","Spring reverb",[["Decay","decay"],["Dwell","dwell"],["Tone","tone"],["Level","wetlvl"]]],
  ["ACD_FenderLargeModulatedHall","RVB","Modulated hall",[["Decay","decay"],["Dwell","dwell"],["Tone","tone"],["Level","wetlvl"],["Depth","depth"],["Rate","ratehz"]]],
  ["ACD_Champ57GT","AMP","'57 Champ",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Deluxe57GT","AMP","'57 Deluxe",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Twin57GT","AMP","'57 Twin",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Bassman59GT","AMP","'59 Bassman",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Princeton65GT","AMP","'65 Princeton",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Deluxe65GT","AMP","'65 Deluxe",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Twin65GT","AMP","'65 Twin",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Bassbreaker15GT","AMP","Bassbreaker 15 — low gain",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Bassbreaker15MedGT","AMP","Bassbreaker 15 — medium gain",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Bassbreaker15HighGT","AMP","Bassbreaker 15 — high gain",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_ExcelsiorGT","AMP","Excelsior",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_SuperSonicGT","AMP","Super Sonic",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Ac30TbGT","AMP","British AC30",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Plexi87GT","AMP","British Plexi",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Jcm800GT","AMP","British 800",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Rect2GT","AMP","Rectifier",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Or120GT","AMP","British OR120",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_DR103GT","AMP","British DR103",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_BE100GT","AMP","BE100",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_Evh3GT","AMP","5150-style high gain",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_SilvertoneGT","AMP","Silvertone",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_UberschallGT","AMP","Uberschall",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_LinearGainGT","AMP","Clean preamp",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_StudioTubePreampGT","AMP","Tube preamp",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
  ["ACD_AcousticSimGT","AMP","Acoustic simulator",[["Gain","gain"],["Gain 2","gain2"],["Volume","volume"],["Treble","treb"],["Middle","mid"],["Bass","bass"],["Presence","presence"],["Master","mastervolume"]]],
];
// CATALOG END

const MUSTANG_SLOTS = ['STOMP', 'MOD', 'AMP', 'DLY', 'RVB'];
const GP200_SLOTS = ['PRE', 'WAH', 'DST', 'AMP', 'NR', 'CAB', 'EQ', 'MOD', 'DLY', 'RVB'];
// Sync and Trail stay at the unit's defaults, so Gemini doesn't see them.
const SKIP = /sync|trail/i;

function catalog() {
  const mu = MUSTANG_SLOTS.map((slot) => `${slot}:\n` + MUSTANG.filter((m) => m[1] === slot)
    .map(([id, , name, knobs]) => `  ${id} | ${name} | ${knobs.map((k) => k[0]).join(', ') || '(none: leave params empty)'}`).join('\n')).join('\n');
  const param = (p) => (Array.isArray(p[3]) ? `${p[0]} ${p[3].join('/')}` : p[3] === 0 && p[4] === 100 ? p[0] : `${p[0]} ${p[3]}..${p[4]}`);
  const gp = GP200_SLOTS.map((slot) => `${slot}:\n` + GP200.filter((m) => m[1] === slot)
    .map(([id, , name, based, params]) => `  ${id} | ${name}${based ? ` (${based})` : ''} | ${params.filter((p) => !SKIP.test(p[0])).map(param).join(', ')}`)
    .join('\n')).join('\n');
  return `FENDER MUSTANG MICRO PLUS
- Headphone amp that plugs into the guitar's jack. Every preset has exactly five positions in this order: STOMP, MOD, AMP, DLY, RVB. Each holds one model from its list or stays empty.
- Knob values on 0-10, except Rate in Hz (0.1-10), Time in ms (30-1500) and the Five-band EQ bands in dB (-12 to 12). Not every amp has Gain 2, Presence or Master.
Models per position (id | name | knobs):
${mu}

VALETON GP-200
- Multi-effects with modules PRE, WAH, DST, AMP, NR, CAB, EQ, MOD, DLY, RVB, each holding one model.
- Values 0-100 unless a range is listed. Delay Time is in ms, Rate in Hz, EQ bands from -50 to 50.
Models per module (id | name (original gear) | parameters):
${gp}`;
}
const DEVICES = catalog();

const BLOCK = {
  type: 'object',
  properties: {
    slot: { type: 'string' },
    id: { type: 'string' },
    model: { type: 'string' },
    basedOn: { type: 'string' },
    params: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, value: { type: 'string' }, max: { type: 'number' } },
        required: ['name', 'value'],
      },
    },
    note: { type: 'string' },
  },
  required: ['slot', 'id', 'model', 'basedOn', 'params'],
};

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    reference: { type: 'string' },
    guitar: { type: 'string' },
    mustang: { type: 'object', properties: { blocks: { type: 'array', items: BLOCK }, notes: { type: 'string' } }, required: ['blocks'] },
    gp200: { type: 'object', properties: { chain: { type: 'array', items: BLOCK }, notes: { type: 'string' } }, required: ['chain'] },
    tips: { type: 'array', items: { type: 'string' } },
  },
  required: ['title', 'summary', 'guitar', 'mustang', 'gp200', 'tips'],
};

// Listen: a clip of the record and a clip of the guitarist through the settings on screen, as
// 16 kHz mono WAV in base64 (~430 KB for 10 s). Gemini only answers with what to change; the page
// puts that in its Adjust field.
// Describing each clip on its own first makes the model actually compare them; without that it
// gave the same advice whichever way round the clips were.
const TONE = {
  type: 'object',
  properties: {
    distortion: { type: 'string', enum: ['clean', 'light crunch', 'crunch', 'heavy'] },
    brightness: { type: 'string', enum: ['dark', 'neutral', 'bright'] },
    mids: { type: 'string', enum: ['scooped', 'neutral', 'pushed'] },
    bass: { type: 'string', enum: ['thin', 'neutral', 'heavy'] },
    ambience: { type: 'string', enum: ['dry', 'some', 'a lot'] },
  },
  required: ['distortion', 'brightness', 'mids', 'bass', 'ambience'],
};
const LISTEN = { type: 'object', properties: { record: TONE, player: TONE, feedback: { type: 'string' } }, required: ['record', 'player', 'feedback'] };
// Tried Flash for this (Dec 2026): 25-35 s, a timeout, and no better at telling the clips apart.
const CLIP_MAX = 700000; // base64 characters, ~16 s
const clip = (v) => (typeof v === 'string' && v.length >= 2000 && v.length <= CLIP_MAX && v.startsWith('UklGR') && /^[A-Za-z0-9+/]+=*$/.test(v) ? v : '');

function listenInput(q, guitar, prev, original, mine) {
  return [
    { type: 'text', text: `Two short recordings of electric guitar. The first is from the record: "${q}". The second is a guitarist (${guitar}) playing along through these settings (JSON): ${prev}
Listen to each recording on its own and describe only its guitar tone in "record" and "player": how distorted, how bright, the mids, the bass, and how much reverb or delay. Ignore the notes and the playing, other instruments, the room and the microphone, and loudness.
Then, in "feedback", say what to change in the settings to take the player's tone to the record's: where "player" has more of something than "record", ask for less, and the other way round. Short instructions such as "less gain, more mids, a bit more reverb". At most 200 characters, in English, no markdown. If the two descriptions match, say they already sound alike.

Recording 1, the record:` },
    { type: 'audio', data: original, mime_type: 'audio/wav' },
    { type: 'text', text: 'Recording 2, the guitarist:' },
    { type: 'audio', data: mine, mime_type: 'audio/wav' },
  ];
}

function prompt(q, guitar, feedback = '', prev = '') {
  return `You are an experienced guitar tech. A guitarist wants to recreate this tone: "${q}".
Their guitar: ${guitar}.

Give settings for two devices. Facts about the devices (stick to them):
${DEVICES}

Rules:
- Pick every model from the lists above: copy its id into "id" and its name into "model", and put the block in that list's position. Never invent a model or an id. "basedOn": the original gear it models.
- Mustang: one block per position you use, slots "STOMP", "MOD", "AMP", "DLY", "RVB" in that order; AMP is always there. GP-200: only the modules you use, in chain order, slot = the module key; when there is an AMP there is always a CAB that suits it.
- "params": the knob or parameter names exactly as listed for that model. "value" is a plain number on the listed scale (Mustang 0-10, GP-200 0-100 unless listed otherwise), and "max" is the top of that scale; for Hz, ms and dB values put the number in "value" and leave out "max". A switch gets one of its listed options as "value".
- For each amp give at least Gain, Volume and that model's EQ knobs. Delay: time, feedback, mix. Reverb: decay and mix.
- "guitar": advice for the guitar itself (pickup, volume and tone knob, picking).
- If it's a song: say briefly in "reference" what was used on the recording, and be honest when that is uncertain. Otherwise leave "reference" empty.
- "tips": at most 4 short tips to finish the tone.
- Write in the language of the request (Dutch or English). Short and practical, no markdown.${feedback ? `

The guitarist already got these settings (JSON): ${prev}
They tried them and say: "${feedback}"
Give the whole answer again with the settings adjusted to that feedback. Keep what the feedback doesn't touch; change a model only when the feedback asks for a different sound. Start "summary" with what you changed. Answer in the language of the feedback.` : ''}`;
}

// The previous answer, cut down to what Gemini needs to adjust it. It comes from the page, so
// every field is checked and capped; only its own answer is affected by what's in it.
function previous(p) {
  if (!p || typeof p !== 'object') return '';
  const s = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');
  const blocks = (list) => (Array.isArray(list) ? list.slice(0, 12) : [])
    .filter((b) => b && typeof b === 'object')
    .map((b) => ({
      slot: s(b.slot, 8),
      id: s(b.id, 40),
      model: s(b.model, 60),
      params: (Array.isArray(b.params) ? b.params.slice(0, 12) : []).filter((x) => x && typeof x === 'object')
        .map((x) => ({ name: s(x.name, 24), value: s(x.value, 24), ...(Number.isFinite(x.max) ? { max: x.max } : {}) })),
    }));
  const out = { title: s(p.title, 120), mustang: blocks(p.mustang?.blocks), gp200: blocks(p.gp200?.chain) };
  return out.mustang.length || out.gp200.length ? JSON.stringify(out) : '';
}

const SYNTH_SHAPES = ['sine', 'triangle', 'saw', 'square', 'pulse', 'organ', 'formant'];

const SYNTH_VOICE = {
  voiceMode: ['poly', 'mono'],
  glide: [0, 2],
  velocity: [0, 1],
};

const SYNTH_FX = {
  drive: [0, 1],
  delayTime: [0.02, 1.5],
  delayFeedback: [0, 0.92],
  delayMix: [0, 1],
  reverbSize: [0.3, 8],
  reverbMix: [0, 1],
  volume: [0, 1],
};

const HARM_PARAMS = Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`h${i + 1}`, [0, 1]]));

export const SYNTHS = {
  sl1: {
    model: 'SL-1',
    name: 'Subtractive',
    role: 'Analog subtractive synth for leads, brass, pads, strings, synth bass, plucks, and classic 70s/80s analog tones',
    params: {
      osc1Wave: ['sawtooth', 'square', 'triangle', 'sine'],
      osc1Oct: [-2, 2],
      osc2Wave: ['sawtooth', 'square', 'triangle', 'sine'],
      osc2Oct: [-2, 2],
      osc2Semi: [-12, 12],
      osc2Fine: [-50, 50],
      osc1Level: [0, 1],
      osc2Level: [0, 1],
      noiseLevel: [0, 1],
      filterType: ['lowpass', 'highpass', 'bandpass'],
      filterSlope: ['12', '24'],
      cutoff: [30, 18000],
      resonance: [0, 1],
      envAmount: [-1, 1],
      keyTrack: [0, 1],
      fAttack: [0.001, 8],
      fDecay: [0.005, 8],
      fSustain: [0, 1],
      fRelease: [0.005, 10],
      aAttack: [0.001, 8],
      aDecay: [0.005, 8],
      aSustain: [0, 1],
      aRelease: [0.005, 10],
      lfoWave: ['sine', 'triangle', 'sawtooth', 'square'],
      lfoRate: [0.05, 25],
      lfoPitch: [0, 1],
      lfoFilter: [0, 1],
      lfoAmp: [0, 1],
      ...SYNTH_VOICE,
      ...SYNTH_FX,
    },
  },
  fm2: {
    model: 'FM-2',
    name: 'FM',
    role: '3-operator FM synth for DX7 electric pianos, glassy keys, bells, marimbas, FM slap bass, chimes, and metallic/percussive 80s tones',
    params: {
      algorithm: ['stack', 'parallel'],
      carWave: ['sine', 'triangle'],
      carOct: [-2, 2],
      m1Ratio: [0.5, 16],
      m1Fine: [-100, 100],
      m1Index: [0, 12],
      m2Ratio: [0.5, 16],
      m2Fine: [-100, 100],
      m2Index: [0, 12],
      mAttack: [0.001, 8],
      mDecay: [0.005, 8],
      mSustain: [0, 1],
      mRelease: [0.005, 10],
      aAttack: [0.001, 8],
      aDecay: [0.005, 8],
      aSustain: [0, 1],
      aRelease: [0.005, 10],
      velIndex: [0, 1],
      vibRate: [0.1, 12],
      vibDepth: [0, 1],
      ...SYNTH_VOICE,
      ...SYNTH_FX,
    },
  },
  ad3: {
    model: 'AD-3',
    name: 'Additive',
    role: "16-harmonic additive drawbar organ for Hammond B3, Vox Continental, Farfisa, gospel/rock/jazz organs (set octave: -1 so h1=16', h2=8', h3=5⅓', h4=4', h6=2⅔', h8=2', h10=1⅗', h12=1⅓', h16=1')",
    params: {
      ...HARM_PARAMS,
      octave: [-2, 2],
      tone: [300, 18000],
      chorus: [0, 1],
      percHarm: ['off', '2nd', '3rd'],
      percDecay: [0.05, 1.5],
      percLevel: [0, 1],
      rotary: ['off', 'slow', 'fast'],
      rotaryDepth: [0, 1],
      aAttack: [0.001, 8],
      aDecay: [0.005, 8],
      aSustain: [0, 1],
      aRelease: [0.005, 10],
      ...SYNTH_VOICE,
      ...SYNTH_FX,
    },
  },
  wt4: {
    model: 'WT-4',
    name: 'Wavetable',
    role: 'Dual-waveform morphing wavetable synth for evolving, digital, crystalline, airy, vocal/formant, and modern textured pads or leads',
    params: {
      waveA: 'wave',
      waveB: 'wave',
      octave: [-2, 2],
      detune: [-50, 50],
      morph: [0, 1],
      morphEnv: [-1, 1],
      morphLfoRate: [0.05, 15],
      morphLfoDepth: [0, 0.5],
      mAttack: [0.001, 8],
      mDecay: [0.005, 8],
      mSustain: [0, 1],
      mRelease: [0.005, 10],
      cutoff: [60, 18000],
      resonance: [0, 1],
      aAttack: [0.001, 8],
      aDecay: [0.005, 8],
      aSustain: [0, 1],
      aRelease: [0.005, 10],
      ...SYNTH_VOICE,
      ...SYNTH_FX,
    },
  },
  dr5: {
    model: 'DR-5',
    name: 'Drums',
    role: 'ONLY when the user specifically asks for drums, a drum machine, a beat, or a drum kit (808/909/electronic kit)',
    params: {
      kickTune: [30, 110],
      kickPunch: [0, 1],
      kickDecay: [0.08, 2],
      kickLevel: [0, 1],
      snareTune: [120, 400],
      snareSnappy: [0, 1],
      snareDecay: [0.05, 0.8],
      snareLevel: [0, 1],
      clapTone: [600, 3000],
      clapDecay: [0.05, 1],
      clapLevel: [0, 1],
      tomTune: [60, 250],
      tomDecay: [0.08, 1.5],
      tomLevel: [0, 1],
      hatTone: [4000, 14000],
      hatDecayC: [0.02, 0.25],
      hatDecayO: [0.1, 1.5],
      hatLevel: [0, 1],
      cymDecay: [0.4, 4],
      cymLevel: [0, 1],
      percTune: [0.6, 1.6],
      rimLevel: [0, 1],
      cowLevel: [0, 1],
      shakerLevel: [0, 1],
      ...SYNTH_FX,
    },
  },
  vc6: {
    model: 'VC-6',
    name: 'Vocoder',
    role: 'ONLY when the user specifically asks for a vocoder or robot/talk-box voice sound',
    params: {
      saw: [0, 1],
      detune: [0, 40],
      sub: [0, 1],
      noise: [0, 1],
      sibilance: [0, 1],
      bands: ['8', '16', '32'],
      formant: [-12, 12],
      width: [0.5, 2],
      response: [0.003, 0.25],
      presence: [0, 1],
      inputGain: [0.25, 8],
      talkRate: [0.1, 6],
      aAttack: [0.001, 8],
      aDecay: [0.005, 8],
      aSustain: [0, 1],
      aRelease: [0.005, 10],
      ...SYNTH_VOICE,
      ...SYNTH_FX,
    },
  },
};

const SYNTH_SCHEMA = {
  type: 'object',
  properties: {
    original: { type: 'string' },
    synth: { type: 'string', enum: Object.keys(SYNTHS) },
    name: { type: 'string' },
    note: { type: 'string' },
    params: {
      type: 'array',
      items: {
        type: 'object',
        properties: { key: { type: 'string' }, value: { type: 'string' } },
        required: ['key', 'value'],
      },
    },
  },
  required: ['original', 'synth', 'name', 'note', 'params'],
};

function synthCatalog(locked) {
  const ids = locked ? [locked] : Object.keys(SYNTHS);
  return ids.map((id) => {
    const s = SYNTHS[id];
    const params = Object.entries(s.params).map(([k, spec]) => {
      if (spec === 'wave') return `${k}: one of ${SYNTH_SHAPES.join('|')}`;
      if (typeof spec[0] === 'string') return `${k}: one of ${spec.join('|')}`;
      return `${k}: ${spec[0]}..${spec[1]}`;
    }).join(', ');
    return `${id} (${s.model} ${s.name}) — ${s.role}\n  params: ${params}`;
  }).join('\n');
}

function synthPrompt(q, locked, { track = null, hasAudio = false, wiki = '', feedback = '', prev = null } = {}) {
  const pickRule = locked
    ? `You MUST use synth "${locked}" and translate the requested tone as closely as possible onto its parameters.`
    : 'Pick the single best-fitting synth id from the list below for the iconic sound of the request. Use dr5 only for drums/beats and vc6 only for vocoder/robot voice.';
  const intro = feedback && prev
    ? `You are an expert synthesizer programmer adjusting an existing patch for: "${q}".
Current patch on ${SYNTHS[prev.synth].model} ("${prev.name}"): ${JSON.stringify(prev.patch)}
The player tried it and wants this adjustment: "${feedback}"
Keep "synth" as "${prev.synth}". Return the FULL adjusted parameter list for "${prev.synth}", keeping parameters the adjustment does not touch and cleanly dialing the requested tweak.`
    : `You are an expert synthesizer programmer. Recreate the signature synth, keyboard, organ, or drum sound for: "${q}".${hasAudio ? '\n\nAn audio clip of the actual recording is attached. LISTEN CAREFULLY to the synth/keyboard/organ/drum sound you actually hear in the clip — waveforms, octave layering, brightness/filter cutoff, attack/decay/sustain/release, vibrato/tremolo/LFO movement, and dry vs wet reverb/delay — and program Synth Lab to match what you hear rather than guessing.' : ''}${track ? `\nResolved track metadata: "${track.artist} — ${track.title}" (album: ${track.album}).` : ''}${wiki ? `\nReference notes (from Wikipedia — use only if relevant to this track): ${wiki}` : ''}

STEP 1 — IDENTIFY THE REAL RECORDING FIRST:
Identify the actual song, artist, album, release era, original synthesizers/keyboards used on the recording, and how its signature sound is programmed (oscillator waveforms, octave layering, pulse/square vs sawtooth, filter cutoff/envelope, LFO modulation/tremolo, envelope shape, dry vs wet effects).
Handle non-English or romanized titles (e.g. Japanese city pop, French, German, Dutch) carefully by recognizing the real recording — do NOT invent a generic patch from the literal translation of words in the title.`;
  return `${intro}

STEP 2 — PICK THE BEST SYNTH:
${pickRule}

Available synth${locked ? '' : 's'} and exact parameter keys/bounds:
${synthCatalog(locked)}

STEP 3 — DIAL CALIBRATED PARAMETERS FOR THIS EXACT ENGINE:
Output "original" FIRST: one plain line naming the real artist/track/year, original instrument, and exact synthesis recipe you found (at most 140 chars).
Then fill "synth", "name" (<=24 chars, plain text), "note" (<=80 chars, plain-English summary of how this patch matches the song, no markdown), and "params" (array of { "key", "value" } using ONLY exact keys for the chosen synth: numeric values as plain decimal strings inside [min, max]; selects as exact option strings; waveA/waveB on wt4 as one of ${SYNTH_SHAPES.join(', ')}).

CRITICAL DSP CALIBRATION (follow closely — this Web Audio engine reacts strongly):
- SL-1 (subtractive):
  - osc2Semi MUST be 0 unless the song genuinely uses a fifth/interval harmony lead (almost always mono). For polyphonic chords, brass, pads, or strings, NEVER set osc2Semi to 7 — use osc2Fine (4..14 cents) for unison detune and osc2Oct (-1, 0, 1) for octave layering.
  - envAmount scales by 6000 cents (±5 octaves!). With envAmount=0.5, the peak cutoff is ~5.6× the base cutoff. So:
    - Warm analog brass (OB-Xa, Prophet): cutoff 500..1100, envAmount 0.35..0.55, filterSlope "12", osc2Fine 8..12.
    - Warm pads/strings: cutoff 700..1400, envAmount 0.1..0.25, aAttack 0.4..1.2.
    - Square/pulse leads (ARP Odyssey, Minimoog, Korg mono): osc1Wave "square", osc2Wave "square" or "triangle", osc2Oct 1 or 0, osc2Semi 0, cutoff 1200..2800, envAmount 0.1..0.3, voiceMode "mono", glide 0.03..0.08.
    - Bass: osc1Oct -1, cutoff 200..700, envAmount 0.4..0.75, voiceMode "mono", reverbMix 0, delayMix 0.
  - lfoPitch is quadratic (up to 1200 cents): 0.07..0.13 = natural vibrato (6..20 cents). NEVER set lfoPitch > 0.2 unless making a siren/FX.
  - When a sound has rhythmic pulsing or tremolo, set lfoWave ("triangle" or "sine"), lfoRate (2..8 Hz), and lfoAmp or lfoFilter (0.25..0.7).
- FM-2 (3-op FM):
  - m1Index/m2Index are FM index radians: 0.4..1.5 warm/woody, 2.0..4.5 DX7 e-piano/brass/bell/bass, >6 harsh metallic/gong.
  - Harmonic ratios (0.5, 1, 2, 3, 4, 7, 14) stay in tune; 1.5 and 3.5 are bell-like.
- AD-3 (additive/drawbar organ):
  - With octave: -1, h1=16', h2=8', h3=5⅓', h4=4', h6=2⅔', h8=2', h10=1⅗', h12=1⅓', h16=1'.
  - Combo organs (Vox Continental, Farfisa): bright tone 7000..13000, rotary "off", chorus 0.2..0.45, crisp aAttack 0.004, aRelease 0.05.
  - Hammond B3: octave -1, percHarm "2nd" or "3rd", rotary "slow" or "fast".
- Effects discipline (ALL synths):
  - Default drive: 0 and delayMix: 0. Only raise drive if the recording is genuinely gritty/overdriven; only raise delayMix if there is audible echo/delay.
  - Keep reverbMix restrained: 0 for dry bass/drums/funk, 0.1..0.25 for normal studio mixes, 0.3..0.45 only for lush/ambient spaces.
  - Keep volume between 0.75 and 0.85, and ensure oscillator/harmonic levels and ADSR times produce a clear, audible patch.

Calibrated reference patches (match this style and scale):
- Analog brass (sl1): osc1Wave=sawtooth, osc2Wave=sawtooth, osc2Semi=0, osc2Fine=9, osc1Level=0.85, osc2Level=0.75, filterSlope=12, cutoff=650, resonance=0.15, envAmount=0.55, fAttack=0.04, fDecay=0.45, fSustain=0.35, aAttack=0.02, aSustain=0.8, aRelease=0.25, drive=0, delayMix=0, reverbMix=0.18
- 70s square/pulse mono lead (sl1): osc1Wave=square, osc2Wave=triangle, osc2Oct=1, osc2Semi=0, osc2Fine=4, osc1Level=0.65, osc2Level=0.45, cutoff=1600, resonance=0.15, envAmount=0.2, keyTrack=0.6, aAttack=0.02, aDecay=0.6, aSustain=0.7, aRelease=0.4, lfoWave=sine, lfoRate=5.2, lfoPitch=0.1, voiceMode=mono, glide=0.06, drive=0, delayMix=0.22, delayTime=0.4, reverbMix=0.28
- DX7 electric piano (fm2): algorithm=parallel, m1Ratio=1, m1Index=2.2, m2Ratio=14, m2Index=1.1, mAttack=0.001, mDecay=0.5, mSustain=0.08, aAttack=0.002, aDecay=2.5, aSustain=0.25, aRelease=0.45, velIndex=0.85, drive=0, delayMix=0, reverbMix=0.2
- Hammond organ (ad3): octave=-1, h1=1, h2=1, h3=1, h4=0.7, percHarm=3rd, percDecay=0.2, percLevel=0.7, rotary=slow, rotaryDepth=0.5, drive=0, delayMix=0, reverbMix=0.15`;
}

function cleanSynth(raw, locked) {
  const id = locked || (raw && typeof raw.synth === 'string' && raw.synth in SYNTHS ? raw.synth : '');
  if (!id) throw new Error('Gemini returned unknown synth');
  const specs = SYNTHS[id].params;
  const patch = {};
  const list = Array.isArray(raw?.params) ? raw.params.slice(0, 60) : [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const k = typeof item.key === 'string' ? item.key.trim() : '';
    if (!(k in specs)) continue;
    const spec = specs[k];
    const v = item.value;
    if (spec === 'wave') {
      if (typeof v === 'string' && SYNTH_SHAPES.includes(v.trim())) patch[k] = v.trim();
    } else if (typeof spec[0] === 'string') {
      const sv = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
      if (spec.includes(sv)) patch[k] = sv;
    } else {
      const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.trim()) : NaN;
      if (Number.isFinite(n)) patch[k] = Math.min(spec[1], Math.max(spec[0], n));
    }
  }
  const cleanText = (val, max, fallback = '') => {
    const t = typeof val === 'string' ? val.trim().replace(/\s+/g, ' ') : '';
    if (!t) return fallback;
    if (t.length <= max) return t;
    const cut = t.slice(0, max);
    return cut.replace(/\s+\S*$/, '').trim() || cut;
  };
  const note = cleanText(raw?.note, 120, '') || cleanText(raw?.original, 120, '');
  return {
    synth: id,
    name: cleanText(raw?.name, 28, 'Matched patch'),
    note,
    patch,
  };
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return json({ error: 'method' }, 405, cors);
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'origin' }, 403, cors);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'input' }, 400, cors);
    }
    const q = typeof body.q === 'string' ? body.q.trim().replace(/\s+/g, ' ') : '';

    if (new URL(request.url).pathname === '/synth') {
      const locked = typeof body.synth === 'string' ? body.synth.trim() : '';
      const feedback = typeof body.feedback === 'string' ? body.feedback.trim().replace(/\s+/g, ' ') : '';
      const prev = feedback ? previousSynth(body.prev) : null;
      if (q.length < 2 || q.length > 200 || (locked && !(locked in SYNTHS))) return json({ error: 'input' }, 400, cors);
      if (feedback && (!prev || feedback.length < 2 || feedback.length > 200)) return json({ error: 'input' }, 400, cors);

      const targetSynth = feedback ? prev.synth : locked;
      const cache = caches.default;
      const key = feedback
        ? new Request(`https://tone.internal/synth/v4/adj/${await hash(`${targetSynth}|${q.toLowerCase()}|${feedback.toLowerCase()}|${JSON.stringify(prev.patch)}`)}`)
        : new Request(`https://tone.internal/synth/v4/${await hash(`${locked}|${q.toLowerCase()}`)}`);
      const hit = await cache.match(key);
      if (hit) return json(await hit.json(), 200, cors);

      let data;
      try {
        let input;
        let thinking = 'medium';
        if (feedback) {
          input = synthPrompt(q, targetSynth, { feedback, prev });
          thinking = 'low';
        } else {
          const info = await lookupSong(q);
          const promptText = synthPrompt(q, targetSynth, { track: info.track, hasAudio: Boolean(info.audio), wiki: info.wiki });
          input = info.audio
            ? [{ type: 'text', text: promptText }, { type: 'audio', data: info.audio, mime_type: 'audio/mp3' }]
            : promptText;
        }
        data = cleanSynth(await ask(env, input, SYNTH_SCHEMA, { thinking, models: SYNTH_MODELS }), targetSynth);
      } catch (err) {
        const msg = String(err.message || err);
        const status = /\b429\b/.test(msg) ? 429 : 502;
        return json({ error: status === 429 ? 'quota' : 'upstream', detail: msg.slice(0, 160) }, status, cors);
      }

      const stored = new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${CACHE_DAYS * 86400}` },
      });
      ctx.waitUntil(cache.put(key, stored));
      return json(data, 200, cors);
    }

    const g = typeof body.guitar === 'string' ? body.guitar : '';
    if (q.length < 2 || q.length > 200 || !(g in GUITARS)) return json({ error: 'input' }, 400, cors);
    // Optional: feedback on an earlier answer, sent back with it.
    const fb = typeof body.feedback === 'string' ? body.feedback.trim().replace(/\s+/g, ' ') : '';
    const prev = fb ? previous(body.prev) : '';
    if (fb && (fb.length < 2 || fb.length > 200 || !prev)) return json({ error: 'input' }, 400, cors);

    // Listen: compare two recordings and answer with feedback only. Not cached.
    if (body.listen) {
      const prevL = previous(body.prev);
      const original = clip(body.listen.original);
      const mine = clip(body.listen.mine);
      if (!prevL || !original || !mine) return json({ error: 'input' }, 400, cors);
      try {
        const out = await ask(env, listenInput(q, GUITARS[g], prevL, original, mine), LISTEN);
        const feedback = typeof out.feedback === 'string' ? out.feedback.trim().replace(/\s+/g, ' ').slice(0, 200) : '';
        if (!feedback) throw new Error('Gemini returned no feedback');
        return json({ feedback }, 200, cors);
      } catch (err) {
        const msg = String(err.message || err);
        const status = /\b429\b/.test(msg) ? 429 : 502;
        return json({ error: status === 429 ? 'quota' : 'upstream', detail: msg.slice(0, 160) }, status, cors);
      }
    }

    const cache = caches.default;
    const key = new Request(`https://tone.internal/v2/${await hash(`${g}|${q.toLowerCase()}|${fb.toLowerCase()}|${prev}`)}`);
    const hit = await cache.match(key);
    if (hit) return json(await hit.json(), 200, cors);

    let data;
    try {
      data = await ask(env, prompt(q, GUITARS[g], fb, prev));
    } catch (err) {
      const msg = String(err.message || err);
      const status = /\b429\b/.test(msg) ? 429 : 502;
      return json({ error: status === 429 ? 'quota' : 'upstream', detail: msg.slice(0, 160) }, status, cors);
    }

    const stored = new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${CACHE_DAYS * 86400}` },
    });
    ctx.waitUntil(cache.put(key, stored));
    return json(data, 200, cors);
  },
};

async function ask(env, input, schema = SCHEMA, { thinking = 'low', models: modelList = MODELS } = {}) {
  const candidates = [...new Set(env.GEMINI_MODEL ? [env.GEMINI_MODEL, ...modelList] : modelList)];
  let res;
  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    res = await fetch(API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
        'Api-Revision': '2026-05-20',
      },
      body: JSON.stringify({
        model,
        input,
        store: false,
        generation_config: { thinking_level: thinking },
        response_format: { type: 'text', mime_type: 'application/json', schema },
      }),
    });
    if ((res.status === 503 || res.status === 404 || res.status === 429) && i < candidates.length - 1) continue;
    break;
  }
  if (!res.ok) throw new Error(`Gemini ${res.status} ${(await res.text()).slice(0, 120)}`);
  const out = await res.json();
  if (out.status !== 'completed') throw new Error(`Gemini status ${out.status}`);
  const outputs = (out.steps || [])
    .filter((s) => s && s.type === 'model_output')
    .map((s) => (s.content || []).filter((c) => c && c.type === 'text').map((c) => c.text).join(''))
    .filter((t) => t.trim());
  const text = outputs[outputs.length - 1] || '';
  // Models sometimes wrap JSON in a code fence even in JSON mode.
  const data = JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ''));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Gemini returned no object');
  return data;
}

async function hash(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function corsHeaders(origin) {
  const headers = { Vary: 'Origin' };
  if (ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

function json(body, status, extra) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });
}
