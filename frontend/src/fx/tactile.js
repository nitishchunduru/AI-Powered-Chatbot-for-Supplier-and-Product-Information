/**
 * Tactile pointer effects (fine pointers only):
 *  - .glass cards: rim light that follows the cursor, even from nearby
 *  - .tilt cards: spring-smoothed 3D perspective tilt while hovered
 *  - .magnetic buttons: pulled towards the cursor inside a small radius
 * All effects write CSS variables; styling lives in index.css.
 */
const TILT_MAX = 9; // degrees
const MAGNET_RADIUS = 90; // px
const MAGNET_STRENGTH = 0.35;

export function initTactile(root = document) {
  const glass = [...root.querySelectorAll('.glass')];
  const tilts = [...root.querySelectorAll('.tilt')].map((el) => ({ el, x: 0, y: 0, tx: 0, ty: 0, active: false }));
  const magnets = [...root.querySelectorAll('.magnetic')].map((el) => ({ el, x: 0, y: 0, tx: 0, ty: 0 }));
  let pointerX = -9999;
  let pointerY = -9999;
  let frame = 0;

  const onMove = (event) => {
    pointerX = event.clientX;
    pointerY = event.clientY;

    for (const el of glass) {
      const r = el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > window.innerHeight + 200) continue;
      el.style.setProperty('--mx', `${pointerX - r.left}px`);
      el.style.setProperty('--my', `${pointerY - r.top}px`);
    }

    for (const t of tilts) {
      const r = t.el.getBoundingClientRect();
      const inside = pointerX >= r.left && pointerX <= r.right && pointerY >= r.top && pointerY <= r.bottom;
      t.active = inside;
      if (inside) {
        const px = (pointerX - r.left) / r.width - 0.5;
        const py = (pointerY - r.top) / r.height - 0.5;
        t.tx = px * TILT_MAX * 2;
        t.ty = -py * TILT_MAX * 2;
      } else {
        t.tx = 0;
        t.ty = 0;
      }
    }

    for (const m of magnets) {
      const r = m.el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = pointerX - cx;
      const dy = pointerY - cy;
      const reach = Math.max(r.width, r.height) / 2 + MAGNET_RADIUS;
      const near = Math.hypot(dx, dy) < reach;
      m.tx = near ? dx * MAGNET_STRENGTH : 0;
      m.ty = near ? dy * MAGNET_STRENGTH : 0;
    }
    if (!frame) frame = requestAnimationFrame(step);
  };

  const step = () => {
    frame = 0;
    let moving = false;
    for (const t of tilts) {
      t.x += (t.tx - t.x) * 0.14;
      t.y += (t.ty - t.y) * 0.14;
      t.el.style.setProperty('--ry', `${t.x.toFixed(2)}deg`);
      t.el.style.setProperty('--rx', `${t.y.toFixed(2)}deg`);
      t.el.classList.toggle('is-tilting', t.active);
      if (Math.abs(t.tx - t.x) > 0.01 || Math.abs(t.ty - t.y) > 0.01) moving = true;
    }
    for (const m of magnets) {
      m.x += (m.tx - m.x) * 0.18;
      m.y += (m.ty - m.y) * 0.18;
      m.el.style.setProperty('--tx', `${m.x.toFixed(1)}px`);
      m.el.style.setProperty('--ty', `${m.y.toFixed(1)}px`);
      if (Math.abs(m.tx - m.x) > 0.05 || Math.abs(m.ty - m.y) > 0.05) moving = true;
    }
    if (moving) frame = requestAnimationFrame(step);
  };

  const onLeave = () => {
    for (const t of tilts) {
      t.tx = 0;
      t.ty = 0;
      t.active = false;
    }
    for (const m of magnets) {
      m.tx = 0;
      m.ty = 0;
    }
    if (!frame) frame = requestAnimationFrame(step);
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', onMove);
    document.documentElement.removeEventListener('pointerleave', onLeave);
  };
}
