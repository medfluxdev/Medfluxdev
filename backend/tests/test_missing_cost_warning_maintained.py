"""Fehlende Kostenangabe aus dem Dokument ist erledigt, sobald Jahreskosten in „Finanzen“ gepflegt sind."""
from app.contracts.review.service import resolve_review_warnings


def _data(annual_cost):
    return {
        "register_facts": {"annual_cost": annual_cost},
        "warnings": [{
            "warning_type": "missing_cost_data", "severity": "medium", "requires_review": True,
            "source_refs": [], "target_kind": "cost",
        }],
        "review": {},
    }


def test_gepflegte_jahreskosten_erledigen_kostenwarnung():
    data = _data({"amount": "2060.00", "currency": "EUR"})
    resolve_review_warnings(data, [], "unreviewed")
    warning = data["warnings"][0]
    assert warning["review_resolved"] is True
    assert warning["requires_review"] is False
    assert data["review"]["requires_manual_review"] is False


def test_ohne_gepflegte_kosten_bleibt_warnung_offen():
    data = _data(None)
    resolve_review_warnings(data, [], "unreviewed")
    assert data["warnings"][0]["requires_review"] is True
    assert not data["warnings"][0].get("review_resolved")
