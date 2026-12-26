"use client";

import { useEffect, useState } from "react";
import InlineAlert from "@/components/ui/InlineAlert";
import Signal from "@/components/ui/Signal";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api";
import type { AnalysisItemDto, ContractDetailResponse } from "@/lib/contract-detail-types";
import { getContract } from "@/lib/domain-api/contracts";
import { applyReextraction, decideReextraction } from "@/lib/domain-api/reextraction";
import { icon } from "./ReviewParts";
import { analysisSection } from "./Reextraction";

const BACK = icon(<path d="m15 6-6 6 6 6" />);
const NEXT = icon(<path d="M5 12h14M13 6l6 6-6 6" />);
const DOC = icon(<><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>);
const PEN = icon(<><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>);

/**
 * Ein Schritt der Stufe Optional: ein Vorschlag der Analyse, zu dem es keine eigene Prüf-Angabe gibt
 * (z. B. Service-E-Mail, Telefon, Kundennummer, einzelne Leistungen). Gleicher Ablauf wie in der KI-Analyse:
 * Übernehmen schreibt den neuen Wert (normaler Akzeptanzweg), Behalten lässt den gespeicherten Wert,
 * Selbst erfassen öffnet das Feld.
 */
export default function AnalysisItemPanel({ contractId, orgSlug, item, canReview, position, nextLabel, headingRef, onPrev, onNext, onShowPage, onEditManually, onDecided }: {
  contractId: string;
  orgSlug: string;
  item: AnalysisItemDto;
  canReview: boolean;
  position: { index: number; total: number };
  nextLabel: string | null;
  headingRef: React.RefObject<HTMLHeadingElement>;
  onPrev: () => void;
  onNext: () => void;
  onShowPage: (page: number | null, quote: string | null) => void;
  onEditManually?: (registerKey?: string) => void;
  /** Nach einer Entscheidung: neuer Stand des Vertrags (oder null). */
  onDecided: (detail: ContractDetailResponse | null) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<"new" | "old">(item.proposed != null ? "new" : "old");
  useEffect(() => { setPicked(item.proposed != null ? "new" : "old"); setError(null); }, [item.key, item.run_id, item.proposed]);

  async function act(kind: "accept" | "keep" | "manual") {
    setBusy(true);
    setError(null);
    try {
      if (kind === "accept") {
        const result = await applyReextraction(orgSlug, contractId, item.run_id, [item.key]);
        toast(result.message || "Übernommen.", "success");
      } else {
        await decideReextraction(orgSlug, contractId, item.run_id, [item.key], kind === "keep" ? "kept_old" : "manual");
        toast(kind === "keep" ? "Bisheriger Wert bleibt." : "Bitte den Wert selbst erfassen.", "success");
      }
      if (kind === "manual") { onDecided(null); onEditManually?.(item.register_keys[0]); return; }
      onDecided(await getContract(contractId, orgSlug).catch(() => null));
    } catch (err) {
      setError(err instanceof ApiError && err.message ? err.message : "Das konnte nicht gespeichert werden. Bitte erneut versuchen.");
    } finally {
      setBusy(false);
    }
  }

  const section = analysisSection(item.section);
  const sub = [item.page != null ? `Seite ${item.page}` : "Ohne Seite", section.label, item.confidence != null ? `KI-Sicherheit ${Math.round(item.confidence * 100)} %` : null].filter(Boolean).join(" · ");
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
        <h2 ref={headingRef} tabIndex={-1} className="vp-title">{item.label}</h2>
        <span className="vp-chip"><Signal tone={item.kind === "new" ? "info" : "warning"} size="sm">{item.kind === "new" ? "Aus der Analyse" : "Weicht ab"}</Signal></span>
      </div>
      <p className="vp-sub">{sub}</p>
    </header>

    <div className="vp-body">
      <div className="vp-cards" role="radiogroup" aria-label="Welcher Wert gilt?">
        {item.current != null ? <div className={`vp-card${picked === "old" ? " is-on" : ""}`}>
          <input id="ai-old" type="radio" name="ai-pick" className="vp-radio" checked={picked === "old"} disabled={!canReview || busy} onChange={() => setPicked("old")} />
          <label htmlFor="ai-old" className="vp-card-body">
            <span className="vp-value">{item.current}<span className="vp-tag">in MedFlux</span></span>
            <span className="vp-where">Bisher gespeichert</span>
          </label>
        </div> : null}
        {item.proposed != null ? <div className={`vp-card${picked === "new" ? " is-on" : ""}`}>
          <input id="ai-new" type="radio" name="ai-pick" className="vp-radio" checked={picked === "new"} disabled={!canReview || busy} onChange={() => setPicked("new")} />
          <label htmlFor="ai-new" className="vp-card-body">
            <span className="vp-value">{item.proposed}<span className="vp-tag">neu erkannt</span></span>
            <span className="vp-where">{item.page != null ? `Seite ${item.page} · ` : ""}Analyse #{item.run_number}</span>
            {item.quote ? <span className="vp-quote" title={item.quote}>„{item.quote}“</span> : null}
          </label>
          <div className="vp-card-tools">
            <button type="button" className="vp-link" onClick={() => onShowPage(item.page, item.quote)} disabled={item.page == null}>{DOC}Im Dokument zeigen</button>
          </div>
        </div> : null}
      </div>
      {item.current == null ? <InlineAlert tone="info" role="status">Bisher ist hier nichts gespeichert.</InlineAlert> : null}
      {error ? <InlineAlert tone="critical" role="alert">{error}</InlineAlert> : null}
      {canReview ? <section className="vp-other" aria-label="Selbst entscheiden">
        <p className="vp-other-title">Stimmt keiner dieser Werte?</p>
        <div className="vp-choices is-single">
          <button type="button" className="vp-choice" disabled={busy} onClick={() => void act("manual")}>
            <span className="vp-choice-icon" aria-hidden="true">{PEN}</span>
            <span className="vp-choice-text"><b>Selbst erfassen</b></span>
          </button>
        </div>
      </section> : <p className="vp-muted">Nur Lesen – entscheiden dürfen Prüfende und das Vertragsmanagement.</p>}
      <p className="vp-muted">Übernehmen schreibt den neuen Wert in die Vertragsdaten (Herkunft: KI, Analyse #{item.run_number}). Von Hand gepflegte Werte bleiben und erhalten nur einen Vorschlag.</p>
    </div>

    <footer className="vp-foot">
      <div className="vp-actions">
        <div className="vp-foot-row">
          <button type="button" className="btn vp-arrow" onClick={onPrev} disabled={position.index <= 0} aria-label="Zur vorherigen Angabe" title="Vorherige Angabe">{BACK}</button>
          {canReview
            ? <button type="button" className="btn btn-primary vp-primary" disabled={busy} onClick={() => void act(picked === "new" ? "accept" : "keep")}>{busy ? "Wird gespeichert…" : picked === "new" ? "Übernehmen" : "Behalten"}</button>
            : <button type="button" className="btn btn-primary vp-primary" onClick={onNext}>Weiter</button>}
          <button type="button" className="btn vp-arrow" onClick={onNext} aria-label="Zur nächsten Angabe" title={nextLabel ? `Nächste: ${nextLabel}` : "Nächste Angabe"}>{NEXT}</button>
        </div>
        {canReview ? <div className="vp-secondary"><button type="button" className="vp-link" onClick={onNext}>Später prüfen</button></div> : null}
      </div>
    </footer>
  </div>;
}
