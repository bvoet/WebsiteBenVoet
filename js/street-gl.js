// The street's picture (js/street.js), put together from light. tools/street/ rendered it once
// for every group of lamps: the sky, each of the eight shops, the street. Light adds up, so
// this sums the ten images with a dial for each. Turn a shop up and its walls and the wet road
// in front of it answer, because that light was really traced. The people are filmed in that same
// scene (cast.mp4, a round of 24 seconds), so the shops light them and the road mirrors them. On
// top: puddles that ripple, a piece of a shop that moves, the train (behind whatever stands nearer), and bloom.
// The depth image also lets the camera move (LOOK): whatever stands nearer slides further. The
// rest of what never stands still is in here too: signs, windows, cloud, wind, rain and smoke.
// Three more pictures of the same street change what it looks like (`setState`): how much brighter
// everything gets once snow lies on it, the shutters down, and the street on a sunny morning.

const VERT = `#version 300 es
in vec2 p; out vec2 uv; uniform vec4 box; uniform vec4 src;
void main() { uv = mix(src.xy, src.zw, p); vec2 q = mix(box.xy, box.zw, p); gl_Position = vec4(q.x * 2. - 1., 1. - q.y * 2., 0., 1.); }`;

// Where the picture has what you'd see here once the camera has moved by `cam` (in pixels for a
// thing at one metre). The poles, and the wires the page draws, stay where they are.
export const STILL = 12.8;
const LOOK = `uniform sampler2D dep; uniform vec2 cam;
vec2 look(vec2 p) {
  if (abs(cam.x) + abs(cam.y) < .5) return p;
  vec2 k = cam * vec2(1., -1.) / vec2(1600., 900.); const float still = 1. / ${STILL.toFixed(1)};
  for (int i = 0; i < 10; i++) { float a = .128 * (1. - float(i) / 10.); vec2 q = p + k * (a - still); float r = texture(dep, q).g * .25; if (r > a - .0128) {
    for (int j = 0; j < 6; j++) { float n = texture(dep, p + k * (r - still)).g * .25; if (abs(n - r) > .02) break; r = n; } // settle on a sloping road
    return p + k * (r - still);
  } }
  return p - k * still;
}`;

// Light is kept as the cube root of itself over 16: a street at night needs its fine steps in the dark.
const LIGHT = `vec3 enc(vec3 c) { return pow(clamp(c / 16., 0., 1.), vec3(1. / 3.)); } vec3 dec(vec3 v) { return v * v * v * 16.; }`;

