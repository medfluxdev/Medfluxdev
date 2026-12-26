"""Stammdaten-Vorschlaege fuer Vertragspartner aus den Vertragsanalysen.

Findet die KI in einem Vertrag Angaben, die zum verknuepften Vertragspartner gehoeren
(Service-E-Mail, Service-Telefon, Anschrift aus dem woertlichen Nachweis des Partners),
bietet MedFlux an, sie in den Stammdaten des Partners zu ergaenzen. Nichts wird
automatisch geschrieben: leere Felder sind "neu", abweichende "abweichend"; eine Person
uebernimmt oder ignoriert. Ignorierte Werte (Feld + Wert) werden nicht erneut angeboten.

Die Anschrift wird im Code aus dem Zitat gelesen, nie vom Modell erfunden: nur wenn das
Zitat mit PLZ + Ort endet und davor Strasse + Hausnummer steht.
"""

from __future__ import annotations

import re
import uuid
from dataclasses import dataclass
from typing import Iterable, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.contracts.detail.recovery import fix_text, load_canonical_pages
from app.database.models import Contract
from app.database.models.content_search import ContractTextPage
from app.database.models.contract import ContractDocument
from app.database.models.register import ContractPartner, PartnerSuggestionDismissal
from app.models.contract import Contract as ExtractedContract
from app.reextract import facts
from app.register.service import load_extracted

LABELS = {
    "email": "E-Mail",
    "phone": "Telefon",
    "street": "Straße",
    "postal_code": "PLZ",
    "city": "Ort",
    "country": "Land",
    "po_box": "Postfach",
    "po_box_postal_code": "PLZ Postfach",
    "fax": "Fax",
    "website": "Internet",
    "vat_id": "USt-IdNr.",
}
FIELD_ORDER = tuple(LABELS)
_COUNTRY = {"D": "Deutschland", "DE": "Deutschland", "A": "Österreich", "AT": "Österreich", "CH": "Schweiz",
            "NL": "Niederlande", "B": "Belgien", "BE": "Belgien", "F": "Frankreich", "FR": "Frankreich"}
_POBOX = re.compile(r"Postfach\s+(?P<box>\d[\d ]{1,10}\d)", re.I)
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")
_LEGAL_FORM = re.compile(r"\b(?:GmbH\s*&\s*Co\.?\s*KG|GmbH|gGmbH|mbH|AG|KG|KGaA|SE|OHG|e\.\s?V\.|Inc\.?|Ltd\.?|LLC|B\.V\.|S\.A\.)\b\.?", re.I)
_PLACE = re.compile(r"(?:\b(?P<cc>[A-Z]{1,3})\s*[-–]\s*)?\b(?P<plz>\d{4,5})\s+(?P<city>[A-ZÄÖÜ][\wÄÖÜäöüß.\- ]{1,60}?)\s*[,.;]?\s*$")
_STREET = re.compile(r"(?P<street>[A-ZÄÖÜ][\wÄÖÜäöüß.\- ]{1,60}?\s\d{1,4}\s?[a-zA-Z]?(?:\s*[-–]\s*\d{1,4}\s?[a-zA-Z]?)?)\s*,?\s*$")


@dataclass
class Suggestion:
    field: str
    value: str
    current: Optional[str]
    contract_id: str
    register_number: Optional[str]
    contract_label: Optional[str]
    page: Optional[int] = None
    quote: Optional[str] = None
    kind: str = "new"  # new | deviating
    sources: int = 1

    def as_dict(self) -> dict:
        return {
            "field": self.field, "label": LABELS[self.field], "value": self.value, "current": self.current,
            "kind": self.kind, "page": self.page, "quote": self.quote, "contract_id": self.contract_id,
            "register_number": self.register_number, "contract_label": self.contract_label, "sources": self.sources,
        }


def _norm(field_key: str, value: Optional[str]) -> str:
    text = " ".join(str(value or "").split())
    if field_key == "email":
        return text.casefold()
    if field_key == "phone":
        return re.sub(r"\D", "", text)
    return re.sub(r"[\W_]+", "", text.casefold())


