"use client";

import type { FieldReviewDto, FieldReviewFieldDto, FieldTier } from "@/lib/contract-detail-types";
import { LEVEL_NAME, TIER_NAME, nextOpenTier, stageCounts, stageOf, type ReviewLevel } from "@/lib/field-review";

const CHECK = <svg className="tag-chip-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
const SPARK = <svg className="tag-chip-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /></svg>;

/**
 * Prüfung im Kopf der Vertragsakte (auf jedem Reiter sichtbar): wie viele Angaben in Pflicht und in Optional noch offen sind.
 * Ein Klick geht direkt in die geführte Prüfung der Stufe – derselbe Stand wie in den Karten.
 */
export default function FieldReviewButton({ review, onStartGuided }: {
  review: FieldReviewDto | null | undefined;
  /** Wird von älteren Aufrufern noch übergeben; die Kopfzeile startet direkt die geführte Prüfung. */
  onOpenField?: (field: FieldReviewFieldDto) => void;
  onStartGuided: (tier: FieldTier) => void;
}) {
  if (!review) return null;
  // Im Kopf zählt nur die Pflicht; Optional bleibt der Prüfung im Dokument-Reiter vorbehalten.
  const levels: { level: ReviewLevel; tier: FieldTier }[] = [{ level: "pflicht", tier: "essential" }];
  const items = levels.map(({ level, tier }) => ({ level, tier, counts: stageCounts(review, level) })).filter((item) => item.counts.total > 0);
  if (items.length === 0) return null;
  return <>
    {items.map(({ level, tier, counts }) => {
      const done = counts.open === 0;
      const text = done ? `${LEVEL_NAME[level]} · erledigt` : `${LEVEL_NAME[level]} · ${counts.open} offen`;
      return <button key={level} type="button"
        className={`tag-chip ${done ? "tag-chip--done" : level === "pflicht" ? "tag-chip--attention" : "tag-chip--ai"}`}
        onClick={() => onStartGuided(tier)}
        title={done ? `${LEVEL_NAME[level]}: alle ${counts.total} Angaben geprüft – Prüfung ansehen` : `${counts.open} von ${counts.total} Angaben in ${LEVEL_NAME[level]} sind noch offen – Prüfung starten`}>
        {done ? CHECK : SPARK}{text}
      </button>;
    })}
  </>;
}

const RC_ICON = <svg className="dw-rc-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2" /><path d="M9 3h6v3H9z" /><path d="m9 12 1.5 1.5L13 11M9 17l1.5 1.5L13 16" /></svg>;
const RC_ARROW = <svg className="dw-rc-btn-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;

/** Stand der Prüfung über dem Dokument: eine Karte mit Fortschritt (Felder, nicht Nachweise) und einer Handlung – ehrlich formuliert. */
export function ReviewControl({ review, onStart }: {
  review: FieldReviewDto | null | undefined;
  onStart: (tier: FieldTier) => void;
}) {
  const essential = stageOf(review, "essential");
  if (!review || !essential || (essential.total === 0 && review.decisions_open === 0)) return null;
  const next = nextOpenTier(review);
  const open = essential.total - essential.decided;
  return <section className="dw-rc" aria-label="Vertragsprüfung">
    <div className="dw-rc-head">
      <span className="dw-rc-tile">{RC_ICON}</span>
      <span className="dw-rc-title"><strong>Vertragsprüfung</strong></span>
    </div>
    {essential.total > 0 ? <div className="dw-rc-progress">
      <div className="dw-rc-line"><strong>{essential.decided} von {essential.total} geprüft</strong><span>{open} offen</span></div>
      <span className="dw-progress-bar dw-rc-bar" role="progressbar" aria-label="Wesentliche Angaben entschieden" aria-valuemin={0} aria-valuemax={essential.total} aria-valuenow={essential.decided}><span style={{ width: `${(essential.decided / essential.total) * 100}%` }} /></span>
    </div> : null}
    <div className="dw-rc-actions">
      <button type="button" className="btn btn-sm btn-primary dw-review" onClick={() => onStart(next ?? "essential")}>
        Prüfung starten{RC_ARROW}
      </button>
    </div>
  </section>;
}
