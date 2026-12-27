// The cat of the street: comes round the corner of the alley along the record shop's sign, sits down
// on it with its tail over the edge, washes, looks up when you come near and is off when you click.
// Rain drives it home. Frames in images/street/cat.webp, one row (tools/street/cast.py, `cat`):
// 0-11 walks, 12-15 sits down, 16-21 sits and its tail swings, 22-24 turns to you, 25 blinks,
// 26-31 washes, 32-39 runs, 40 startled. Side on it looks to the right.

export const LEDGE = { x0: 536, x1: 723, y: 523.5, z: 13.84 }; // the top of the sign, in picture pixels, and how far off
const SIZE = 78.5; // a frame is 1.1 m, seen from there
const FEET = 0.76 / 1.1; // how far down in it the ledge is
const WALK = 34; // pixels a second at which its feet don't slide
const RUN = 180;

export function createCat() {
  const cat = { state: 'away', x: 0, look: 1, f: 0, t: 0, wait: 0, until: 0, near: false };
  let im = null;
  let shade = null;
  const rand = (a, b) => a + Math.random() * (b - a);
  const go = (state, now) => { cat.state = state; cat.t = now; };
  const from = (side, now) => { cat.x = side > 0 ? LEDGE.x1 + 30 : LEDGE.x0 - 30; cat.look = -side; cat.to = rand(LEDGE.x0 + 42, LEDGE.x1 - 42); go('walk', now); };
  const sat = (now) => { go('sit', now); cat.until = now + rand(3500, 8000); };

  function think(now, wet) {
    const s = (now - cat.t) / 1000;
    const dt = Math.min(0.05, (now - (cat.last || now)) / 1000);
    cat.last = now;
    if (cat.state === 'away') {
      if (!cat.wait) cat.wait = now + rand(4000, 9000);
      if (now > cat.wait && !wet) { cat.leave = now + rand(30000, 70000); from(1, now); }
      return;
    }
    if (wet && !['run', 'startled'].includes(cat.state)) { cat.look = 1; go('run', now); }
    const gone = () => { if (cat.x > LEDGE.x1 + 34 || cat.x < LEDGE.x0 - 34) { go('away', now); cat.wait = now + rand(14000, 30000); } };
    if (cat.state === 'walk') {
      cat.x += cat.look * WALK * dt;
      cat.f = Math.floor(s * 14.3) % 12;
      if (cat.to !== null && (cat.to - cat.x) * cat.look <= 0) go('down', now);
      if (cat.to === null) gone();
    } else if (cat.state === 'down') {
      cat.f = 12 + Math.min(3, Math.floor(s * 8));
      if (s > 0.55) sat(now);
    } else if (cat.state === 'sit') {
      cat.f = 16 + (Math.floor(s * 3.6) % 6);
      if (cat.near) go('look', now);
      else if (now > cat.until) {
        if (now > cat.leave) { cat.to = null; go('up', now); } else if (Math.random() < 0.55) { cat.until = now + 860 * Math.round(rand(2, 5)); go('wash', now); } else { cat.until = now + rand(900, 2600); go('look', now); }
      }
    } else if (cat.state === 'look') { // its head comes round, stays on you and goes back
      if (cat.near) cat.until = now + 700;
      if (cat.back) { cat.f = 24 - Math.min(2, Math.floor((now - cat.back) / 75)); if (now - cat.back > 220) { cat.back = 0; sat(now); } } else {
        cat.f = s < 0.21 ? 22 + Math.floor(s / 0.075) : (s % 2.7) > 2.55 ? 25 : 24;
        if (now > cat.until && s > 0.4) cat.back = now;
      }
    } else if (cat.state === 'wash') {
      cat.f = 26 + (Math.floor(s * 7) % 6);
      if (cat.near) go('look', now); else if (now > cat.until) sat(now);
    } else if (cat.state === 'up') {
      cat.f = 15 - Math.min(3, Math.floor(s * 8));
      if (s > 0.5) go('walk', now);
    } else if (cat.state === 'startled') {
      cat.f = 40;
      if (s > 0.24) go('run', now);
    } else if (cat.state === 'run') {
      cat.x += cat.look * RUN * dt;
      cat.f = 32 + (Math.floor(s * 18.5) % 8);
      gone();
    }
  }

  return {
    cat,
    load(src) { const p = new Image(); p.src = src; p.decode().then(() => { im = p; }, () => {}); },
    hit: (p) => !!im && cat.state !== 'away' && Math.abs(p.x - cat.x) < 27 && p.y > LEDGE.y - 38 && p.y < LEDGE.y + 5,
    near(on) { cat.near = on; },
    shoo(x, now) { // away from where you are
      if (['away', 'startled', 'run'].includes(cat.state)) return;
      cat.look = x > cat.x ? -1 : 1;
      cat.near = false;
      cat.back = 0;
      go('startled', now);
    },
    call(now) { cat.leave = now + 60000; cat.wait = 1; if (cat.state === 'away') go('away', now); }, // for checks
    draw(g, now, [sx, sy], wet, night) {
      if (!im) return;
      think(now, wet);
      if (cat.state === 'away') return;
      const n = im.naturalHeight;
      if (!shade) {
        shade = Object.assign(document.createElement('canvas'), { width: im.naturalWidth, height: n });
        const q = shade.getContext('2d');
        q.drawImage(im, 0, 0);
        q.globalCompositeOperation = 'source-in';
        q.fillStyle = '#070810';
        q.fillRect(0, 0, shade.width, n);
      }
      const hop = cat.state === 'startled' ? -5 * Math.sin(Math.min(1, (now - cat.t) / 240) * Math.PI) : 0;
      g.save();
      g.beginPath(); g.rect(LEDGE.x0 + sx, 0, LEDGE.x1 - LEDGE.x0, 900); g.clip(); // it comes from behind the corners
      g.translate(cat.x + sx, LEDGE.y + sy + hop);
      g.scale(cat.look, 1);
      if (cat.state !== 'startled') { // her shadow on the sign, close under her
        g.save();
        g.scale(1, 0.13);
        const under = g.createRadialGradient(0, 0, 0, 0, 0, SIZE * 0.24);
        under.addColorStop(0, 'rgb(4 4 8 / 0.6)');
        under.addColorStop(1, 'rgb(4 4 8 / 0)');
        g.fillStyle = under;
        g.fillRect(-SIZE / 4, -SIZE / 4, SIZE / 2, SIZE / 2);
        g.restore();
      }
      g.drawImage(im, cat.f * n, 0, n, n, -SIZE / 2, -SIZE * FEET, SIZE, SIZE);
      g.globalAlpha = 0.62 * night;
      if (night > 0) g.drawImage(shade, cat.f * n, 0, n, n, -SIZE / 2, -SIZE * FEET, SIZE, SIZE);
      g.restore();
    },
  };
}
