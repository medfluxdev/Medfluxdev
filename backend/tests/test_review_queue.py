"""„Zur Prüfung“ (Mein Tag): Gesamtzahl und Lieferantenname aus der Prüfung."""

from types import SimpleNamespace
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.routes import register_grid
from app.contracts.detail import service as detail_service
from app.contracts.review import service as review_service
from app.register.service import _reviewed_supplier


def test_total_counts_every_open_contract_not_only_the_shown_ones(monkeypatch):
    rows = [
        SimpleNamespace(contract_id=uuid4(), values={"business_status": "gueltig", "review_pending": True, "register_number": f"{i:06d}", "display_title": "Wartung"})
        for i in range(8)
    ]
    session = SimpleNamespace(scalars=lambda statement: [], close=lambda: None)
    monkeypatch.setattr(register_grid, "current_actor", lambda request, slug: SimpleNamespace(organization_id=uuid4()))
    monkeypatch.setattr(register_grid, "require", lambda actor, key: None)
    monkeypatch.setattr(register_grid, "create_session", lambda: session)
    monkeypatch.setattr(register_grid, "cached_rows", lambda *args: rows)
    monkeypatch.setattr(register_grid, "_visible", lambda *args: None)
    monkeypatch.setattr(register_grid, "visible_rows", lambda found, visible: found)
    monkeypatch.setattr(detail_service, "build_contract_detail", lambda session, **kwargs: {})
    monkeypatch.setattr(review_service, "review_detail_response",
                        lambda session, **kwargs: {"field_review": {"stages": [{"tier": "essential", "open": 2}]}})

    result = register_grid.get_review_queue(None, "klinik", limit=5)

    assert len(result["items"]) == 5 and result["total"] == 8 and result["complete"] is True


def test_queue_query_runs_against_the_database(monkeypatch):
    from tests.test_register_gaps import _seed

    slug, ids = _seed()
    actor = SimpleNamespace(organization_id=ids["org"], account_id=ids["admin"], role="admin", is_developer=False, display_name="Admin")
    monkeypatch.setattr(register_grid, "current_actor", lambda request, organization_slug: actor)
    monkeypatch.setattr(register_grid, "_visible", lambda session, actor: None)
    monkeypatch.setattr(register_grid, "visible_rows", lambda rows, visible: rows)
    app = FastAPI()
    app.include_router(register_grid.router)
    response = TestClient(app).get("/api/register/review-queue", params={"organization_slug": slug})
    assert response.status_code == 200, response.text
    assert response.json() == {"items": [], "total": 0, "complete": True}


def _session_with_latest(action):
    row = SimpleNamespace(action=action, original_value={"value": "Medtec AG"}, new_effective_value=None)
    return SimpleNamespace(scalars=lambda statement: SimpleNamespace(first=lambda: row))


def test_reviewed_supplier_follows_the_latest_action():
    contract = SimpleNamespace(id=uuid4())
    assert _reviewed_supplier(_session_with_latest("confirmed"), contract) == "Medtec AG"
    for action in ("reopened", "voided"):
        assert _reviewed_supplier(_session_with_latest(action), contract) is None