const SCENE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; ${LOOK} ${LIGHT}
uniform sampler2D l0, l1, l2, l3, l4, l5, l6, l7, l8, l9, sway, film, lying, shut, dawn;
uniform float settled, morn; uniform vec4 gate[14]; uniform float roll[7]; // how much snow lies there; is it morning; every shutter's opening (left, right, 4 / its depth at both; top and bottom at both) and how far down it is
uniform vec4 band; uniform float play; // the film: from which row of the picture to which, and how much of its height that is; is there one
uniform float gust, night, bed; uniform vec4 face; // the hour, and the round dial while it is a clock: where, how big, how far open
uniform float w[10]; uniform float t, rain; uniform vec4 geo; // focal, horizon, eye, 0
uniform vec4 drop[8]; uniform vec4 mv; uniform float amp; uniform int mode;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
vec2 ring(vec2 p, vec2 c, float age, float size) {
  vec2 d = p - c; float r = length(d) + 1e-4, x = r - age * size;
  return d / r * sin(x * 34.) * exp(-abs(x) * 11.) * exp(-age * 2.4);
}
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
bool in4(vec2 p, vec4 r) { return p.x > r.x && p.y > r.y && p.x < r.z && p.y < r.w; }
// Under the film's picture lie two grey ones at half its size. Left: where it differs from the empty
// street, up to a half for somebody's shadow or reflection, above that for themselves. Right: how
// far off they are, as in the depth image.
vec2 inBand(vec2 p) { return vec2(p.x, (p.y - band.x) / (band.y - band.x)); }
vec3 filmed(vec2 p) { vec2 q = inBand(p); return texture(film, vec2(q.x, clamp(q.y, .002, .998) * band.z)).rgb; }
float grey(vec2 p, float k) { vec2 q = inBand(p); if (q.y < .004 || q.y > .996 || abs(p.x - .5) > .5) return 0.; return texture(film, vec2(clamp(q.x, .002, .998) * .5 + k * .5, band.z + .001 + q.y * (.998 - band.z))).r; }
float signs(vec2 p, float b) { // b: how bright it is there, so a dark window takes no wall with it
  if (in4(p, vec4(458, 108, 522, 302))) { float f = (p.y - 108.) / 194.; return fract(t / 9.) < .13 ? (sin(t * 15.) > 0. ? 1.5 : .35) : .5 + .95 * smoothstep(.2, 1., .5 + .5 * cos(6.283 * (f * 1.4 - t * .8))); } // pachinko: light runs down it
  if (in4(p, vec4(562, 170, 699, 236))) { float k = floor((p.x - 566.) / 43.), c = mod(t, 8.); return c < .6 + k * .55 || (c > 5.8 && fract(c * 1.4) < .5) ? mix(1., .1, smoothstep(.06, .3, b)) : 1.5; } // camera: letter by letter, then it blinks
  if (in4(p, vec4(1308, 13, 1397, 192))) { float d = abs(p.y - 13. - 178. * fract(t / 3.4) * 1.5 + 45.) / 34.; return .8 + .55 * exp(-d * d); } // karaoke
  if (in4(p, vec4(211, 48, 292, 197))) { return hash(vec2(floor(t / 4.), 3.)) > .55 && fract(t / 4.) < .14 ? .35 + .65 * step(.5, hash(vec2(floor(t * 16.), 7.))) : 1.; } // a tube on its way out
  if (in4(p, vec4(352, 100, 536, 300))) { vec2 k = floor(vec2((p.x - 281.3) / 51.05, p.y / 127.6)); return hash(vec2(k.x + k.y * 7., floor(t / 11. + hash(k + 5.)))) > .4 ? 1. : mix(1., .2, smoothstep(.1, .3, b)); } // offices going home
  if (in4(p, vec4(1076, 100, 1240, 300)) && p.x < 1184. + step(150., p.y) * 60.) { vec2 k = floor(vec2((p.x - 1076.6) / 50.6, p.y / 122.5)); if (p.x > 1130. && p.x < 1175.) return 1.; return hash(vec2(k.x + k.y * 5., floor(t / 11. + hash(k + 3.)))) > .4 ? 1. : mix(1., .2, smoothstep(.1, .3, b)); }
  return 1.;
}
// Upstairs they go to bed: every window has its own hour, and stays dark after it.
// How a shutter covers this: x and y of what to show of it in the picture (z: how much, w: 4 / its depth).
vec4 rolled(vec2 p, float d) {
  if (p.y < 575. || p.y > 895.) return vec4(0.);
  for (int i = 0; i < 7; i++) {
    vec4 a = gate[i * 2], b = gate[i * 2 + 1]; float f = (p.x - a.x) / (a.y - a.x); if (roll[i] <= 0. || f < 0. || f > 1.) continue;
    float top = mix(b.x, b.y, f), h = mix(b.z, b.w, f) - top, v = (p.y - top) / h; if (v < -.1 || v > 1.01) continue;
    float at = mix(a.z, a.w, f); if (d > at + .006) continue; // what stands in front of the shutter stays put
    if (v < 0.) return vec4(p, smoothstep(0., .5, roll[i]), at); // the box it rolls out of
    if (v > roll[i]) return vec4(0.);
    return vec4(p.x, p.y + (1. - roll[i]) * h, 1., at);
  }
  return vec4(0.);
}
float home(vec2 p, float b) {
  float at = 2., off = .015;
  if (in4(p, vec4(362, 441, 508, 518))) at = .3; else if (in4(p, vec4(1076, 438, 1160, 520))) at = .45; else if (in4(p, vec4(1168, 438, 1242, 520))) at = .7;
  else if (in4(p, vec4(556, 381, 628, 469))) at = .85; else if (in4(p, vec4(974, 381, 1044, 469))) at = .97; // she, and he with his guitar, last
  else if (in4(p, vec4(352, 100, 455, 300)) || in4(p, vec4(520, 236, 536, 300)) || in4(p, vec4(1076, 128, 1126, 300)) || in4(p, vec4(1140, 28, 1240, 48)) || in4(p, vec4(760, 436, 848, 488))) { at = .15 + .8 * hash(floor(p / vec2(25., 44.)) + 11.); off = min(1., .0009 / max(b, .0001)); } // a wall of small ones: only the glass goes dark
  return mix(1., off, smoothstep(at - .02, at + .02, bed));
}
void main() {
  vec2 u = look(uv), px = u * vec2(1600., 900.);
  float d0 = texture(dep, u).r, z = 4. / max(d0, .004);
  vec4 sw = texture(sway, u); sw.g = texelFetch(sway, ivec2(clamp(u, 0., .9999) * vec2(textureSize(sway, 0))), 0).g; // r: hangs in the wind, g: which one it is
  if (sw.r > .01) { float a = sw.g * 40.; u.x += sw.r * 5.5 * gust * (sin(t * 1.9 + a) + .5 * sin(t * 3.1 + a * 2.)) / 1600.; }
  vec2 q0 = (px - face.xy) / face.z; // a clock: the same lit glass, from where nothing is printed on it
  if (dot(q0, q0) < .74 * face.w * face.w) u = (face.xy + face.z * vec2(q0.x * .9, .06 + q0.y * .14)) / vec2(1600., 900.);
  float y = geo.z - (px.y - geo.y) / geo.x * z;
  if (y < .07 && px.y > geo.y + 60. && z < 14.) { // the wet road
    vec2 g = vec2((px.x - 800.) / geo.x * z, z), n = vec2(0.);
    for (int i = 0; i < 8; i++) if (drop[i].w > 0.) n += ring(g, drop[i].xy, t - drop[i].z, 1.15) * drop[i].w;
    if (rain > 0. && settled < .9) { vec2 c = floor(g * 1.7); for (int k = 0; k < 2; k++) { vec2 q = c + float(k) * 17.; float h = hash(q), a = fract(t * .42 + h); vec2 at = (c + .25 + .5 * vec2(hash(q + 3.), hash(q + 9.))) / 1.7; if (hash(q + floor(t * .42 + h)) > .7 - .65 * (rain - 1.)) n += ring(g, at, a * 1.6, .34) * .45; } }
    u += n * vec2(.0052, .0105) * (9. / z) * (1. - .8 * settled);
  }
  if (amp > .001 && mode > 0) { // the part of a shop that moves when you point at it
    vec2 q = (px - mv.xy) / (mv.zw - mv.xy); vec2 m = smoothstep(vec2(-.04), vec2(.04), q) * smoothstep(vec2(1.04), vec2(.96), q); float k = m.x * m.y * amp;
    if (mode == 1) { float s = clamp(q.y, 0., 1.); u += vec2(sin(q.x * 9. - t * 4.) * 3.4, sin(q.x * 12. - t * 5.) * 3.2) * s * k / vec2(1600., 900.); }       // cloth
    if (mode == 2) { float b = pow(abs(sin(t * 6.6)), 9.); u -= (q - .5) * (mv.zw - mv.xy) * .045 * b * k / vec2(1600., 900.); }                                  // a speaker's thump
    if (mode == 3) { u.x += sin(t * 3.1 + floor(q.x * 4.) * 1.7) * 5. * clamp(q.y, 0., 1.) * k / 1600.; }                                                          // things hanging
    if (mode == 4) { u.y += sin(q.x * 14. + t * 9.) * 2.6 * k / 900.; }                                                                                          // a wave running
  }
  vec3 c = vec3(0.); vec3 s;
  float cloud = 1.;
  if (d0 < .03) { float h = max(.02, (geo.y - px.y) / 900.) + .16; vec2 q = vec2((px.x - 800.) / 900. / h, 1.6 / h) * vec2(.9, 2.2) + vec2(t * .035, 0.); float f = noise(q) * .5 + noise(q * 2.1 + t * .02) * .28 + noise(q * 4.3) * .14; cloud = .72 + 1.15 * smoothstep(.36, .72, f); }
  s = texture(l0, u).rgb; c += s * s * s * w[0] * .1 * cloud; s = texture(l1, u).rgb; c += s * s * s * w[1]; s = texture(l2, u).rgb; c += s * s * s * w[2];
  s = texture(l3, u).rgb; c += s * s * s * w[3]; s = texture(l4, u).rgb; c += s * s * s * w[4]; s = texture(l5, u).rgb; c += s * s * s * w[5];
  s = texture(l6, u).rgb; c += s * s * s * w[6]; s = texture(l7, u).rgb; c += s * s * s * w[7]; s = texture(l8, u).rgb; c += s * s * s * w[8];
  s = texture(l9, u).rgb; c += s * s * s * w[9];
  if (morn > 0.) { // the sun does it all, but for a shop you point at
    s = texture(dawn, u).rgb; vec3 m = s * s * s; s = texture(l1, u).rgb; m += s * s * s * max(w[1] - 1., 0.); s = texture(l2, u).rgb; m += s * s * s * max(w[2] - 1., 0.); s = texture(l3, u).rgb; m += s * s * s * max(w[3] - 1., 0.); s = texture(l4, u).rgb; m += s * s * s * max(w[4] - 1., 0.);
    s = texture(l5, u).rgb; m += s * s * s * max(w[5] - 1., 0.); s = texture(l6, u).rgb; m += s * s * s * max(w[6] - 1., 0.); s = texture(l7, u).rgb; m += s * s * s * max(w[7] - 1., 0.); s = texture(l8, u).rgb; m += s * s * s * max(w[8] - 1., 0.);
    c = mix(c, m, morn);
  }
  vec4 down = rolled(px, d0);
  if (down.z > 0.) {
    // Behind it the lamps are out: the club, the sky and the street light it, by as much as they are on.
    vec3 a = textureLod(l0, u, 5.).rgb, b = textureLod(l5, u, 5.).rgb, e = textureLod(l9, u, 5.).rgb; a = a * a * a * .1; b = b * b * b; e = e * e * e;
    s = texture(shut, down.xy / vec2(1600., 900.)).rgb; c = mix(c, s * s * s * (a * w[0] + b * w[5] + e * w[9] + 1e-5) / (a + b + e + 1e-5) * 1.7, down.z);
  }
  vec3 white = vec3(1.);
  if (settled > 0.) { // it comes to lie in patches, and melts in patches
    float n = noise(px * .06) * .5 + noise(px * .19) * .3 + noise(px * .5) * .2;
    white = exp2((texture(lying, u).rgb * 7. - 2.) * smoothstep(n * .62, n * .62 + .38, settled)); white = mix(white, vec3(1.), down.z); c *= white;
  }
  if (play > 0.) {
    // Somebody in front of this: found at their own depth, as they stand in front of what lies behind them.
    vec2 k = cam * vec2(1., -1.) / vec2(1600., 900.), q = uv; float near = 0.;
    if (abs(cam.x) + abs(cam.y) < .5) near = grey(uv, 1.) * .25; else for (int i = 0; i < 3; i++) { near = grey(q, 1.) * .25; q = uv + k * (near - 1. / ${STILL.toFixed(1)}); }
    float a = smoothstep(.5, .85, grey(q, 0.)); if (texture(dep, look(uv)).g * .25 > near + .008) a = 0.;
    if (down.z > .5 && near * 4. < down.w - .001) a = 0.; // inside, behind the shutter
    float under = grey(u, 0.), m = smoothstep(0., .42, under) * (1. - smoothstep(.55, .9, under));
    if (max(a, m) > .003) {
      // A shop that is turned up lights them too: by as much as it lights what is round them.
      vec3 now = vec3(1e-4), was = vec3(1e-4), v; if (morn > .5) { v = textureLod(dawn, u, 5.).rgb; now += v * v * v; was = now; } for (int i = 0; i < 10; i++) { v = i == 0 ? textureLod(l0, u, 5.).rgb : i == 1 ? textureLod(l1, u, 5.).rgb : i == 2 ? textureLod(l2, u, 5.).rgb : i == 3 ? textureLod(l3, u, 5.).rgb : i == 4 ? textureLod(l4, u, 5.).rgb : i == 5 ? textureLod(l5, u, 5.).rgb : i == 6 ? textureLod(l6, u, 5.).rgb : i == 7 ? textureLod(l7, u, 5.).rgb : i == 8 ? textureLod(l8, u, 5.).rgb : textureLod(l9, u, 5.).rgb; v = v * v * v * (i == 0 ? .1 : 1.); if (morn > .5) now += i == 0 || i == 9 ? vec3(0.) : v * max(w[i] - 1., 0.); else { was += v; now += v * w[i]; } }
      vec3 gain = now / was, f;
      if (m > .003) { f = filmed(u); c = mix(c, f * f * f * gain * white, m * (1. - down.z)); }
      if (a > .003) { f = filmed(q); c = mix(c, f * f * f * gain, a); }
    }
  }
  float lit = max(c.r, max(c.g, c.b)), up = home(px, lit); c *= up;
  if (up < .9 && px.y > 370.) { // dark, but never black: paper catches the street below, glass has the signs across the road in it
    vec3 raw = max(max(max(texture(l1, u).rgb, texture(l2, u).rgb), max(texture(l3, u).rgb, texture(l4, u).rgb)), max(max(texture(l5, u).rgb, texture(l6, u).rgb), max(texture(l7, u).rgb, texture(l8, u).rgb))); // which part of it is pane, whether that shop is lit or not
    float see = (1. - up) * smoothstep(.12, .34, max(raw.r, raw.g)); bool paper = in4(px, vec4(362, 441, 508, 518)) || in4(px, vec4(1076, 438, 1242, 520));
    vec3 r = textureLod(l9, paper ? u : vec2(1.02 - u.x, u.y * .55 + .02), paper ? 5. : 3.2).rgb; c += r * r * r * w[9] * see * (paper ? 1.6 : 1.) + vec3(.002, .0027, .0048) * w[0] * see;
  }
  if (gust > 0. && morn < .5) c *= signs(px, max(c.r, c.g) * 16.); // still air: everything lit and at rest
  if (d0 > .02) c = mix(c, vec3(.0016, .0019, .0042) * w[0], (1. - morn) * (1. - exp(-max(z - 13., 0.) / 260.))); // damp air: what is far off goes blue (the mountain has its own)
  o = vec4(pow(min(c, 1.), vec3(1. / 3.)), 1.); // over 16, as the images are (the sky's is over 1.6)
}`;

// What passes by: the layers of the train and the crows, on sheets of light like the pictures. `lamp`
// is where on the sheet the same thing stands lit by its own lamps, `tint` the light that falls on it
// now, `smear` how far it moves while the shutter is open (of the sheet's width).
const SPRITE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; ${LOOK} ${LIGHT}
uniform sampler2D im; uniform vec2 size, lamp; uniform vec4 src; uniform vec3 tint; uniform float z, smear, own;
float open(vec2 at) { vec3 d = texture(dep, at).rgb; float near = 4. / max(d.r, .004), solid = 4. / max(d.g, .004); return min(smoothstep(z - .9, z - .25, near) * .93 + .07, smoothstep(z - .5, z - .12, solid)); }
void main() {
  vec2 s = gl_FragCoord.xy / size; s.y = 1. - s.y; vec2 at = look(s), e = .45 / size;
  float seen = z > 14. ? (open(at + e) + open(at - e) + open(at + e * vec2(1., -1.)) + open(at + e * vec2(-1., 1.))) * .25 : step(z - .5, 4. / max(texture(dep, at).g, .004));
  if (seen < .01) discard;
  vec2 lo = min(src.xy, src.zw), hi = max(src.xy, src.zw); vec3 c = vec3(0.); float a = 0.; int n = smear > 0. ? 9 : 1; float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5) - .5;
  for (int i = 0; i < n; i++) {
    vec2 q = uv + vec2(n > 1 ? (float(i) - 4. + j) / 9. * smear : 0., 0.); if (any(lessThan(q, lo)) || any(greaterThan(q, hi))) continue;
    vec4 v = texture(im, q); vec3 l = dec(v.rgb) * tint; if (own > 0.) l += dec(texture(im, q + lamp).rgb) * own; c += l * v.a; a += v.a;
  }
  c /= max(a, .001); a = a / float(n) * seen;
  o = vec4(enc(c) * a, a);
}`;