def parse_address(quote: Optional[str], partner_name: Optional[str] = None) -> dict[str, str]:
    """Strasse, PLZ, Ort (und Land aus dem Laenderkuerzel) aus einem Anschrift-Zitat; leer, wenn unklar."""
    text = " ".join(str(quote or "").split())
    if not text:
        return {}
    place = _PLACE.search(text)
    if not place:
        return {}
    head = text[: place.start()].strip(" ,;")
    # Firmenname vorne abtrennen: bis zur letzten Rechtsform bzw. bis nach dem bekannten Namen.
    forms = list(_LEGAL_FORM.finditer(head))
    if forms:
        head = head[forms[-1].end():]
    elif partner_name and head.casefold().startswith(partner_name.casefold()):
        head = head[len(partner_name):]
    # Postfach zuerst abtrennen: „Postfach 11 17 33“ sieht sonst wie Straße + Hausnummer aus.
    box = _POBOX.search(head)
    if box:
        head = (head[: box.start()] + head[box.end():]).strip(" ,;")
    street = _STREET.search(head.strip(" ,;")) if head.strip(" ,;") else None
    if box and not street:
        # Briefkopf nur mit Postfach: Postfach + PLZ + Ort, keine Straße erfunden.
        out = {"po_box": " ".join(box.group("box").split()), "po_box_postal_code": place.group("plz"), "city": place.group("city").strip(" ,.;")}
        if place.group("cc") and place.group("cc").upper() in _COUNTRY:
            out["country"] = _COUNTRY[place.group("cc").upper()]
        return out
    if not street:
        return {}
    city = place.group("city").strip(" ,.;")
    words = street.group("street").strip().split(" ")
    # "… GmbH Frankfurt Steinbacher Hohl 2-26 … Frankfurt am Main": der Ortszusatz gehoert nicht zur Strasse.
    if len(words) > 2 and words[0].casefold() in {word.casefold() for word in city.split(" ")}:
        words = words[1:]
    out = {"street": " ".join(words), "postal_code": place.group("plz"), "city": city}
    if box:
        out["po_box"] = " ".join(box.group("box").split())  # PLZ gehört hier zur Straße; Postfach-PLZ bleibt offen
    if place.group("cc") and place.group("cc").upper() in _COUNTRY:
        out["country"] = _COUNTRY[place.group("cc").upper()]
    return out


_NAME_NOISE = {"gmbh", "ggmbh", "mbh", "ag", "kg", "se", "ev", "co", "und", "der", "die", "das", "fuer", "für", "europe", "deutschland", "germany"}


def _name_words(name: Optional[str]) -> list[str]:
    return [word for word in re.findall(r"[a-zäöüß]+", str(name or "").casefold()) if len(word) >= 3 and word not in _NAME_NOISE]


def _domain_names(name: Optional[str], domain: str) -> bool:
    """Steht die Domain fuer diesen Namen? Ein Namenswort im Domainnamen oder ein Kuerzel aus allen
    Namenswoertern in Reihenfolge (z. B. „khnw“ = Kranken-Haus Nord-West)."""
    words = _name_words(name)
    if not words:
        return False
    labels = [label for label in re.findall(r"[a-zäöüß0-9]+", domain.casefold()) if label not in {"de", "com", "net", "org", "eu", "www"}]
    for label in labels:
        if any(word in label or (len(label) >= 4 and label in word) for word in words):
            return True
        if len(label) >= 3 and label[0] == words[0][0]:
            position, used = 0, set()
            for char in label:
                while position < len(words) and char not in words[position][0 if position not in used else 1:]:
                    position += 1
                if position == len(words):
                    break
                used.add(position)
            else:
                if used == set(range(len(words))):
                    return True
    return False


def _customer_side(model: ExtractedContract, partner: ContractPartner, email: str) -> bool:
    """E-Mail des Auftraggebers (Krankenhaus), nicht des Partners: Domain steht fuer den Kunden, nicht fuer den Partner."""
    domain = email.rsplit("@", 1)[-1]
    if _domain_names(partner.name1, domain) or _domain_names(partner.short_name, domain) or _domain_names(model.identity.supplier, domain):
        return False
    return _domain_names(model.identity.customer, domain)


