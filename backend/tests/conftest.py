"""Shared Pytest fixtures for unit, integration, and end-to-end tests."""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.dependencies import get_rate_limiter
from app.core.config import get_settings
from app.database.base import Base
from app.database.session import get_engine, reset_engine
from app.main import create_app


@pytest.fixture()
def test_db_url(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> str:
    db_file = tmp_path / "test_agenttrap.db"
    url = f"sqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("DATABASE_URL", url)
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("EXECUTION_MODE", "inline")
    monkeypatch.setenv("CLOUDFLARE_SERVICE_SECRET", "")
    monkeypatch.setenv("CLOUDFLARE_D1_BRIDGE_URL", "")
    monkeypatch.setenv("CLOUDFLARE_ACCOUNT_ID", "")
    monkeypatch.setenv("CLOUDFLARE_API_TOKEN", "")
    get_settings.cache_clear()
    reset_engine(url)
    Base.metadata.create_all(bind=get_engine())
    return url


@pytest.fixture()
def client(test_db_url: str) -> Generator[TestClient, None, None]:
    get_rate_limiter().reset()
    app = create_app()
    with TestClient(app) as test_client:
        yield test_client
    get_settings.cache_clear()
