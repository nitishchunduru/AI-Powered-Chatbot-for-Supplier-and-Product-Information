# Supplier & Product Chatbot

Ask plain-English questions about suppliers and products, such as *"Which suppliers sell electronics?"* or *"Cheapest packaging products"*, and get answers straight from a database.

**Live demo: [supplier-chatbot.vercel.app](https://supplier-chatbot.vercel.app)** (fictional sample data)

![The 3D landing page: a glass supply-network core with orbiting supplier nodes](docs/screenshot-hero.png)

![The chatbot answering a question with a results table](docs/screenshot.png)

- **Backend:** FastAPI + SQLAlchemy. Uses SQLite by default, so it runs with no database setup; PostgreSQL works by setting one environment variable.
- **Frontend:** React 19 + Vite, with a Three.js 3D landing scene and GSAP scroll animation. The 3D bundle loads after the page appears; phones, low-power devices and reduced-motion settings get a static layout instead.
- **Chat engine, two modes:**
  - **Rules (default):** recognises suppliers, brands, categories, countries, product names, price limits and words like "cheapest", "in stock" and "best rated". It reads these values from the database, so new data is understood without code changes. No API key needed.
  - **Claude (optional):** set `ANTHROPIC_API_KEY` and free-form questions like *"I need something cheap to ship parcels in"* are understood too. Claude only fills in search filters, never writes SQL, and can only pick values that exist in the database. If the call fails, the rules engine answers instead.
- **Tests:** 38 backend tests (pytest) and 9 frontend tests (Vitest + Testing Library). GitHub Actions runs them on Linux and Windows, against PostgreSQL, and builds and checks the full Docker stack on every push.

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

### Or run everything with Docker

```bash
docker compose up --build
```

This starts PostgreSQL, the API and the web app. Open http://localhost:3000.

### Or deploy to Vercel

Import the repository at [vercel.com/new](https://vercel.com/new). Vercel detects both parts and serves the website at `/` and the API at `/api` on one domain. Add one environment variable, `VITE_API_URL` = `/api`, and deploy. The sample data is loaded automatically; on Vercel the SQLite file lives in `/tmp`, so for real data set `DATABASE_URL` to a hosted PostgreSQL database.

## Claude mode (optional)

```bash
pip install -r requirements-optional.txt
export ANTHROPIC_API_KEY="your-key"          # Windows PowerShell: $env:ANTHROPIC_API_KEY="your-key"
uvicorn app.main:app --reload
```

How it works:

1. The backend sends the question to Claude together with the list of suppliers, brands, categories and countries in the database.
2. Claude replies only by filling in a fixed `search_catalogue` form (target, filters, price limit, sort options). Values outside the allowed lists are rejected.
3. The backend runs the same safe SQLAlchemy queries as the rules engine and returns the results.
4. Answers produced this way are labelled "Understood with Claude" in the app. If the key is missing or the API call fails, the rules engine answers.

## Configuration

| Variable | Where | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | backend | `sqlite:///./supplychat.db` | Database connection string |
| `CORS_ORIGINS` | backend | `http://localhost:3000,http://127.0.0.1:3000` | Browser origins allowed to call the API |
| `SEED_ON_STARTUP` | backend | `true` | Load sample data when the database is empty |
| `RATE_LIMIT_PER_MINUTE` | backend | `30` | Chat questions allowed per client IP per minute (`0` turns it off) |
| `API_ACCESS_TOKEN` | backend | not set | Turns on login: every endpoint except `/health` then needs `Authorization: Bearer <token>`. The web app asks for the token once per browser session. |
| `ANTHROPIC_API_KEY` | backend | not set | Turns on Claude mode |
| `ANTHROPIC_MODEL` | backend | `claude-haiku-5-5` | Claude model used in Claude mode |
| `VITE_API_URL` | frontend (`.env.local`) | `http://127.0.0.1:8000` | Backend address |

### Using PostgreSQL

```bash
pip install -r requirements-optional.txt
export DATABASE_URL="postgresql+psycopg://user:password@localhost:5432/supplychat"
uvicorn app.main:app
```

Tables are created automatically on startup.

## API

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/chat` | Body `{"query": "..."}` (1-300 characters). Returns the answer text, matching suppliers or products, and which engine answered. Rate limited. |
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

To run the backend tests against PostgreSQL, point `TEST_DATABASE_URL` at an empty database:

```bash
TEST_DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/supplychat_test pytest
```

## Project layout

```
backend/
  app/
    main.py      API routes
    chat.py      rule-based parser and answers
    ai.py        optional Claude parser
    ratelimit.py per-IP limit for chat requests
    models.py    Supplier and Product tables
    schemas.py   request/response models
    seed.py      fictional sample data
    config.py    environment settings
  tests/
frontend/
  src/
    components/  Hero, Features, Chatbox, ResultTable, QueryHistory, Header
    three/       SupplyScene.js (3D network, particles, scroll camera)
    fx/          capability checks, scroll motion, tactile hover effects
    api.js       backend client
```

## Limitations

- Without Claude mode, the parser understands English keyword-style questions; complex or multi-part questions may not be understood.
- Login is a single shared access token (`API_ACCESS_TOKEN`), not per-user accounts. The rate limit is kept in memory per server process; use a shared store such as Redis when running several servers.
- Only the fictional sample dataset is included. Load your own data through SQLAlchemy or SQL.

## Roadmap

- CSV import for real supplier and product lists
- Conversation follow-ups ("and which of those are in stock?")
- Comparing suppliers side by side
- Per-user accounts and roles

Ideas and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Nitish Chunduru
