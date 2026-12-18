import { useEffect, useRef, useState } from 'react';
import Header, { REPO_URL } from './components/Header';
import Hero from './components/Hero';
import Features from './components/Features';
import Chatbox from './components/Chatbox';
import { afterFirstPaint, detectCapabilities } from './fx/capabilities';

export default function App() {
  const canvasRef = useRef(null);
  const heroRef = useRef(null);
  const [mode, setMode] = useState('static'); // 'static' until the 3D scene has drawn its first frame

  useEffect(() => {
    const caps = detectCapabilities();
    const cleanups = [];
    let cancelled = false;

    if (caps.motion) {
      import('./fx/motion')
        .then(({ initMotion }) => !cancelled && cleanups.push(initMotion()))
        .catch(() => {});
      if (caps.finePointer) {
        import('./fx/tactile')
          .then(({ initTactile }) => !cancelled && cleanups.push(initTactile()))
          .catch(() => {});
      }
    }

    if (caps.webgl && canvasRef.current) {
      // The 3D bundle loads after first paint, so text and the chat are usable immediately.
      cleanups.push(
        afterFirstPaint(() => {
          import('./three/SupplyScene')
            .then(({ createSupplyScene }) => {
              if (cancelled) return;
              cleanups.push(
                createSupplyScene({
                  canvas: canvasRef.current,
                  hero: heroRef.current,
                  onFirstFrame: () => setMode('3d'),
                }),
              );
            })
            .catch(() => setMode('static'));
        }),
      );
    }

    return () => {
      cancelled = true;
      cleanups.forEach((cleanup) => typeof cleanup === 'function' && cleanup());
    };
  }, []);

  return (
    <div className="app" data-mode={mode}>
      <canvas ref={canvasRef} className="stage" aria-hidden="true" />
      <div className="backdrop" aria-hidden="true" />
      <Header />
      <main>
        <Hero ref={heroRef} />
        <Features />
        <section className="section chat-section" id="chat" aria-labelledby="chat-title">
          <div className="section-head reveal">
            <p className="eyebrow">Live demo</p>
            <h2 id="chat-title">Try it now</h2>
            <p className="section-sub">Sample data is fictional. Ask about suppliers, brands, prices or stock.</p>
          </div>
          <div className="chat-panel glass reveal">
            <Chatbox />
          </div>
        </section>
      </main>
      <footer className="footer">
        <p>
          MIT licensed · Built with FastAPI, React, Three.js and GSAP ·{' '}
          <a href={REPO_URL} target="_blank" rel="noreferrer">
            Source on GitHub
          </a>
        </p>
      </footer>
    </div>
  );
}
