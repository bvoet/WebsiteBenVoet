// A small path tracer for the landing page's street (scene.py writes the scene, render.py runs both).
// Quads and round cones, people (figure.py), textured lights, wet ground, thin glass. Every light belongs to a group
// (0 the sky, 1-8 the shops, 9 the street) and every group is kept in its own image, so the page
// can turn a shop's light up and the walls and the wet road around it answer.
//   g++ -O3 -march=native -ffast-math -std=c++17 trace.cpp -o trace && ./trace scene.txt outdir
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <thread>
#include <vector>
using namespace std;
typedef float F;
struct V { F x, y, z; V(F a = 0) : x(a), y(a), z(a) {} V(F a, F b, F c) : x(a), y(b), z(c) {} F operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; } };
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline V operator*(V a, F b) { return {a.x * b, a.y * b, a.z * b}; }
static inline V operator/(V a, V b) { return {a.x / b.x, a.y / b.y, a.z / b.z}; }
static inline V &operator+=(V &a, V b) { a = a + b; return a; }
static inline F dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline F len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { return a * (1 / len(a)); }
static inline F lum(V a) { return .2126f * a.x + .7152f * a.y + .0722f * a.z; }
static inline V vmin(V a, V b) { return {min(a.x, b.x), min(a.y, b.y), min(a.z, b.z)}; }
static inline V vmax(V a, V b) { return {max(a.x, b.x), max(a.y, b.y), max(a.z, b.z)}; }
const F PI = 3.14159265f, INF = 1e9f;

struct Rng { uint64_t s; Rng(uint64_t a) : s(a * 0x9E3779B97F4A7C15ull + 1) { (*this)(); (*this)(); } F operator()() { s ^= s << 13; s ^= s >> 7; s ^= s << 17; return (uint32_t)(s >> 40) * (1.f / 16777216.f); } };

struct Tex { int w, h; vector<uint8_t> d; };
struct Mat { int type = 0; V col{.5f}; F rough = .3f; F emis = 0; int group = 0, tex = -1; F noise = 0, nscale = 1; };
// type: 0 matt, 1 metal, 2 coated (matt under a clear, maybe wet, skin), 3 thin glass
struct Quad { V o, u, v, n, du, dv; int m; F area; };
struct Cone { V a, b; F ra, rb; int m; };
struct Ref { V lo, hi, c; int id; }; // id >= 0 quad (from BODY on a body), else ~cone
// A body: groups of one material, each a soft union of round cones (flattened along n), wrinkled
// along its cloth and cut off by a plane. Found by walking along the ray by its distance.
struct Part { V a, b, n; F ra, rb, f; };
struct Group { int m; F k, amp, fx, fy; V cn; F cc; bool cut = false; vector<Part> p; V lo, hi; };
struct Body { vector<Group> g; V lo, hi, up; };
const int BODY = 1 << 28; vector<Body> bodies;
struct Node { V lo, hi; int l, n; };
vector<Tex> texs; vector<Mat> mats; vector<Quad> quads; vector<Cone> cones; vector<Ref> refs; vector<Node> nodes;
vector<int> lights; vector<F> lcdf; vector<F> lpdf;
F lin[256];

static F h3(int x, int y, int z) { uint32_t n = x * 374761393u + y * 668265263u + z * 2147483647u; n = (n ^ (n >> 13)) * 1274126177u; return ((n ^ (n >> 16)) & 0xffffff) / 16777215.f; }
static F noise(V p) {
  int x = floorf(p.x), y = floorf(p.y), z = floorf(p.z); F u = p.x - x, v = p.y - y, w = p.z - z;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  auto L = [](F a, F b, F t) { return a + (b - a) * t; };
  return L(L(L(h3(x, y, z), h3(x + 1, y, z), u), L(h3(x, y + 1, z), h3(x + 1, y + 1, z), u), v), L(L(h3(x, y, z + 1), h3(x + 1, y, z + 1), u), L(h3(x, y + 1, z + 1), h3(x + 1, y + 1, z + 1), u), v), w);
}
static F fbm(V p, int o = 4) { F s = 0, a = .5f; for (int i = 0; i < o; i++) { s += a * noise(p); p = p * 2.03f + V(17.1f, 3.7f, 9.2f); a *= .5f; } return s; }

