// Drawings of the gear Ben plays, for the Collection page (js/collection.js).
// gearArt(row) picks the closest instrument for a gear row and returns it as an
// inline SVG string. Nothing from the row ends up in the markup, only the choice
// of drawing and the colour its finish names.
//
// Guitars are drawn in millimetres: x runs from the bridge saddles (0) to the nut
// (the scale length), y from the bass side (-) to the treble side (+), so frets,
// pickups and strings land where they do on the real one.

let uid = 0;

// ---- Small SVG helpers ----

const n1 = (v) => Math.round(v * 10) / 10;
const attrs = (o) => Object.entries(o).map(([k, v]) => ` ${k}="${v}"`).join('');
const path = (d, fill, more = {}) => `<path d="${d}" fill="${fill}"${attrs(more)}/>`;
const line = (d, stroke, w, more = {}) => path(d, 'none', { stroke, 'stroke-width': w, ...more });
const rect = (x, y, w, h, r, fill, more = {}) =>
  `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}"${r ? ` rx="${r}"` : ''} fill="${fill}"${attrs(more)}/>`;
const dot = (x, y, r, fill, more = {}) =>
  `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${fill}"${attrs(more)}/>`;
const range = (n) => Array.from({ length: n }, (_, i) => i);
const mirror = (half) => [...half, ...half.map(([x, y, c]) => (c ? [x, -y, c] : [x, -y])).reverse()];

// A closed outline through the points: smooth, except where a point ends in 1 (a corner).
function outline(pts) {
  const n = pts.length;
  const at = (i) => pts[(i + n) % n];
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const slope = (i) => {
    const [a, b, c] = [at(i - 1), at(i), at(i + 1)];
    const p = len(a, b);
    const q = len(b, c);
    return [0, 1].map((k) => ((b[k] - a[k]) / p * q + (c[k] - b[k]) / q * p) / (p + q));
  };
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const b = at(i + 1);
    if (a[2] && b[2]) { d += `L${b[0]} ${b[1]}`; continue; }
    const l = len(a, b) / 3;
    const chord = [0, 1].map((k) => (b[k] - a[k]) / 3 / l);
    const s = a[2] ? chord : slope(i);
    const e = b[2] ? chord : slope(i + 1);
    d += `C${[a[0] + s[0] * l, a[1] + s[1] * l, b[0] - e[0] * l, b[1] - e[1] * l, b[0], b[1]].map(n1).join(' ')}`;
  }
  return `${d}Z`;
}

// ---- Materials ----

const CHROME = '#c9cace';
const CHROME_LO = '#8e8f95';
const CHROME_HI = '#ececef';
const CREAM = '#e9dfc0';
const BLACK = '#17171a';
const INK = '#0c0c0e';
const MAPLE = { neck: '#d9a45a', board: '#e0ae66', fret: '#8b6a3c', inlay: '#1d1712', edge: '#c48f48' };
const ROSEWOOD = { neck: '#5a2a1c', board: '#4a2d22', fret: '#b9b4ab', inlay: '#e4e1d6', edge: '#4a2d22' };

// First match wins, so "cherry sunburst" is a burst and "walnut" isn't "natural".
// A colour is [body, edge line]; a burst is [centre, middle, rim].
const FINISHES = [
  [/silver\s*burst/, ['#b9bac0', '#7c7d83', '#1c1c1f']],
  [/blue\s*burst/, ['#4f86c6', '#2f568f', '#141d2e']],
  [/cherry\s*(sun)?burst|heritage|iced?\s*tea|bourbon/, ['#dd9a3c', '#c2602a', '#6e1a18']],
  [/lemon|honey|amber\s*burst/, ['#e8b24a', '#d58f34', '#8d4a1c']],
  [/burst/, ['#d99a3e', '#8f3a18', '#1d1210']],
  [/gold/, ['#c9a14a', '#e2c47c']],
  [/walnut|mocha|brown|mahogany/, ['#6b412b', '#8a5a40']],
  [/cherry|wine|burgundy|crimson/, ['#8c1f24', '#b2403f']],
  [/orange/, ['#d8662a', '#ee8d56']],
  [/\bred\b|fiesta|dakota/, ['#c4302b', '#e25c52']],
  [/surf|sea\s*foam|mint|green|sage|olive/, ['#7fa08a', '#a6c2ae']],
  [/teal|turquoise|aqua/, ['#3d8f94', '#6fb6b9']],
  [/sonic|daphne|ice\s*blue/, ['#9dbccb', '#c3d8e2']],
  [/blue|navy|pelham/, ['#2f568f', '#5a81b8']],
  [/purple|violet/, ['#5d4486', '#8069ab']],
  [/pink|\brose\b/, ['#dda3a4', '#eec5c5']],
  [/natural|\bash\b|butterscotch|blonde|maple|spruce/, ['#d3a05c', '#e6bf85']],
  [/yellow|\btv\b/, ['#dcb757', '#eed28a']],
  [/white|cream|ivory|pearl|alpine/, ['#e6e2d6', '#f7f5ee']],
  [/silver|gr[ae]y|pewter|platinum|inca/, ['#9a9ba1', '#bfc0c6']],
  [/black|ebony|noir/, ['#1f1f22', '#55555b']],
];

// Unknown stays a neutral graphite: no invented colours.
const GRAPHITE = ['#4b4b4e', '#7c7c81'];

function paint(finish, id, fallback = GRAPHITE, [cx, cy, rx, ry] = [0, 0, 1, 1]) {
  const words = String(finish || '').toLowerCase();
  const hit = words && FINISHES.find(([re]) => re.test(words));
  const c = hit ? hit[1] : fallback;
  if (c.length === 2) return { fill: c[0], edge: c[1], defs: '' };
  return {
    fill: `url(#${id}b)`,
    edge: c[2],
    rim: c[2],
    defs: `<radialGradient id="${id}b" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${n1(cx)} ${n1(cy)}) scale(${n1(rx)} ${n1(ry)})">${
      [[0, c[0]], [0.4, c[0]], [1, c[1]]].map(([o, s]) => `<stop offset="${o}" stop-color="${s}"/>`).join('')}</radialGradient>`,
  };
}

// The body's surface: a burst darkens towards the outline, anything else gets the
// roundover of its edge as one darker band.
function surface(d, colour, id) {
  const bands = colour.rim
    ? range(12).map((i) => line(d, colour.rim, 6 + i * 8, { opacity: i < 3 ? 0.42 : 0.2 }))
    : [line(d, '#000', 17, { opacity: 0.13 })];
  return `${path(d, colour.fill)}<g clip-path="url(#${id}c)">${bands.join('')}</g>`;
}

