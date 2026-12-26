// The street's picture (js/street.js), put together from light. tools/street/ rendered it once
// for every group of lamps: the sky, each of the eight shops, the street. Light adds up, so
// this sums the ten images with a dial for each. Turn a shop up and its walls and the wet road
// in front of it answer, because that light was really traced. On top: puddles that ripple, a
// piece of a shop that moves, people and the train (behind whatever stands nearer), and bloom.
// The depth image also lets the camera move (LOOK): whatever stands nearer slides further. The
// rest of what never stands still is in here too: signs, windows, cloud, wind, rain and smoke.

const VERT = `#version 300 es
in vec2 p; out vec2 uv; uniform vec4 box; uniform vec4 src;
void main() { uv = mix(src.xy, src.zw, p); vec2 q = mix(box.xy, box.zw, p); gl_Position = vec4(q.x * 2. - 1., 1. - q.y * 2., 0., 1.); }`;

// Where the picture has what you'd see here once the camera has moved by `cam` (in pixels for a
// thing at one metre). The poles, and the wires the page draws, stay where they are.
export const STILL = 11.6;
const LOOK = `uniform sampler2D dep; uniform vec2 cam;
vec2 look(vec2 p) {
  if (abs(cam.x) + abs(cam.y) < .5) return p;
  vec2 k = cam * vec2(1., -1.) / vec2(1600., 900.); const float still = 1. / ${STILL.toFixed(1)};
  for (int i = 0; i < 10; i++) { float a = .128 * (1. - float(i) / 10.); vec2 q = p + k * (a - still); float r = texture(dep, q).g * .25; if (r > a - .0128) {
    for (int j = 0; j < 3; j++) { float n = texture(dep, p + k * (r - still)).g * .25; if (abs(n - r) > .008) break; r = n; } // settle on a sloping road
    return p + k * (r - still);
  } }
  return p - k * still;
}`;

// Light is kept as the cube root of itself over 16: a street at night needs its fine steps in the dark.
const LIGHT = `vec3 enc(vec3 c) { return pow(clamp(c / 16., 0., 1.), vec3(1. / 3.)); } vec3 dec(vec3 v) { return v * v * v * 16.; }`;

