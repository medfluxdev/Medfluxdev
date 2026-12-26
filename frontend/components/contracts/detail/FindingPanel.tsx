"use client";

import { useEffect, useState } from "react";
import InlineAlert from "@/components/ui/InlineAlert";
import FilterSelect from "@/components/ui/FilterSelect";
import Signal from "@/components/ui/Signal";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api";
import type { FieldFindingDto, FieldReviewDto } from "@/lib/contract-detail-types";
import { applyPartnerSuggestion, getPartnerSuggestions, type PartnerSuggestion } from "@/lib/domain-api/catalogs";
import { decideFinding } from "@/lib/domain-api/contracts";
import { LEVEL_NAME, levelOf } from "@/lib/field-review";
import { icon } from "./ReviewParts";

const BACK = icon(<path d="m15 6-6 6 6 6" />);
const NEXT = icon(<path d="M5 12h14M13 6l6 6-6 6" />);
const DOC = icon(<><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>);

const DECISION_LABEL = { linked: "Zugeordnet", note: "Als Notiz gespeichert", dismissed: "Nicht relevant" } as const;

/**
 * Ein Schritt der Stufe Optional: eine Weitere Information aus dem Dokument (Fund der KI ohne offizielles Feld).
 * Drei Ausgänge: einer Angabe zuordnen (Vorschläge mit aktuellem Wert), als Notiz am Vertrag speichern (Reiter Notizen,
 * mit Seite und Wortlaut) oder als nicht relevant ausblenden; Weiter lässt sie unverändert.
 * Nichts davon fließt in eine Berechnung.
 */