// Pearl: two tones of small facets, repeated.
const pearl = (id) => `<pattern id="${id}p" width="46" height="38" patternUnits="userSpaceOnUse">${
  rect(0, 0, 46, 38, 0, '#dcd9cf')}${
  path('M3 4l9-3 5 6-6 5zM24 2l8 3-2 8-9-3zM38 9l7 2-3 9-8-4zM6 20l8-2 3 8-9 4zM25 19l10 3-5 7-8-3zM36 28l8-1 1 7-9 2zM14 32l7-2 4 6-9 1z', '#e6e4dc')}${
  path('M14 11l6-1 3 7-8 2zM33 1l7 1-2 6-6 0zM1 13l5 1 1 6-6-1zM20 27l5 1-1 5-6-2zM37 21l6 1-1 5-7 0zM4 31l6 0 1 6-7-1z', '#d0cdc1')}</pattern>`;

// ---- Hardware ----

const bolt = (x, y, r = 1.7) => dot(x, y, r, CHROME_LO);

// A humbucker in its ring; `split` staggers the screws three and three, like the wide-range ones.
function humbucker(x, { w = 40, h = 70, ring = CREAM, cover = CHROME, screws = -1, split = false } = {}) {
  const posts = range(6).map((i) => {
    const side = split ? (i < 3 ? 1 : -1) : screws;
    return dot(x + side * w * 0.27, (i - 2.5) * (split ? 10.6 : 10.2), 1.9, CHROME_LO);
  }).join('');
  const frame = ring
    ? rect(x - w / 2 - 4, -h / 2 - 12, w + 8, h + 24, 2.5, ring, { stroke: ring === CREAM ? '#b3a783' : '#55555b', 'stroke-width': 0.9 })
      + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => bolt(x + a * (w / 2), b * (h / 2 + 7.5), 1.4)).join('')
    : bolt(x, -h / 2 - 4.5) + bolt(x, h / 2 + 4.5);
  return frame
    + rect(x - w / 2, -h / 2, w, h, 3, cover, { stroke: CHROME_LO, 'stroke-width': 0.9 })
    + rect(x - w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 1.5, CHROME_HI, { opacity: 0.45 })
    + posts;
}

function singleCoil(x, slant = 0, cover = '#efeee8') {
  return `<g transform="rotate(${slant} ${x} 0)">${rect(x - 9, -42, 18, 84, 9, cover, { stroke: '#a9a89f', 'stroke-width': 0.8 })}${
    range(6).map((i) => dot(x, (i - 2.5) * 10.4, 2.3, CHROME_LO)).join('')}</g>`;
}

const tuneOMatic = (x = 0) =>
  rect(x - 5.5, -43, 11, 86, 5.5, CHROME, { stroke: CHROME_LO, 'stroke-width': 0.8 })
  + dot(x, -37, 3.6, CHROME_LO) + dot(x, 37, 3.6, CHROME_LO)
  + range(6).map((i) => rect(x - 4, (i - 2.5) * 10.2 - 3, 8, 6, 0.8, CHROME_LO)).join('');

const stopbar = (x) =>
  rect(x - 7, -49, 14, 98, 7, CHROME, { stroke: CHROME_LO, 'stroke-width': 0.8 })
  + rect(x - 3.5, -36, 4.5, 72, 2, CHROME_HI)
  + dot(x, -42.5, 5, CHROME_LO) + dot(x, 42.5, 5, CHROME_LO);

// Saddles on a plate, for the Fenders. `tail` is how far the plate runs behind the saddles.
const plateBridge = (tail, front = 12, half = 36, n = 6) =>
  rect(-tail, -half, tail + front, half * 2, 2.5, CHROME, { stroke: CHROME_LO, 'stroke-width': 0.8 })
  + range(n).map((i) => {
    const pitch = (half * 2 - 7) / n;
    const y = (i - (n - 1) / 2) * pitch;
    return rect(-tail + 8, y - pitch * 0.42, tail - 3, pitch * 0.84, 1, CHROME_HI, { stroke: CHROME_LO, 'stroke-width': 0.7 })
      + line(`M${-tail + 2} ${n1(y)}h6`, CHROME_LO, 1.6);
  }).join('');

const knob = (x, y, fill, cap, r = 12.5) =>
  dot(x, y, r, fill) + dot(x, y, r * 0.66, cap) + line(`M${x} ${n1(y - r)}v${n1(r * 0.42)}`, cap, 1.6);
const metalKnob = (x, y, r = 10.5) => dot(x, y, r, CHROME_LO) + dot(x, y, r - 1.8, CHROME) + dot(x, y, r - 5, CHROME_HI);
const strapButton = (x, y, w = 7) => rect(x - w / 2, y - 5, w, 10, 2, CHROME_LO);
const fHole = (flip = 1) => {
  // Drawn along its own length, then laid at the angle of the body.
  const d = 'M-62 -4C-70 -13 -57 -20 -49 -14C-43 -9 -47 -1 -53 -2C-40 7 -21 -6 -4 -7L-1 -11L3 -7C24 -4 38 7 50 -1C46 -4 47 -12 54 -13C64 -14 68 -2 59 5C44 16 22 8 5 7L1 11L-3 7C-22 6 -44 18 -62 -4Z';
  return path(d, INK, { transform: `scale(1 ${flip})` });
};

// ---- Necks and strings ----

const LP_HEAD = mirror([[0, -21.5, 1], [13, -22.5], [27, -27], [37, -34], [44, -40, 1], [80, -35], [120, -33.5], [154, -37, 1], [162, -23], [168, -11], [166, 0]]).filter((p, i, a) => i !== a.length / 2);
const GIBSON_HEAD = mirror([[0, -21.5, 1], [14, -23], [27, -29], [38, -36, 1], [100, -40], [160, -45, 1], [168, -30], [166, -16], [168, -5], [166, 0]]).filter((p, i, a) => i !== a.length / 2);
const SLOPE_HEAD = mirror([[0, -21.5, 1], [10, -23], [18, -29, 1], [165, -36, 1]]);
const TELE_HEAD = [[0, -21, 1], [9, -21.5], [17, -25], [25, -30], [33, -30.5], [105, -13], [176, 5], [190, 13], [195, 25], [187, 36], [172, 38], [156, 33], [138, 35], [118, 43], [98, 47], [76, 44], [52, 34], [28, 25], [12, 21.5], [0, 21, 1]];
const STRAT_HEAD = [[0, -21, 1], [9, -21.5], [17, -25], [25, -30], [33, -30.5], [105, -13], [168, 3], [186, 16], [189, 38], [176, 55], [155, 59], [138, 51], [118, 45], [92, 42], [68, 43], [50, 51, 1], [38, 34], [22, 24], [10, 21.5], [0, 21, 1]];
const BASS_HEAD = [[0, -20, 1], [10, -21], [20, -28], [32, -36], [46, -36], [125, -20], [200, -3], [220, 9], [226, 28], [214, 46], [192, 50], [168, 43], [140, 45], [112, 52], [84, 55], [58, 49], [34, 32], [14, 21], [0, 20, 1]];

