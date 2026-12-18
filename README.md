# Supplier & Product Chatbot

Ask plain-English questions about suppliers and products, such as *"Which suppliers sell electronics?"* or *"Cheapest packaging products"*, and get answers straight from a database.

![Screenshot of the chatbot answering two questions](docs/screenshot.png)

- **Backend:** FastAPI + SQLAlchemy. Uses SQLite by default, so it runs with no database setup; PostgreSQL works by setting one environment variable.
- **Frontend:** React 19 + Vite.
- **Chat engine:** a rule-based query parser that recognises suppliers, brands, categories, countries, product names, price limits and words like "cheapest", "in stock" and "best rated". It reads these values from the database, so new data is understood without code changes. No external AI service or API key is needed.
- **Tests:** 28 backend tests (pytest) and 7 frontend tests (Vitest + Testing Library), run on every push by GitHub Actions.

All sample suppliers, brands and email addresses are fictional.

## What you can ask

| Question | What happens |
| --- | --- |
| Which suppliers sell electronics? | Suppliers in a category |
| Who supplies monitors? | Suppliers that stock a product |
| Suppliers in India | Suppliers by country |
| Best rated packaging suppliers | Top 3 suppliers by rating |
| Show products from BoxCraft | A supplier's catalogue |
| Forgeline products | Products by brand |
| Cheapest packaging products | 3 lowest-priced products |
| Office supplies under 10 dollars | Products under a price |
| Electronics in stock | Products that are in stock |

Anything it doesn't understand gets a short help message with examples.

## Quick start

You need **Python 3.10+** and **Node.js 18+**.

### 1. Backend

macOS / Linux:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

Windows PowerShell:

```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

The API runs at http://127.0.0.1:8000, with interactive docs at http://127.0.0.1:8000/docs. On first start it creates `supplychat.db` and loads the sample data.

### 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000.

## Configuration

| Variable | Where | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | backend | `sqlite:///./supplychat.db` | Database connection string |
| `CORS_ORIGINS` | backend | `http://localhost:3000,http://127.0.0.1:3000` | Browser origins allowed to call the API |
| `SEED_ON_STARTUP` | backend | `true` | Load sample data when the database is empty |
| `VITE_API_URL` | frontend (`.env.local`) | `http://127.0.0.1:8000` | Backend address |

### Using PostgreSQL

```bash
pip install "psycopg[binary]"
export DATABASE_URL="postgresql+psycopg://user:password@localhost:5432/supplychat"
uvicorn app.main:app
```

Tables are created automatically on startup.

## API

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/chat` | Body `{"query": "..."}` (1-300 characters). Returns the answer text plus matching suppliers or products. |
| `GET` | `/chatbot?query=...` | Same as `POST /chat`, for simple clients. |
| `GET` | `/suppliers` | Filters: `category`, `country`, `min_rating` |
| `GET` | `/suppliers/{id}` | One supplier (404 if missing) |
| `GET` | `/suppliers/{id}/products` | A supplier's products |
| `GET` | `/products` | Filters: `brand`, `category`, `search`, `max_price`, `in_stock` |
| `GET` | `/products/{id}` | One product (404 if missing) |
| `GET` | `/health` | Health check |

Example:

```bash
curl -X POST http://127.0.0.1:8000/chat \
  -H "Content-Type: application/json" \
  -d '{"query": "Who supplies monitors?"}'
```

## Running the tests

```bash
cd backend && pytest
cd frontend && npm test
```

## Project layout

```
backend/
  app/
    main.py      API routes
    chat.py      question parser and answers
    models.py    Supplier and Product tables
    schemas.py   request/response models
    seed.py      fictional sample data
    config.py    environment settings
  tests/
frontend/
  src/
    components/  Chatbox, ResultTable, QueryHistory, Header
    api.js       backend client
```

## Limitations

- The parser understands English keyword-style questions; it is not a large language model, so complex or multi-part questions may not be understood.
- There is no login or rate limiting. Add both before exposing it on the public internet.
- Only the fictional sample dataset is included. Load your own data through SQLAlchemy or SQL.

## Roadmap

- Optional LLM mode (for example Claude) that turns free-form questions into the same structured queries, with the rule-based parser as a fallback
- CSV import for real supplier and product lists
- Docker Compose setup with PostgreSQL
- Conversation follow-ups ("and which of those are in stock?")

Ideas and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Nitish Chunduru