def _source(model: ExtractedContract, path: str) -> tuple[Optional[int], Optional[str]]:
    for row in facts.evidence_rows(model, path):
        source = row.get("source") or {}
        if source.get("source_text") or source.get("page"):
            return source.get("page"), source.get("source_text")
    return None, None


def found_in_contract(model: ExtractedContract, partner: ContractPartner, pages: Optional[list[tuple[int, str]]] = None) -> list[tuple[str, str, Optional[int], Optional[str]]]:
    """(Feld, Wert, Seite, Zitat) der Partner-Angaben, die diese Analyse belegt gefunden hat."""
    out: list[tuple[str, str, Optional[int], Optional[str]]] = []
    customer_pages: set = set()
    email = " ".join(str(model.identity.service_email or "").split())
    if email and _EMAIL.match(email):
        page, quote = _source(model, "identity.service_email")
        if _customer_side(model, partner, email):
            customer_pages.add(page)  # Kontaktblock des Krankenhauses: nicht dem Partner zuordnen
        else:
            out.append(("email", email, page, quote))
    phone = " ".join(str(model.identity.service_phone or "").split())
    if phone and len(re.sub(r"\D", "", phone)) >= 6:
        page, quote = _source(model, "identity.service_phone")
        if page is None or page not in customer_pages:
            out.append(("phone", phone, page, quote))
    for row in facts.evidence_rows(model, "identity.supplier"):
        source = row.get("source") or {}
        address = parse_address(source.get("source_text"), model.identity.supplier or partner.name1)
        if address:
            for key in ("street", "postal_code", "po_box", "po_box_postal_code", "city", "country"):
                if address.get(key):
                    out.append((key, address[key], source.get("page"), source.get("source_text")))
            break
    if pages:
        # Ergänzung aus dem Dokumenttext für Felder, die die Analyse nicht belegt hat (Briefkopf, Impressum, Unterschrift).
        have = {entry[0] for entry in out}
        address_keys = ("street", "postal_code", "city", "po_box", "po_box_postal_code", "country")
        for key, value, page, quote in scan_pages(pages, model.identity.supplier or partner.name1 or partner.short_name, model.identity.customer):
            if key in have or (key in address_keys and have & {"street", "po_box"}):
                continue
            out.append((key, value, page, quote))
    return out


# --------------------------------------------------------------------------- Fund im Dokumenttext (Briefkopf, Impressum, Unterschrift)

_VAT = re.compile(
    r"(?:USt\.?[\s-]*Id\.?[\s-]*Nr\.?|Umsatzsteuer[\s-]*(?:Identifikationsnummer|ID(?:[\s-]*Nr\.?)?)|VAT[\s-]*(?:ID|Reg\.?[\s-]*No\.?|No\.?|Number))\s*[:.]?\s*(?P<id>DE\s?\d{3}\s?\d{3}\s?\d{3})",
    re.I,
)
_PHONE = re.compile(r"\b(?P<label>Tel(?:efon)?|Fax)\.?\s*[:.]?\s*(?P<num>\+?\d[\d\s/().\-]{5,24}\d)", re.I)
_SITE = re.compile(r"(?<![@\w.])(?P<url>(?:https?://)?www\.[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})(?![\w@])", re.I)
_MAIL_ANY = re.compile(r"[\w.+-]+@([\w-]+(?:\.[\w-]+)+)")


def contract_pages(session: Session, contract: Contract, first: int = 4, last: int = 2) -> list[tuple[int, str]]:
    """Seitentexte des Vertrags (Briefkopf vorn, Unterschrift/Impressum hinten); nur Lesen, nichts wird gespeichert."""
    rows = session.execute(
        select(ContractTextPage.page_number, ContractTextPage.text)
        .where(ContractTextPage.contract_id == contract.id, ContractTextPage.page_number > 0)
        .order_by(ContractTextPage.document_version_id, ContractTextPage.page_number)
    ).all()
    pages = [(int(number), str(text)) for number, text in rows if str(text).strip()]
    if not pages:
        versions = session.scalars(select(ContractDocument.document_version_id).where(ContractDocument.contract_id == contract.id)).all()
        for version_id in versions[:2]:
            try:
                loaded = load_canonical_pages(session, organization_id=contract.organization_id, document_version_id=version_id)
            except Exception:  # fehlende Artefakte: dann gibt es einfach keine Funde aus dem Text
                continue
            pages.extend((int(page["page"]), fix_text(page["text"]).strip()) for page in loaded if page["text"].strip())
    if len(pages) <= first + last:
        return pages
    return pages[:first] + pages[-last:]