const keystone = (dir) => `M-2 ${-5 * dir}h4l1 ${11 * dir}h-6zM-4 ${6 * dir}h8l3.5 ${15 * dir}q-7.5 ${3.5 * dir} -15 0z`;
const oval = (dir) => `M-2 ${-5 * dir}h4v${12 * dir}h-4zM-8 ${13 * dir}a8 7 0 1 0 16 0a8 7 0 1 0 -16 0z`;

// Where the strings end: three a side, or a slanted row on the bass side.
const threeASide = (s, { from = 63, step = 31.5, v = 25, edge = 36, colour = '#d6d3a8', key = keystone } = {}) => ({
  // Outer strings go to the nearest posts.
  posts: range(6).map((i) => (i < 3 ? [s + from + step * i, -v] : [s + from + step * (5 - i), v])),
  keys: range(6).map((i) => [s + from + step * (i % 3), i < 3 ? -edge : edge, i < 3 ? -1 : 1]),
  colour, key,
});
const inLine = (s, n, { from = 38, step = 25.4, y = -15, drop = 6.1, edge = 14, colour = CHROME, scale = 1 } = {}) => ({
  posts: range(n).map((i) => [s + from + step * i, y + drop * i]),
  keys: range(n).map((i) => [s + from + step * i + 2, y + drop * i - edge, -1]),
  colour, key: oval, scale,
});

// On the headstock: the cover over the truss rod, or a Fender's bullet and string tree.
const rodCover = (s) => path(`M${s + 6} -5.5C${s + 16} -6 ${s + 18} -11 ${s + 27} -11Q${s + 34} -9 ${s + 38} 0Q${s + 34} 9 ${s + 27} 11C${s + 18} 11 ${s + 16} 6 ${s + 6} 5.5Z`, '#131315', { stroke: '#6e6e73', 'stroke-width': 1 });
const bullet = (s) => rect(s + 6, -3.6, 15, 7.2, 3.6, CHROME, { stroke: CHROME_LO, 'stroke-width': 0.7 });
const treeAndBullet = (s) => bullet(s) + rect(s + 80, 7, 5, 11, 2, CHROME, { stroke: CHROME_LO, 'stroke-width': 0.7 });

const fretAt = (s, n) => s * 2 ** (-n / 12);

function drawNeck({ scale: s, end, nut = 43, heel = 56, frets, wood, inlay = 'dot', bind, head, headFill, headEdge, tuners, trim, joint = end }) {
  const half = (x) => (nut + (heel - nut) * (s - x) / (s - end)) / 2;
  const slab = (x0, x1, pad) =>
    `M${n1(x0)} ${n1(-half(x0) - pad)}L${n1(x1)} ${n1(-half(x1) - pad)}V${n1(half(x1) + pad)}L${n1(x0)} ${n1(half(x0) + pad)}Z`;
  const headD = outline(head.map(([x, y, c]) => (c ? [x + s, y, c] : [x + s, y])));
  const marks = [3, 5, 7, 9, 12, 15, 17, 19, 21, 24].filter((n) => n <= frets).map((n) => {
    const a = fretAt(s, n);
    const b = fretAt(s, n - 1);
    const m = (a + b) / 2;
    if (inlay === 'dot') {
      const r = wood === MAPLE ? 3.2 : 3;
      return n % 12 ? dot(m, 0, r, wood.inlay) : dot(m, -half(m) * 0.5, r, wood.inlay) + dot(m, half(m) * 0.5, r, wood.inlay);
    }
    const w = (b - a) * 0.31;
    const h = half(m) * 0.72;
    return path(`M${n1(m - w * 0.72)} ${n1(-h)}H${n1(m + w * 0.72)}L${n1(m + w)} ${n1(h)}H${n1(m - w)}Z`, wood.inlay);
  }).join('');
  const wires = range(frets).map((i) => {
    const x = fretAt(s, i + 1);
    return `M${n1(x)} ${n1(-half(x))}V${n1(half(x))}`;
  }).join('');
  const keyScale = tuners.scale || 1;
  return tuners.keys.map(([x, y, dir]) =>
    path(tuners.key(dir), tuners.colour, { transform: `translate(${n1(x)} ${n1(y)}) scale(${keyScale})` })).join('')
    + path(slab(joint, s, bind ? 0 : 1.4), wood.neck)
    + path(headD, headFill, { stroke: headEdge, 'stroke-width': 1.6, 'stroke-linejoin': 'round' })
    + path(slab(end, s, 0), wood.board, bind ? { stroke: bind, 'stroke-width': 1.8 } : { stroke: wood.edge, 'stroke-width': 0.8 })
    + (trim ? trim(s) : '')
    + marks
    + line(wires, wood.fret, 1.5)
    + rect(s - 1, -nut / 2, 5, nut, 0.8, '#efeadb');
}

// Thick to thin, bass to treble: from the tail over the saddles and the nut to the posts.
function drawStrings({ scale: s, tuners, tail = 0, atBridge = 52, atNut = 35.5, gauges = [1.5, 1.3, 1.1, 0.9, 0.75, 0.65] }) {
  const n = gauges.length;
  return tuners.posts.map(([x, y], i) => {
    const f = i / (n - 1) - 0.5;
    return line(`M${tail} ${n1(f * atBridge)}H0L${s} ${n1(f * atNut)}L${n1(x)} ${n1(y)}`, i < n / 2 ? '#d2cdc2' : '#e6e6ea', gauges[i], { class: 'g__string' });
  }).join('') + tuners.posts.map(([x, y]) => dot(x, y, 5.6, CHROME) + dot(x, y, 2.6, CHROME_LO)).join('');
}

// ---- Bodies ----

