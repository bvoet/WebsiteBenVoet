// Everybody on the street goes on walking while you walk into a shop, or out of one (js/street.js).
// The walk is a film of the empty street; the people are in the street's own film (cast.mp4), which
// says of each of them how far off they are. So every bit of them can be put back in the street and
// looked at from where you are by now: a net of points over their film, each at its own depth, seen
// by the walk's camera. Whoever you come close to fades, or you'd walk through them.

import { speed, TA } from './through.js?v=20261229h';

const FOC = 988; // the street's own camera: focal length and horizon in pixels, eye in metres
const HOR = 634.5;
const EYE = 2.1;

// The walks, as tools/street/walk.py has them: [when, x, z, height, yaw to the left], and where the
// horizon ends up on the tool's page, in parts of its room.
const WALK = {
  tuner: [[[0, 0, 0, 2.1, 0], [0.42, -1.7, 6.2, 1.85, 22], [0.72, -4.9, 9.05, 1.66, 74], [1, -7, 9.35, 1.6, 90]], 0.5],
  lab: [[[0, 0, 0, 2.1, 0], [0.42, -2.8, 7.4, 1.85, 24], [0.7, -6.3, 11.7, 1.68, 34], [0.86, -7.95, 13.55, 1.62, 8], [1, -8.25, 14.4, 1.6, 0]], 0.47],
  songbook: [[[0, 0, 0, 2.1, 0], [0.45, -2.8, 7.8, 1.8, 20], [0.78, -5, 13, 1.64, 5], [1, -5.175, 14.4, 1.6, 0]], 0.5],
  collection: [[[0, 0, 0, 2.1, 0], [0.45, -1.4, 7.8, 1.8, 9], [0.78, -2.36, 13, 1.64, 1], [1, -2.375, 14.4, 1.6, 0]], 0.52],
  concerts: [[[0, 0, 0, 2.1, 0], [0.45, 1.1, 7.6, 1.8, -8], [0.78, 2.3, 12.9, 1.64, 4], [1, 2.95, 14.35, 1.6, 50]], 0.5],
  kana: [[[0, 0, 0, 2.1, 0], [0.45, 3.3, 7.6, 1.8, -20], [0.78, 5.62, 13, 1.6, -2], [1, 5.55, 14.5, 1.58, 4]], 0.5],
  tone: [[[0, 0, 0, 2.1, 0], [0.42, 2.8, 7.4, 1.85, -24], [0.7, 6.3, 11.7, 1.68, -34], [0.86, 7.95, 13.55, 1.62, -8], [1, 8.25, 14.4, 1.6, 0]], 0.4],
  roof: [[[0, 0, 0, 2.1, 0], [0.45, 0, 1.6, 6.6, 0], [0.78, 0.1, 4.6, 11.4, 0], [1, 0.3, 6.2, 12.4, 0]], 395, 930], // up (roof.py): its horizon in pixels, its focal length
  fretboard: [[[0, 0, 0, 2.1, 0], [0.42, 1.7, 6.2, 1.85, -22], [0.72, 4.9, 9.05, 1.66, -74], [1, 7, 9.35, 1.6, -90]], 0.5],
};

// A cubic through the points that starts at rest and goes on at the end: through.py's spline().
function spline(t, y, end) {
  const n = t.length;
  const h = t.slice(1).map((v, i) => v - t[i]);
  const c = [0]; // elimination, top to bottom
  const d = [0];
  for (let i = 1; i < n - 1; i++) {
    const a = 1 / h[i - 1];
    const b = 2 / h[i - 1] + 2 / h[i];
    const r = 3 * ((y[i] - y[i - 1]) / h[i - 1] ** 2 + (y[i + 1] - y[i]) / h[i] ** 2);
    const m = b - a * c[i - 1];
    c[i] = 1 / h[i] / m;
    d[i] = (r - a * d[i - 1]) / m;
  }
  const m = Array(n).fill(0);
  m[n - 1] = end;
  for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  return (x) => {
    let i = 0;
    while (i < n - 2 && x >= t[i + 1]) i++;
    const u = (x - t[i]) / h[i];
    return y[i] * (2 * u ** 3 - 3 * u ** 2 + 1) + m[i] * h[i] * (u ** 3 - 2 * u ** 2 + u) + y[i + 1] * (3 * u ** 2 - 2 * u ** 3) + m[i + 1] * h[i] * (u ** 3 - u ** 2);
  };
}

// Where the camera is at u (0 in the street, 1 in the shop).
export function walkCamera(id, dawn) {
  const [keys, end, foc = 900] = WALK[id];
  const hor = foc === 900 ? 700 * end - 98 : end;
  const t = keys.map((k) => k[0]);
  const on = id === 'roof' ? [0, 0, 0, 0] : speed(id, dawn); // it stops up there, not in a shop
  const at = [1, 2, 3, 4].map((i) => spline(t, keys.map((k) => k[i]), on[i - 1] * TA));
  return (u) => {
    const q = u * u * (3 - 2 * u);
    const [x, z, y, yaw] = at.map((f) => f(u));
    return { x, z, y, yaw: (yaw * Math.PI) / 180, foc: FOC + (foc - FOC) * q, hor: HOR + (hor - HOR) * q, q: foc === 900 ? q : 0 };
  };
}

