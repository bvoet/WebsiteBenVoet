// Landing page. The motion lives in CSS (scroll-linked, see css/home.css);
// js/now-playing.js runs the now-playing capsule.

// Footer year.
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

// iOS only shows :active press states when a touch listener exists.
document.addEventListener('touchstart', () => {}, { passive: true });