const LP_BODY = [[259, -27, 1], [258, -49], [251, -73], [237, -97], [216, -114], [194, -121], [173, -119], [151, -112], [132, -102], [115, -96], [103, -94], [88, -97], [74, -106], [57, -122], [35, -140], [11, -155], [-16, -164], [-45, -167], [-72, -163], [-98, -153], [-125, -136], [-147, -112], [-164, -80], [-172, -44], [-174, 0], [-172, 44], [-164, 80], [-147, 112], [-125, 136], [-98, 153], [-72, 163], [-45, 167], [-16, 164], [11, 155], [35, 141], [57, 124], [74, 107], [88, 97], [103, 95], [115, 96], [129, 102], [146, 111], [163, 118], [182, 122], [199, 121], [209, 117], [211, 109], [206, 100], [198, 91], [191, 80], [188, 67], [191, 53], [201, 41], [214, 33], [228, 28, 1]];
const LP_GUARD = [[179, 24, 1], [181, 45], [174, 59], [156, 67], [129, 78], [90, 91], [62, 101], [30, 110], [20, 108], [16, 100], [19, 72], [23, 46, 1], [64, 46, 1], [64, 31, 1], [130, 31, 1], [130, 46, 1], [173, 46, 1], [173, 24, 1]];
const TELE_BODY = [[262, -25, 1], [251, -30], [247, -40], [252, -56], [261, -74], [265, -92], [262, -110], [252, -123], [235, -131], [216, -133], [193, -131], [170, -124], [148, -115], [125, -110], [102, -112], [80, -120], [57, -131], [31, -144], [2, -155], [-30, -160], [-63, -157], [-90, -145], [-109, -124], [-120, -97], [-126, -62], [-129, -23], [-129, 23], [-126, 62], [-120, 97], [-108, 124], [-89, 145], [-63, 157], [-30, 160], [2, 155], [31, 145], [57, 131], [83, 117], [106, 110], [125, 109], [148, 115], [170, 125], [193, 131], [216, 133], [238, 129], [253, 120], [259, 108], [255, 95], [243, 86], [225, 80], [209, 72], [197, 58], [193, 43], [197, 32], [209, 25, 1]];
const THINLINE_GUARD = [[234, -25, 1], [225, -39], [212, -52], [196, -63], [178, -70], [161, -68], [144, -60], [128, -53], [109, -49], [89, -52], [70, -59], [50, -63], [36, -60], [28, -50], [25, -30], [25, 0], [25, 28], [23, 45], [16, 60], [2, 71], [-17, 76], [-36, 78], [-50, 84], [-66, 99], [-77, 115], [-78, 129], [-69, 141], [-53, 147], [-27, 148], [-1, 143], [28, 132], [54, 120], [86, 106], [115, 103], [144, 108], [167, 117], [182, 120], [190, 113], [191, 96], [187, 77], [184, 58], [186, 41], [194, 25, 1]];
const TELE_GUARD = [[234, -25, 1], [230, -50], [219, -73], [202, -87], [183, -91], [163, -85], [140, -73], [116, -65], [92, -62], [72, -60], [64, -52, 1], [64, 52, 1], [82, 66], [106, 78], [132, 86], [156, 97], [174, 108], [186, 111], [192, 103], [191, 85], [186, 62], [186, 41], [194, 25, 1]];
const STRAT_BODY = [[245, -23, 1], [243, -44], [249, -66], [266, -82], [293, -90], [317, -93], [323, -101], [317, -113], [299, -126], [269, -133], [232, -131], [199, -120], [171, -108], [138, -103], [101, -111], [59, -130], [17, -145], [-25, -150], [-67, -140], [-100, -112], [-121, -65], [-129, 0], [-126, 54], [-114, 101], [-91, 137], [-58, 156], [-21, 160], [21, 151], [59, 130], [92, 111], [129, 103], [166, 112], [199, 128], [232, 135], [255, 125], [260, 109], [246, 93], [220, 78], [205, 56], [202, 38], [209, 25, 1]];
const STRAT_GUARD = [[221, -24, 1], [225, -38], [217, -50], [185, -45], [138, -48], [110, -54], [82, -68], [50, -72], [22, -65], [10, -50], [17, -40, 1], [24, -40, 1], [24, 42, 1], [15, 54], [6, 92], [-20, 118], [-33, 134], [-21, 143], [17, 136], [59, 115], [92, 99], [129, 93], [166, 104], [204, 118], [232, 118], [239, 107], [215, 88], [194, 66], [186, 42], [191, 25, 1]];
const SG_BODY = [[181, -25, 1], [166, -43], [166, -65], [178, -81], [201, -88], [222, -89, 1], [212, -105], [186, -122], [152, -134], [119, -134], [85, -125], [51, -114], [22, -114], [-2, -125], [-31, -145], [-60, -158], [-94, -163], [-127, -154], [-156, -131], [-177, -97], [-188, -53], [-190, 0], [-187, 47], [-176, 91], [-151, 129], [-122, 152], [-88, 163], [-52, 157], [-20, 138], [12, 117], [46, 110], [75, 119], [104, 129], [138, 131], [172, 121], [196, 105], [207, 90, 1], [191, 91], [175, 84], [165, 66], [165, 46], [179, 27, 1]];
const SG_GUARD = [[-21, -72, 1], [17, -65], [70, -63], [109, -69], [133, -84, 1], [136, -65], [148, -41], [167, -25, 1], [167, 25, 1], [149, 41], [136, 66], [140, 85], [157, 97, 1], [128, 108], [90, 107], [51, 95], [17, 92], [-5, 100], [-18, 109, 1], [-14, 70], [-10, 22], [-13, -26]];
const ES_BODY = mirror([[198, -29, 1], [180, -44], [179, -62], [194, -80], [214, -97], [223, -115], [214, -135], [189, -146], [163, -147], [136, -139], [109, -125], [78, -116], [51, -124], [19, -150], [-13, -176], [-50, -197], [-98, -206], [-146, -199], [-193, -173], [-234, -129], [-257, -72], [-265, 0]]).filter((p, i, a) => i !== a.length / 2);
const ES_GUARD = [[20, 31, 1], [159, 31, 1], [174, 44], [170, 64], [131, 80], [94, 101], [62, 119], [30, 123], [9, 116], [6, 98], [14, 66]];
const FLAT_TOP = mirror([[290, 0], [288, -59], [281, -98], [261, -124], [232, -138], [203, -142], [173, -139], [144, -134], [114, -133], [82, -139], [36, -159], [-10, -180], [-49, -193], [-85, -196], [-121, -191], [-160, -170], [-186, -139], [-203, -92], [-210, -46], [-211, 0]]).filter((p, i, a) => i !== a.length / 2 && i !== a.length - 1);
const FLAT_GUARD = [[92, 27], [130, 36], [166, 28], [190, 40], [186, 66], [166, 92], [134, 112], [94, 120], [56, 116], [30, 96], [18, 68], [24, 40], [50, 27]];
const BASS_BODY = [[367, -30, 1], [358, -44], [364, -57], [382, -68], [408, -76], [434, -80], [454, -86], [462, -98], [456, -113], [437, -125], [412, -129], [384, -127], [344, -117], [305, -108], [267, -104], [229, -106], [199, -113], [163, -128], [127, -142], [96, -149], [65, -147], [31, -134], [3, -111], [-21, -79], [-34, -42], [-41, -4], [-42, 38], [-38, 83], [-26, 119], [-7, 147], [16, 162], [46, 167], [78, 165], [117, 155], [158, 138], [191, 126], [216, 125], [246, 134], [276, 145], [307, 152], [336, 151], [354, 141], [358, 126], [350, 111], [330, 100], [311, 86], [300, 67], [298, 49], [306, 38], [322, 31, 1]];
const BASS_GUARD = [[331, -28, 1], [335, -45], [329, -57], [297, -51], [259, -50], [222, -56], [186, -69], [155, -74], [127, -70], [107, -54], [100, -30], [98, 20], [95, 57], [79, 86], [49, 101], [12, 96], [-14, 82], [-26, 79], [-24, 94], [-6, 132], [23, 149], [55, 150], [107, 138], [155, 114], [188, 103], [213, 103], [249, 117], [285, 129], [316, 131], [335, 123], [333, 113], [313, 107], [287, 85], [275, 58], [274, 31, 1]];

