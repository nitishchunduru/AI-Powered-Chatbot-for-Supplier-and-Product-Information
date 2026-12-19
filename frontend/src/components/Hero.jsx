import { forwardRef } from 'react';
import { REPO_URL } from './Header';

const Hero = forwardRef(function Hero(_, ref) {
  return (
    <section className="hero" id="top" ref={ref}>
      {/* Oversized background words sit behind the 3D network for depth. */}
      <div className="kinetic" aria-hidden="true">
        <div className="kinetic-row">
          <span>SOURCING</span>
          <span className="outline">SOURCING</span>
        </div>
        <div className="kinetic-row">
          <span className="outline">INTELLIGENCE</span>
          <span>INTELLIGENCE</span>
        </div>
      </div>

      {/* Shown when the live 3D scene is off (phones, reduced motion, low-power devices). */}
      <div className="hero-orb" aria-hidden="true">
        <span className="orb-ring" />
        <span className="orb-ring orb-ring-2" />
        <span className="orb-core" />
      </div>

      <div className="hero-copy">
        <p className="eyebrow">
          <span className="dot" aria-hidden="true" /> Open source · MIT · FastAPI + React
        </p>
        <h1>Supplier &amp; Product Chatbot</h1>
        <p className="lede">
          Ask plain-English questions about suppliers, products, prices and stock, and get answers straight from your
          database.
        </p>
        <div className="cta-row">
          <a className="btn btn-primary magnetic" href="#chat">
            <span>Ask the chatbot</span>
          </a>
          <a className="btn btn-ghost magnetic" href={REPO_URL} target="_blank" rel="noreferrer">
            <span>View on GitHub</span>
          </a>
        </div>
        <ul className="hero-stats" aria-label="Project facts">
          <li>
            <strong>50+</strong> automated tests
          </li>
          <li>
            <strong>SQLite</strong> or PostgreSQL
          </li>
          <li>
            <strong>Claude</strong> mode, optional
          </li>
        </ul>
      </div>

      <p className="drag-hint" aria-hidden="true">
        Drag to spin · Scroll to explore
      </p>
    </section>
  );
});

export default Hero;