def _has_words(text: str, words: list[str]) -> bool:
    low = text.casefold()
    return any(word in low for word in words)


def scan_pages(pages: Iterable[tuple[int, str]], supplier: Optional[str], customer: Optional[str]) -> list[tuple[str, str, Optional[int], Optional[str]]]:
    """Partnerangaben aus dem Dokumenttext, nur wörtlich Belegtes: Anschrift/Postfach, USt-IdNr., Telefon, Fax, Internet.

    Angaben des Kunden (Krankenhaus) werden nicht dem Partner zugeordnet: Anschrift nur mit dem Namen des Partners in der
    Nähe, Internetadresse nur, wenn die Domain zum Partner passt, Telefon/Fax nicht auf Seiten, deren E-Mail zum Kunden gehört.
    """
    supplier_words = _name_words(supplier)
    customer_words = [word for word in _name_words(customer) if word not in supplier_words]
    found: dict[str, tuple[str, Optional[int], Optional[str]]] = {}

    def keep(field: str, value: str, page: int, quote: str) -> None:
        if value and field not in found:
            found[field] = (value, page, " ".join(quote.split())[:300])

    for page, text in sorted(pages, key=lambda item: item[0]):
        customer_page = any(
            _domain_names(customer, domain) and not _domain_names(supplier, domain) for domain in _MAIL_ANY.findall(text)
        )
        if "vat_id" not in found:
            match = _VAT.search(text)
            if match:
                keep("vat_id", re.sub(r"\s", "", match.group("id")).upper(), page, match.group(0))
        if "website" not in found:
            for match in _SITE.finditer(text):
                host = re.sub(r"^https?://", "", match.group("url"), flags=re.I).split("/")[0]
                if _domain_names(supplier, host):
                    keep("website", match.group("url").rstrip("."), page, match.group(0))
                    break
        if not customer_page:
            for match in _PHONE.finditer(text):
                number = " ".join(match.group("num").split())
                if len(re.sub(r"\D", "", number)) < 6:
                    continue
                keep("fax" if match.group("label").casefold() == "fax" else "phone", number, page, match.group(0))
        if "street" not in found and "po_box" not in found:
            lines = [line.strip() for line in text.splitlines() if line.strip()]
            for index, line in enumerate(lines):
                if not _PLACE.search(line):
                    continue
                window = ", ".join(lines[max(0, index - 3): index + 1])
                near_supplier = _has_words(window, supplier_words) or bool(_LEGAL_FORM.search(window) and not supplier_words)
                if not near_supplier or (customer_words and _has_words(window, customer_words) and not _has_words(window, supplier_words)):
                    continue
                address = parse_address(window, supplier)
                if address:
                    for key, value in address.items():
                        keep(key, value, page, window)
                    break
    return [(field, value, page, quote) for field, (value, page, quote) in found.items()]


def _dismissed(session: Session, partner: ContractPartner) -> set[tuple[str, str]]:
    rows = session.execute(
        select(PartnerSuggestionDismissal.field_key, PartnerSuggestionDismissal.value)
        .where(PartnerSuggestionDismissal.partner_id == partner.id)
    ).all()
    return {(key, _norm(key, value)) for key, value in rows}