const guard = (pts, fill, edge) => path(outline(pts), fill, { stroke: edge, 'stroke-width': 1.2, 'stroke-linejoin': 'round' });
const WHITE_GUARD = ['#e9e8e2', '#b5b4ac'];
const BLACK_GUARD = ['#161618', '#7d7d82'];

// One entry per guitar: its outline, how far head and tail stick out, and what's on it.
// `under` is what lies beneath the strings, as [on the wood, guard, pickups, bridge], so it can
// come apart (js/gear-apart.js); `over` is the controls.
const GUITARS = {
  lesPaul: {
    body: LP_BODY, bind: CREAM, scale: 628, end: 176, frets: 22, wood: ROSEWOOD, inlay: 'trapezoid', neckBind: CREAM,
    head: LP_HEAD, trim: rodCover, headFill: '#232326', headEdge: '#6e6e73', tuners: (s) => threeASide(s), tail: -38,
    under: () => [strapButton(-177, 0) + dot(196, -78, 17.5, CREAM) + dot(196, -78, 6.5, CHROME) + dot(192, -80, 3.6, '#f3e7bd'),
      guard(LP_GUARD, CREAM, '#b9ad8a') + dot(70, 84, 1.8, CHROME_LO),
      humbucker(150, { screws: 1 }) + humbucker(44), tuneOMatic() + stopbar(-40)],
    over: () => [[-28, 121], [-55, 76], [-85, 118], [-111, 75]].map(([x, y]) => knob(x, y, '#c08a35', '#e6bd6c', 13)).join(''),
  },
  thinline: {
    body: TELE_BODY, scale: 648, end: 186, frets: 21, wood: MAPLE, heel: 56, nut: 42,
    head: TELE_HEAD, trim: treeAndBullet, headFill: MAPLE.board, headEdge: MAPLE.edge, tuners: (s) => inLine(s, 6), tail: -12,
    under: (id) => [strapButton(-132, 0) + strapButton(266, -80)
      + `<g transform="translate(48 -96) rotate(24)">${fHole()}</g>`,
      guard(THINLINE_GUARD, `url(#${id}p)`, '#a9a596')
      + [[216, -43], [178, -64], [109, -44], [48, -57], [29, 52], [-35, 84], [-71, 122], [-25, 142], [27, 126], [112, 97], [180, 113], [186, 80]].map(([x, y]) => bolt(x, y, 1.5)).join(''),
      humbucker(150, { w: 42, h: 75, ring: null, split: true }) + humbucker(51, { w: 42, h: 75, ring: null, split: true }),
      plateBridge(24, 14)],
    over: () => metalKnob(4, 97) + metalKnob(-44, 113)
      + line('M38 87L62 79', '#77746a', 2.6, { 'stroke-linecap': 'round' }) + rect(42, 77, 13, 13, 3.5, BLACK, { transform: 'rotate(-18 48 83)' }),
  },
  telecaster: {
    body: TELE_BODY, scale: 648, end: 186, frets: 21, wood: MAPLE, heel: 56, nut: 42,
    head: TELE_HEAD, trim: treeAndBullet, headFill: MAPLE.board, headEdge: MAPLE.edge, tuners: (s) => inLine(s, 6), tail: -14,
    under: () => [strapButton(-132, 0) + strapButton(266, -80), guard(TELE_GUARD, ...WHITE_GUARD),
      rect(144, -36, 16, 72, 7, CHROME, { stroke: CHROME_LO, 'stroke-width': 0.8 }),
      rect(-24, -42, 84, 84, 3, CHROME, { stroke: CHROME_LO, 'stroke-width': 1 })
      + `<g transform="rotate(-14 34 0)">${rect(24, -36, 20, 72, 9, BLACK)}${range(6).map((i) => dot(34, (i - 2.5) * 10.6, 2.4, CHROME_LO)).join('')}</g>`
      + range(3).map((i) => rect(-7, (i - 1) * 21 - 9, 14, 18, 3, '#c8a55a')).join('')],
    over: () => rect(-78, 78, 150, 28, 14, CHROME, { stroke: CHROME_LO, 'stroke-width': 0.8, transform: 'rotate(-7 0 92)' })
      + `<g transform="rotate(-7 0 92)">${metalKnob(-10, 92)}${metalKnob(-50, 92)}${line('M28 92h28', CHROME_LO, 3)}${dot(48, 92, 5.5, BLACK)}</g>`,
  },
  stratocaster: {
    body: STRAT_BODY, scale: 648, end: 186, frets: 21, wood: MAPLE, heel: 56, nut: 42,
    head: STRAT_HEAD, trim: treeAndBullet, headFill: MAPLE.board, headEdge: MAPLE.edge, tuners: (s) => inLine(s, 6), tail: -10,
    under: () => [strapButton(-132, 0) + strapButton(323, -100)
      + path('M-88 116L-52 76Q-38 68 -32 82Q-30 92 -38 100L-72 134Q-86 142 -92 130Q-94 122 -88 116Z', CHROME, { stroke: CHROME_LO, 'stroke-width': 0.8 })
      + dot(-62, 106, 6, INK),
      guard(STRAT_GUARD, ...WHITE_GUARD),
      singleCoil(164) + singleCoil(104) + singleCoil(44, 10), plateBridge(20, 8)],
    over: () => [[34, 84], [18, 108], [-10, 126]].map(([x, y]) => knob(x, y, '#d9d8d1', '#f4f3ee', 11.5)).join('')
      + line('M58 101L90 80', '#8e8d86', 2.4, { 'stroke-linecap': 'round' }) + dot(82, 85, 4.5, '#f4f3ee', { stroke: '#b5b4ac', 'stroke-width': 0.8 })
      + line('M6 44Q60 64 112 60', CHROME, 4, { 'stroke-linecap': 'round' }) + line('M104 60.5h12', '#f4f3ee', 6, { 'stroke-linecap': 'round' }),
  },
  sg: {
    body: SG_BODY, scale: 628, end: 156, frets: 22, wood: ROSEWOOD, inlay: 'trapezoid', neckBind: CREAM,
    head: GIBSON_HEAD, trim: rodCover, headFill: '#232326', headEdge: '#6e6e73', tuners: (s) => threeASide(s, { edge: 41, v: 27 }), tail: -38,
    under: () => [strapButton(-193, 0), guard(SG_GUARD, ...BLACK_GUARD),
      humbucker(132, { ring: null, screws: 1 }) + humbucker(38, { ring: null }), tuneOMatic() + stopbar(-40)],
    over: () => [[-88, 86], [-134, 74], [-88, 125], [-134, 113]].map(([x, y]) => knob(x, y, BLACK, CHROME, 13)).join('')
      + dot(-44, 100, 14, BLACK) + dot(-44, 100, 5, CHROME) + dot(-160, 66, 5, CHROME_LO) + dot(-160, 66, 2.6, INK),
  },
  semiHollow: {
    body: ES_BODY, bind: CREAM, scale: 628, end: 168, frets: 22, wood: ROSEWOOD, neckBind: CREAM,
    head: GIBSON_HEAD, trim: rodCover, headFill: '#232326', headEdge: '#6e6e73', tuners: (s) => threeASide(s, { edge: 41, v: 27 }), tail: -42,
    under: () => [strapButton(-268, 0) + [-1, 1].map((f) => `<g transform="translate(-34 ${118 * f}) rotate(${27 * -f})">${fHole(-f)}</g>`).join(''),
      guard(ES_GUARD, ...BLACK_GUARD),
      humbucker(143, { ring: BLACK, screws: 1 }) + humbucker(38, { ring: BLACK }), tuneOMatic() + stopbar(-46)],
    over: () => [[-100, 104], [-62, 152], [-164, 122], [-126, 170]].map(([x, y]) => knob(x, y, '#2a2a2d', CHROME, 12.5)).join('')
      + dot(-56, 90, 6, CHROME) + dot(-56, 90, 3, CREAM),
  },
  acoustic: {
    body: FLAT_TOP, bind: '#2a2019', scale: 645, end: 190, frets: 20, wood: ROSEWOOD, nut: 43, heel: 56,
    head: SLOPE_HEAD, headFill: '#3b241b', headEdge: '#6b4a3a',
    tuners: (s) => threeASide(s, { from: 45, step: 42, v: 21, edge: 33, colour: CHROME, key: oval }), tail: -7,
    wood0: ['#d3a867', '#2a2019'], gauges: [1.6, 1.4, 1.2, 1, 0.85, 0.75],
    under: () => [strapButton(-214, 0)
      + dot(141, 0, 66, 'none', { stroke: '#4a3524', 'stroke-width': 1.4 }) + dot(141, 0, 60, 'none', { stroke: '#4a3524', 'stroke-width': 4.5 })
      + path(outline(FLAT_GUARD), '#2f1713') + dot(141, 0, 51, '#120d0b'), '', '',
      path('M-18 -75H8V-46Q12 -40 12 -30V30Q12 40 8 46V75H-18V46Q-24 40 -24 30V-30Q-24 -40 -18 -46Z', '#241a16')
      + path('M-1 -37L2 -37L3 37L0 37Z', '#efeadb') + range(6).map((i) => dot(-11, (i - 2.5) * 10.8, 2.8, '#efeadb')).join('')],
    over: () => '',
  },
  electric: {
    body: STRAT_BODY, scale: 648, end: 186, frets: 22, wood: ROSEWOOD, heel: 56, nut: 42,
    head: STRAT_HEAD, trim: treeAndBullet, headFill: MAPLE.board, headEdge: MAPLE.edge, tuners: (s) => inLine(s, 6), tail: -12,
    under: () => [strapButton(-132, 0) + strapButton(323, -100), '',
      humbucker(152, { ring: BLACK, screws: 1 }) + humbucker(44, { ring: BLACK }), plateBridge(20, 8)],
    over: () => metalKnob(-20, 112, 12) + metalKnob(26, 96, 12) + dot(70, 84, 6, CHROME_LO) + dot(70, 84, 3, CHROME_HI),
  },
  bass: {
    body: BASS_BODY, scale: 864, end: 262, frets: 20, wood: MAPLE, heel: 62, nut: 42, strings: 4,
    head: BASS_HEAD, trim: bullet, headFill: MAPLE.board, headEdge: MAPLE.edge,
    tuners: (s) => inLine(s, 4, { from: 46, step: 44, y: -20, drop: 10, edge: 14, scale: 1.5 }), tail: -24,
    atBridge: 57, atNut: 31, gauges: [2.8, 2.3, 1.8, 1.4],
    under: () => [strapButton(-45, 0) + strapButton(464, -98), guard(BASS_GUARD, ...WHITE_GUARD),
      rect(141, -31, 28, 56, 2.5, BLACK) + rect(116, -1, 28, 58, 2.5, BLACK)
      + [-27, -13, 7, 21].map((y, i) => dot(i < 2 ? 155 : 130, y + (i < 2 ? 0 : 13), 2.6, CHROME_LO)).join(''),
      plateBridge(30, 14, 40, 4)],
    over: () => metalKnob(72, 112, 12) + metalKnob(30, 124, 12) + dot(-4, 108, 6, CHROME_LO) + dot(-4, 108, 3, INK),
  },
};

