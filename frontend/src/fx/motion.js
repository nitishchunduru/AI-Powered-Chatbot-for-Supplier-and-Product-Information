/** Scroll reveals and kinetic typography. Loaded only when motion is allowed. */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function initMotion(root = document) {
  const ctx = gsap.context(() => {
    // Hero copy rises in on load.
    gsap.from('.hero-copy > *', {
      y: 36,
      opacity: 0,
      duration: 1.1,
      ease: 'expo.out',
      stagger: 0.08,
      delay: 0.15,
    });

    // Oversized background words drift in opposite directions as you scroll.
    gsap.utils.toArray('.kinetic-row').forEach((row, i) => {
      gsap.fromTo(
        row,
        { xPercent: i % 2 ? -6 : 0 },
        {
          xPercent: i % 2 ? 4 : -10,
          ease: 'none',
          scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 0.6 },
        },
      );
    });
    gsap.to('.kinetic', {
      opacity: 0.25,
      yPercent: 25,
      ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
    });

    // Sections and cards reveal once as they enter the screen.
    ScrollTrigger.batch('.reveal', {
      start: 'top 88%',
      once: true,
      onEnter: (batch) =>
        gsap.fromTo(
          batch,
          { y: 48, opacity: 0, rotateX: -8, transformPerspective: 900 },
          { y: 0, opacity: 1, rotateX: 0, duration: 1, ease: 'expo.out', stagger: 0.08, clearProps: 'transform' },
        ),
    });
    gsap.set('.reveal', { opacity: 0 });
  }, root);

  // Fonts and the lazy 3D canvas can change layout; recompute trigger positions.
  const refresh = () => ScrollTrigger.refresh();
  document.fonts?.ready.then(refresh);
  window.addEventListener('load', refresh);

  return () => {
    window.removeEventListener('load', refresh);
    ctx.revert();
  };
}
