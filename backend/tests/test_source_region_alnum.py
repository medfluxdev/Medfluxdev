from app.documents.source_region import _find_alnum


def test_zitat_findet_stelle_trotz_ocr_abweichungen():
    text = "Ersatzteile  eingeschlossen\nSiemens liefert Ersatzteile zum Austausch."
    found = _find_alnum(text, "„Ersatzteile eingeschlossen“")
    assert found is not None
    offset, length, unique = found
    assert text[offset:offset + length].replace("\n", " ").split() == ["Ersatzteile", "eingeschlossen"]
    assert unique is True


def test_mehrfach_vorhandenes_zitat_ist_nicht_eindeutig():
    text = "Fernwartung enthalten. Weiter unten: Fernwartung enthalten."
    assert _find_alnum(text, "Fernwartung enthalten")[2] is False


def test_zu_kurzes_zitat_wird_nicht_gesucht():
    assert _find_alnum("Ja nein", "Ja") is None