static void texel(const Mat &m, F u, F v, V &c, F &a) {
  const Tex &t = texs[m.tex];
  F x = u * t.w - .5f, y = (1 - v) * t.h - .5f; int x0 = floorf(x), y0 = floorf(y); F fx = x - x0, fy = y - y0;
  c = V(0); a = 0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    int X = min(max(x0 + i, 0), t.w - 1), Y = min(max(y0 + j, 0), t.h - 1); const uint8_t *p = &t.d[(Y * t.w + X) * 4];
    F w = (i ? fx : 1 - fx) * (j ? fy : 1 - fy); c += V(lin[p[0]], lin[p[1]], lin[p[2]]) * w; a += w * p[3] / 255.f;
  }
}

struct Hit { F t = INF; int id = 0; F u = 0, v = 0; bool ok = false; };
static inline bool hitQuad(const Quad &q, V o, V d, F tmax, F &t, F &u, F &v) {
  F dn = dot(d, q.n); if (fabsf(dn) < 1e-7f) return false;
  t = dot(q.o - o, q.n) / dn; if (t < 1e-4f || t >= tmax) return false;
  V p = o + d * t - q.o; u = dot(p, q.du); if (u < 0 || u > 1) return false; v = dot(p, q.dv); return v >= 0 && v <= 1;
}
static inline bool hitCone(const Cone &c, V ro, V rd, F tmax, F &t) { // after Inigo Quilez, round cone
  V ba = c.b - c.a, oa = ro - c.a, ob = ro - c.b; F rr = c.ra - c.rb, m0 = dot(ba, ba), m1 = dot(ba, oa), m2 = dot(ba, rd), m3 = dot(rd, oa), m5 = dot(oa, oa), m6 = dot(ob, rd), m7 = dot(ob, ob);
  F d2 = m0 - rr * rr, k2 = d2 - m2 * m2, k1 = d2 * m3 - m1 * m2 + m2 * rr * c.ra, k0 = d2 * m5 - m1 * m1 + m1 * rr * c.ra * 2 - m0 * c.ra * c.ra, h = k1 * k1 - k0 * k2;
  if (h >= 0 && fabsf(k2) > 1e-12f) { F tt = (-sqrtf(h) - k1) / k2, y = m1 - c.ra * rr + tt * m2; if (y > 0 && y < d2) { t = tt; return t > 1e-4f && t < tmax; } }
  F h1 = m3 * m3 - m5 + c.ra * c.ra, h2 = m6 * m6 - m7 + c.rb * c.rb; if (max(h1, h2) < 0) return false;
  t = INF; if (h1 > 0) t = -m3 - sqrtf(h1); if (h2 > 0) { F s = -m6 - sqrtf(h2); if (s < t) t = s; }
  return t > 1e-4f && t < tmax;
}
static inline F sdPart(const Part &c, V p) { // round cone, after Inigo Quilez
  F sq = 1; if (c.f != 1) { V m = (c.a + c.b) * .5f; F h = dot(p - m, c.n); p = p + c.n * (h / c.f - h); sq = min(1.f, c.f); }
  V ba = c.b - c.a, pa = p - c.a; F l2 = dot(ba, ba), rr = c.ra - c.rb, a2 = l2 - rr * rr; if (a2 <= 0) return (len(c.ra > c.rb ? pa : p - c.b) - max(c.ra, c.rb)) * sq;
  F il2 = 1 / l2, y = dot(pa, ba), z = y - l2; V q = pa * l2 - ba * y; F x2 = dot(q, q), y2 = y * y * l2, z2 = z * z * l2, k = (rr > 0 ? 1 : rr < 0 ? -1 : 0) * rr * rr * x2;
  if ((z > 0 ? 1 : -1) * a2 * z2 > k) return (sqrtf(x2 + z2) * il2 - c.rb) * sq;
  if ((y > 0 ? 1 : -1) * a2 * y2 < k) return (sqrtf(x2 + y2) * il2 - c.ra) * sq;
  return ((sqrtf(x2 * a2 * il2) + y * rr) * il2 - c.ra) * sq;
}
static F noise(V p);
static F sdBody(const Body &b, V p, int &gi) {
  F best = INF; gi = 0;
  for (int i = 0; i < (int)b.g.size(); i++) { const Group &g = b.g[i];
    V o = vmax(vmax(g.lo - p, p - g.hi), V(0)); F far = dot(o, o); if (best < INF && best > 0 && far > best * best) continue; if (far > .01f) { F d = sqrtf(far) + .005f; if (d < best) best = d, gi = i; continue; }
    F d = INF; for (const Part &c : g.p) { F e = sdPart(c, p); if (d == INF) d = e; else { F h = max(g.k - fabsf(d - e), 0.f) / g.k; d = min(d, e) - h * h * g.k * .25f; } }
    if (g.cut) d = max(d, dot(p, g.cn) - g.cc);
    if (g.amp > 0 && d < .04f) { V q(p.x * g.fx, p.y * g.fy, p.z * g.fx); F n = noise(q + V(noise(q * .6f + V(9, 2, 5)) * 1.6f)); d += (fabsf(n - .5f) * 2 - .5f) * g.amp; }
    if (d < best) best = d, gi = i; }
  return best;
}
static bool hitBody(const Body &b, V o, V d, F t0, F tmax, F &t, int &gi) {
  t = max(t0, 1e-4f);
  for (int i = 0; i < 110 && t < tmax; i++) { V p = o + d * t; F s = sdBody(b, p, gi); if (s < 2.5e-4f) return true; t += max(s * .62f, 2e-4f); V q = o + d * t; if ((d.x > 0 ? q.x > b.hi.x : q.x < b.lo.x) || (d.y > 0 ? q.y > b.hi.y : q.y < b.lo.y) || (d.z > 0 ? q.z > b.hi.z : q.z < b.lo.z)) return false; }
  return false;
}
static V bodyN(const Body &b, V p) { const F e = 7e-4f; int g; V a(1, -1, -1), c(-1, -1, 1), h(-1, 1, -1), q(1, 1, 1); return norm(a * sdBody(b, p + a * e, g) + c * sdBody(b, p + c * e, g) + h * sdBody(b, p + h * e, g) + q * sdBody(b, p + q * e, g)); }
static bool cut(const Quad &q, F u, F v) { const Mat &m = mats[q.m]; if (m.tex < 0) return false; V c; F a; texel(m, u, v, c, a); return a < .5f; }

