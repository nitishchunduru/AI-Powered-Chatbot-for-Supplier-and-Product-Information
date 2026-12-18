/**
 * Decides how much motion this device should get.
 *  - motion: animations, scroll reveals and tactile hover effects
 *  - webgl:  the live Three.js scene (desktop-class devices only)
 * Anything uncertain falls back to the static layout, which is complete on its own.
 */
export function detectCapabilities() {
  const none = { motion: false, finePointer: false, webgl: false };
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return none;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (reducedMotion) return { ...none, finePointer };

  const wideEnough = window.innerWidth >= 768;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 8;
  const saveData = navigator.connection?.saveData === true;
  // window.__FORCE_WEBGL__ is a test-only switch for headless browsers on small machines.
  const forced = window.__FORCE_WEBGL__ === true;
  const powerful = forced || (cores >= 4 && memory >= 4 && !saveData);

  return { motion: true, finePointer, webgl: wideEnough && powerful && hasWebGL() };
}

function hasWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    // Software renderers make the scene stutter; use the static layout instead.
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return window.__FORCE_WEBGL__ === true || !/swiftshader|llvmpipe|software/i.test(renderer);
  } catch {
    return false;
  }
}

/** Runs a callback after the first paint, when the browser is idle. */
export function afterFirstPaint(callback) {
  let idleId;
  const frame = requestAnimationFrame(() => {
    const run = () => callback();
    idleId = 'requestIdleCallback' in window ? window.requestIdleCallback(run, { timeout: 1200 }) : setTimeout(run, 200);
  });
  return () => {
    cancelAnimationFrame(frame);
    if (idleId !== undefined) {
      if ('cancelIdleCallback' in window) window.cancelIdleCallback(idleId);
      clearTimeout(idleId);
    }
  };
}