const VERT = `#version 300 es
in vec2 p; out vec2 uv; out vec3 at; out float far;
uniform sampler2D film; uniform vec4 band; uniform vec4 cam; uniform vec2 lens; uniform bool road;
void main() {
  uv = p; vec2 px = vec2(p.x * 1600., (band.x + p.y * (band.y - band.x)) * 900.);
  float z = road ? ${(EYE * FOC).toFixed(1)} / max(px.y - ${HOR}, 40.) : 4. / max(textureLod(film, vec2(.5 + clamp(p.x, .002, .998) * .5, band.z + .001 + p.y * (.998 - band.z)), 0.).r, .1);
  at = vec3((px.x - 800.) / ${FOC}. * z, ${EYE} - (px.y - ${HOR}) / ${FOC}. * z, z);
  vec2 d = at.xz - cam.xy; float s = sin(cam.w), c = cos(cam.w), r = d.x * c + d.y * s; far = -d.x * s + d.y * c;
  gl_Position = vec4(lens.x * r / 800., ((450. - lens.y) * far + lens.x * (at.y - cam.z)) / 450., far - .4, far);
}`;

const FRAG = `#version 300 es
precision highp float; in vec2 uv; in vec3 at; in float far; out vec4 o;
uniform sampler2D film; uniform vec4 band; uniform vec4 cam; uniform bool road; uniform bool queue; uniform float expo;
vec3 curve(vec3 v) { return (v * (.22 * v + .03) + .002) / (v * (.22 * v + .30) + .06) - .0333333; }
float away(vec2 q) { return 4. / max(texture(film, vec2(.5 + clamp(q.x, .002, .998) * .5, band.z + .001 + clamp(q.y, .004, .996) * (.998 - band.z))).r, .1); }
void main() {
  float who = texture(film, vec2(clamp(uv.x, .002, .998) * .5, band.z + .001 + uv.y * (.998 - band.z))).r, a;
  if (road) a = step(at.z, 12.4) * smoothstep(.02, .42, who) * (1. - smoothstep(.55, .9, who)) * (1. - smoothstep(4., 8., cam.y)) * .9;
  else {
    a = smoothstep(.66, .92, who) * smoothstep(1., 2.3, far);
    // The net stretched from one of them to somebody further off: not a person, but the rim between.
    // In the film's own steps (4 / metres, 8 bits): further off a step is more metres.
    float lo = 9., hi = 0.; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { float z = 4. / away(uv + vec2(float(i) * .0028, float(j) * .008)); lo = min(lo, z); hi = max(hi, z); }
    if (abs(4. / at.z - 4. / away(uv)) > .016 || hi - lo > .034 || at.y > 2.7) a = 0.;
    // Only who is out in the open: the ones inside are in the walk's own film.
    bool alley = abs(at.x) < 1.15, line = queue && at.x > 1.4 && at.x < 3.6;
    if (at.z > (alley ? 30. : line ? 14.4 : 13.5)) a = 0.;
    // Whoever is in the alley shows through its mouth only, and nobody does once you're in a shop.
    if (at.z > 13.8 && !line && (cam.y > 13.7 || abs(mix(cam.x, at.x, (13.8 - cam.y) / (at.z - cam.y))) > 1.02)) a = 0.;
    // Behind the corner of the first shop on either side by now.
    float wall = at.x < 0. ? -6.6 : 6.6; if (abs(at.x) > 6.6 && abs(cam.x) < 6.6) { float k = (wall - cam.x) / (at.x - cam.x); if (mix(cam.y, at.z, k) < 10.3) a = 0.; }
    // Behind the parked bicycles: they are cut out by the wheels, and from anywhere else that shows.
    if (!queue && at.z > 12.35 && at.y < 1.9 && at.x > .9 && at.x < 4.6) a *= 1. - smoothstep(.4, 2.6, cam.y);
  }
  if (a < .004) discard;
  vec3 x = texture(film, vec2(uv.x, clamp(uv.y, .002, .998) * band.z)).rgb; x = x * x * x * 16. * expo;
  x = .2 * pow(max(x, 0.) / .2, vec3(1.2)) + .0008; x = curve(x * 2.64) / curve(vec3(13.2));
  x = mix(x * 12.92, 1.055 * pow(max(x, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, x));
  o = vec4(x * a, a);
}`;

// A canvas that lies over the walk's film. draw(u) shows everybody from there; null without WebGL2.
export function createWalkers(id, reel, band, dawn) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 900 });
  canvas.className = 'walk__people';
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false });
  if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) return null;
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(s)); return null; }
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  gl.useProgram(p);
  const u = (n) => gl.getUniformLocation(p, n);
  const [NX, NY] = [320, 100];
  const net = new Float32Array((NX + 1) * (NY + 1) * 2);
  for (let j = 0, k = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { net[k++] = i / NX; net[k++] = j / NY; }
  const tri = new Uint16Array(NX * NY * 6);
  for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i; for (const v of [a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1]) tri[k++] = v; }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, net, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(p, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.uniform4fv(u('band'), band);
  gl.uniform1i(u('queue'), id === 'concerts');
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);
  const where = walkCamera(id, dawn);
  const [cam, lens, expo, road] = ['cam', 'lens', 'expo', 'road'].map(u);
  let shown = -1;
  return {
    canvas,
    draw(v) {
      if (reel.readyState < 2 || gl.isContextLost()) return;
      if (reel.currentTime !== shown) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, reel); shown = reel.currentTime; }
      const c = where(v);
      gl.uniform4f(cam, c.x, c.z, c.y, c.yaw);
      gl.uniform2f(lens, c.foc, c.hor);
      gl.uniform1f(expo, 1 - 0.483 * c.q); // the walk's film gets used to the light inside
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.uniform1i(road, 1);
      gl.drawElements(gl.TRIANGLES, tri.length, gl.UNSIGNED_SHORT, 0);
      gl.enable(gl.DEPTH_TEST);
      gl.uniform1i(road, 0);
      gl.drawElements(gl.TRIANGLES, tri.length, gl.UNSIGNED_SHORT, 0);
    },
    end() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