static void build(int ni, int b, int e) {
  V lo(INF), hi(-INF), cl(INF), ch(-INF);
  for (int i = b; i < e; i++) { lo = vmin(lo, refs[i].lo); hi = vmax(hi, refs[i].hi); cl = vmin(cl, refs[i].c); ch = vmax(ch, refs[i].c); }
  nodes[ni].lo = lo; nodes[ni].hi = hi;
  auto leaf = [&] { nodes[ni].l = b; nodes[ni].n = e - b; };
  if (e - b <= 3) return leaf();
  F best = INF; int ba = -1, bs = 0;
  auto area = [](V l, V h) { V d = h - l; return d.x * d.y + d.y * d.z + d.z * d.x; };
  for (int ax = 0; ax < 3; ax++) {
    F ext = ch[ax] - cl[ax]; if (ext < 1e-6f) continue;
    const int B = 16; V bl[B], bh[B]; int bn[B] = {0}; for (int i = 0; i < B; i++) bl[i] = V(INF), bh[i] = V(-INF);
    for (int i = b; i < e; i++) { int k = min(B - 1, int((refs[i].c[ax] - cl[ax]) / ext * B)); bn[k]++; bl[k] = vmin(bl[k], refs[i].lo); bh[k] = vmax(bh[k], refs[i].hi); }
    for (int s = 1; s < B; s++) { V l1(INF), h1(-INF), l2(INF), h2(-INF); int n1 = 0, n2 = 0; for (int i = 0; i < s; i++) if (bn[i]) l1 = vmin(l1, bl[i]), h1 = vmax(h1, bh[i]), n1 += bn[i]; for (int i = s; i < B; i++) if (bn[i]) l2 = vmin(l2, bl[i]), h2 = vmax(h2, bh[i]), n2 += bn[i]; if (!n1 || !n2) continue; F c = n1 * area(l1, h1) + n2 * area(l2, h2); if (c < best) best = c, ba = ax, bs = s; }
  }
  if (ba < 0) return leaf();
  F ext = ch[ba] - cl[ba], c0 = cl[ba]; int mid = partition(refs.begin() + b, refs.begin() + e, [&](const Ref &r) { return min(15, int((r.c[ba] - c0) / ext * 16)) < bs; }) - refs.begin();
  if (mid == b || mid == e) return leaf();
  int l = nodes.size(); nodes.push_back({}); nodes.push_back({}); nodes[ni].l = l; nodes[ni].n = 0; build(l, b, mid); build(l + 1, mid, e);
}
static inline F box(const Node &n, V o, V inv, F tmax) { V a = (n.lo - o) * inv, b = (n.hi - o) * inv; F t0 = max(max(min(a.x, b.x), min(a.y, b.y)), max(min(a.z, b.z), 0.f)), t1 = min(min(max(a.x, b.x), max(a.y, b.y)), min(max(a.z, b.z), tmax)); return t0 <= t1 * 1.00001f ? t0 : INF; }
static Hit trace(V o, V d, F tmax, bool shadow) {
  Hit h; h.t = tmax; auto iv = [](F a) { return 1 / (fabsf(a) < 1e-9f ? 1e-9f : a); }; V inv(iv(d.x), iv(d.y), iv(d.z)); int st[64], sp = 0; st[sp++] = 0;
  while (sp) {
    const Node &n = nodes[st[--sp]]; if (box(n, o, inv, h.t) == INF) continue;
    if (n.n) { for (int i = n.l; i < n.l + n.n; i++) { int id = refs[i].id; F t, u = 0, v = 0; if (id >= BODY) { const Body &b = bodies[id - BODY]; Node bx; bx.lo = b.lo; bx.hi = b.hi; F t0 = box(bx, o, inv, h.t); int gi; if (t0 == INF || !hitBody(b, o, d, t0, h.t, t, gi)) continue; u = gi; } else if (id >= 0) { if (!hitQuad(quads[id], o, d, h.t, t, u, v)) continue; if (shadow && mats[quads[id].m].type == 3) continue; if (cut(quads[id], u, v)) continue; } else if (!hitCone(cones[~id], o, d, h.t, t)) continue; h.t = t; h.id = id; h.u = u; h.v = v; h.ok = true; if (shadow) return h; } }
    else { F a = box(nodes[n.l], o, inv, h.t), b = box(nodes[n.l + 1], o, inv, h.t); if (a < b) { if (b < INF) st[sp++] = n.l + 1; st[sp++] = n.l; } else { if (a < INF) st[sp++] = n.l; if (b < INF) st[sp++] = n.l + 1; } }
  }
  return h;
}

