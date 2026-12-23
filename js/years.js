// Landing page, under the tools: flying through Neil Young's and Bob Dylan's albums.
// The section is tall and its stage sticks; scrolling through it flies from 1962 to 2024. Every
// album hangs in the tunnel at the depth of its year, Neil Young's on the left wall and Bob
// Dylan's on the right, and comes past as the year at the far end reaches it.
// Data and covers are the songbooks' own (albums.json, self-hosted thumbnails), loaded when
// the section comes near. With reduced motion they're plain rows you scroll sideways.

const box = document.getElementById('years');
if (box) {
  box.hidden = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // shortcut: decided once on load; a window resized short afterwards keeps the tunnel.
  const still = reduce || matchMedia('(max-height: 520px)').matches;
  const yearEl = box.querySelector('.years__year');
  const tunnel = box.querySelector('.years__tunnel');
  const LANES = [
    { dir: 'songx', cover: (a) => a.mbid && `songx/images/covers/${a.mbid}.jpg` },
    { dir: 'dylanchords', cover: (a) => a.cover && `dylanchords/${a.cover}` },
  ];
  const FIRST = 1962;
  const LAST = 2025; // the flight runs to the end of 2024

  // Same slug as js/songbook.js, so ?album= opens that album.
  const slug = (name) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const build = (lane, albums) => {
    const el = box.querySelector(`.lane.t-${lane.dir}`);
    const track = el.querySelector('.lane__track');
    // Albums of one year share it: the k-th of n comes out at year + k/n.
    const dated = albums.filter((a) => /^\d{4}$/.test(a.year)).sort((a, b) => a.year - b.year);
    const count = {};
    for (const a of dated) count[a.year] = (count[a.year] || 0) + 1;
    const seen = {};
    lane.albums = dated.map((a) => {
      const k = seen[a.year] = (seen[a.year] ?? -1) + 1;
      return { ...a, y: Number(a.year), t: Number(a.year) + k / count[a.year] };
    });
    for (const a of lane.albums) {
      const link = document.createElement('a');
      link.className = 'lane__cover';
      link.href = `${lane.dir}/?album=${slug(a.name)}`;
      link.tabIndex = -1; // the artist link reaches the book; 117 tab stops would not help
      link.title = `${a.name} (${a.y})`;
      const src = lane.cover(a);
      if (src) {
        const img = document.createElement('img');
        a.src = src; // when it comes into sight (frame)
        img.alt = '';
        if (still) img.loading = 'lazy';
        img.decoding = 'async';
        img.width = 250;
        img.height = 250;
        img.addEventListener('error', () => img.remove());
        if (still) img.src = src;
        link.append(img);
        a.img = img;
      }
      link.append(Object.assign(document.createElement('span'), { textContent: a.name }));
      a.el = link;
      (still ? track : tunnel).append(link);
    }
    lane.now = el.querySelector('.lane__now');
  };

  // The clock's figures roll like an odometer: four strips of 0-9.
  const digits = () => {
    yearEl.replaceChildren(...[...String(FIRST)].map(() => {
      const d = document.createElement('span');
      d.className = 'digit';
      const strip = document.createElement('span');
      strip.className = 'digit__strip';
      strip.innerHTML = '<span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span>';
      d.append(strip);
      return d;
    }));
    return [...yearEl.querySelectorAll('.digit__strip')];
  };
  let strips = [];

  // Scroll to year. A year with no album from either artist takes a third of the scroll of
  // one with albums, so the clock rolls fast through the quiet stretches.
  let marks = null; // cumulative scroll weight at the start of each year
  const weigh = () => {
    const busy = new Set(LANES.flatMap((l) => l.albums.map((a) => a.y)));
    marks = [0];
    for (let y = FIRST; y < LAST; y++) marks.push(marks.at(-1) + (busy.has(y) ? 1 : 0.33));
  };
  const yearAt = (p) => {
    const w = p * marks.at(-1);
    let k = 1;
    while (k < marks.length - 1 && marks[k] <= w) k++;
    const y = FIRST + k - 1 + (w - marks[k - 1]) / (marks[k] - marks[k - 1]);
    return Math.min(LAST - 0.001, y);
  };
  let shown = '';

  const YEAR = 640; // px of tunnel a year is long
  const SIGHT = 3.4; // years ahead a cover comes out of the dark
  const PAST = 560; // px behind you where it's gone; the eye is at 900 (css/home.css)
  // Where on its wall an album hangs, as shares of the height, so neighbours don't cover each other.
  const HANG = [-0.12, 0.14, -0.02, 0.18, -0.15, 0.06];
  let size = null;
  const measure = () => {
    size = { w: tunnel.clientWidth, h: tunnel.clientHeight };
    tick();
  };

  let Y = null; // the year you're at, a little behind the scroll so a wheel's steps become a flight
  let before = 0;
  let raf = 0;
  const frame = (now) => {
    raf = 0;
    const r = box.getBoundingClientRect();
    const stage = box.firstElementChild;
    // The stage sticks under the bar; you fly while it's stuck.
    const p = Math.min(1, Math.max(0, (parseFloat(getComputedStyle(stage).top) - r.top) / (r.height - stage.offsetHeight)));
    const to = yearAt(p);
    const dt = Math.min(50, now - before || 16);
    before = now;
    Y = Y === null || r.bottom < 0 || r.top > innerHeight ? to : Y + (to - Y) * (1 - Math.exp(-dt / 110));
    if (Math.abs(to - Y) < 0.002) Y = to;
    else tick();

    const year = String(Math.floor(Y));
    if (year !== shown) {
      shown = year;
      strips.forEach((st, k) => { st.style.transform = `translate3d(0, ${-Number(year[k]) * 10}%, 0)`; });
    }
    LANES.forEach((lane, side) => {
      const dir = side ? 1 : -1;
      let cur = null;
      lane.albums.forEach((a, i) => {
        if (a.t <= Y) cur = a;
        const z = (Y - a.t) * YEAR;
        const seen = z < PAST && z > -SIGHT * YEAR;
        if (seen !== a.seen) {
          a.seen = seen;
          a.el.style.visibility = seen ? 'visible' : '';
        }
        if (a.src && z > -(SIGHT + 4) * YEAR && z < PAST) {
          a.img.src = a.src;
          a.src = null;
        }
        const gone = z > 250; // going by: it plucks the string it hangs at (js/long-strings.js)
        const hang = HANG[(i + side * 2) % HANG.length];
        if (a.gone !== undefined && gone !== a.gone && Math.abs(z - 250) < YEAR) box.dispatchEvent(new CustomEvent('pass', { detail: { side, y: hang * 1.7 } }));
        a.gone = gone;
        if (!seen) return;
        const tall = size.h > size.w; // a phone: closer to the walls, clear of the title and the names
        const x = dir * size.w * ((tall ? 0.35 : 0.29) + 0.05 * (i % 2));
        const y = size.h * (tall ? hang * 0.8 - 0.02 : hang);
        const fade = Math.min(1, (1 + z / YEAR / SIGHT) * 1.2, (PAST - z) / 260);
        a.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${-dir * 24}deg)`;
        a.el.style.opacity = fade.toFixed(2);
        a.el.style.zIndex = String(500 + Math.round(z / 10)); // passes the year (490) a moment before it reaches you
        a.el.style.pointerEvents = z > 200 ? 'none' : '';
      });
      const text = cur ? `${cur.name}, ${cur.y}` : `From ${lane.albums[0].y}`;
      if (lane.now.textContent !== text) {
        lane.now.textContent = text;
        lane.now.animate([{ opacity: 0, transform: 'translateY(0.5em)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
      }
    });
  };
  const tick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  const load = async () => {
    try {
      const data = await Promise.all(LANES.map((l) => fetch(`${l.dir}/data/albums.json`).then((res) => {
        if (!res.ok) throw new Error(res.status);
        return res.json();
      })));
      LANES.forEach((l, i) => build(l, data[i].albums));
    } catch {
      box.hidden = true; // no songbook data: the page just ends with the tools
      return;
    }
    if (still) {
      box.classList.add('is-static');
      for (const l of LANES) l.now.textContent = `${l.albums[0].y} to ${l.albums.at(-1).y}`;
      return;
    }
    box.classList.add('is-live');
    strips = digits();
    weigh();
    addEventListener('scroll', tick, { passive: true });
    addEventListener('resize', measure);
    measure();
  };

  new IntersectionObserver((entries, io) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    load();
  }, { rootMargin: '600px 0px' }).observe(box);
}