// A guitar's pieces from the back to the front, and the frame they all share.
function guitarParts(kind, finish, id) {
  const g = GUITARS[kind];
  const tuners = g.tuners(g.scale);
  const xs = g.body.map((p) => p[0]);
  const ys = g.body.map((p) => p[1]);
  const left = Math.min(...xs) - 7;
  const right = g.scale + Math.max(...g.head.map((p) => p[0])) + 2;
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const [w, h] = [Math.max(...xs) - left, bottom - top];
  const colour = paint(finish, id, g.wood0, [left + w / 2, (top + bottom) / 2, w * 0.5, h * 0.5]);
  const d = outline(g.body);
  const k = Math.min(1180 / (right - left), 388 / (bottom - top));
  const tx = 600 - k * (left + right) / 2;
  const ty = 200 - k * (top + bottom) / 2;
  const [onWood, plate, pickups, bridge] = g.under(id);
  const wood = surface(d, colour, id)
    + path(d, 'none', { stroke: g.bind || colour.edge, 'stroke-width': g.bind ? 3 : 1.6, 'stroke-linejoin': 'round' });
  return {
    defs: `<defs>${colour.defs}<clipPath id="${id}c"><path d="${d}"/></clipPath>${kind === 'thinline' ? pearl(id) : ''}</defs>`,
    svg: (inner, defs = '') => `<svg class="g__art" viewBox="0 0 1200 400" aria-hidden="true" focusable="false">${defs}<g transform="translate(${n1(tx)} ${n1(ty)}) scale(${k.toFixed(4)})">${inner}</g></svg>`,
    side: path(d, g.wood0 ? '#6b4526' : colour.edge), // the body's edge, seen from the side
    parts: [
      ['Body', wood + onWood],
      ['Pickguard', plate],
      ['Pickups', pickups],
      ['Bridge', bridge],
      ['Neck', drawNeck({ ...g, bind: g.neckBind, tuners })],
      ['Strings', drawStrings({ ...g, tuners })],
      ['Controls', g.over(id)],
    ].filter(([, inner]) => inner),
  };
}

function guitar(kind, finish, id) {
  const { parts, defs, svg } = guitarParts(kind, finish, id);
  return svg(parts.map(([, inner]) => inner).join(''), defs);
}

// ---- Amps ----

const box = (inner, defs = '') =>
  `<svg class="g__art" viewBox="0 0 600 400" aria-hidden="true" focusable="false"><defs>${defs}</defs>${inner}</svg>`;

