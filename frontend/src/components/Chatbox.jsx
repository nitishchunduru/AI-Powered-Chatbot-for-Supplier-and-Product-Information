import { useEffect, useRef, useState } from 'react';
import { askChatbot, getToken, setToken } from '../api';
import QueryHistory from './QueryHistory';
import ResultTable from './ResultTable';

const MAX_LENGTH = 300;
// When the answer has a table, the table replaces the text list under the summary line.
const hasRows = (result) => Boolean(result && (result.products?.length || result.suppliers?.length));
const SUGGESTIONS =['Which suppliers sell electronics?', 'Cheapest packaging products', 'Who supplies monitors?'];

export default function Chatbox() {
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsToken, setNeedsToken] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const controller = useRef(null);
  const endRef = useRef(null);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages, loading]);

  async function send(text) {
    const question = text.trim();
    if (!question) {
      setError('Please type a question first.');
      return;
    }
    if (loading) return;

    setError('');
    setLoading(true);
    setQuery('');
    setMessages((current) => [...current, { role: 'user', text: question }]);
    controller.current = new AbortController();

    try {
      const result = await askChatbot(question, { signal: controller.current.signal });
      setMessages((current) => [...current, { role: 'bot', text: result.message, result }]);
    } catch (err) {
      if (err.name === 'AbortError') return;
      if (err.status === 401) {
        setToken('');
        setNeedsToken(true);
      }
      setError(err.message);
      setQuery(question);
      setMessages((current) => current.slice(0, -1));
    } finally {
      setLoading(false);
    }
  }

  function saveToken(event) {
    event.preventDefault();
    const token = tokenInput.trim();
    if (!token) return;
    setToken(token);
    setTokenInput('');
    setNeedsToken(false);
    setError('');
  }

  function handleSubmit(event) {
    event.preventDefault();
    send(query);
  }

  const userQueries = messages.filter((m) => m.role === 'user').map((m) => m.text);

  return (
    <section className="chatbox">
      <div className="messages" aria-live="polite">
        {messages.length === 0 && (
          <div className="empty">
            <p>Try one of these:</p>
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => send(s)} disabled={loading}>
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`message ${m.role}`}>
            <p>{hasRows(m.result) ? m.text.split('\n')[0] : m.text}</p>
            {m.result && <ResultTable result={m.result} />}
            {m.result?.engine === 'claude' && <span className="engine">Understood with Claude</span>}
          </div>
        ))}
        {loading && <div className="message bot loading">Thinking…</div>}
        <div ref={endRef} />
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {needsToken && (
        <form className="token-form" onSubmit={saveToken}>
          <label htmlFor="token">Access token</label>
          <input
            id="token"
            type="password"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            autoComplete="off"
          />
          <button type="submit">Save token</button>
        </form>
      )}

      <form onSubmit={handleSubmit}>
        <label htmlFor="query" className="visually-hidden">
          Your question
        </label>
        <input
          id="query"
          type="text"
          value={query}
          maxLength={MAX_LENGTH}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask about suppliers or products…"
          disabled={loading}
          autoComplete="off"
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Sending…' : 'Send'}
        </button>
      </form>

      <QueryHistory queries={userQueries} onSelect={send} disabled={loading} />
    </section>
  );
}
