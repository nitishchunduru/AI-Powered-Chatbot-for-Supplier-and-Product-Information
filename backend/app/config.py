"""Application settings, read from environment variables."""

import os

# SQLite works out of the box. For PostgreSQL, set for example:
#   DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/supplychat
# On Vercel (VERCEL=1) only /tmp is writable, so the default SQLite file goes there.
_DEFAULT_SQLITE = "sqlite:////tmp/supplychat.db" if os.getenv("VERCEL") else "sqlite:///./supplychat.db"
DATABASE_URL = os.getenv("DATABASE_URL", _DEFAULT_SQLITE)

# Comma-separated list of browser origins allowed to call the API.
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if origin.strip()
]

# Load the fictional sample data on startup when the database is empty.
SEED_ON_STARTUP = os.getenv("SEED_ON_STARTUP", "true").lower() in {"1", "true", "yes"}

# Longest chat message the API accepts.
MAX_QUERY_LENGTH = 300

# Chat requests allowed per client IP per minute. 0 turns the limit off.
RATE_LIMIT_PER_MINUTE = int(os.getenv("RATE_LIMIT_PER_MINUTE", "30"))

# When set, every endpoint except /health requires the header
#   Authorization: Bearer <API_ACCESS_TOKEN>
# Leave it unset for a local or public demo with fictional data.
API_ACCESS_TOKEN = os.getenv("API_ACCESS_TOKEN", "")
