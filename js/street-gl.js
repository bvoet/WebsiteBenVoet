// The street's picture (js/street.js), put together from light. tools/street/ rendered it once
// for every group of lamps: the sky, each of the eight shops, the street. Light adds up, so
// this sums the ten images with a dial for each. Turn a shop up and its walls and the wet road
// in front of it answer, because that light was really traced. On top: puddles that ripple, a
// piece of a shop that moves, people and the train (behind whatever stands nearer), and bloom.

const VERT = `#version 300 es
in vec2 p; out vec2 uv; uniform vec4 box; uniform vec4 src;
void main() { uv = mix(src.xy, src.zw, p); vec2 q = mix(box.xy, box.zw, p); gl_Position = vec4(q.x * 2. - 1., 1. - q.y * 2., 0., 1.); }`;

const SCENE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D l0, l1, l2, l3, l4, l5, l6, l7, l8, l9, dep;
uniform float w[10]; uniform float t, rain; uniform vec4 geo; // focal, horizon, eye, 0
uniform vec4 drop[8]; uniform vec4 mv; uniform float amp; uniform int mode;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
vec2 ring(vec2 p, vec2 c, float age, float size) {
  vec2 d = p - c; float r = length(d) + 1e-4, x = r - age * size;
  return d / r * sin(x * 34.) * exp(-abs(x) * 11.) * exp(-age * 2.4);
}
void main() {
  vec2 u = uv, px = uv * vec2(1600., 900.);
  float z = 4. / max(texture(dep, uv).r, .004);
  float y = geo.z - (px.y - geo.y) / geo.x * z;
  if (y < .07 && px.y > geo.y + 60. && z < 14.) { // the wet road
    vec2 g = vec2((px.x - 800.) / geo.x * z, z), n = vec2(0.);
    for (int i = 0; i < 8; i++) if (drop[i].w > 0.) n += ring(g, drop[i].xy, t - drop[i].z, 1.15) * drop[i].w;
    if (rain > 0.) { vec2 c = floor(g * 1.7); for (int k = 0; k < 2; k++) { vec2 q = c + float(k) * 17.; float h = hash(q), a = fract(t * .42 + h); vec2 at = (c + .25 + .5 * vec2(hash(q + 3.), hash(q + 9.))) / 1.7; if (hash(q + floor(t * .42 + h)) > .62) n += ring(g, at, a * 1.6, .34) * .45; } }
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
  s = texture(l0, u).rgb; c += s * s * w[0] * .1; s = texture(l1, u).rgb; c += s * s * w[1]; s = texture(l2, u).rgb; c += s * s * w[2];
  s = texture(l3, u).rgb; c += s * s * w[3]; s = texture(l4, u).rgb; c += s * s * w[4]; s = texture(l5, u).rgb; c += s * s * w[5];
  s = texture(l6, u).rgb; c += s * s * w[6]; s = texture(l7, u).rgb; c += s * s * w[7]; s = texture(l8, u).rgb; c += s * s * w[8];
  s = texture(l9, u).rgb; c += s * s * w[9];
  o = vec4(sqrt(min(c, 1.)), 1.); // still over 6, square rooted, as the images are (the sky's is over .6)
}`;

const SPRITE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D im, dep; uniform vec2 size; uniform float z, a, lit, wob, t;
void main() {
  vec2 s = gl_FragCoord.xy / size; s.y = 1. - s.y; vec2 u = uv;
  if (wob > 0.) u.x += sin(uv.y * 60. + t * 3.) * wob;
  if (4. / max(texture(dep, s).r, .004) < z - .12) discard;
  vec4 c = texture(im, u); vec3 l = pow(c.rgb, vec3(2.2)) * lit; o = vec4(sqrt(min(l / 6., 1.)) * c.a * a, c.a * a);
}`;

const BLUR = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D im; uniform vec2 d; uniform float cut;
void main() {
  vec3 c = vec3(0.); float s = 0.;
  for (int i = -6; i <= 6; i++) { float g = exp(-float(i * i) / 14.); vec3 v = texture(im, uv + d * float(i)).rgb; if (cut > 0.) { v = v * v * 6.; v = max(v - cut, 0.); v = sqrt(min(v / 6., 1.)); } c += v * g; s += g; }
  o = vec4(c / s, 1.);
}`;

const FINAL = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D im, b1, b2; uniform float t;
vec3 tone(vec3 x) { x *= .82; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() {
  vec3 c = texture(im, uv).rgb; c = c * c * 6.;
  vec3 a = texture(b1, uv).rgb, b = texture(b2, uv).rgb; c += a * a * 6. * .16 + b * b * 6. * .2;
  c = tone(c); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float n = fract(sin(dot(gl_FragCoord.xy + fract(t) * 61., vec2(12.9898, 78.233))) * 43758.5453);
  o = vec4(c + (n - .5) * .022, 1.);
}`;

export function createStreetGL(canvas, geo) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl || gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) < 12) return null;
  const fine = gl.getExtension('EXT_color_buffer_float'); // else a dark sky shows its steps
  const W = canvas.width;
  const H = canvas.height;

  const program = (frag) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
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

  const texture = (w, h, src = null, near = false) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    else gl.texImage2D(gl.TEXTURE_2D, 0, fine ? gl.RGBA16F : gl.RGBA, w, h, 0, gl.RGBA, fine ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const target = (w, h) => {
    const tex = texture(w, h);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, f, w, h };
  };
  const dark = texture(1, 1);
  const lights = Array(10).fill(dark);
  let depth = dark;
  const full = target(W, H);
  const small = [target(W / 4, H / 4), target(W / 4, H / 4)];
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
    image: (src) => texture(0, 0, src),
    lost: () => gl.isContextLost(),
    // s: { t, w[10], drops[8][4], rain, move: { rect, mode, amp }, sprites: [{ im, z, box, src, a, lit, wob }] }
    render(s) {
      gl.disable(gl.BLEND);
      gl.useProgram(scene.p);
      lights.forEach((tex, i) => bind(i, tex, scene, `l${i}`));
      bind(10, depth, scene, 'dep');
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
        gl.uniform1f(sprite.u('t'), s.t);
        for (const q of s.sprites) {
          bind(0, q.im, sprite, 'im');
          for (const k of ['z', 'a', 'lit', 'wob']) gl.uniform1f(sprite.u(k), q[k] || 0);
          draw(sprite, full, q.box, q.src);
        }
        gl.disable(gl.BLEND);
      }
      pass(full, small[0], 1.6 / W, 0, 0.75);
      pass(small[0], small[1], 0, 5 / H);
      pass(small[1], small[0], 5 / W, 0);
      pass(small[0], wide[0], 16 / W, 0);
      pass(wide[0], wide[1], 0, 16 / H);
      gl.useProgram(final.p);
      bind(0, full.tex, final, 'im');
      bind(1, small[0].tex, final, 'b1');
      bind(2, wide[1].tex, final, 'b2');
      gl.uniform1f(final.u('t'), s.t % 10);
      draw(final, null, FULL, UP);
    },
  };
}
