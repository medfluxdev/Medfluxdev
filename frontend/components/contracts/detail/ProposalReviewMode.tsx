"use client";

import type { FieldReviewDto } from "@/lib/contract-detail-types";
import { proposalOpenInReview } from "@/lib/field-review";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { keyBelongsElsewhere } from "@/components/shell/useShortcuts";
import InlineAlert from "@/components/ui/InlineAlert";
import Signal from "@/components/ui/Signal";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api";
import { sameText, wordDiff } from "@/lib/evidence";
import { applyReextraction, decideReextraction, type Proposal, type ProposalEvidence, type ReextractionRun } from "@/lib/domain-api/reextraction";
import { Diff, SectionChip } from "./ReviewParts";
import { analysisSection } from "./Reextraction";

const icon = (body: ReactNode, className = "erm-icon") => <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{body}</svg>;
const BACK = icon(<path d="m15 6-6 6 6 6" />);
const FILE = icon(<><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></>);
const DB = icon(<><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></>);
const CHECK = icon(<path d="M20 6 9 17l-5-5" />);
const CHECK_CIRCLE = icon(<><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>);
const WARN = icon(<><path d="M12 3.5 22 20H2z" /><path d="M12 10v4M12 17v.5" /></>);
const SKIP = icon(<path d="M5 5l9 7-9 7zM19 5v14" />);
const PEN = icon(<><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></>);
const PREV = icon(<path d="M19 12H5M11 6l-6 6 6 6" />);
const NEXT = icon(<path d="M5 12h14M13 6l6 6-6 6" />);

const KIND_TEXT: Record<Proposal["kind"], string> = {
  new: "Neu gefunden",
  deviating: "Weicht ab",
  missing: "Nicht mehr gefunden",
  unchanged: "Unverändert",
};

function Kbd({ children }: { children: string }) {
  return <kbd className="erm-kbd" aria-hidden="true">{children}</kbd>;
}

/**
 * „Vorschläge prüfen“: die offenen Vorschläge einer Analyse einzeln, wie „Nachweise prüfen“.
 * Links das Original an der neuen Fundstelle, rechts gespeichert gegen neu erkannt.
 * Übernehmen schreibt den neuen Wert (normaler Akzeptanzweg); Behalten und Überspringen ändern nichts.
 */
