import MiniDemo from './MiniDemo';

const EXAMPLES = ['Which suppliers sell electronics?', 'Cheapest packaging products', 'Office supplies under 10 dollars'];

export default function Features() {
  return (
    <section className="section" id="features" aria-labelledby="features-title">
      <div className="section-head reveal">
        <p className="eyebrow">What it does</p>
        <h2 id="features-title">Procurement answers, without the ERP maze.</h2>
      </div>

      <div className="bento">
        <article className="card glass tilt reveal card-ask">
          <div className="card-inner">
            <span className="card-kicker">01 · Plain English</span>
            <h3>Ask the way you'd ask a colleague</h3>
            <p>
              Suppliers, brands, categories, countries, price limits, "cheapest", "in stock" and "best rated" are all
              understood, using the values in your own database.
            </p>
            <MiniDemo />
            <ul className="chips">
              {EXAMPLES.map((example) => (
                <li key={example}>{example}</li>
              ))}
            </ul>
          </div>
        </article>

        <article className="card glass tilt reveal card-claude">
          <div className="card-inner">
            <span className="card-kicker">02 · Claude mode</span>
            <h3>Free-form questions, safely</h3>
            <p>
              Add an API key and Claude turns messy questions into search filters. It never writes SQL and can only pick
              values that exist.
            </p>
          </div>
        </article>

        <article className="card glass tilt reveal card-safe">
          <div className="card-inner">
            <span className="card-kicker">03 · Safe by design</span>
            <h3>Validated, rate limited, login-ready</h3>
            <p>Input limits, parameterised queries, per-IP rate limits and an optional access token.</p>
          </div>
        </article>

        <article className="card glass tilt reveal card-run">
          <div className="card-inner">
            <span className="card-kicker">04 · Runs anywhere</span>
            <h3>One command</h3>
            <p>
              <code>docker compose up</code> with PostgreSQL, or SQLite with zero setup, or Vercel.
            </p>
          </div>
        </article>

        <article className="card glass tilt reveal card-tests">
          <div className="card-inner">
            <span className="card-kicker">05 · Tested</span>
            <p className="big-number">50+</p>
            <p>tests on Linux, Windows, PostgreSQL and Docker, every push.</p>
          </div>
        </article>

        <article className="card glass tilt reveal card-open">
          <div className="card-inner">
            <span className="card-kicker">06 · Open source</span>
            <h3>MIT licensed</h3>
            <p>Fork it, load your own catalogue, and send a pull request. Good first issues welcome.</p>
          </div>
        </article>
      </div>
    </section>
  );
}
