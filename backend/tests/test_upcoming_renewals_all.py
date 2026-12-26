from datetime import date, timedelta
from types import SimpleNamespace

from app.reports.renewal import RUNNING, upcoming_renewals


def _row(cancel_by):
    return SimpleNamespace(values={"business_status": next(iter(RUNNING)), "cancel_by": cancel_by})


def test_zeitraum_null_zeigt_alle_vertraege_mit_frist():
    today = date(2026, 10, 30)
    rows = [_row(today + timedelta(days=20)), _row(today + timedelta(days=900)), _row(None), _row(today - timedelta(days=90))]
    assert len(upcoming_renewals(rows, today, 0)) == 2
    assert len(upcoming_renewals(rows, today, 30)) == 1