const TOLEX = ['#2a2a2d', '#55555b'];

const handle = (y, half, fill) =>
  path(`M${300 - half} ${y}C${300 - half * 0.72} ${y - 23} ${300 - half * 0.4} ${y - 27} 300 ${y - 27}S${300 + half * 0.72} ${y - 23} ${300 + half} ${y}L${300 + half - 13} ${y}C${300 + half * 0.6} ${y - 14} ${300 + half * 0.36} ${y - 17} 300 ${y - 17}S${300 - half * 0.6} ${y - 14} ${300 - half + 13} ${y}Z`, fill)
  + rect(300 - half - 7, y - 7, 24, 9, 2, CHROME_LO) + rect(300 + half - 17, y - 7, 24, 9, 2, CHROME_LO);

const corners = (x, y, w, h, fill) => [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]
  .map(([a, b, i, j]) => path('M0 9Q0 0 9 0H30Q27 12 20 17T0 32Z', fill, { transform: `translate(${a} ${b}) scale(${i} ${j})` })).join('');

function voxCombo(finish, id) {
  const c = paint(finish, id, TOLEX);
  const body = c.defs ? { fill: TOLEX[0], edge: TOLEX[1] } : c;
  const defs = `<pattern id="${id}d" width="26" height="38" patternUnits="userSpaceOnUse" x="122" y="138">${
    line('M0 0L26 38M26 0L0 38', '#a9a596', 1.5)}${line('M-1 1L25 39M27 1L1 39', '#4f6f66', 0.8)}</pattern>`;
  return box(
    rect(132, 386, 34, 10, 3, '#1a1a1c') + rect(434, 386, 34, 10, 3, '#1a1a1c')
    + handle(36, 74, '#3a3a3e')
    + rect(92, 34, 416, 355, 11, body.fill, { stroke: body.edge, 'stroke-width': 1.4 })
    + corners(92, 34, 416, 355, body.edge)
    + rect(110, 52, 380, 319, 3, CREAM)
    + rect(114, 56, 372, 311, 1.5, body.fill)
    + rect(114, 134, 372, 233, 0, INK)
    + rect(114, 134, 372, 233, 0, `url(#${id}d)`)
    + rect(114, 128, 372, 8, 0, '#c9a14a') + rect(114, 128, 372, 2.6, 0, '#ecd08a'),
    defs,
  );
}

function combo(finish, id) {
  const c = paint(finish, id, TOLEX);
  const body = c.defs ? { fill: TOLEX[0], edge: TOLEX[1] } : c;
  const defs = `<pattern id="${id}d" width="6" height="6" patternUnits="userSpaceOnUse">${rect(0, 0, 6, 6, 0, '#85858b')}${
    path('M0 0h3v3h-3zM3 3h3v3h-3z', '#a2a2a8')}</pattern>`;
  return box(
    rect(104, 386, 36, 10, 3, '#1a1a1c') + rect(460, 386, 36, 10, 3, '#1a1a1c')
    + handle(36, 78, '#3a3a3e')
    + rect(62, 34, 476, 355, 12, body.fill, { stroke: body.edge, 'stroke-width': 1.4 })
    + corners(62, 34, 476, 355, CHROME_LO)
    + rect(82, 54, 436, 60, 4, '#141416', { stroke: '#6e6e73', 'stroke-width': 1 })
    + range(7).map((i) => knob(170 + i * 44, 84, '#3a3a3e', '#d1d1d6', 14)).join('')
    + dot(112, 84, 7, CHROME) + dot(112, 84, 4, INK) + dot(490, 84, 6, '#fa2d48')
    + rect(82, 126, 436, 243, 4, `url(#${id}d)`, { stroke: '#d1d1d6', 'stroke-width': 3 }),
    defs,
  );
}

// ---- Effects ----

const footswitch = (x, y, ring, r = 17) =>
  dot(x, y, r + 5, '#0a0a0b') + dot(x, y, r + 3, 'none', { stroke: ring, 'stroke-width': 3.2 })
  + dot(x, y, r - 2.5, CHROME_LO) + dot(x, y, r - 5, CHROME) + dot(x, y, r - 9.5, CHROME_HI);

const littleKnob = (x, y, r, cap = '#d1d1d6') =>
  dot(x, y, r, '#3a3a3e', { stroke: '#6e6e73', 'stroke-width': 1 }) + dot(x, y, r * 0.62, '#1c1c1e') + line(`M${x} ${n1(y - r * 0.9)}v${n1(r * 0.6)}`, cap, 2, { 'stroke-linecap': 'round' });

function floorboard(finish, id) {
  const c = paint(finish, id, ['#2c2c2f', '#5a5a60']);
  const body = c.defs ? { fill: '#2c2c2f', edge: '#5a5a60' } : c;
  const treadD = 'M468 97Q468 88 477 88H575Q584 88 584 97V370Q584 379 575 379H493Q484 379 484 370V246L468 214Z';
  const defs = `<clipPath id="${id}t"><path d="M476 104Q476 96 484 96H568Q576 96 576 104V363Q576 371 568 371H500Q492 371 492 363V244L476 212Z"/></clipPath>`;
  const tile = (x, y, w, h, fill) => rect(x, y, w, h, 2.5, fill);
  const screen = rect(47, 60, 160, 90, 4, '#0b1622', { stroke: '#48484a', 'stroke-width': 1.2 })
    + tile(53, 66, 148, 8, '#1f3a55') + rect(53, 79, 148, 25, 2.5, '#5aa9e6') + tile(60, 86, 40, 11, '#0b1622') + tile(108, 86, 84, 11, '#0b1622')
    + ['#ff453a', '#ff453a', '#ffd60a', '#0a84ff'].map((f, i) => tile(53 + i * 37.5, 109, 35, 9, f)).join('')
    + ['#40c8e0', '#2f3b46', '#2f3b46', '#2f3b46'].map((f, i) => tile(53 + i * 37.5, 121, 35, 9, f)).join('')
    + range(3).map((i) => tile(53 + i * 50, 134, 48, 11, '#1f3a55')).join('');
  return box(
    [92, 262, 290, 312, 344, 376, 408, 440, 500, 530].map((x) => rect(x, 14, 15, 10, 2, '#6e6e73')).join('')
    + rect(10, 22, 580, 364, 9, body.fill, { stroke: body.edge, 'stroke-width': 1.4 })
    + rect(30, 46, 402, 160, 9, '#0e0e10', { stroke: '#48484a', 'stroke-width': 1 })
    + screen
    + [66, 127, 188].map((x) => littleKnob(x, 179, 14)).join('')
    + littleKnob(246, 118, 19, '#fa2d48') + littleKnob(400, 118, 19, '#fa2d48')
    + [284, 311, 338, 365].map((x) => dot(x, 72, 4.6, '#6e6e73')).join('')
    + [100, 137].map((y) => [289, 324, 359].map((x) => littleKnob(x, y, 11)).join('')).join('')
    + range(10).map((i) => rect(225 + i * 19.6, 172, 13, 9, 2, '#8e8e93')).join('')
    + ['#ff453a', '#ff453a', '#ffd60a', '#0a84ff'].map((f, i) => footswitch(62 + i * 112, 256, f, 18)).join('')
    + range(4).map((i) => footswitch(62 + i * 112, 344, '#40c8e0', 18)).join('')
    + rect(500, 44, 72, 19, 4, '#0e0e10', { stroke: '#48484a', 'stroke-width': 1 }) + range(4).map((i) => rect(508 + i * 15, 50, 10, 7, 1.5, '#30d158')).join('')
    + path(treadD, '#17171a', { stroke: '#77777d', 'stroke-width': 1.6 })
    + `<g clip-path="url(#${id}t)">${line(range(14).map((i) => `M470 ${70 + i * 30}L526 ${110 + i * 30}L582 ${70 + i * 30}`).join(''), '#48484c', 9, { 'stroke-linejoin': 'miter' })}</g>`,
    defs,
  );
}

