// Landing page: the record crate. js/now-playing.js runs the now-playing row.
//
// One continuous position `pos` drives every record: 0 = first record up
// front, 1 = it has been flipped forward and the second stands up front.
// Dragging writes pos 1:1; releasing, the wheel and the keys hand it to a
// spring, so any input can catch a flip mid-flight.

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

// iOS only shows :active press states when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });

const crate = document.getElementById('crate');
const records = crate ? [...crate.querySelectorAll('.record')] : [];
if (records.length) initCrate();

function initCrate() {
  const notes = [...document.querySelectorAll('.note')];
  const status = document.getElementById('crate-status');
  const hint = crate.querySelector('.crate__hint');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  const last = records.length - 1;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  const links = records.map((li) => li.querySelector('.record__link'));
  const shades = records.map((li) => {
    const s = document.createElement('span');
    s.className = 'record__shade';
    li.querySelector('.record__face').append(s);
    return s;
  });
  notes.forEach((n) => n.removeAttribute('hidden'));
  if (hint && coarse.matches) hint.textContent = 'Swipe to flip';

  const fromHash = records.findIndex((li) => `#${li.dataset.id}` === location.hash);
  let pos = Math.max(0, fromHash);
  let target = pos;
  let vel = 0; // records per second
  let damping = 1; // damping ratio: 1 = no bounce
  let raf = 0;
  let lastT = 0;
  let front = -1;
  let size = 400;

  // ── Geometry: where record i sits for a distance d = i - pos ─────────
  function place(d) {
    if (d >= 0) {
      // Standing, leaning back on the next one, deeper in the crate.
      const t = Math.min(d, 6);
      return {
        transform: `translate3d(0, ${(-t * size * 0.05).toFixed(2)}px, ${(-t * size * 0.19).toFixed(2)}px) rotateX(8deg)`,
        shade: Math.min(0.62, t * 0.16),
      };
    }
    // Flipped toward you, tipping over the front wall.
    const f = Math.min(-d, 1);
    const extra = Math.max(-d - 1, 0);
    // They tip toward you and come to rest just past flat, behind the
    // crate's front wall. Past flat they fold below their own bottom edge,
    // so they stay out of the front cover in every renderer, even one that
    // draws without perspective.
    const ease = f * f * (3 - 2 * f);
    const angle = 8 - ease * 100;
    const y = 0;
    const z = ease * size * 0.1 + extra * size * 0.035;
    return {
      transform: `translate3d(0, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateX(${angle.toFixed(2)}deg)`,
      shade: f * 0.45 + Math.min(extra, 3) * 0.05,
    };
  }

  function render() {
    for (let i = 0; i < records.length; i++) {
      const d = i - pos;
      const p = place(d);
      records[i].style.transform = p.transform;
      // Flat layers, stacked by hand: flipped records in front, the rest
      // deeper the further back they stand.
      records[i].style.zIndex = String(d < 0 ? 200 + Math.round(-d * 10) : 100 - Math.round(d * 10));
      shades[i].style.opacity = p.shade.toFixed(3);
    }
    const next = clamp(Math.round(pos), 0, last);
    if (next !== front) setFront(next);
  }

  function setFront(i) {
    const first = front === -1;
    if (front >= 0) {
      records[front].classList.remove('is-front');
      links[front].removeAttribute('aria-current');
    }
    front = i;
    const li = records[i];
    li.classList.add('is-front');
    links[i].setAttribute('aria-current', 'true');
    notes.forEach((n) => n.classList.toggle('is-current', n.dataset.for === li.dataset.id));
    document.body.style.setProperty('--accent', li.dataset.accent);
    if (!first) {
      status.textContent = `${li.querySelector('.record__name').textContent}, record ${i + 1} of ${records.length}`;
      history.replaceState(null, '', `#${li.dataset.id}`);
    }
  }

  // ── Spring ───────────────────────────────────────────────────────────
  function tick(now) {
    const dt = Math.min((now - lastT) / 1000, 1 / 30);
    lastT = now;
    const k = 190;
    const c = 2 * Math.sqrt(k) * damping;
    vel += (k * (target - pos) - c * vel) * dt;
    pos += vel * dt;
    if (Math.abs(target - pos) < 0.0005 && Math.abs(vel) < 0.002) {
      pos = target;
      vel = 0;
      raf = 0;
      render();
      return;
    }
    render();
    raf = requestAnimationFrame(tick);
  }

  function animate() {
    if (reduce.matches) {
      pos = target;
      vel = 0;
      render();
      return;
    }
    if (!raf) {
      lastT = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function go(i, { bounce = false } = {}) {
    target = clamp(Math.round(i), 0, last);
    damping = bounce ? 0.78 : 1;
    crate.classList.add('is-used');
    animate();
  }

  // ── Drag: pull toward you or swipe sideways ──────────────────────────
  let drag = null;
  let dragged = false;

  crate.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || pulling) return;
    dragged = false;
    drag = { x: e.clientX, y: e.clientY, pos0: pos, axis: null, samples: [[e.timeStamp, pos]], id: e.pointerId };
  });

  crate.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 6) return;
      // Touch: vertical belongs to page scroll (touch-action: pan-y).
      drag.axis = Math.abs(dx) > Math.abs(dy) || e.pointerType === 'mouse' ? 'x' : 'y';
      if (drag.axis === 'y' && e.pointerType !== 'mouse') {
        drag = null;
        return;
      }
      dragged = true;
      crate.setPointerCapture(e.pointerId);
      crate.classList.add('is-dragging', 'is-used');
      cancelAnimationFrame(raf);
      raf = 0;
      vel = 0;
    }
    // Pulling down or swiping left flips forward. A record per ~0.45 S.
    const travel = Math.abs(dx) > Math.abs(dy) ? -dx : dy;
    let p = drag.pos0 + travel / (size * 0.45);
    if (p < 0) p *= 0.25; // rubber band past the first record
    if (p > last) p = last + (p - last) * 0.25; // and past the last
    pos = p;
    target = p;
    drag.samples.push([e.timeStamp, p]);
    if (drag.samples.length > 6) drag.samples.shift();
    render();
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const s = drag.samples;
    drag = null;
    crate.classList.remove('is-dragging');
    if (!dragged) return;
    const [t0, p0] = s[0];
    const [t1, p1] = s[s.length - 1];
    vel = t1 > t0 ? ((p1 - p0) / (t1 - t0)) * 1000 : 0;
    if (reduce.matches) vel = 0;
    go(pos + clamp(vel * 0.16, -2.5, 2.5), { bounce: true });
  }
  crate.addEventListener('pointerup', endDrag);
  crate.addEventListener('pointercancel', endDrag);
  crate.addEventListener('dragstart', (e) => e.preventDefault());

  // ── Wheel and trackpad: flip, but hand the page back at either end ───
  let snapTimer = 0;
  crate.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return; // pinch zoom
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const delta = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * unit;
    if ((target <= 0 && delta < 0) || (target >= last && delta > 0)) return;
    e.preventDefault();
    target = clamp(target + delta / 170, 0, last);
    damping = 1;
    crate.classList.add('is-used');
    animate();
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => go(target), 120);
  }, { passive: false });

  // ── Keys ─────────────────────────────────────────────────────────────
  function step(by) {
    go(clamp(Math.round(target) + by, 0, last));
    if (crate.contains(document.activeElement)) links[clamp(Math.round(target), 0, last)].focus({ preventScroll: true });
  }

  crate.addEventListener('keydown', (e) => {
    const map = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (e.key in map) {
      e.preventDefault();
      step(map[e.key]);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      step(e.key === 'Home' ? -last : last);
    }
  });

  // Left and right work anywhere on the page that isn't a control.
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (document.activeElement !== document.body) return;
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
  });

  // ── Clicks: a record behind flips forward; the front one plays ───────
  let pointerFocus = false;
  crate.addEventListener('pointerdown', () => { pointerFocus = true; }, true);
  addEventListener('pointerup', () => { pointerFocus = false; });

  links.forEach((link, i) => {
    link.addEventListener('focus', () => {
      if (!pointerFocus) go(i);
    });

    link.addEventListener('click', (e) => {
      if (dragged) {
        e.preventDefault();
        dragged = false;
        return;
      }
      if (i !== front) {
        e.preventDefault();
        go(i);
        return;
      }
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (reduce.matches) return;
      e.preventDefault();
      pull(i);
    });
  });

  // A click on the top edge of a record further back flips to it: the
  // front-most projected box under the pointer wins.
  crate.addEventListener('click', (e) => {
    if (e.target.closest('.record__link')) return;
    if (dragged) {
      dragged = false;
      return;
    }
    const hit = records
      .map((li, i) => ({ i, d: i - pos, r: li.querySelector('.record__sleeve').getBoundingClientRect() }))
      .filter(({ d, r }) => d > 0.5 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)
      .sort((a, b) => a.d - b.d)[0];
    if (hit) go(hit.i);
  });

  // Pull the vinyl out of the sleeve, then open the tool. The sleeve
  // morphs into the tool page's sleeve where view transitions exist.
  let pulling = false;
  function pull(i) {
    if (pulling) return;
    pulling = true;
    const li = records[i];
    li.classList.add('is-pulling');
    li.querySelector('.record__sleeve').style.viewTransitionName = 'sleeve';
    setTimeout(() => { location.href = links[i].href; }, 440);
  }

  // Coming back through the history cache: put the record away again.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    pulling = false;
    records.forEach((li) => {
      li.classList.remove('is-pulling');
      li.querySelector('.record__sleeve').style.viewTransitionName = '';
    });
  });

  // ── Size ─────────────────────────────────────────────────────────────
  new ResizeObserver(() => {
    size = records[0].offsetWidth || size;
    render();
  }).observe(crate);

  size = records[0].offsetWidth || size;
  render();
}
