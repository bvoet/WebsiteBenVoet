// Landing page, under the tools: Neil Young's and Bob Dylan's albums on one clock.
// The section is tall and its stage sticks; scrolling through it runs the year from 1962 on.
// Each songbook is a lane of covers that slides so the latest album out that year sits
// under the year, so the busier career runs faster. Albums still to come are dimmed.
// Data and covers are the songbooks' own (albums.json, self-hosted thumbnails), loaded when
// the section comes near. With reduced motion the lanes are plain rows you scroll sideways.

const box = document.getElementById('years');
if (box) {
  box.hidden = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const yearEl = box.querySelector('.years__year');
  const LANES = [
    { dir: 'songx', cover: (a) => a.mbid && `songx/images/covers/${a.mbid}.jpg` },
    { dir: 'dylanchords', cover: (a) => a.cover && `dylanchords/${a.cover}` },
  ];
  const FIRST = 1962;
  const LAST = 2025; // the clock runs to the end of 2024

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
        img.src = src;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.width = 250;
        img.height = 250;
        img.addEventListener('error', () => img.remove());
        link.append(img);
      }
      link.append(Object.assign(document.createElement('span'), { textContent: a.name }));
      a.el = link;
      track.append(link);
    }
    lane.el = el;
    lane.track = track;
    lane.now = el.querySelector('.lane__now');
  };

  // Index of the album out at year Y. A lane rests on its latest album and slides to the
  // next one in the last stretch before it comes out, so the cover under the year is the
  // one its label names.
  const at = (lane, Y) => {
    const as = lane.albums;
    const slide = (a, b, i) => {
      const w = Math.min(0.5, b - a);
      const u = Math.min(1, Math.max(0, (Y - (b - w)) / w));
      return i + u * u * (3 - 2 * u);
    };
    if (Y < as[0].t) return slide(as[0].t - 1, as[0].t, -1);
    for (let i = 1; i < as.length; i++) {
      if (Y < as[i].t) return slide(as[i - 1].t, as[i].t, i - 1);
    }
    return as.length - 1;
  };

  let raf = 0;
  const frame = () => {
    raf = 0;
    const r = box.getBoundingClientRect();
    const stage = box.firstElementChild;
    // The stage sticks under the bar; the clock runs while it's stuck.
    const p = Math.min(1, Math.max(0, (parseFloat(getComputedStyle(stage).top) - r.top) / (r.height - stage.offsetHeight)));
    const Y = FIRST + p * (LAST - FIRST - 0.001);
    yearEl.textContent = String(Math.floor(Y));
    for (const lane of LANES) {
      if (!lane.albums) continue;
      const f = at(lane, Y);
      const slot = lane.albums[0].el.offsetWidth + parseFloat(getComputedStyle(lane.track).columnGap || 0);
      lane.track.style.transform = `translate3d(${(-f * slot).toFixed(1)}px, 0, 0)`;
      lane.albums.forEach((a, i) => {
        a.el.style.opacity = i <= f + 0.02 ? '' : String(Math.max(0.24, 1 - (i - f) * 1.6).toFixed(2));
      });
      const cur = lane.albums[Math.round(f)];
      lane.now.textContent = cur ? cur.name : `From ${lane.albums[0].y}`;
    }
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
    // shortcut: decided once on load; a window resized short afterwards keeps the clock.
    if (reduce || matchMedia('(max-height: 520px)').matches) {
      box.classList.add('is-static');
      for (const l of LANES) l.now.textContent = `${l.albums[0].y} to ${l.albums.at(-1).y}`;
      return;
    }
    box.classList.add('is-live');
    addEventListener('scroll', tick, { passive: true });
    addEventListener('resize', tick);
    frame();
  };

  new IntersectionObserver((entries, io) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    load();
  }, { rootMargin: '600px 0px' }).observe(box);
}
