// Landing page: the tool index's preview, the year in the footer.
// Every tool is a big name in one list (a row with its line and drawing on a phone or
// without JS). On desktop a preview tile sits beside the list and springs to the name you
// point at or tab to, showing that tool's drawing, line and an Open button in its colour.
// js/strings.js runs the strings, js/now-playing.js the now-playing card.

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

// iOS only shows :active press states when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Damping ratio + response, as on the Collection page. Re-targets from the current value
// and velocity, so the preview can be redirected mid-flight.
function spring(from, to, { v = 0, response = 0.4, damping = 1, onUpdate }) {
  const k = (2 * Math.PI / response) ** 2;
  const c = 4 * Math.PI * damping / response;
  let x = from;
  let vel = v;
  let last = performance.now();
  let id = 0;
  const step = (now) => {
    let dt = Math.min(0.064, (now - last) / 1000);
    last = now;
    while (dt > 0) {
      const h = Math.min(dt, 1 / 240);
      vel += (-k * (x - to) - c * vel) * h;
      x += vel * h;
      dt -= h;
    }
    if (Math.abs(vel) < 0.5 && Math.abs(x - to) < 0.2) {
      onUpdate(to);
      return;
    }
    onUpdate(x);
    id = requestAnimationFrame(step);
  };
  if (reduce) {
    onUpdate(to);
    return { stop() {}, v: 0 };
  }
  id = requestAnimationFrame(step);
  return { stop() { cancelAnimationFrame(id); }, get v() { return vel; } };
}

const tools = document.querySelector('.tools');
const rows = [...document.querySelectorAll('.tool')];
if (tools && rows.length) {
  const peek = document.createElement('a');
  peek.className = 'peek';
  peek.tabIndex = -1; // the names are the links; this repeats the one you're on
  peek.setAttribute('aria-hidden', 'true');
  peek.innerHTML = '<div class="peek__art"></div><p class="peek__line"></p><span class="peek__go"></span>';
  tools.append(peek);
  tools.classList.add('has-peek');
  const art = peek.querySelector('.peek__art');
  const line = peek.querySelector('.peek__line');
  const go = peek.querySelector('.peek__go');

  let active = null;
  let y = 0;
  let anim = null;

  const place = (row) => {
    const max = Math.max(0, tools.querySelector('.tools__list').offsetHeight - peek.offsetHeight);
    const target = clamp(row.offsetTop + row.offsetHeight / 2 - peek.offsetHeight / 2, 0, max);
    anim?.stop();
    anim = spring(y, target, {
      v: anim?.v || 0,
      response: 0.42,
      damping: 1,
      onUpdate: (val) => {
        y = val;
        peek.style.transform = `translate3d(0, ${val}px, 0)`;
      },
    });
  };

  const show = (row) => {
    if (row === active) return;
    active?.classList.remove('is-active');
    active = row;
    row.classList.add('is-active');
    const name = row.querySelector('.tool__name').textContent;
    peek.className = `peek ${[...row.classList].find((c) => c.startsWith('t-'))}`;
    peek.href = row.getAttribute('href');
    line.textContent = row.querySelector('.tool__line').textContent;
    go.textContent = `Open ${name}`;
    art.replaceChildren(row.querySelector('.tool__art').cloneNode(true));
    // Next frame, so the drawing starts from rest and does its move (needle, knobs, waves).
    requestAnimationFrame(() => requestAnimationFrame(() => peek.classList.add('is-on')));
    if (!reduce) {
      art.animate([{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)' });
      line.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    }
    place(row);
  };

  for (const row of rows) {
    row.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') show(row); });
    row.addEventListener('focus', () => show(row));
  }

  // #<tool> on the landing URL starts the preview on that tool.
  show(rows.find((r) => `#${r.id}` === location.hash) || rows[0]);
  addEventListener('resize', () => active && place(active));
}