export default function FindingPanel({ contractId, orgSlug, finding, review, partner = null, canReview, position, nextLabel, headingRef, onPrev, onNext, onShowPage, onDecided }: {
  contractId: string;
  orgSlug: string;
  finding: FieldFindingDto;
  review: FieldReviewDto;
  /** Verknüpfter Lieferant (Vertragspartner-Stammdaten); null = keiner verknüpft. */
  partner?: { id: string; name: string; short_name: string } | null;
  canReview: boolean;
  position: { index: number; total: number };
  nextLabel: string | null;
  headingRef: React.RefObject<HTMLHeadingElement>;
  onPrev: () => void;
  onNext: () => void;
  onShowPage: (page: number | null, quote: string | null) => void;
  onDecided: (decision: "link" | "note" | "dismiss" | "restore" | "partner", targetKey: string | null) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const targets = review.fields.filter((field) => field.kind === "extracted");
  // Vorauswahl: die Angabe, aus der der Fund stammt (z. B. Leistungsumfang für einen Fund aus dem Leistungsumfang).
  const suggested = targets.find((field) => field.fact_key === finding.source_field)?.fact_key
    ?? targets.find((field) => finding.source_field.startsWith(`${field.fact_key}.`) || field.fact_key.startsWith(`${finding.source_field}.`))?.fact_key
    ?? "";
  const [target, setTarget] = useState(suggested);
  useEffect(() => setTarget(suggested), [finding.finding_key, suggested]);
  const suggestions = finding.suggestions ?? [];
  const groups = (["pflicht", "optional"] as const).map((level) => ({ level, fields: targets.filter((field) => levelOf(field.tier) === level) })).filter((group) => group.fields.length);

  // Kontaktfunde (Service-E-Mail/-Telefon) gehören zum Lieferanten: den angebotenen Stammdaten-Vorschlag suchen.
  const partnerField = finding.partner_field ?? null;
  const [offer, setOffer] = useState<PartnerSuggestion | null>(null);
  const [offerChecked, setOfferChecked] = useState(false);
  const [canApplyPartner, setCanApplyPartner] = useState(false);
  useEffect(() => {
    setOffer(null);
    setOfferChecked(false);
    if (!partnerField || !partner || finding.decision !== null) return;
    let alive = true;
    getPartnerSuggestions(orgSlug, partner.id, contractId)
      .then((result) => {
        if (!alive) return;
        const same = (value: string) => partnerField === "phone" ? value.replace(/\D/g, "") === (finding.snippet ?? "").replace(/\D/g, "") : (finding.snippet ?? "").toLowerCase().includes(value.toLowerCase());
        setOffer(result.items.find((item) => item.field === partnerField && same(item.value)) ?? null);
        setCanApplyPartner(result.can_apply);
      })
      .catch(() => undefined)
      .finally(() => { if (alive) setOfferChecked(true); });
    return () => { alive = false; };
  }, [finding.finding_key, finding.decision, finding.snippet, partnerField, partner, orgSlug, contractId]);

  async function toPartner() {
    if (!offer || !partner) return;
    setBusy(true);
    setError(null);
    try {
      await applyPartnerSuggestion(orgSlug, partner.id, offer);
      await decideFinding(contractId, orgSlug, { finding_key: finding.finding_key, decision: "partner" });
      toast(`Bei den Lieferantendaten von ${partner.short_name || partner.name} ergänzt.`, "success");
      onDecided("partner", null);
    } catch (err) {
      setError(err instanceof ApiError && err.message ? err.message : "Das konnte nicht gespeichert werden. Bitte erneut versuchen.");
    } finally {
      setBusy(false);
    }
  }

  async function act(decision: "link" | "note" | "dismiss" | "restore", success: string) {
    setBusy(true);
    setError(null);
    try {
      await decideFinding(contractId, orgSlug, { finding_key: finding.finding_key, decision, target_fact_key: decision === "link" ? target : null });
      toast(success, "success");
      onDecided(decision, decision === "link" ? target : null);
    } catch (err) {
      setError(err instanceof ApiError && err.message ? err.message : "Das konnte nicht gespeichert werden. Bitte erneut versuchen.");
    } finally {
      setBusy(false);
    }
  }

  const targetField = targets.find((field) => field.fact_key === target);
  const decided = finding.decision !== null;
  const partnerName = partner ? partner.short_name || partner.name : null;
  const partnerTarget = finding.target_partner ?? null;
  const targetLabel = partnerTarget ? `${partnerTarget.name ?? "Lieferant"} · ${partnerTarget.label}` : finding.target_fact_key ? review.fields.find((field) => field.fact_key === finding.target_fact_key)?.label ?? finding.target_fact_key : null;
  return <div className="vp">
    <header className="vp-head vp-head--optional">
      <div className="vp-meta">
        <span className="vp-level vp-level--optional">Optional</span>
        <span className="vp-bar" aria-hidden="true" />
        <span>Angabe {position.index + 1} von {position.total}</span>
        <span className="vp-sp" />
        <span className="vp-arrows">
          <button type="button" className="btn btn-sm vp-arrow" onClick={onPrev} disabled={position.index <= 0} aria-label="Vorherige Angabe" title="Vorherige Angabe">{BACK}</button>
          <button type="button" className="btn btn-sm vp-arrow" onClick={onNext} aria-label="Nächste Angabe" title={nextLabel ? `Nächste: ${nextLabel}` : "Nächste Angabe"}>{NEXT}</button>
        </span>
      </div>
      <div className="vp-titlerow">
        <h2 ref={headingRef} tabIndex={-1} className="vp-title">{finding.label}</h2>
        <span className="vp-chip">{decided ? <Signal tone="done" size="sm">{DECISION_LABEL[finding.decision!]}</Signal> : <Signal tone="neutral" size="sm">Weitere Information</Signal>}</span>
      </div>
    </header>

    <div className="vp-body">
      {finding.snippet ? <div className="vp-src">
        <b>{finding.page != null ? `Seite ${finding.page}` : "Ohne Seite"}</b>
        <span className="vp-quote" title={finding.snippet}>„{finding.snippet}“</span>
        <button type="button" className="vp-link" onClick={() => onShowPage(finding.page, finding.snippet)}>{DOC}Im Dokument zeigen</button>
      </div> : null}
      {finding.contact && !partnerField ? <p className="vp-muted">Kontaktdaten pflegen Sie am Vertragspartner (Stammdaten).</p> : null}
      {finding.consequential ? <p className="vp-muted">Könnte Kosten oder Fristen berühren – bitte selbst einschätzen.</p> : null}
      {error ? <InlineAlert tone="critical" role="alert">{error}</InlineAlert> : null}

      {decided ? <div className="vp-decided">
        <span>{DECISION_LABEL[finding.decision!]}{targetLabel ? ` (${targetLabel})` : ""}{finding.decided_by ? ` · ${finding.decided_by}` : ""}</span>
        <span className="vp-sp" />
        {canReview ? <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => void act("restore", "Wiederhergestellt.")}>Wiederherstellen</button> : null}
      </div> : canReview ? <section className="vp-other" aria-label="Was soll mit dieser Information geschehen?">
        <p className="vp-other-title">Was soll mit dieser Information geschehen?</p>
        {partnerField ? (partner
          ? <div className="vp-partner">
            <p className="vp-muted">Gehört zu den Lieferantendaten?</p>
            {offer ? <div className="vp-suggest-item is-on" role="group" aria-label="Lieferantendaten">
              <b>{partnerName} · {offer.label}</b>
              <span>{offer.kind === "deviating" && offer.current ? `aktuell: ${offer.current} → neu: ${offer.value}` : `noch leer → neu: ${offer.value}`}</span>
            </div> : <p className="vp-muted">{offerChecked ? `Für ${partnerName} liegt dazu kein Vorschlag vor (bereits hinterlegt, ignoriert oder ein Kontakt des Krankenhauses).` : "Lieferantendaten werden geprüft …"}</p>}
            {offer && !canApplyPartner ? <p className="vp-muted">Lieferantendaten ändern dürfen nur Berechtigte (Stammdaten).</p> : null}
          </div>
          : <p className="vp-muted">Diesem Vertrag ist kein Lieferant zugeordnet – verknüpfen Sie ihn in den Vertragsdaten, dann lässt sich der Kontakt dort ergänzen.</p>) : null}
        {suggestions.length ? <>
          <p className="vp-muted">Passt zu einer Angabe?</p>
          <div className="vp-suggest" role="group" aria-label="Vorgeschlagene Angaben">
            {suggestions.map((item) => <button key={item.fact_key} type="button" className={`vp-suggest-item${target === item.fact_key ? " is-on" : ""}`}
              aria-pressed={target === item.fact_key} onClick={() => setTarget(target === item.fact_key ? "" : item.fact_key)}>
              <b>{item.label}</b>
              <span>{item.card_label} · {item.present && item.current ? `aktuell: ${item.current}` : "noch leer"}</span>
            </button>)}
          </div>
        </> : <p className="vp-muted">Keine passende Angabe erkannt – speichern Sie die Information als Notiz oder wählen Sie selbst eine Angabe.</p>}
        <FilterSelect label={suggestions.length ? "Andere Angabe" : "Angabe"} value={suggestions.some((item) => item.fact_key === target) ? "" : target} onChange={setTarget}
          options={[{ value: "", label: "Angabe wählen …" }, ...groups.flatMap((group) => group.fields.map((field) => ({ value: field.fact_key, label: `${LEVEL_NAME[group.level]} · ${field.label}` })))]} />
        {targetField?.present && targetField.current ? <p className="vp-muted">Diese Angabe hat bereits den Wert „{targetField.current}“ – der Fund kommt als weiterer Kandidat dazu.</p> : null}
      </section> : <p className="vp-muted">Nur Lesen – entscheiden dürfen Prüfende und das Vertragsmanagement.</p>}
    </div>

    <footer className="vp-foot">
      <div className="vp-actions">
        <div className="vp-foot-row">
          <button type="button" className="btn vp-arrow" onClick={onPrev} disabled={position.index <= 0} aria-label="Zur vorherigen Angabe" title="Vorherige Angabe">{BACK}</button>
          {!decided && canReview
            ? (offer && canApplyPartner && !target
              ? <button type="button" className="btn btn-primary vp-primary" disabled={busy} onClick={() => void toPartner()}
                title="Übernimmt den Wert in die Stammdaten des Lieferanten">{busy ? "Wird gespeichert…" : offer.kind === "deviating" ? "Beim Lieferanten ersetzen" : "Beim Lieferanten ergänzen"}</button>
              : target
              ? <button type="button" className="btn btn-primary vp-primary" disabled={busy} onClick={() => void act("link", "Zur Angabe hinzugefügt – bitte dort prüfen.")}
                title={`Fügt den Fund der Angabe „${targetField?.label ?? ""}“ als Wert hinzu`}>{busy ? "Wird gespeichert…" : "Zur Angabe hinzufügen und prüfen"}</button>
              : <button type="button" className="btn btn-primary vp-primary" disabled={busy} onClick={() => void act("note", "Als Notiz am Vertrag gespeichert.")}
                title="Legt eine Notiz mit Seite und Wortlaut im Reiter Notizen an">{busy ? "Wird gespeichert…" : "Als Notiz am Vertrag speichern"}</button>)
            : <button type="button" className="btn btn-primary vp-primary" onClick={onNext}>Weiter</button>}
          <button type="button" className="btn vp-arrow" onClick={onNext} aria-label="Zur nächsten Angabe" title={nextLabel ? `Nächste: ${nextLabel}` : "Nächste Angabe"}>{NEXT}</button>
        </div>
        {!decided && canReview ? <div className="vp-secondary">
          {target || (offer && canApplyPartner) ? <button type="button" className="vp-link" disabled={busy} onClick={() => void act("note", "Als Notiz am Vertrag gespeichert.")}>Stattdessen als Notiz speichern</button> : null}
          <button type="button" className="vp-link" disabled={busy} onClick={() => void act("dismiss", "Als nicht relevant ausgeblendet.")}>Nicht relevant</button>
          <button type="button" className="vp-link" onClick={onNext}>Später prüfen</button>
        </div> : null}
      </div>
    </footer>
  </div>;
}
