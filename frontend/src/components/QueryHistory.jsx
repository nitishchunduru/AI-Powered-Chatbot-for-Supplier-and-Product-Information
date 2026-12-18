export default function QueryHistory({ queries, onSelect, disabled }) {
  if (queries.length === 0) return null;
  const recent = [...new Set([...queries].reverse())].slice(0, 5);

  return (
    <nav className="history" aria-label="Recent questions">
      <span>Recent:</span>
      {recent.map((query) => (
        <button key={query} type="button" onClick={() => onSelect(query)} disabled={disabled}>
          {query}
        </button>
      ))}
    </nav>
  );
}
