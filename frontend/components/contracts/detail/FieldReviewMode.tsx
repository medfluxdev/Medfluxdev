"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { keyBelongsElsewhere } from "@/components/shell/useShortcuts";
import InlineAlert from "@/components/ui/InlineAlert";
import Signal from "@/components/ui/Signal";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api";
import type { ContractDetailResponse, ContractReviewDto, EvidenceRef, FieldEvidenceDto, FieldReviewDto, FieldReviewFieldDto, FieldTier } from "@/lib/contract-detail-types";
import { decideField } from "@/lib/domain-api/contracts";
import {
  LEVEL_NAME, LEVEL_ORDER, STATUS_TONE, TIER_NAME, TIER_ORDER, angabeNumbers, fieldByKey, fieldsOf, groupConfirmable, levelFields, levelOf, nextDecisionInLevel, nextOpenLevel,
  pluralize, refOf, reviewedFields, stageAnalysis, stageCounts, stageFindings, type ReviewLevel,
} from "@/lib/field-review";
import FieldValuePanel from "./FieldValuePanel";
import AnalysisItemPanel from "./AnalysisItemPanel";
import FindingPanel from "./FindingPanel";
import { ReleaseDialog } from "./ReviewCompletion";
import { icon } from "./ReviewParts";

const BACK = icon(<path d="m15 6-6 6 6 6" />);
const LIST = icon(<path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5" />);
const CHECK = icon(<path d="M20 6 9 17l-5-5" />);
const CHECK_CIRCLE = icon(<><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>);
const NEXT = icon(<path d="M5 12h14M13 6l6 6-6 6" />);
const FINDING_PREFIX = "finding:";
const ANALYSIS_PREFIX = "analysis:";

/**
 * Geführte Prüfung nach Feldern: ein Feld nach dem anderen, zwei Stufen – Pflicht zuerst, danach Optional.
 * Links das Original an der Fundstelle, rechts die Entscheidung (`FieldValuePanel`: Werte als Karten, ein Hauptknopf).
 * Was entschieden ist, kommt nicht wieder; Berechnetes wird nicht einzeln bestätigt; Weitere Informationen
 * aus dem Dokument sind kein Teil dieses Ablaufs.
 */
export default function FieldReviewMode({
  contractId, orgSlug, contractTitle, data, review, startKey, startTier, canReview, contractReview = null, viewer, onShow, onShowPage, onExit, onReload, onOpenAnalysis, onOpenFindings, onEditManually
}: {
  contractId: string;
  orgSlug: string;
  contractTitle: string | null;
  data: Pick<ContractDetailResponse, "evidence" | "documents" | "partner">;
  review: FieldReviewDto;
  startKey: string | null;
  startTier?: FieldTier | null;
  canReview: boolean;
  /** Stand der Vertragsprüfung (für „Jetzt freigeben“ / „Vertrag freigeben“); fehlt er, gibt es hier keine Freigabe. */
  contractReview?: ContractReviewDto | null;
  /** Die Ansicht des Originals (vom Arbeitsplatz, damit Zoom/Seite erhalten bleiben); als Funktion bekommt sie die Nummer der Angabe je Beleg (gleiche Zahl wie „Angabe n von N“). */
  viewer: ReactNode | ((numbers: Map<string, number>) => ReactNode);
  onShow: (ref: EvidenceRef) => void;
  onShowPage: (page: number | null, quote: string | null) => void;
  onExit: () => void;
  onReload: () => void;
  onOpenAnalysis?: (proposalId?: string | null) => void;
  /** Weitere Informationen aus dem Dokument ansehen (nicht erforderlich). */
  onOpenFindings?: () => void;
  /** „Selbst erfassen“ bei einem Analyse-Vorschlag: Feld in den Vertragsdaten öffnen. */
  onEditManually?: (registerKey?: string) => void;
}) {
  // Lokaler Stand: die Antwort jeder Entscheidung gilt sofort; der Arbeitsplatz lädt parallel neu.
  const [live, setLive] = useState(review);
  useEffect(() => setLive(review), [review]);

  const startField = fieldByKey(review, startKey);
  const initialLevel: ReviewLevel = startField ? levelOf(startField.tier) : startTier ? levelOf(startTier) : nextOpenLevel(review) ?? "pflicht";
  const [level, setLevel] = useState<ReviewLevel>(initialLevel);
  const [key, setKey] = useState<string | null>(() => startField?.fact_key ?? nextDecisionInLevel(review, initialLevel, null)?.fact_key ?? null);
  const [done, setDone] = useState(() => !startField && !nextDecisionInLevel(review, initialLevel, null));
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [announce, setAnnounce] = useState("");
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  // Reihenfolge der Stufe: alle gelesenen Felder (Entschiedene bleiben zum Zurückblättern erreichbar).
  const stageFields = useMemo(() => reviewedFields(live, level), [live, level]);
  // Optional: die Weiteren Informationen aus dem Dokument folgen als eigene Schritte auf die Felder.
  const findings = useMemo(() => stageFindings(live, level), [live, level]);
  // Danach die offenen Vorschläge der Analyse ohne eigene Prüf-Angabe (E-Mail, Telefon, Kundennummer, Leistungen …).
  const analysisItems = useMemo(() => stageAnalysis(live, level), [live, level]);
  const steps = useMemo(() => [
    ...stageFields.map((field) => ({ key: field.fact_key, label: field.label })),
    ...findings.map((finding) => ({ key: `${FINDING_PREFIX}${finding.finding_key}`, label: finding.label })),
    ...analysisItems.map((item) => ({ key: `${ANALYSIS_PREFIX}${item.key}`, label: item.label })),
  ], [stageFields, findings, analysisItems]);
  const currentAnalysis = !done && key?.startsWith(ANALYSIS_PREFIX) ? analysisItems.find((item) => `${ANALYSIS_PREFIX}${item.key}` === key) : undefined;
  const currentFinding = !done && key?.startsWith(FINDING_PREFIX) ? findings.find((finding) => `${FINDING_PREFIX}${finding.finding_key}` === key) : undefined;
  const current = !done && !currentFinding && !currentAnalysis ? fieldByKey(live, key) : undefined;
  const index = !done && key ? steps.findIndex((step) => step.key === key) : -1;

  // Im Original zeigen; Fokus auf die Überschrift (Screenreader hört das neue Feld).
  useEffect(() => {
    if (done) return;
    if (currentFinding) {
      const ref = refOf(data, currentFinding.evidence_id ?? currentFinding.evidence_ids[0]);
      if (ref) onShow(ref); else if (currentFinding.page != null) onShowPage(currentFinding.page, currentFinding.snippet);
      headingRef.current?.focus({ preventScroll: true });
      return;
    }
    if (currentAnalysis) {
      if (currentAnalysis.page != null) onShowPage(currentAnalysis.page, currentAnalysis.quote);
      headingRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!current) return;
    const entry = current.evidence.find((item) => item.primary) ?? current.evidence.find((item) => !item.excluded);
    const ref = refOf(data, entry?.evidence_id);
    if (ref) onShow(ref);
    headingRef.current?.focus({ preventScroll: true });
    // onShow wechselt nur die Ansicht; neu auslösen soll nur ein anderes Feld.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, done]);

  function go(target: number) {
    if (target < 0) return;
    if (target >= steps.length) { setDone(true); return; }
    setDone(false);
    setKey(steps[target].key);
  }

  function showEvidence(entry: FieldEvidenceDto) {
    const ref = refOf(data, entry.evidence_id);
    if (ref) onShow(ref);
    else onShowPage(entry.page, entry.snippet);
  }

  function changed(detail: ContractDetailResponse | null) {
    onReload();
    if (!detail?.field_review) return;
    setLive(detail.field_review);
    // Entschieden oder zurückgestellt: weiter zum nächsten offenen Feld; ist keines mehr offen, ist die Stufe fertig.
    const next = nextDecisionInLevel(detail.field_review, level, key);
    if (next) { setKey(next.fact_key); setAnnounce(`Gespeichert · weiter zu ${next.label}`); return; }
    // Sind alle Felder der Stufe entschieden, folgen in Optional die offenen Weiteren Informationen.
    const finding = stageFindings(detail.field_review, level).find((item) => item.decision === null);
    if (finding) { setKey(`${FINDING_PREFIX}${finding.finding_key}`); setAnnounce(`Gespeichert · weiter zu ${finding.label}`); return; }
    // Nach der letzten Pflichtangabe geht die Prüfung von selbst zu Optional (nur wenn dort etwas wartet).
    const analysis = stageAnalysis(detail.field_review, level)[0];
    if (analysis) { setKey(`${ANALYSIS_PREFIX}${analysis.key}`); setAnnounce(`Gespeichert · weiter zu ${analysis.label}`); return; }
    const other = nextDecisionInLevel(detail.field_review, "optional", null);
    const otherFinding = stageFindings(detail.field_review, "optional").find((item) => item.decision === null);
    const otherAnalysis = stageAnalysis(detail.field_review, "optional")[0];
    if (level === "pflicht" && (other || otherFinding || otherAnalysis)) { setLevel("optional"); setKey(other?.fact_key ?? (otherFinding ? `${FINDING_PREFIX}${otherFinding.finding_key}` : `${ANALYSIS_PREFIX}${otherAnalysis!.key}`)); setDone(false); setAnnounce("Pflicht fertig – jetzt Optional"); return; }
    setDone(true);
    setAnnounce("Gespeichert · Stufe abgeschlossen");
  }

  // Alle Angaben der Stufe noch einmal von der ersten an durchgehen (auch bereits entschiedene).
  function restart(target: ReviewLevel, only?: "decided" | "missing") {
    const first = levelFields(live, target).find((field) => field.kind === "extracted" && (field.present || field.decision_needed || field.status === "absent")
      && (!only || field.status === (only === "decided" ? "decided" : "missing")));
    if (!first) return;
    setLevel(target);
    setKey(first.fact_key);
    setDone(false);
    setAnnounce(`Noch einmal von vorn: ${first.label}`);
  }

  function switchLevel(next: ReviewLevel) {
    setLevel(next);
    const first = nextDecisionInLevel(live, next, null);
    const firstFinding = stageFindings(live, next).find((item) => item.decision === null);
    const firstAnalysis = stageAnalysis(live, next)[0];
    setKey(first?.fact_key ?? (firstFinding ? `${FINDING_PREFIX}${firstFinding.finding_key}` : firstAnalysis ? `${ANALYSIS_PREFIX}${firstAnalysis.key}` : null));
    setDone(!first && !firstFinding && !firstAnalysis);
  }

  // Tasten: ←/→ blättern (nicht in Eingabefeldern).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (keyBelongsElsewhere(event)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      if (event.key === "1") { event.preventDefault(); switchLevel("pflicht"); }
      if (event.key === "2") { event.preventDefault(); switchLevel("optional"); }
      if (event.key === "ArrowRight") { event.preventDefault(); go(index + 1); }
      if (event.key === "ArrowLeft") { event.preventDefault(); if (done) setDone(false); else go(index - 1); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Marke im Original = Nummer der Angabe in dieser Stufe (nicht die Nummer in der Nachweisliste).
  const evidenceNumbers = useMemo(() => angabeNumbers(live, level), [live, level]);

  const following = index >= 0 ? steps[index + 1] : undefined;
  const counts = Object.fromEntries(LEVEL_ORDER.map((item) => [item, stageCounts(live, item)])) as Record<ReviewLevel, ReturnType<typeof stageCounts>>;
  const allTotal = counts.pflicht.total + counts.optional.total;
  const allOpen = counts.pflicht.open + counts.optional.open;
  const allDone = allTotal > 0 && allOpen === 0;
  const pflichtDone = counts.pflicht.total > 0 && counts.pflicht.open === 0;
  // Freigabe: dieselbe Handlung wie „Review abschließen“ im Prüfkopf – nie bei offener wesentlicher Angabe oder bereits abgeschlossener Prüfung.
  const canRelease = canReview && contractReview != null && contractReview.status !== "reviewed" && contractReview.critical_unreviewed_count === 0;

  return <section className="erm frm" aria-labelledby="erm-title">
    <h2 id="erm-title" className="visually-hidden">Angaben prüfen</h2>

    <div className="erm-body">
      <div className="erm-viewer">
        {typeof viewer === "function" ? viewer(evidenceNumbers) : viewer}
        {!done && following ? <p className="erm-next-card">Nächste Angabe: {following.label}</p> : null}
      </div>

      <div className="erm-side">
        <div className="lvl-switch" role="group" aria-label="Prüfstufe">
          {LEVEL_ORDER.map((item) => {
            const info = counts[item];
            if (info.total === 0) return null;
            const finished = info.open === 0;
            const selected = level === item;
            return <button key={item} type="button" className={`lvl-tab lvl-tab--${item}${selected ? " is-cur" : ""}${finished ? " is-done" : ""}`} aria-pressed={selected} onClick={() => switchLevel(item)}
              aria-label={finished ? `${LEVEL_NAME[item]}, alle entschieden` : `${LEVEL_NAME[item]}, ${info.decided} von ${info.total} geprüft, ${info.open} offen`}>
              <span className="lvl-tab-name">{LEVEL_NAME[item]}</span>
              <span className="lvl-tab-count" aria-hidden="true">{finished ? CHECK : info.open}</span>
            </button>;
          })}
        </div>
        {canRelease && pflichtDone ? <button type="button" className={`btn btn-sm ${allDone ? "btn-primary" : "btn-ghost pst-link"}`} onClick={() => setReleaseOpen(true)}>{allDone ? "Vertrag freigeben" : "Jetzt freigeben"}</button> : null}
      <div className="erm-panel" role="region" aria-label="Aktuelle Angabe">
        <p className="visually-hidden" aria-live="polite">{announce}</p>
        {!done && currentAnalysis
          ? <AnalysisItemPanel key={`${currentAnalysis.run_id}|${currentAnalysis.key}`} contractId={contractId} orgSlug={orgSlug} item={currentAnalysis} canReview={canReview} headingRef={headingRef}
            position={{ index: Math.max(index, 0), total: steps.length }} nextLabel={following?.label ?? null} onPrev={() => go(index - 1)} onNext={() => go(index + 1)}
            onShowPage={onShowPage} onEditManually={onEditManually} onDecided={(detail) => {
              onReload();
              if (detail?.field_review) {
                setLive(detail.field_review);
                // Der Vorschlag ist erledigt: zum nächsten offenen Vorschlag, sonst ist die Stufe fertig.
                const next = stageAnalysis(detail.field_review, level)[0];
                if (next) { setKey(`${ANALYSIS_PREFIX}${next.key}`); setAnnounce(`Gespeichert · weiter zu ${next.label}`); return; }
                setDone(true); setAnnounce("Gespeichert · Stufe abgeschlossen");
              }
            }} />
          : !done && currentFinding
          ? <FindingPanel key={currentFinding.finding_key} contractId={contractId} orgSlug={orgSlug} finding={currentFinding} review={live} partner={data.partner ?? null} canReview={canReview} headingRef={headingRef}
            position={{ index: Math.max(index, 0), total: steps.length }} nextLabel={following?.label ?? null} onPrev={() => go(index - 1)} onNext={() => go(index + 1)}
            onShowPage={onShowPage} onDecided={(decision, targetKey) => {
              onReload();
              const targetField = decision === "link" ? fieldByKey(live, targetKey) : undefined;
              // Zugeordnet: gleich zur Angabe springen, damit der neue Kandidat dort geprüft werden kann.
              if (targetField) { setLevel(levelOf(targetField.tier)); setKey(targetField.fact_key); setDone(false); setAnnounce(`Zugeordnet zu ${targetField.label}`); return; }
              go(index + 1);
            }} />
          : done || !current
          ? <StageSummary headingRef={headingRef} review={live} level={level} onSwitch={switchLevel} onRestart={restart} onOpenFindings={onOpenFindings} />
          : <FieldValuePanel key={`${current.fact_key}|${current.version ?? ""}|${current.status}`} contractId={contractId} orgSlug={orgSlug} field={current} review={live}
            documents={data.documents ?? []} canReview={canReview} headingRef={headingRef} position={{ index: Math.max(index, 0), total: steps.length }}
            nextLabel={following?.label ?? null} onPrev={() => go(index - 1)} onNext={() => go(index + 1)}
            onChanged={changed} onShowEvidence={showEvidence} onShowPage={onShowPage} onOpenAnalysis={onOpenAnalysis}>
            {canReview ? <GroupConfirm key={current.fact_key} contractId={contractId} orgSlug={orgSlug} review={live} current={current}
              onDone={(detail) => { onReload(); if (detail?.field_review) setLive(detail.field_review); }} /> : null}
          </FieldValuePanel>}
      </div>
        <button type="button" className="btn btn-ghost erm-back" onClick={onExit}>{BACK}Zurück zum Vertrag</button>
      </div>
    </div>

    {contractReview ? <ReleaseDialog open={releaseOpen} onClose={() => setReleaseOpen(false)} contractId={contractId} orgSlug={orgSlug} unresolved={contractReview.unresolved_count} onDone={onReload} /> : null}
  </section>;
}

/** Gruppenbestätigung: nur Werte, die hier sichtbar stehen – eindeutig, genau belegt, nicht umstritten. */
function GroupConfirm({ contractId, orgSlug, review, current, onDone }: {
  contractId: string; orgSlug: string; review: FieldReviewDto; current: FieldReviewFieldDto;
  onDone: (detail: ContractDetailResponse | null) => void;
}) {
  const toast = useToast();
  const rows = groupConfirmable(review, current);
  const [skip, setSkip] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  if (rows.length === 0) return null;
  const chosen = rows.filter((row) => !skip.has(row.fact_key));

  async function confirmAll() {
    setBusy(true);
    let detail: ContractDetailResponse | null = null;
    let failed = 0;
    for (const row of chosen) {
      try {
        detail = await decideField(contractId, orgSlug, { fact_key: row.fact_key, decision: "keep", expected_version: row.version });
      } catch (err) {
        failed += 1;
        if (err instanceof ApiError && err.status === 409) break;
      }
    }
    setBusy(false);
    toast(failed ? `${chosen.length - failed} bestätigt, ${failed} nicht gespeichert – bitte einzeln prüfen.` : `${pluralize(chosen.length, "Angabe", "Angaben")} bestätigt.`, failed ? "error" : "success");
    onDone(detail);
  }

  return <section className="frm-group" aria-labelledby="frm-group-title">
    <h3 id="frm-group-title">Auch in „{current.card_label}“</h3>
    <p className="fd-muted">Eindeutiger Wert, Fundstelle genau belegt, kein Widerspruch. Bestätigt wird nur, was hier steht.</p>
    <ul>
      {rows.map((row) => {
        const primary = row.evidence.find((entry) => entry.primary);
        return <li key={row.fact_key}>
          <label>
            <input type="checkbox" checked={!skip.has(row.fact_key)} onChange={(event) => setSkip((before) => { const next = new Set(before); if (event.target.checked) next.delete(row.fact_key); else next.add(row.fact_key); return next; })} />
            <span><strong>{row.label}</strong> <span className="fd-value">{row.current}</span>{primary?.page != null ? <small className="fd-muted"> · Seite {primary.page}</small> : null}</span>
          </label>
        </li>;
      })}
    </ul>
    <button type="button" className="btn" disabled={busy || chosen.length === 0} onClick={() => void confirmAll()}>
      {busy ? "Wird gespeichert…" : `${pluralize(chosen.length, "angezeigte Angabe", "angezeigte Angaben")} bestätigen`}
    </button>
  </section>;
}

/** Ende einer Stufe: sagt ehrlich, was entschieden ist und was noch wartet – nie „alles verifiziert“. */
function StageSummary({ headingRef, review, level, onSwitch, onRestart, onOpenFindings }: {
  headingRef: React.RefObject<HTMLHeadingElement>; review: FieldReviewDto; level: ReviewLevel; onSwitch: (level: ReviewLevel) => void; onRestart: (level: ReviewLevel, only?: "decided" | "missing") => void;
  onOpenFindings?: () => void;
}) {
  const stage = stageCounts(review, level);
  const inLevel = review.stages.filter((item) => levelOf(item.tier) === level);
  const deferred = inLevel.reduce((sum, item) => sum + item.deferred, 0);
  const missing = inLevel.reduce((sum, item) => sum + item.missing, 0);
  const open = stage.open;
  const pflichtOpen = stageCounts(review, "pflicht").open;
  const otherLevel: ReviewLevel = level === "pflicht" ? "optional" : "pflicht";
  const other = stageCounts(review, otherLevel);
  const title = level === "pflicht" ? "Pflichtprüfung beendet" : "Optionale Prüfung beendet";
  return <div className="erm-done">
    <p className="erm-done-eyebrow">Prüfung</p>
    <h3 ref={headingRef} tabIndex={-1} className="erm-done-title">
      <span className={`erm-done-mark${open ? " is-open" : ""}`} aria-hidden="true">{open ? LIST : CHECK}</span><span className="erm-done-name" title={title}>{title}</span>
    </h3>
    <p className="erm-done-lead">
      {stage.total ? `${stage.decided} von ${stage.total} Angaben entschieden${deferred ? `, ${deferred} zurückgestellt` : ""}${missing ? `, ${missing} nicht gefunden` : ""}.` : "Keine Angaben in dieser Stufe."}
      {" "}Das heißt nicht, dass jede Angabe des Vertrags verifiziert ist.
    </p>
    {stage.total ? <div className="erm-done-stats">
      <div className="erm-done-bar" aria-hidden="true"><span style={{ width: `${Math.round((stage.decided / stage.total) * 100)}%` }} /></div>
      <div className="erm-done-tiles" role="group" aria-label="Angaben dieser Stufe öffnen">
        <button type="button" className="erm-done-tile is-done" disabled={stage.decided === 0} onClick={() => onRestart(level, "decided")}><b>{stage.decided}</b><span>entschieden</span></button>
        <button type="button" className={`erm-done-tile${open ? " is-open" : ""}`} disabled={open === 0} onClick={() => onSwitch(level)}><b>{open}</b><span>offen</span></button>
        <button type="button" className="erm-done-tile" disabled={missing === 0} onClick={() => onRestart(level, "missing")}><b>{missing}</b><span>nicht gefunden</span></button>
      </div>
    </div> : null}
    {open > 0 ? <InlineAlert tone="info">{pluralize(open, "Entscheidung wartet", "Entscheidungen warten")} noch – sie bleiben unter „Offene Punkte“ sichtbar.</InlineAlert>
      : <p className="erm-done-clear">{CHECK_CIRCLE}Keine offene Entscheidung in dieser Stufe</p>}
    {level === "optional" && pflichtOpen > 0 ? <InlineAlert tone="warning">Pflichtangaben sind noch offen.</InlineAlert> : null}
    <div className="erm-done-actions">
      {open > 0 ? <button type="button" className="btn btn-primary" onClick={() => onSwitch(level)}>Offene Entscheidungen prüfen</button> : null}
      {other.open > 0 ? <button type="button" className={`btn erm-go erm-go--${otherLevel}`} onClick={() => onSwitch(otherLevel)}>
        <span className="erm-go-text">{LEVEL_NAME[otherLevel]} prüfen</span><span className="erm-go-count">{other.open}</span>{NEXT}
      </button> : null}
      {stage.total > 0 ? <button type="button" className="btn erm-go erm-go--again" onClick={() => onRestart(level)}>
        <span className="erm-go-text">Angaben noch einmal durchgehen</span>{NEXT}
      </button> : null}
    </div>
  </div>;
}