const BLUR = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D im; uniform vec2 d; uniform float cut; ${LIGHT}
void main() {
  vec3 c = vec3(0.); float s = 0.;
  for (int i = -6; i <= 6; i++) { float g = exp(-float(i * i) / 14.); c += max(dec(texture(im, uv + d * float(i)).rgb) - cut, 0.) * g; s += g; }
  o = vec4(enc(c / s), 1.);
}`;

// From light to picture, as a camera would have it: a little of everything spreads in the lens (b1,
// b2, b3: ever wider), lamps bleed red into the film around them (hal), the film's own curve, grain.
const FINAL = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D im, b1, b2, b3, hal; uniform sampler2D dep; uniform vec2 cam; uniform float t, shower, snow, smoke, sky; uniform sampler2D glow; uniform vec4 pass; ${LIGHT} // glow: what a passing train lights up; pass: from where to where it is, how strongly
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float drops(vec2 p, float wide, float tall, float v) { // one sheet of rain
  p.x += p.y * .07; float k = floor(p.x / wide), h = hash(vec2(k, wide)); float y = p.y / tall - t * v * (.85 + .3 * h) + h * 31.; float f = fract(y);
  return step(hash(vec2(k, floor(y))), .5 * shower) * smoothstep(.5, .1, abs(fract(p.x / wide) - .5) * wide * .55) * f * f * step(.35, f);
}
// Snow: sheets of it at real distances, so what is near falls past faster and what is behind a
// wall stays there. A flake has no light of its own: it takes the colour of the lamps round it.
float flakes(vec2 p, float z, float far, float cell, float size, float soft) {
  if (z > far) return 0.;
  p += cam * vec2(-1., 1.) * (1. / z - 1. / ${STILL.toFixed(1)});
  vec2 q = (p - vec2(800., 634.)) / 988. * z; q.x += .22 * sin(t * .5 + z * 2.) + .1 * sin(t * 1.3 + q.y * 2. + z) - t * .16; q.y -= t * (.72 + .1 * sin(z * 5.));
  vec2 c = floor(q / cell); float h = hash(c + z * 7.); if (h > .62 * snow) return 0.;
  vec2 at = .5 + .3 * vec2(sin(t * (.7 + h) + h * 40.), hash(c + z + 5.) * 2. - 1.);
  float d = length((q / cell - c - at) * cell) * 988. / z, r = size * (.6 + .8 * hash(c + 3.)) * 988. / z;
  return smoothstep(r * (1. + soft) + .8, r * (1. - soft) - .3, d) * min(1., r * r * 1.6 + .25);
}
vec3 film(vec3 v) { return (v * (.22 * v + .03) + .002) / (v * (.22 * v + .30) + .06) - .0333333; }
vec3 tone(vec3 x) { x = .2 * pow(max(x, 0.) / .2, vec3(1.2)) + .0008; return film(x * 2.64) / film(vec3(13.2)); }
void main() {
  vec3 c = dec(texture(im, uv).rgb), b = dec(texture(b2, uv).rgb);
  c = c * .965 + dec(texture(b1, uv).rgb) * .0175 + b * .0105 + dec(texture(b3, uv).rgb) * (.007 + .012 * smoothstep(11., 40., 4. / max(texture(dep, vec2(uv.x, 1. - uv.y)).g, .004))) + dec(texture(hal, uv).rgb) * vec3(1., .35, .12) * .045;
  vec2 p = vec2(uv.x * 1600., 900. - uv.y * 900.);
  if (pass.z > 0.) { vec2 q = vec2(uv.x, 1. - uv.y); float n = texture(dep, q).r * .25; q += cam * vec2(1., -1.) * (n - 1. / ${STILL.toFixed(1)}) / vec2(1600., 900.); c += dec(texture(glow, q).rgb) * smoothstep(pass.x - 90., pass.x + 60., p.x) * smoothstep(pass.y + 90., pass.y - 60., p.x) * pass.z * texture(im, uv).a; }
  float up = (668. - p.y) / 330.; // smoke off the grills in the alley
  if (smoke > 0. && up > 0. && up < 1.) {
    float x = (p.x - 800. - 46. * up * up + 20. * up * sin(t * .5 + up * 4.)) / (34. + 74. * up);
    vec2 q = vec2(p.x * .02, p.y * .014 + t * .62); float f = noise(q + noise(q * 1.8 + t * .2) * 1.3) * .6 + noise(q * 2.6 + vec2(t * .16, t * .3)) * .28 + noise(q * 6. + vec2(0., t * .7)) * .14;
    c += vec3(.95, .74, .6) * smoke * exp(-x * x * 2.2) * smoothstep(0., .16, up) * pow(1. - up, 1.3) * smoothstep(.3, .78, f) * .2;
  }
  if (shower > 0.) c += (b * .35 + vec3(.02, .024, .034)) * (drops(p, 5., 90., 11.) * .5 + drops(p + 71., 9., 150., 9.) * .75 + drops(p + 13., 21., 260., 7.5) * .9);
  if (snow > 0.) {
    float z = 4. / max(texture(dep, vec2(uv.x, 1. - uv.y)).g, .004);
    vec3 lit = b * .75 + dec(texture(b3, uv).rgb) * .9 + vec3(.05, .055, .075) * (.35 + .65 * sky);
    float f = flakes(p, 2.1, z, .5, .0042, .5) + flakes(p, 3.1, z, .42, .004, .35) + flakes(p, 4.6, z, .4, .004, .3) + flakes(p, 6.7, z, .36, .0042, .3) + flakes(p, 9.2, z, .34, .0046, .3) + flakes(p, 12.5, z, .34, .0055, .3) + flakes(p, 19., z, .42, .008, .3) + flakes(p, 30., z, .6, .012, .3);
    c += lit * snow * .028 * min(z, 20.) / 8.; // the air fills up
    c = mix(c, lit * 1.5, min(.9, f)); c = mix(c, lit * 1.1, .4 * flakes(p, 1.05, z, .42, .0075, .8));
  }
  vec2 e = uv - .5; c *= 1. - .42 * dot(e, e) * dot(e, e) * 4.; // a lens lets less through at its corners
  c = tone(c); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  vec2 g = gl_FragCoord.xy + fract(t) * 61.; float n = hash(g * .7) + hash(g * 1.3 + 9.) + hash(g * .9 + 31.) - 1.5;
  o = vec4(c + n * .024 * clamp(1. - abs(c * 2. - .8) * .5, .3, 1.), 1.);
}`;

