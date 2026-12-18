export const API_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

/** Sends a question to the backend and returns its ChatResponse. */
export async function askChatbot(query, { signal } = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error(`Can't reach the server at ${API_URL}. Is the backend running?`);
  }

  if (!response.ok) {
    let detail = '';
    try {
      const body = await response.json();
      detail = typeof body.detail === 'string' ? body.detail : '';
    } catch {
      // The body was not JSON; fall back to the status code.
    }
    throw new Error(detail || `The server returned an error (${response.status}).`);
  }
  return response.json();
}
