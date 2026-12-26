from types import SimpleNamespace as N

from app.contracts.review.field_review import _analysis_items


def _proposal(key, label, section="partner", kind="new"):
    return N(field_key=key, label=label, section=section, kind=kind, old_display=None, new_display="x", confidence=0.9, new_evidence=[])


def test_nur_vorschlaege_ohne_eigene_pruefangabe_werden_schritte_der_stufe_optional():
    run = N(id="r2", number=2)
    items = _analysis_items([
        (_proposal("contact.service_email", "Service-E-Mail"), run),
        (_proposal("dates.start_date", "Vertragsbeginn", "term"), run),  # hat eine Prüf-Angabe
    ])
    assert [item["key"] for item in items] == ["contact.service_email"]


def test_je_schluessel_zaehlt_der_neueste_lauf():
    items = _analysis_items([
        (_proposal("contact.service_phone", "Service-Telefon"), N(id="r3", number=3)),
        (_proposal("contact.service_phone", "Service-Telefon"), N(id="r1", number=1)),
    ])
    assert len(items) == 1 and items[0]["run_number"] == 3