export function createStreetGL(canvas, geo) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl || gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) < 16) return null;
  const fine = gl.getExtension('EXT_color_buffer_float'); // else a dark sky shows its steps
  const W = canvas.width;
  const H = canvas.height;

  const program = (frag, vert = VERT) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    const at = new Map();
    return { p, u: (n) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p, n)); return at.get(n); } };
  };
  const scene = program(SCENE);
  const sprite = program(SPRITE);
  const blur = program(BLUR);
  const final = program(FINAL);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const texture = (w, h, src = null, near = false, coarse = false) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, fine ? gl.RGBA16F : gl.RGBA, w, h, 0, gl.RGBA, fine ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (coarse) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST); }
    src?.close?.(); // a bitmap: its copy in memory can go
    return t;
  };
  const target = (a, b) => {
    const [w, h] = [Math.round(a), Math.round(b)];
    const tex = texture(w, h);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, f, w, h };
  };
  const dark = texture(1, 1);
  const lights = Array(10).fill(dark);
  let depth = dark;
  let sway = dark;
  const states = { lying: dark, shut: dark, dawn: dark };
  let glow = dark;
  const gates = new Float32Array(56);
  let film = dark;
  let band = null;
  let reel = null;
  let shown = -1;
  const full = target(W, H);
  const small = [target(W / 4, H / 4), target(W / 4, H / 4)];
  const halo = [target(W / 4, H / 4), target(W / 4, H / 4)];
  const far = [target(W / 16, H / 16), target(W / 16, H / 16)];
  const wide = [target(W / 8, H / 8), target(W / 8, H / 8)];

  const bind = (unit, tex, prog, name) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(prog.u(name), unit);
  };
  const FULL = [0, 0, 1, 1];
  const UP = [0, 1, 1, 0]; // our own targets are stored bottom up
  const draw = (prog, to, box = FULL, src = FULL) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null);
    gl.viewport(0, 0, to ? to.w : W, to ? to.h : H);
    gl.uniform4fv(prog.u('box'), box);
    gl.uniform4fv(prog.u('src'), src);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const pass = (from, to, dx, dy, cut = 0) => {
    gl.useProgram(blur.p);
    bind(0, from.tex, blur, 'im');
    gl.uniform2f(blur.u('d'), dx, dy);
    gl.uniform1f(blur.u('cut'), cut);
    draw(blur, to, FULL, UP);
  };

  return {
    setLight(i, src) { lights[i] = texture(0, 0, src, false, true); },
    setDepth(src) { depth = texture(0, 0, src, true); },
    // The film, or one frame of it to stand still: a video to look at again on every render.
    setFilm(src, rows) { band = rows; const was = reel; reel = src instanceof HTMLVideoElement ? src : null; if (!reel || !was) film = reel ? texture(1, 1) : texture(0, 0, src); shown = reel && !was ? -1 : -2; }, // from one film to the next the last frame stays
    // What the street can look like: `lying` (snow), `shut` (with its openings, 14 rows of 4) or `dawn`.
    setState(name, src, rows) { states[name] = texture(0, 0, src, false, name === 'dawn'); if (rows) gates.set(rows.flat()); },
    setSway(src) { sway = texture(0, 0, src); },
    image: (src) => texture(0, 0, src, false, true),
    setGlow(src) { glow = texture(0, 0, src); },
    lost: () => gl.isContextLost(),
    // sprites: { im, z, box, src, tint, lamp, own, smear }; pass: the train (left, right, light)
    // s: { t, w[10], drops[8][4], rain, shower, snow, settled, morn, roll[7], smoke, gust, night, face[4], cam[2],
    //      move: { rect, mode, amp }, sprites: [{ im, z, box, src }] }
    render(s) {
      gl.disable(gl.BLEND);
      gl.useProgram(scene.p);
      if (reel && reel.readyState > 1 && reel.currentTime !== shown) {
        gl.activeTexture(gl.TEXTURE12);
        gl.bindTexture(gl.TEXTURE_2D, film);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, reel);
        shown = reel.currentTime;
      }
      lights.forEach((tex, i) => bind(i, tex, scene, `l${i}`));
      bind(10, depth, scene, 'dep');
      bind(11, sway, scene, 'sway');
      bind(12, film, scene, 'film');
      Object.keys(states).forEach((k, i) => bind(13 + i, states[k], scene, k));
      gl.uniform1f(scene.u('settled'), s.settled);
      gl.uniform1f(scene.u('morn'), s.morn);
      gl.uniform4fv(scene.u('gate'), gates);
      gl.uniform1fv(scene.u('roll'), s.roll);
      gl.uniform4fv(scene.u('band'), band || [0, 1, 1, 0]);
      gl.uniform1f(scene.u('play'), band && (!reel || shown !== -1) ? 1 : 0);
      gl.uniform2fv(scene.u('cam'), s.cam);
      gl.uniform1f(scene.u('gust'), s.gust);
      gl.uniform1f(scene.u('night'), s.night);
      gl.uniform1f(scene.u('bed'), s.bed);
      gl.uniform4fv(scene.u('face'), s.face);
      gl.uniform1fv(scene.u('w'), s.w);
      gl.uniform1f(scene.u('t'), s.t);
      gl.uniform1f(scene.u('rain'), s.rain);
      gl.uniform4f(scene.u('geo'), geo.foc, geo.hor, geo.eye, 0);
      gl.uniform4fv(scene.u('drop'), s.drops);
      gl.uniform4fv(scene.u('mv'), s.move.rect);
      gl.uniform1f(scene.u('amp'), s.move.amp);
      gl.uniform1i(scene.u('mode'), s.move.mode);
      draw(scene, full);
      if (s.sprites.length) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); // what stays of the alpha is how much of the street you still see
        gl.useProgram(sprite.p);
        bind(1, depth, sprite, 'dep');
        gl.uniform2f(sprite.u('size'), W, H);
        gl.uniform2fv(sprite.u('cam'), s.cam);
        for (const q of s.sprites) {
          bind(0, q.im, sprite, 'im');
          gl.uniform1f(sprite.u('z'), q.z);
          gl.uniform3fv(sprite.u('tint'), q.tint);
          gl.uniform2fv(sprite.u('lamp'), q.lamp || [0, 0]);
          gl.uniform1f(sprite.u('own'), q.own || 0);
          gl.uniform1f(sprite.u('smear'), q.smear || 0);
          draw(sprite, full, q.box, q.src);
        }
        gl.disable(gl.BLEND);
      }
      const u = W / 1600; // blurs in pixels of the picture
      pass(full, halo[0], (1.7 * u) / W, 0, 2.2);
      pass(halo[0], halo[1], 0, (1.7 * u) / H);
      pass(full, small[0], (2.7 * u) / W, 0);
      pass(small[0], small[1], 0, (2.7 * u) / H);
      pass(small[1], wide[0], (8 * u) / W, 0);
      pass(wide[0], wide[1], 0, (8 * u) / H);
      pass(wide[1], far[0], (26 * u) / W, 0);
      pass(far[0], far[1], 0, (26 * u) / H);
      gl.useProgram(final.p);
      bind(0, full.tex, final, 'im');
      bind(1, small[1].tex, final, 'b1');
      bind(2, wide[1].tex, final, 'b2');
      bind(3, far[1].tex, final, 'b3');
      bind(4, halo[1].tex, final, 'hal');
      gl.uniform1f(final.u('t'), s.t % 600);
      bind(5, depth, final, 'dep');
      gl.uniform2fv(final.u('cam'), s.cam);
      bind(6, glow, final, 'glow');
      gl.uniform4fv(final.u('pass'), s.pass);
      gl.uniform1f(final.u('shower'), s.shower);
      gl.uniform1f(final.u('snow'), s.snow);
      gl.uniform1f(final.u('sky'), s.w[0]);
      gl.uniform1f(final.u('smoke'), s.smoke);
      draw(final, null, FULL, UP);
    },
  };
}
