import { useEffect, useState } from 'react';

// Real answers from the fictional sample data, so the preview matches what the chatbot returns.
const SCRIPT = [
  {
    question: 'Cheapest packaging products',
    summary: 'Cheapest 3 products (packaging)',
    rows: [
      ['Compostable Mailer Bag', '0.42 USD'],
      ['Corrugated Shipping Box (Medium)', '0.85 USD'],
      ['Paper Packing Tape', '2.95 USD'],
    ],
  },
  {
    question: 'Who supplies monitors?',
    summary: 'Found 1 supplier',
    rows: [['Brightline Electronics · Germany', '★ 4.2']],
  },
  {
    question: 'Office supplies under 10 dollars',
    summary: 'Found 2 products',
    rows: [
      ['A4 Copier Paper (500 sheets)', '5.20 USD'],
      ['Gel Pen Pack (10)', '3.80 USD'],
    ],
  },
];

const TYPE_MS = 42;
const HOLD_MS = 3200;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : true;
}

/** A looping, self-typing example conversation. Decorative: the real chat is further down the page. */
export default function MiniDemo() {
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState(() => (prefersReducedMotion() ? SCRIPT[0].question.length : 0));
  const [shownRows, setShownRows] = useState(() => (prefersReducedMotion() ? SCRIPT[0].rows.length : 0));
  const step = SCRIPT[index];

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    let timer;
    if (typed < step.question.length) {
      timer = setTimeout(() => setTyped((t) => t + 1), TYPE_MS);
    } else if (shownRows < step.rows.length) {
      timer = setTimeout(() => setShownRows((r) => r + 1), shownRows === 0 ? 650 : 260);
    } else {
      timer = setTimeout(() => {
        setIndex((i) => (i + 1) % SCRIPT.length);
        setTyped(0);
        setShownRows(0);
      }, HOLD_MS);
    }
    return () => clearTimeout(timer);
  }, [typed, shownRows, step]);

  const answering = typed >= step.question.length;

  return (
    <div className="mini-demo" aria-hidden="true">
      <div className="mini-q">
        <span>{step.question.slice(0, typed)}</span>
        {!answering && <span className="caret" />}
      </div>
      <div className={`mini-a ${answering ? 'is-visible' : ''}`}>
        {answering && shownRows === 0 ? (
          <span className="mini-thinking">
            <i />
            <i />
            <i />
          </span>
        ) : (
          <>
            <p className="mini-summary">{step.summary}</p>
            <ul>
              {step.rows.slice(0, shownRows).map(([name, value]) => (
                <li key={name}>
                  <span>{name}</span>
                  <strong>{value}</strong>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