const SCENE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; ${LOOK} ${LIGHT}
uniform sampler2D l0, l1, l2, l3, l4, l5, l6, l7, l8, l9, sway, win;
uniform vec4 beam[3]; uniform vec3 glow[3]; uniform float gust;
uniform float w[10]; uniform float t, rain; uniform vec4 geo; // focal, horizon, eye, 0
uniform vec4 drop[8]; uniform vec4 mv; uniform float amp; uniform int mode;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
vec2 ring(vec2 p, vec2 c, float age, float size) {
  vec2 d = p - c; float r = length(d) + 1e-4, x = r - age * size;
  return d / r * sin(x * 34.) * exp(-abs(x) * 11.) * exp(-age * 2.4);
}
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
bool in4(vec2 p, vec4 r) { return p.x > r.x && p.y > r.y && p.x < r.z && p.y < r.w; }
float body(vec2 p, float x, float way, float row, float ph) { // somebody behind a curtain: 1 m by 1.5 out of windows.webp, 16 frames a row
  vec2 q = vec2((p.x - x) * way / 70. + .5, (p.y - 378.) / 105.); if (min(q.x, q.y) < .02 || max(q.x, q.y) > .98) return 0.;
  float f = fract(ph) * 16., k = floor(f); vec2 s = vec2(1. / 16., 1. / 3.);
  return mix(texture(win, (q + vec2(k, row)) * s).r, texture(win, (q + vec2(mod(k + 1., 16.), row)) * s).r, f - k);
}
float signs(vec2 p, float b) { // b: how bright it is there, so a dark window takes no wall with it
  if (in4(p, vec4(458, 108, 522, 302))) { float f = (p.y - 108.) / 194.; return fract(t / 9.) < .13 ? (sin(t * 15.) > 0. ? 1.5 : .35) : .5 + .95 * smoothstep(.2, 1., .5 + .5 * cos(6.283 * (f * 1.4 - t * .8))); } // pachinko: light runs down it
  if (in4(p, vec4(562, 170, 699, 236))) { float k = floor((p.x - 566.) / 43.), c = mod(t, 8.); return c < .6 + k * .55 || (c > 5.8 && fract(c * 1.4) < .5) ? mix(1., .1, smoothstep(.06, .3, b)) : 1.5; } // camera: letter by letter, then it blinks
  if (in4(p, vec4(1268, 52, 1352, 230))) { float d = abs(p.y - 52. - 178. * fract(t / 3.4) * 1.5 + 45.) / 34.; return .8 + .55 * exp(-d * d); } // karaoke
  if (in4(p, vec4(145, 26, 224, 180))) { return hash(vec2(floor(t / 4.), 3.)) > .55 && fract(t / 4.) < .14 ? .35 + .65 * step(.5, hash(vec2(floor(t * 16.), 7.))) : 1.; } // a tube on its way out
  if (in4(p, vec4(352, 100, 536, 300))) { vec2 k = floor(vec2((p.x - 281.3) / 51.05, p.y / 127.6)); return hash(vec2(k.x + k.y * 7., floor(t / 11. + hash(k + 5.)))) > .4 ? 1. : mix(1., .2, smoothstep(.1, .3, b)); } // offices going home
  if (in4(p, vec4(1076, 100, 1240, 300)) && p.x < 1184. + step(150., p.y) * 60.) { vec2 k = floor(vec2((p.x - 1076.6) / 50.6, p.y / 122.5)); if (p.x > 1130. && p.x < 1175.) return 1.; return hash(vec2(k.x + k.y * 5., floor(t / 11. + hash(k + 3.)))) > .4 ? 1. : mix(1., .2, smoothstep(.1, .3, b)); }
  if (in4(p, vec4(977, 380, 1049, 466))) return 1. - .88 * max(body(p, 996., 1., 0., t * .92), body(p, 1031., 1., 1., t * .92)); // dancing over the live house
  if (in4(p, vec4(555, 380, 628, 468))) { float a = mod(t / 6.5, 2.), way = a > 1. ? -1. : 1.; a = fract(a); return 1. - .85 * body(p, way > 0. ? mix(500., 685., a) : mix(685., 500., a), way, 2., a * 2.03); } // and somebody on the phone, up and down
  if (in4(p, vec4(1338, 672, 1377, 758))) return .85 + .5 * smoothstep(.75, 1., sin((p.x * .7 + p.y) * .045 - t * 2.6)); // the drinks machine
  return 1.;
}
void main() {
  vec2 u = look(uv), px = u * vec2(1600., 900.);
  float d0 = texture(dep, u).r, z = 4. / max(d0, .004);
  vec4 sw = texture(sway, u); sw.g = texelFetch(sway, ivec2(clamp(u, 0., .9999) * vec2(textureSize(sway, 0))), 0).g; // r: hangs in the wind, g: which one it is, b: somebody standing
  if (sw.r + sw.b > .01) { float a = sw.g * 40.; u.x += (sw.r * 5.5 * gust * (sin(t * 1.9 + a) + .5 * sin(t * 3.1 + a * 2.)) + sw.b * 1.8 * (sin(t * .8 + a) + .6 * sin(t * 1.37 + a * 3.))) / 1600.; }
  float y = geo.z - (px.y - geo.y) / geo.x * z;
  if (y < .07 && px.y > geo.y + 60. && z < 14.) { // the wet road
    vec2 g = vec2((px.x - 800.) / geo.x * z, z), n = vec2(0.);
    for (int i = 0; i < 8; i++) if (drop[i].w > 0.) n += ring(g, drop[i].xy, t - drop[i].z, 1.15) * drop[i].w;
    if (rain > 0.) { vec2 c = floor(g * 1.7); for (int k = 0; k < 2; k++) { vec2 q = c + float(k) * 17.; float h = hash(q), a = fract(t * .42 + h); vec2 at = (c + .25 + .5 * vec2(hash(q + 3.), hash(q + 9.))) / 1.7; if (hash(q + floor(t * .42 + h)) > .7 - .65 * (rain - 1.)) n += ring(g, at, a * 1.6, .34) * .45; } }
    u += n * vec2(.0052, .0105) * (9. / z);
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
  if (gust > 0.) c *= signs(px, max(c.r, c.g) * 16.); // still air: everything lit and at rest
  if (y < .2 && z < 13.) for (int i = 0; i < 3; i++) if (beam[i].w > 0.) { // lamps going by, on the wet road
    float zg = (geo.z - (y > .07 ? .14 : 0.)) * geo.x / (px.y - geo.y); vec2 g = vec2((px.x - 800.) / geo.x * zg, zg) - beam[i].xy; /* worked out on the ground: the depth image goes in steps */ float d = g.x * beam[i].z; if (d < 0.) continue;
    float k = g.y / (.55 + d * .34); c += glow[i] * beam[i].w * exp(-k * k) * smoothstep(0., .9, d) / (1. + d * d * .16) * smoothstep(.2, .11, y) * (.2 + .6 * noise(g * vec2(3., 9.)) + 1.8 * dot(c, vec3(.3, .5, .2)));
  }
  o = vec4(pow(min(c, 1.), vec3(1. / 3.)), 1.); // over 16, as the images are (the sky's is over 1.6)
}`;

// Somebody passing: kind 0 is themselves, 1 their mirror image in the road (whole where water
// stands, a smear where it is only wet: blue in the depth image), 2 the shadow at their feet.
const SPRITE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; ${LOOK} ${LIGHT}
uniform sampler2D im; uniform vec2 size; uniform float z, a, lit, hot, t; uniform int kind;
void main() {
  vec2 s = gl_FragCoord.xy / size; s.y = 1. - s.y; vec2 u = uv, at = look(s); vec3 d = texture(dep, at).rgb;
  if (kind == 2) { vec2 q = uv * 2. - 1.; o = vec4(0., 0., 0., a * exp(-dot(q, q) * 3.2)); return; }
  float k = a, shade = 1.;
  if (kind == 0 && 4. / max(d.r, .004) < z - .12) {
    if (z < 18. || 4. / max(d.g, .004) < z - .12) discard;
    shade = .1; // the train behind an aerial or the railing: dark against its windows, not lit by the sign it hides
  }
  if (kind == 1) {
    float w = d.b, pool = smoothstep(.4, .85, w), film = clamp(w / .22, 0., 1.);
    if (w < .01) discard;
    u.x += (sin(s.y * 900. + t * 2.) + .6 * sin(s.y * 2100. - t * 3.)) * mix(.012, .003, pool);
    k *= mix(film * .2, .8, pool);
  }
  vec4 c = kind == 1 ? textureLod(im, u, 0.) : texture(im, u);
  c.rgb = pow(c.rgb, vec3(2.2)); c.rgb *= shade * lit * (1. + hot * smoothstep(.9, 1., max(c.r, c.g))); // hot: its lamps
  o = vec4(enc(c.rgb) * c.a * k, c.a * k);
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
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D im, b1, b2, b3, hal; uniform float t, shower, smoke; ${LIGHT}
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float drops(vec2 p, float wide, float tall, float v) { // one sheet of rain
  p.x += p.y * .07; float k = floor(p.x / wide), h = hash(vec2(k, wide)); float y = p.y / tall - t * v * (.85 + .3 * h) + h * 31.; float f = fract(y);
  return step(hash(vec2(k, floor(y))), .5 * shower) * smoothstep(.5, .1, abs(fract(p.x / wide) - .5) * wide * .55) * f * f * step(.35, f);
}
vec3 film(vec3 v) { return (v * (.22 * v + .03) + .002) / (v * (.22 * v + .30) + .06) - .0333333; }
vec3 tone(vec3 x) { x = .2 * pow(max(x, 0.) / .2, vec3(1.2)) + .0008; return film(x * 2.64) / film(vec3(13.2)); }
void main() {
  vec3 c = dec(texture(im, uv).rgb), b = dec(texture(b2, uv).rgb);
  c = c * .965 + dec(texture(b1, uv).rgb) * .0175 + b * .0105 + dec(texture(b3, uv).rgb) * .007 + dec(texture(hal, uv).rgb) * vec3(1., .35, .12) * .045;
  vec2 p = vec2(uv.x * 1600., 900. - uv.y * 900.);
  float up = (668. - p.y) / 330.; // smoke off the grills in the alley
  if (smoke > 0. && up > 0. && up < 1.) {
    float x = (p.x - 800. - 46. * up * up + 20. * up * sin(t * .5 + up * 4.)) / (34. + 74. * up);
    vec2 q = vec2(p.x * .02, p.y * .014 + t * .62); float f = noise(q + noise(q * 1.8 + t * .2) * 1.3) * .6 + noise(q * 2.6 + vec2(t * .16, t * .3)) * .28 + noise(q * 6. + vec2(0., t * .7)) * .14;
    c += vec3(.95, .74, .6) * smoke * exp(-x * x * 2.2) * smoothstep(0., .16, up) * pow(1. - up, 1.3) * smoothstep(.3, .78, f) * .2;
  }
  if (shower > 0.) c += (b * .35 + vec3(.02, .024, .034)) * (drops(p, 5., 90., 11.) * .5 + drops(p + 71., 9., 150., 9.) * .75 + drops(p + 13., 21., 260., 7.5) * .9);
  c = tone(c); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  vec2 g = gl_FragCoord.xy + fract(t) * 61.; float n = hash(g * .7) + hash(g * 1.3 + 9.) + hash(g * .9 + 31.) - 1.5;
  o = vec4(c + n * .024 * clamp(1. - abs(c * 2. - .8) * .5, .3, 1.), 1.);
}`;

export function createStreetGL(canvas, geo) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl || gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) < 13) return null;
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
  const texture = (w, h, src = null, near = false) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, fine ? gl.RGBA16F : gl.RGBA, w, h, 0, gl.RGBA, fine ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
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
  let win = dark;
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
    setLight(i, src) { lights[i] = texture(0, 0, src); },
    setDepth(src) { depth = texture(0, 0, src, true); },
    setWindows(src) { win = texture(0, 0, src); },
    setSway(src) { sway = texture(0, 0, src); },
    image: (src) => texture(0, 0, src),
    lost: () => gl.isContextLost(),
    // s: { t, w[10], drops[8][4], rain, shower, smoke, gust, cam[2], beams[3][4], glows[3][3],
    //      move: { rect, mode, amp }, sprites: [{ im, z, box, src, a, lit, kind, hot }] }
    render(s) {
      gl.disable(gl.BLEND);
      gl.useProgram(scene.p);
      lights.forEach((tex, i) => bind(i, tex, scene, `l${i}`));
      bind(10, depth, scene, 'dep');
      bind(11, sway, scene, 'sway');
      bind(12, win, scene, 'win');
      gl.uniform2fv(scene.u('cam'), s.cam);
      gl.uniform1f(scene.u('gust'), s.gust);
      gl.uniform4fv(scene.u('beam'), s.beams);
      gl.uniform3fv(scene.u('glow'), s.glows);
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
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(sprite.p);
        bind(1, depth, sprite, 'dep');
        gl.uniform2f(sprite.u('size'), W, H);
        gl.uniform2fv(sprite.u('cam'), s.cam);
        gl.uniform1f(sprite.u('t'), s.t);
        for (const q of s.sprites) {
          bind(0, q.im, sprite, 'im');
          for (const k of ['z', 'a', 'lit', 'hot']) gl.uniform1f(sprite.u(k), q[k] || 0);
          gl.uniform1i(sprite.u('kind'), q.kind || 0);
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
      gl.uniform1f(final.u('shower'), s.shower);
      gl.uniform1f(final.u('smoke'), s.smoke);
      draw(final, null, FULL, UP);
    },
  };
}