export default function ProposalReviewMode({ review = null, contractId, orgSlug, contractTitle, run, proposals, startKey, viewer, canDecide, onShow, onExit, onChanged, onEditManually }: {
  contractId: string;
  orgSlug: string;
  contractTitle: string | null;
  run: ReextractionRun;
  /** Alle Vorschläge der Analyse (geprüft werden die offenen). */
  proposals: Proposal[];
  startKey: string | null;
  review?: FieldReviewDto | null;
  viewer: ReactNode;
  canDecide: boolean;
  /** Fundstelle des Vorschlags im Original zeigen. */
  onShow: (evidence: ProposalEvidence) => void;
  onExit: () => void;
  /** Nach einer Entscheidung: Vertrag und Analyse neu laden. */
  onChanged: () => void;
  /** „Selbst erfassen“: Feld in den Vertragsdaten öffnen. */
  onEditManually: (registerKey?: string) => void;
}) {
  const toast = useToast();
  // Reihenfolge einmal festhalten: entschiedene Vorschläge bleiben an ihrem Platz.
  const order = useMemo(() => proposals.filter((row) => row.kind !== "unchanged" && ((row.decision === "pending" && proposalOpenInReview(row, review)) || row.key === startKey)), [run.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [local, setLocal] = useState<Map<string, string>>(() => new Map());
  const [index, setIndex] = useState(() => Math.max(0, order.findIndex((row) => row.key === startKey)));
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<"new" | "old" | null>(null);
  const [announce, setAnnounce] = useState("");
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const done = order.length === 0 || index >= order.length;
  const current = done ? null : order[index];
  const decision = (row: Proposal) => local.get(row.key) ?? proposals.find((item) => item.key === row.key)?.decision ?? row.decision;
  // Vorauswahl: neu erkannter Wert; fehlt er im Dokument, bleibt der bisherige.
  const pick: "new" | "old" = picked ?? (current && (current.kind === "missing" || current.proposed == null) ? "old" : "new");
  useEffect(() => setPicked(null), [current?.key]);
  const decided = order.filter((row) => decision(row) !== "pending").length;

  useEffect(() => {
    if (!current) return;
    const evidence = current.evidence.find((item) => item.page != null);
    if (evidence) onShow(evidence);
    headingRef.current?.focus();
  }, [current?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  function next(from: number) {
    for (let step = from + 1; step < order.length; step += 1) if (decision(order[step]) === "pending") return step;
    return order.length;
  }

  async function act(kind: "accept" | "keep" | "manual", said: string) {
    if (!current || busy) return;
    setBusy(true);
    try {
      if (kind === "accept") await applyReextraction(orgSlug, contractId, run.id, [current.key]);
      else await decideReextraction(orgSlug, contractId, run.id, [current.key], kind === "keep" ? "kept_old" : "manual");
      setLocal((prev) => new Map(prev).set(current.key, kind === "accept" ? "accepted" : kind === "keep" ? "kept_old" : "manual"));
      setAnnounce(`${current.label}: ${said}.`);
      onChanged();
      if (kind === "manual") { onEditManually(current.register_keys[0]); return; }
      setIndex(next(index));
    } catch (err) {
      toast(err instanceof ApiError && err.message ? err.message : "Die Entscheidung konnte nicht gespeichert werden.", "error");
    } finally {
      setBusy(false);
    }
  }

  const accept = () => void act("accept", "übernommen");
  const keep = () => void act("keep", "bisheriger Wert bleibt");
  const skip = () => { if (current) { setAnnounce(`${current.label}: übersprungen.`); setIndex(next(index)); } };

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (keyBelongsElsewhere(event)) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      if (event.key === "Escape") { event.preventDefault(); onExit(); return; }
      if (event.key === "ArrowLeft") { event.preventDefault(); setIndex((value) => Math.max(0, Math.min(value, order.length) - 1)); return; }
      if (event.key === "ArrowRight") { event.preventDefault(); setIndex((value) => Math.min(order.length, value + 1)); return; }
      if (!current || busy || !canDecide || decision(current) !== "pending") return;
      if (event.key === "Enter" && !(target && (target.tagName === "BUTTON" || target.tagName === "A"))) { event.preventDefault(); if (pick === "new") accept(); else keep(); return; }
      const key = event.key.toLowerCase();
      if (key === "b") { event.preventDefault(); keep(); return; }
      if (key === "s") { event.preventDefault(); skip(); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const status = current ? decision(current) : "pending";
  const diff = current?.kind === "deviating" && current.current && current.proposed && !sameText(current.current, current.proposed) ? wordDiff(current.current, current.proposed) : null;
  const page = current?.evidence.find((item) => item.page != null)?.page ?? null;

  return <section className="erm" aria-labelledby="prm-title">
    <header className="erm-bar">
      <button type="button" className="btn btn-ghost erm-icon-btn" onClick={onExit} aria-label="Zurück zum Vertrag">{BACK}</button>
      <h2 id="prm-title">Vorschläge prüfen</h2>
      <span className="erm-file">{FILE}{[`Analyse #${run.number} · ${run.mode_label}`, contractTitle].filter(Boolean).join(" · ")}</span>
      <div className="erm-progress">
        <span>{done ? `${order.length} von ${order.length}` : `Vorschlag ${index + 1} von ${order.length}`}</span>
        <span className="erm-seg" aria-hidden="true">{order.map((row, position) => <i key={row.key} className={!done && position === index ? "is-current" : decision(row) === "pending" ? "is-open" : decision(row) === "accepted" ? "is-confirmed" : "is-skipped"} />)}</span>
        <Signal tone={decided ? "done" : "neutral"} size="sm">{`${decided} entschieden`}</Signal>
      </div>
    </header>

    <div className="erm-body">
      <div className="erm-viewer">{viewer}</div>
      <div className="erm-panel" role="region" aria-label="Aktueller Vorschlag">
        <p className="visually-hidden" aria-live="polite">{announce}</p>
        {done || !current ? <div className="erm-done">
          <p className="erm-done-eyebrow">Analyse #{run.number}</p>
          <h3 ref={headingRef} tabIndex={-1} className="erm-done-title"><span className="erm-done-mark" aria-hidden="true">{CHECK}</span>{order.length ? "Vorschläge entschieden" : "Keine offenen Vorschläge"}</h3>
          <p className="erm-done-lead">{order.length
            ? `${decided} von ${order.length} entschieden${order.length - decided ? `; ${order.length - decided} übersprungen – sie bleiben offen` : ""}.`
            : "Diese Analyse hat nichts zum Entscheiden."}</p>
          <div className="erm-done-actions"><button type="button" className="btn btn-primary" onClick={onExit}>Zum Vertrag{NEXT}</button></div>
        </div> : <div className="vp">
          <header className="vp-head vp-head--optional">
            <div className="vp-meta">
              <span className="vp-level vp-level--optional">Analyse #{run.number}</span>
              <span className="vp-bar" aria-hidden="true" />
              <span>{index + 1} von {order.length}</span>
              <span className="vp-sp" />
              <span className="vp-arrows">
                <button type="button" className="btn btn-sm vp-arrow" onClick={() => setIndex(index - 1)} disabled={index === 0} aria-label="Vorheriger Vorschlag" title="Vorheriger Vorschlag">{PREV}</button>
                <button type="button" className="btn btn-sm vp-arrow" onClick={() => setIndex(index + 1)} aria-label="Nächster Vorschlag" title={index + 1 < order.length ? `Nächster: ${order[index + 1].label}` : "Letzter Vorschlag"}>{NEXT}</button>
              </span>
            </div>
            <div className="vp-titlerow">
              <h2 ref={headingRef} tabIndex={-1} className="vp-title">{current.label}</h2>
              <span className="vp-chip"><Signal tone={status !== "pending" ? (status === "accepted" ? "done" : "neutral") : current.kind === "new" ? "info" : current.kind === "missing" ? "critical" : "warning"} size="sm">
                {status === "accepted" ? "Übernommen" : status === "kept_old" ? "Behalten" : status === "manual" ? "Selbst erfasst" : KIND_TEXT[current.kind]}
              </Signal></span>
            </div>
            <p className="vp-sub">{[page != null ? `Seite ${page}` : "Ohne Seite", analysisSection(current.section).label, current.confidence != null ? `KI-Sicherheit ${Math.round(current.confidence * 100)} %` : null].filter(Boolean).join(" · ")}</p>
          </header>

          <div className="vp-body">
            {current.current != null || current.proposed != null ? <div className="vp-cards" role="radiogroup" aria-label="Welcher Wert gilt?">
              {(status === "accepted" ? current.proposed : current.current) != null ? <div className={`vp-card${pick === "old" ? " is-on" : ""}`}>
                <input id="prm-old" type="radio" name="prm-pick" className="vp-radio" checked={pick === "old"} disabled={!canDecide || busy || status !== "pending"} onChange={() => setPicked("old")} />
                <label htmlFor="prm-old" className="vp-card-body">
                  <span className="vp-value">{status === "accepted" ? current.proposed : diff ? <Diff tokens={diff.a} /> : current.current}<span className="vp-tag">in MedFlux</span></span>
                  <span className="vp-where">{status === "accepted" ? `Übernommen – vorher: ${current.current ?? "–"}` : "Bisher gespeichert"}</span>
                </label>
              </div> : null}
              {current.proposed != null ? <div className={`vp-card${pick === "new" ? " is-on" : ""}`}>
                <input id="prm-new" type="radio" name="prm-pick" className="vp-radio" checked={pick === "new"} disabled={!canDecide || busy || status !== "pending"} onChange={() => setPicked("new")} />
                <label htmlFor="prm-new" className="vp-card-body">
                  <span className="vp-value">{diff ? <Diff tokens={diff.b} /> : current.proposed}<span className="vp-tag">neu erkannt</span></span>
                  <span className="vp-where">{page != null ? `Seite ${page} · ` : ""}Analyse #{run.number}</span>
                  {current.evidence[0]?.quote ? <span className="vp-quote" title={current.evidence[0].quote}>„{current.evidence[0].quote}“</span> : null}
                </label>
                <div className="vp-card-tools">
                  <button type="button" className="vp-link" onClick={() => { const item = current.evidence.find((entry) => entry.page != null); if (item) onShow(item); }} disabled={page == null}>{FILE}Im Dokument zeigen</button>
                </div>
              </div> : null}
            </div> : null}

            {current.kind === "new"
              ? <InlineAlert tone="info" role="status">Neu gefunden – bisher ist hier nichts gespeichert.</InlineAlert>
              : current.kind === "missing"
                ? <InlineAlert tone="warning" role="status">Nicht mehr gefunden – der gespeicherte Wert bleibt, bis Sie entscheiden.</InlineAlert>
                : <InlineAlert tone="warning" role="status">Weicht ab – Unterschiede sind markiert.</InlineAlert>}

            {!canDecide ? <p className="vp-muted">Nur Lesen – entscheiden darf das Vertragsmanagement.</p>
              : status !== "pending" ? <p className="vp-muted">Bereits entschieden.</p>
                : <section className="vp-other" aria-label="Selbst entscheiden">
                  <p className="vp-other-title">Stimmt keiner dieser Werte?</p>
                  <div className="vp-choices is-single">
                    <button type="button" className="vp-choice" disabled={busy} onClick={() => void act("manual", "selbst erfassen")}>
                      <span className="vp-choice-icon" aria-hidden="true">{PEN}</span>
                      <span className="vp-choice-text"><b>Selbst erfassen</b></span>
                    </button>
                  </div>
                </section>}
            <p className="vp-muted">Übernehmen schreibt den neuen Wert in die Vertragsdaten (Herkunft: KI, Analyse #{run.number}). Von Hand gepflegte Werte bleiben und erhalten nur einen Vorschlag.</p>
          </div>

          <footer className="vp-foot">
            <div className="vp-actions">
              <div className="vp-foot-row">
                <button type="button" className="btn vp-arrow" onClick={() => setIndex(index - 1)} disabled={index === 0} aria-label="Zum vorherigen Vorschlag" title="Vorheriger Vorschlag">{PREV}</button>
                {canDecide && status === "pending"
                  ? <button type="button" className="btn btn-primary vp-primary" disabled={busy} onClick={pick === "new" ? accept : keep}>{busy ? "Wird gespeichert…" : pick === "new" ? "Übernehmen" : "Behalten"}</button>
                  : <button type="button" className="btn btn-primary vp-primary" onClick={() => setIndex(index + 1)}>Weiter</button>}
                <button type="button" className="btn vp-arrow" onClick={() => setIndex(index + 1)} aria-label="Zum nächsten Vorschlag" title={index + 1 < order.length ? `Nächster: ${order[index + 1].label}` : "Letzter Vorschlag"}>{NEXT}</button>
              </div>
              {canDecide && status === "pending" ? <div className="vp-secondary">
                <button type="button" className="vp-link" disabled={busy} onClick={skip}>Später prüfen<Kbd>S</Kbd></button>
              </div> : null}
            </div>
          </footer>
        </div>}
      </div>
    </div>
  </section>;
}
