import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app
from app.seed import seed_database


@pytest.fixture(autouse=True)
def isolated_settings(monkeypatch):
    # Tests must not call the real Claude API or share rate-limit state.
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    from app.main import rate_limiter
    rate_limiter.reset()


@pytest.fixture()
def db():
    # Set TEST_DATABASE_URL to run the suite against PostgreSQL; the default is in-memory SQLite.
    url = os.getenv("TEST_DATABASE_URL")
    if url:
        engine = create_engine(url)
        Base.metadata.drop_all(bind=engine)
    else:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    session = Session()
    seed_database(session)
    try:
        yield session
    finally:
        session.close()
        if url:
            Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def client(db, monkeypatch):
    monkeypatch.setattr("app.main.SEED_ON_STARTUP", False)
    monkeypatch.setattr("app.main.Base.metadata.create_all", lambda **_: None)

    def override():
        yield db

    app.dependency_overrides[get_db] = override
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