function stompbox(finish, id) {
  const c = paint(finish, id, ['#4a4a4f', '#77777d']);
  const body = c.defs ? { fill: GRAPHITE[0], edge: GRAPHITE[1] } : c;
  return box(
    rect(160, 118, 30, 40, 4, CHROME_LO) + rect(410, 118, 30, 40, 4, CHROME_LO)
    + rect(184, 8, 232, 384, 20, body.fill, { stroke: body.edge, 'stroke-width': 1.6 })
    + rect(200, 24, 200, 176, 10, '#141416')
    + [[242, 72], [358, 72], [300, 138]].map(([x, y]) => dot(x, y, 27, '#3a3a3e', { stroke: '#8e8e93', 'stroke-width': 1.4 }) + dot(x, y, 18, '#232326')
      + line(`M${x} ${y - 25}v15`, '#f5f5f7', 3.4, { 'stroke-linecap': 'round' })).join('')
    + dot(300, 234, 8, '#fa2d48')
    + dot(300, 316, 36, CHROME_LO) + dot(300, 316, 30, CHROME) + dot(300, 316, 21, CHROME_HI)
    + [[200, 24], [400, 24], [200, 376], [400, 376]].map(([x, y]) => dot(x, y, 4, CHROME_LO)).join(''),
  );
}

// ---- Everything else ----

function synth(finish, id) {
  const c = paint(finish, id, ['#3a3a3e', '#6e6e73']);
  const body = c.defs ? { fill: '#3a3a3e', edge: '#6e6e73' } : c;
  const whites = 15;
  const w = 540 / whites;
  return box(
    rect(10, 64, 580, 272, 12, body.fill, { stroke: body.edge, 'stroke-width': 1.4 })
    + rect(30, 82, 540, 96, 6, '#141416')
    + rect(46, 98, 104, 64, 4, '#0b1622', { stroke: '#48484a', 'stroke-width': 1.2 })
    + line('M56 130q11 -34 22 0t22 0t22 0t18 0', '#40c8e0', 3, { 'stroke-linecap': 'round' })
    + range(16).map((i) => littleKnob(184 + (i % 8) * 50, 110 + Math.floor(i / 8) * 42, 13)).join('')
    + range(whites).map((i) => rect(30 + i * w, 190, w - 2, 130, 3, '#ececef')).join('')
    + range(whites - 1).filter((i) => ![2, 6].includes(i % 7)).map((i) => rect(30 + (i + 1) * w - 12, 190, 22, 80, 3, '#141416')).join(''),
  );
}

// A coiled jack cable: true enough for whatever else ends up in the list.
const plug = (x, y) =>
  rect(x - 30, y - 8, 34, 16, 5, '#3a3a3e') + rect(x, y - 15, 62, 30, 5, CHROME) + rect(x + 10, y - 15, 4, 30, 0, CHROME_LO) + rect(x + 18, y - 15, 4, 30, 0, CHROME_LO)
  + rect(x + 62, y - 6, 34, 12, 0, CHROME_HI) + rect(x + 96, y - 6, 4, 12, 0, BLACK)
  + path(`M${x + 100} ${y - 6}h8l4 3 6 -3q10 6 0 12l-6 -3 -4 3h-8z`, CHROME_HI);
const cable = () => box(
  [150, 132, 114].map((r, i) => dot(200, 200, r, 'none', { stroke: i % 2 ? '#48484a' : '#5a5a60', 'stroke-width': 14 })).join('')
  + line('M200 50C330 50 330 128 440 128', '#5a5a60', 14) + line('M200 350C330 350 330 272 440 272', '#5a5a60', 14)
  + rect(36, 186, 64, 28, 6, '#2c2c2f', { stroke: '#77777d', 'stroke-width': 1.2 })
  + plug(450, 128) + plug(450, 272),
);

// ---- Choosing ----

const GUITAR_NAMES = [
  [/(tele|fender).*thin\s*line/, 'thinline'],
  [/tele|esquire|nocaster/, 'telecaster'],
  [/strat/, 'stratocaster'],
  [/\bsg\b/, 'sg'],
  [/les\s*paul|\blp\b/, 'lesPaul'],
  [/\bes[- ]?\d|semi|hollow|casino|sheraton|riviera|\bdot\b|gretsch/, 'semiHollow'],
  [/acoustic|dreadnought|parlou?r|martin|taylor|\bd-?\d\d|\bj-?\d\d|hummingbird|classical|nylon/, 'acoustic'],
];

const FLOOR = /\bgp-?\d|multi|floor|helix|\bpod\b|\bhx\b|\bgt-?\d|\bge\d|\bg\d|headrush|cortex|ampero|kemper|fractal|pedal\s*board/;

const guitarKind = (g, name) => (g.category === 'bass' ? 'bass' : (GUITAR_NAMES.find(([re]) => re.test(name)) || [0, 'electric'])[1]);
const nameOf = (g) => `${g.make || ''} ${g.model || ''}`.toLowerCase();

/** A guitar or bass in pieces, back to front (js/gear-apart.js); null for anything else. */
export function gearParts(g) {
  if (g.category !== 'guitar' && g.category !== 'bass') return null;
  return guitarParts(guitarKind(g, nameOf(g)), g.finish, `ga${++uid}`);
}

export function gearArt(g) {
  const id = `ga${++uid}`;
  const name = nameOf(g);
  switch (g.category) {
    case 'guitar':
    case 'bass': return guitar(guitarKind(g, name), g.finish, id);
    case 'amp': return /\bvox\b/.test(name) ? voxCombo(g.finish, id) : combo(g.finish, id);
    case 'effects': return (FLOOR.test(name) ? floorboard : stompbox)(g.finish, id);
    case 'synth': return synth(g.finish, id);
    default: return cable();
  }
}
