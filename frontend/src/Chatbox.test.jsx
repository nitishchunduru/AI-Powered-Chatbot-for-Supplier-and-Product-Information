import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

function mockFetch(handler) {
  const fn = vi.fn(handler);
  vi.stubGlobal('fetch', fn);
  return fn;
}

const productAnswer = {
  intent: 'find_products',
  message: 'Cheapest 1 product (packaging):',
  result_type: 'products',
  suppliers: [],
  products: [
    {
      id: 12,
      name: 'Compostable Mailer Bag',
      brand: 'EcoSeal',
      category: 'Packaging',
      unit_price: '0.42',
      currency: 'USD',
      in_stock: true,
      supplier_id: 6,
      supplier_name: 'GreenWrap Solutions',
    },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('Chatbox', () => {
  it('keeps the page content, links and chat in the static layout', () => {
    render(<App />);
    expect(document.querySelector('.app')).toHaveAttribute('data-mode', 'static');
    expect(screen.getByRole('link', { name: 'Ask the chatbot' })).toHaveAttribute('href', '#chat');
    expect(screen.getAllByRole('link', { name: /github/i })[0]).toHaveAttribute('href', expect.stringContaining('github.com/nitishchunduru'));
    expect(screen.getByRole('heading', { name: 'Try it now' })).toBeInTheDocument();
    expect(screen.getByLabelText('Your question')).toBeInTheDocument();
  });

  it('renders the title and suggestions', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: /supplier & product chatbot/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cheapest packaging products' })).toBeInTheDocument();
  });

  it('does not send an empty question', async () => {
    const fetchMock = mockFetch();
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Please type a question first.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the question as JSON and shows the answer with a table', async () => {
    const fetchMock = mockFetch(async () => ({ ok: true, json: async () => productAnswer }));
    render(<App />);

    await userEvent.type(screen.getByLabelText('Your question'), 'cheapest packaging & bags');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Cheapest 1 product (packaging):')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Compostable Mailer Bag' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '0.42 USD' })).toBeInTheDocument();

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/chat$/);
    expect(JSON.parse(options.body)).toEqual({ query: 'cheapest packaging & bags' });
  });

  it('shows a loading state while waiting', async () => {
    let resolve;
    mockFetch(() => new Promise((r) => (resolve = r)));
    render(<App />);

    await userEvent.type(screen.getByLabelText('Your question'), 'hello');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByText('Thinking…')).toBeInTheDocument();
    expect(screen.getByLabelText('Your question')).toBeDisabled();

    resolve({ ok: true, json: async () => ({ ...productAnswer, message: 'Hi!', result_type: 'none', products: [] }) });
    expect(await screen.findByText('Hi!')).toBeInTheDocument();
    expect(screen.queryByText('Thinking…')).not.toBeInTheDocument();
  });

  it('shows a clear error when the server cannot be reached and keeps the question', async () => {
    mockFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    render(<App />);

    await userEvent.type(screen.getByLabelText('Your question'), 'who sells monitors');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/can't reach the server/i);
    expect(screen.getByLabelText('Your question')).toHaveValue('who sells monitors');
  });

  it('shows the server error message', async () => {
    mockFetch(async () => ({ ok: false, status: 500, json: async () => ({ detail: 'Database unavailable' }) }));
    render(<App />);

    await userEvent.type(screen.getByLabelText('Your question'), 'suppliers');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
  });

  it('labels answers that were understood with Claude', async () => {
    mockFetch(async () => ({ ok: true, json: async () => ({ ...productAnswer, engine: 'claude' }) }));
    render(<App />);
    await userEvent.type(screen.getByLabelText('Your question'), 'cheap stuff to ship parcels');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Understood with Claude')).toBeInTheDocument();
  });

  it('shows the rate-limit message from the server', async () => {
    mockFetch(async () => ({
      ok: false,
      status: 429,
      json: async () => ({ detail: 'Too many questions in a short time. Please wait a moment and try again.' }),
    }));
    render(<App />);
    await userEvent.type(screen.getByLabelText('Your question'), 'suppliers');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many questions');
  });

  it('asks for an access token when the server requires one, then sends it', async () => {
    const fetchMock = mockFetch(async (_url, options) =>
      options.headers.Authorization === 'Bearer team-token'
        ? { ok: true, json: async () => productAnswer }
        : { ok: false, status: 401, json: async () => ({ detail: 'An access token is required.' }) },
    );
    render(<App />);

    await userEvent.type(screen.getByLabelText('Your question'), 'cheapest packaging');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('An access token is required.');

    await userEvent.type(screen.getByLabelText('Access token'), 'team-token');
    await userEvent.click(screen.getByRole('button', { name: 'Save token' }));
    expect(screen.queryByLabelText('Access token')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Cheapest 1 product (packaging):')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('lets you ask a recent question again', async () => {
    const fetchMock = mockFetch(async () => ({ ok: true, json: async () => productAnswer }));
    render(<App />);

    await userEvent.click(screen.getByRole('button', { name: 'Cheapest packaging products' }));
    await screen.findByText('Cheapest 1 product (packaging):');
    const history = screen.getByRole('navigation', { name: 'Recent questions' });
    await userEvent.click(within(history).getByRole('button', { name: 'Cheapest packaging products' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });
});