def suggestions(session: Session, partner: ContractPartner, contracts: Iterable[Contract]) -> list[Suggestion]:
    """Vorschlaege fuer einen Partner aus den angegebenen Vertraegen (je Feld + Wert einmal)."""
    dismissed = _dismissed(session, partner)
    seen: dict[tuple[str, str], Suggestion] = {}
    for contract in contracts:
        if contract.partner_id != partner.id or contract.accepted_extraction_id is None:
            continue
        model = load_extracted(session, contract.accepted_extraction_id)
        if model is None:
            continue
        for key, value, page, quote in found_in_contract(model, partner, contract_pages(session, contract)):
            norm = _norm(key, value)
            current = getattr(partner, key)
            if not norm or (key, norm) in dismissed or (current and _norm(key, current) == norm):
                continue
            if (key, norm) in seen:
                seen[(key, norm)].sources += 1
                continue
            seen[(key, norm)] = Suggestion(
                field=key, value=value, current=current or None, kind="deviating" if current else "new",
                contract_id=str(contract.id), register_number=contract.register_number,
                contract_label=contract.contract_title or contract.short_description, page=page, quote=quote,
            )
    return sorted(seen.values(), key=lambda item: (FIELD_ORDER.index(item.field), item.value))


def prefill_for_new_partner(session: Session, contract: Contract) -> dict:
    """Was die KI zum (noch nicht angelegten) Vertragspartner im Vertrag gefunden hat – nur Lesen, nichts wird gespeichert.

    Gleiche Regeln wie bei den Vorschlägen am Partner (Adresse aus dem Wortlaut, Kontakte des Krankenhauses
    werden übersprungen); der Name kommt aus der gefundenen Lieferantenangabe.
    """
    model = load_extracted(session, contract.accepted_extraction_id) if contract.accepted_extraction_id else None
    if model is None:
        return {"values": {}, "sources": []}
    from app.register.service import _reviewed_supplier

    name = " ".join(str(model.identity.supplier or contract.supplier or _reviewed_supplier(session, contract) or "").split())
    stand_in = ContractPartner(organization_id=contract.organization_id, short_name=name[:120], name1=name[:255])
    values: dict[str, str] = {}
    sources: list[dict] = []
    if not name:
        # Keine Lieferantenangabe gespeichert: Firmenname aus dem Wortlaut des Nachweises (bis zur Rechtsform, z. B. „Siemens AG“).
        for row in facts.evidence_rows(model, "identity.supplier"):
            quote = " ".join(str((row.get("source") or {}).get("source_text") or "").split())
            form = _LEGAL_FORM.search(quote)
            if form and 0 < form.end() <= 120:
                company = quote[: form.end()].strip(" ,;")
                values["short_name"] = values["name1"] = company
                sources.append({"field": "name1", "label": "Name", "page": (row.get("source") or {}).get("page"), "quote": quote})
                stand_in = ContractPartner(organization_id=contract.organization_id, short_name=company[:120], name1=company[:255])
                break
    for key, value, page, quote in found_in_contract(model, stand_in, contract_pages(session, contract)):
        if key in values:
            continue
        values[key] = value
        sources.append({"field": key, "label": LABELS[key], "page": page, "quote": quote})
    return {"values": values, "sources": sources}


def partner_contracts(session: Session, partner: ContractPartner, allowed: Optional[set] = None) -> list[Contract]:
    stmt = select(Contract).where(Contract.organization_id == partner.organization_id, Contract.partner_id == partner.id)
    if allowed is not None:
        stmt = stmt.where(Contract.id.in_(allowed or [uuid.uuid4()]))
    return list(session.scalars(stmt))


def find(session: Session, partner: ContractPartner, contracts: Iterable[Contract], field_key: str, value: str) -> Optional[Suggestion]:
    """Nur ein tatsaechlich angebotener Vorschlag darf uebernommen oder ignoriert werden."""
    norm = _norm(field_key, value)
    return next((item for item in suggestions(session, partner, contracts) if item.field == field_key and _norm(item.field, item.value) == norm), None)


def dismiss(session: Session, partner: ContractPartner, field_key: str, value: str, *, account_id, name: Optional[str]) -> None:
    session.add(PartnerSuggestionDismissal(
        organization_id=partner.organization_id, partner_id=partner.id, field_key=field_key, value=value[:500],
        dismissed_by_account_id=account_id, dismissed_by_name=name,
    ))
    session.flush()

