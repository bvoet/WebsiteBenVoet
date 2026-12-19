// Transpose utilities for the songbooks' chord charts (js/songbook.js).

const NOTE_TO_SEMI = {
  'C': 0, 'B#': 0,
  'C#': 1, 'Db': 1,
  'D': 2,
  'D#': 3, 'Eb': 3,
  'E': 4, 'Fb': 4,
  'F': 5, 'E#': 5,
  'F#': 6, 'Gb': 6,
  'G': 7,
  'G#': 8, 'Ab': 8,
  'A': 9,
  'A#': 10, 'Bb': 10,
  'B': 11, 'Cb': 11,
};

const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_SCALE  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

// Supports standard chords, slash extensions (Dm7/add2, C6/9), optional uppercase/lowercase slash bass (C/e, D/f#),
// and standalone walking bass tokens (/b, /e, /f#).
const CHORD_TOKEN_REGEX = /^([A-G][#b]?)((?:maj|min|m|M|dim|aug|sus|add|°|ø|\+)?(?:[0-9]{1,2})?(?:(?:maj|sus|add|b|#|\+|-)[0-9]{1,2})*(?:\/(?:add|sus|maj)?[0-9]{1,2})*)(?:\/([A-Ga-g][#b]?))?$/;
const WALK_BASS_REGEX = /^\/([A-Ga-g][#b]?)$/;

function normNote(n) {
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : '';
}

function formatBass(note, wasLower) {
  return wasLower ? note.charAt(0).toLowerCase() + note.slice(1) : note;
}

// Splits a token like "(Am7)," into ["(", "Am7", "),"].
export function splitChordToken(token) {
  const m = token.match(/^([(\[]*)(.*?)([)\],.]*)$/);
  return m ? [m[1], m[2], m[3]] : ['', token, ''];
}

export function isChord(token) {
  const t = token.trim();
  return CHORD_TOKEN_REGEX.test(t) || WALK_BASS_REGEX.test(t);
}

export function transposeChord(chordStr, delta, preferFlat = false) {
  if (delta === 0) return chordStr;
  const scale = preferFlat ? FLAT_SCALE : SHARP_SCALE;

  const wm = chordStr.match(WALK_BASS_REGEX);
  if (wm) {
    const raw = wm[1];
    const wasLower = raw.charAt(0) === raw.charAt(0).toLowerCase();
    const key = normNote(raw);
    if (!(key in NOTE_TO_SEMI)) return chordStr;
    const semi = (NOTE_TO_SEMI[key] + delta + 120) % 12;
    return '/' + formatBass(scale[semi], wasLower);
  }

  const m = chordStr.match(CHORD_TOKEN_REGEX);
  if (!m) return chordStr;

  const [, root, quality = '', bass] = m;
  if (!(root in NOTE_TO_SEMI)) return chordStr;

  const rootSemi = (NOTE_TO_SEMI[root] + delta + 120) % 12;
  const newRoot = scale[rootSemi];

  let newBass = '';
  if (bass) {
    const wasLower = bass.charAt(0) === bass.charAt(0).toLowerCase();
    const bassKey = normNote(bass);
    if (bassKey in NOTE_TO_SEMI) {
      const bassSemi = (NOTE_TO_SEMI[bassKey] + delta + 120) % 12;
      newBass = '/' + formatBass(scale[bassSemi], wasLower);
    }
  }

  return `${newRoot}${quality}${newBass}`;
}

/**
 * Checks if a line is predominantly chords (or intro chords).
 */
export function isChordLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (/^===\s*.*\s*===$/.test(trimmed)) return false;
  if (/^(TUNING|CAPO|SUBMITTED|TABBED|WRITTEN|NOTES|CHORDS):/i.test(trimmed)) return false;
  if (/^[eBGDAE]\|/i.test(trimmed)) return false; // Guitar tab string line

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;

  let chordCount = 0;
  for (const t of tokens) {
    const clean = splitChordToken(t)[1];
    if (isChord(clean) || clean === '.' || /^(INTRO|VERSE|CHORUS|BRIDGE|OUTRO|SOLO|RIFF):?$/i.test(clean) || /^(x[0-9]+|\(x[0-9]+\))$/i.test(clean)) {
      chordCount++;
    }
  }

  return (chordCount / tokens.length) >= 0.5;
}

/**
 * Transpose a chord line while maintaining column alignment.
 */
export function transposeChordLine(line, delta, preferFlat = false) {
  if (delta === 0) return line;

  const parts = line.split(/(\s+)/);
  let carry = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p) continue;
    if (/^\s+$/.test(p)) {
      if (carry > 0) {
        const keep = Math.max(1, p.length - carry);
        carry -= p.length - keep;
        parts[i] = ' '.repeat(keep);
      } else if (carry < 0) {
        parts[i] = p + ' '.repeat(-carry);
        carry = 0;
      }
      continue;
    }
    const [pre, core, post] = splitChordToken(p);
    if (core && isChord(core)) {
      const next = transposeChord(core, delta, preferFlat);
      carry += next.length - core.length;
      parts[i] = pre + next + post;
    }
  }
  return parts.join('');
}

/**
 * Transpose the entire song content text.
 */
export function transposeSongText(text, delta, preferFlat = false) {
  if (delta === 0) return text;
  const lines = text.split('\n');
  const transposed = lines.map((line) => {
    if (isChordLine(line)) {
      return transposeChordLine(line, delta, preferFlat);
    }
    const defMatch = line.match(/^([A-G][#b]?[a-zA-Z0-9/]*)\s*(:|\s+)([xX0-9A-Fa-f]{4,6}.*)$/);
    if (defMatch && isChord(defMatch[1])) {
      const newChord = transposeChord(defMatch[1], delta, preferFlat);
      return `${newChord}${defMatch[2]}${defMatch[3]}`;
    }
    return line;
  });
  return transposed.join('\n');
}