// Blue hour over a big city: cobalt overhead, greyer and paler low down, thin cloud lit from below.
static V sky(V d) {
  F y = max(d.y, 0.f), k = expf(-y * 3.1f);
  V c = V(.013f, .030f, .084f) * (1 - k) + V(.085f, .115f, .185f) * k;
  c += V(.10f, .062f, .040f) * expf(-y * 9.f);
  if (d.y > .02f) {
    V p = V(d.x / (d.y + .18f) * 1.5f, 3.3f, d.z / (d.y + .18f) * 2.6f); F f = fbm(p + V(fbm(p * 1.7f) * .9f), 6);
    F m = min(1.f, max(0.f, (f - .44f) * 3.4f)); m = m * m * (3 - 2 * m) * min(1.f, d.y * 5);
    V lit = V(.060f, .064f, .092f) + V(.085f, .055f, .050f) * expf(-y * 3.0f);
    c = c * (1 - m * .72f) + lit * (m * .72f);
  }
  return c * 1.55f;
}
static void basis(V n, V &t, V &b) { t = fabsf(n.x) > .5f ? norm(cross(n, V(0, 1, 0))) : norm(cross(n, V(1, 0, 0))); b = cross(n, t); }
static V cosdir(V n, Rng &r) { F a = r() * 2 * PI, s = r(), q = sqrtf(s); V t, b; basis(n, t, b); return norm(t * (cosf(a) * q) + b * (sinf(a) * q) + n * sqrtf(max(0.f, 1 - s))); }
static V ggx(V n, F rough, Rng &r) { F a = rough * rough, u = r(), p = r() * 2 * PI, ct = sqrtf((1 - u) / (1 + (a * a - 1) * u)), s = sqrtf(max(0.f, 1 - ct * ct)); V t, b; basis(n, t, b); return norm(t * (cosf(p) * s) + b * (sinf(p) * s) + n * ct); }

const int G = 10; int W, H, SPP; V camP; F camF, camHor, yaw = 0, pitch = 0, expo = 1;
struct Px { V g[G]; };
struct Aux { V alb, n; F z, cov = 0; };
V fwd(0, 0, 1); bool nosky = false;

static void shade(V o, V d, Rng &r, V *out, V *emi, Aux &ax, F &aw) {
  V thr(1); bool spec = true; bool first = true; int through = 0;
  for (int bounce = 0; bounce < 7; bounce++) {
    Hit h = trace(o, d, INF, false);
    if (!h.ok) { V s = sky(d); if (first) { if (!nosky) emi[0] += thr * s; ax.cov -= 1; ax.alb += V(1); ax.n += d * -1.f; ax.z += 200; aw += 1; } else out[0] += thr * s; return; }
    V p = o + d * h.t, n; const Mat *m; V col; F u = h.u, v = h.v;
    if (h.id >= BODY) { const Body &b = bodies[h.id - BODY]; m = &mats[b.g[(int)h.u].m]; n = bodyN(b, p); if (dot(n, d) > 0) n = norm(n - d * (dot(n, d) * 1.02f)); } else if (h.id >= 0) { const Quad &q = quads[h.id]; m = &mats[q.m]; n = q.n; } else { const Cone &c = cones[~h.id]; m = &mats[c.m]; V ba = c.b - c.a; F y = min(1.f, max(0.f, dot(p - c.a, ba) / max(1e-9f, dot(ba, ba)))); n = norm(p - (c.a + ba * y)); }
    bool front = dot(n, d) < 0; if (!front) n = n * -1.f;
    col = m->col; V tc(1); if (m->tex >= 0 && h.id >= 0 && h.id < BODY) { F a; texel(*m, u, v, tc, a); }
    if (m->emis > 0 && (front || h.id < 0)) {
      V e = col * tc * m->emis;
      if (first) emi[m->group] += thr * e; else if (spec || h.id < 0) { V c = thr * e; F l = lum(c); if (l > 6) c = c * (6 / l); out[m->group] += c; }
      if (first) { ax.alb += V(1); ax.n += n; ax.z += dot(p - camP, fwd); aw += 1; }
      return;
    }
    col = col * tc;
    if (m->type == 3) { // thin glass: mostly straight through
      F c = fabsf(dot(n, d)), f = .04f + .96f * powf(1 - c, 5); f = 2 * f / (1 + f);
      if (r() < f) { d = d + n * (2 * c); o = p + n * 1e-3f; if (first) { ax.alb += V(.5f); ax.n += n; ax.z += dot(p - camP, fwd); aw += 1; first = false; } spec = true; }
      else { o = p + d * 1e-3f; thr = thr * V(.93f, .95f, .95f); if (++through < 12) bounce--; }
      continue;
    }
    F rough = m->rough;
    if (m->noise > 0) { F f = fbm(p * m->nscale, 4); F st = fbm(V(p.x * 5.f, p.y * .45f, p.z * 5.f), 3); col = col * (1 + m->noise * ((f - .47f) * 2.4f + (fabsf(n.y) < .3f ? (st - .45f) * 1.6f : 0))); }
    if (m->type == 2 && n.y > .9f) { // wet ground: puddles lie flat and mirror, the rest is rough and dark
      F f = fbm(V(p.x * .55f, 1.3f, p.z * .8f), 4); F wet = min(1.f, max(0.f, (f - .43f) * 7.f)); wet = wet * wet * (3 - 2 * wet);
      rough = m->rough * (1 - wet) + .045f * wet; col = col * (1 - .45f * wet);
      F e = (.035f * (1 - wet) + .004f * wet), s = 26 * (1 - wet) + 5 * wet; V q = p * s; n = norm(V((noise(q) - .5f) * e * 2.6f, 1, (noise(q + V(31, 7, 3)) - .5f) * e * 2.6f));
    }
    if (first) { ax.alb += col; ax.n += n; ax.z += dot(p - camP, fwd); aw += 1; first = false; }
    if (m->type == 1) { V hf = ggx(n, rough, r); d = d - hf * (2 * dot(d, hf)); if (dot(d, n) <= 0) return; thr = thr * col; o = p + n * 1e-3f; spec = true; continue; }
    if (m->type == 2) { F c = max(0.f, -dot(n, d)); F f = .035f + .965f * powf(1 - c, 5) * (1 - rough * .6f); F ps = min(.9f, max(f, .12f)); if (r() < ps) { V hf = ggx(n, rough, r); d = d - hf * (2 * dot(d, hf)); if (d.y < 0 && n.y > .9f) d.y = -d.y; if (dot(d, n) <= 0) return; thr = thr * (f / ps); o = p + n * 1e-3f; spec = true; continue; } thr = thr * ((1 - f) / (1 - ps)); }
    thr = thr * col;
    // light: eight candidates by power, one kept by what it would add here
    { F ws = 0, pk = 0; V pe, pl; F pt = 0; int pg = -1; const int M = 10; for (int i = 0; i < M; i++) { int k = lower_bound(lcdf.begin(), lcdf.end(), r() * .999999f) - lcdf.begin(); const Quad &q = quads[lights[k]]; F a = r(), b = r(); V lp = q.o + q.u * a + q.v * b, w = lp - p; F d2 = dot(w, w), dl = sqrtf(d2); w = w * (1 / dl); F c1 = dot(n, w), c2 = -dot(q.n, w); if (c1 <= 0 || c2 <= 0) continue; const Mat &lm = mats[q.m]; V e = lm.col * lm.emis; if (lm.tex >= 0) { V t; F al; texel(lm, a, b, t, al); if (al < .5f) continue; e = e * t; } V f = e * (c1 * c2 / (PI * max(d2, .02f))); F t = lum(f), wt = t * q.area / lpdf[k]; ws += wt; if (r() * ws < wt) pe = f, pl = w, pt = dl, pk = t, pg = lm.group; }
      if (pg >= 0 && pk > 0) { if (!trace(p + n * 1e-3f, pl, pt - 3e-3f, true).ok) { V c = thr * pe * (ws / (M * pk)); if (bounce > 0) { F l = lum(c); if (l > 4) c = c * (4 / l); } out[pg] += c; } } }
    d = cosdir(n, r); o = p + n * 1e-3f; spec = false;
    if (bounce > 1) { F q = min(.95f, max(thr.x, max(thr.y, thr.z))); if (r() > q) return; thr = thr * (1 / q); }
  }
}

static V aces(V c) { auto f = [](F x) { x *= .82f; return min(1.f, max(0.f, (x * (2.51f * x + .03f)) / (x * (2.43f * x + .59f) + .14f))); }; return {f(c.x), f(c.y), f(c.z)}; }
static uint8_t s8(F x) { x = x <= .0031308f ? 12.92f * x : 1.055f * powf(x, 1 / 2.4f) - .055f; return (uint8_t)min(255.f, max(0.f, x * 255 + .5f)); }
static void ppm(string f, const vector<uint8_t> &d) { FILE *o = fopen(f.c_str(), "wb"); fprintf(o, "P6\n%d %d\n255\n", W, H); fwrite(d.data(), 1, d.size(), o); fclose(o); }

int main(int ac, char **av) {
  for (int i = 0; i < 256; i++) { F s = i / 255.f; lin[i] = s <= .04045f ? s / 12.92f : powf((s + .055f) / 1.055f, 2.4f); }
  string dir = av[2]; ifstream in(av[1]); string ln, k;
  while (getline(in, ln)) { istringstream s(ln); if (!(s >> k)) continue;
    if (k == "cam") s >> W >> H >> SPP >> camP.x >> camP.y >> camP.z >> camF >> camHor >> yaw >> pitch >> expo;
    else if (k == "tex") { string f; int w, h; s >> w >> h; getline(s, f); f = f.substr(1); Tex t{w, h, vector<uint8_t>(w * h * 4)}; FILE *q = fopen(f.c_str(), "rb"); if (!q || fread(t.d.data(), 1, t.d.size(), q) != t.d.size()) { cerr << "texture " << f << endl; return 1; } fclose(q); texs.push_back(move(t)); }
    else if (k == "mat") { Mat m; s >> m.type >> m.col.x >> m.col.y >> m.col.z >> m.rough >> m.emis >> m.group >> m.tex >> m.noise >> m.nscale; mats.push_back(m); }
    else if (k == "q") { Quad q; s >> q.m >> q.o.x >> q.o.y >> q.o.z >> q.u.x >> q.u.y >> q.u.z >> q.v.x >> q.v.y >> q.v.z; V c = cross(q.u, q.v); q.area = len(c); if (q.area < 1e-9f) continue; q.n = c * (1 / q.area); q.n = q.n * -1.f; V w = c * (1 / dot(c, c)); q.du = cross(q.v, w); q.dv = cross(w, q.u); quads.push_back(q); }
    else if (k == "c") { Cone c; s >> c.m >> c.a.x >> c.a.y >> c.a.z >> c.ra >> c.b.x >> c.b.y >> c.b.z >> c.rb; cones.push_back(c); }
    else if (k == "b") bodies.push_back({});
    else if (k == "g") { Group g; int c; s >> g.m >> g.k >> g.amp >> g.fx >> g.fy >> c; if (c) { g.cut = true; s >> g.cn.x >> g.cn.y >> g.cn.z >> g.cc; } g.lo = V(INF); g.hi = V(-INF); bodies.back().g.push_back(g); }
    else if (k == "p") { Part c; s >> c.a.x >> c.a.y >> c.a.z >> c.ra >> c.b.x >> c.b.y >> c.b.z >> c.rb >> c.n.x >> c.n.y >> c.n.z >> c.f; Group &g = bodies.back().g.back(); F q = max(1.f, c.f) * max(c.ra, c.rb) + .03f; g.lo = vmin(g.lo, vmin(c.a, c.b) - V(q)); g.hi = vmax(g.hi, vmax(c.a, c.b) + V(q)); g.p.push_back(c); } }
  for (Body &b : bodies) { b.lo = V(INF); b.hi = V(-INF); for (Group &g : b.g) b.lo = vmin(b.lo, g.lo), b.hi = vmax(b.hi, g.hi); }
  for (int i = 0; i < (int)bodies.size(); i++) refs.push_back({bodies[i].lo, bodies[i].hi, (bodies[i].lo + bodies[i].hi) * .5f, BODY + i});
  if (ac > 3) SPP = atoi(av[3]);
  for (int i = 0; i < (int)quads.size(); i++) { Quad &q = quads[i]; V a = q.o, b = q.o + q.u, c = q.o + q.v, e = b + q.v, lo = vmin(vmin(a, b), vmin(c, e)) - V(1e-4f), hi = vmax(vmax(a, b), vmax(c, e)) + V(1e-4f); refs.push_back({lo, hi, (lo + hi) * .5f, i}); if (mats[q.m].emis > 0) lights.push_back(i); }
  for (int i = 0; i < (int)cones.size(); i++) { Cone &c = cones[i]; V lo = vmin(c.a - V(c.ra), c.b - V(c.rb)), hi = vmax(c.a + V(c.ra), c.b + V(c.rb)); refs.push_back({lo, hi, (lo + hi) * .5f, ~i}); }
  F tot = 0; for (int i : lights) { const Mat &m = mats[quads[i].m]; V a(1); if (m.tex >= 0) { a = V(0); const Tex &t = texs[m.tex]; int n = 0; for (size_t p = 0; p < t.d.size(); p += 4 * 7, n++) if (t.d[p + 3] > 127) a += V(lin[t.d[p]], lin[t.d[p + 1]], lin[t.d[p + 2]]); a = a * (1.f / n); } F w = lum(m.col * a) * m.emis * quads[i].area + 1e-6f; w = powf(w, .75f); lpdf.push_back(w); tot += w; }
  F acc = 0; for (F &w : lpdf) { w /= tot; acc += w; lcdf.push_back(acc); }
  nodes.reserve(refs.size() * 2 + 2); nodes.push_back({}); build(0, 0, refs.size());
  cerr << quads.size() << " quads " << cones.size() << " cones " << lights.size() << " lights" << endl;

  vector<Px> buf(W * H), emi(W * H); vector<Aux> aux(W * H); vector<F> var(W * H); atomic<int> row{0}; auto t0 = chrono::steady_clock::now();
  F cy = cosf(yaw), sy = sinf(yaw), cp = cosf(pitch), sp = sinf(pitch);
  fwd = norm(V(sy * cp, sp, cy * cp)); if (expo < 0) expo = -expo, nosky = true;
  auto work = [&] { for (int y; (y = row++) < H;) { for (int x = 0; x < W; x++) { Rng r((uint64_t)y * W + x + 77); Px &b = buf[y * W + x], &e = emi[y * W + x]; Aux a{V(0), V(0), 0, (F)SPP}; F aw = 0; int q = max(1, (int)sqrtf(SPP));
        for (int s = 0; s < SPP; s++) { F jx = s < q * q ? (s % q + r()) / q : r(), jy = s < q * q ? (s / q + r()) / q : r(); V d = norm(V((x + jx - W * .5f) / camF, (camHor * H - y - jy) / camF, 1)); d = V(d.x, d.y * cp + d.z * sp, d.z * cp - d.y * sp); d = V(d.x * cy + d.z * sy, d.y, d.z * cy - d.x * sy); shade(camP, d, r, b.g, e.g, a, aw); }
        for (int g = 0; g < G; g++) b.g[g] = b.g[g] * (1.f / SPP), e.g[g] = e.g[g] * (1.f / SPP);
        aw = max(aw, 1.f); aux[y * W + x] = {a.alb * (1 / aw), a.n * (1 / aw), a.z / aw, a.cov / SPP}; }
      if (y % 90 == 0) cerr << y << " "; } };
  { vector<thread> t; for (unsigned i = 0; i < thread::hardware_concurrency(); i++) t.emplace_back(work); for (auto &x : t) x.join(); }
  cerr << "\n" << chrono::duration<double>(chrono::steady_clock::now() - t0).count() << " s" << endl;

  // the damp air between here and the far buildings
  for (int i = 0; i < W * H; i++) if (!nosky && aux[i].z > 15 && aux[i].z < 120) { F a = 1 - expf(-(aux[i].z - 15) / 60); for (int g = 0; g < G; g++) buf[i].g[g] = buf[i].g[g] * (1 - a), emi[i].g[g] = emi[i].g[g] * (1 - a * .6f); emi[i].g[0] += V(.105f, .115f, .165f) * a; }

  // clean each group: light divided by surface colour, smoothed where surface, slope and depth agree
  vector<V> sum(W * H, V(0)); vector<uint8_t> out(W * H * 3);
  for (int g = 0; g < G; g++) {
    vector<V> a(W * H), b(W * H);
    for (int i = 0; i < W * H; i++) a[i] = buf[i].g[g] / (aux[i].alb + V(.02f));
    F nz = 3.2f / sqrtf(SPP / 64.f + .2f);
    for (int it = 0; it < 4; it++) { int st = 1 << it; atomic<int> rr{0}; auto w = [&] { const F K[3] = {.375f, .25f, .0625f}; for (int y; (y = rr++) < H;) for (int x = 0; x < W; x++) { int i = y * W + x; V s(0); F ws = 0; F li = lum(a[i]); for (int dy = -2; dy <= 2; dy++) for (int dx = -2; dx <= 2; dx++) { int X = x + dx * st, Y = y + dy * st; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; int j = Y * W + X; V da = aux[i].alb - aux[j].alb, dn = aux[i].n - aux[j].n; F dz = fabsf(aux[i].z - aux[j].z) / (.02f * aux[i].z + .02f); F lj = lum(a[j]); F dl = fabsf(li - lj) / ((li + lj) * .5f + .004f); F w = K[abs(dx)] * K[abs(dy)] * expf(-dot(da, da) * 300 - dot(dn, dn) * 24 - dz - dl / (nz / (1 + it * .5f))); s += a[j] * w; ws += w; } b[i] = s * (1 / ws); } }; vector<thread> t; for (int k = 0; k < 16; k++) t.emplace_back(w); for (auto &x : t) x.join(); swap(a, b); }
    for (int i = 0; i < W * H; i++) { V c = (a[i] * (aux[i].alb + V(.02f)) + emi[i].g[g]) * expo; sum[i] += c; for (int k = 0; k < 3; k++) { F e = sqrtf(min(1.f, max(0.f, c[k]) / (g ? 6.f : .6f))); out[i * 3 + k] = (uint8_t)min(255.f, e * 255 + (F)((i * 2654435761u + k * 40503u) >> 16 & 1023) / 1023); } } // the sky is dark: ten times finer, and dithered
    ppm(dir + "/g" + to_string(g) + ".ppm", out);
  }
  for (int i = 0; i < W * H; i++) { V c = aces(sum[i]); out[i * 3] = s8(c.x); out[i * 3 + 1] = s8(c.y); out[i * 3 + 2] = s8(c.z); }
  ppm(dir + "/all.ppm", out);
  for (int i = 0; i < W * H; i++) { uint8_t e = (uint8_t)min(255.f, 4 / max(4.f, aux[i].z) * 255 + .5f); out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = e; }
  ppm(dir + "/depth.ppm", out);
  if (nosky) { for (int i = 0; i < W * H; i++) out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = (uint8_t)(min(1.f, max(0.f, aux[i].cov)) * 255); ppm(dir + "/alpha.ppm", out); }
}
