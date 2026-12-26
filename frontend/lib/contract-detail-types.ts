// TS-Abbild der STEP-14-Contract-Detail-DTOs (Backend app/contracts/detail).
// Read-Only-Anzeige der AKZEPTIERTEN Wahrheit + Provenienz. Enthaelt KEINE
// storage_keys, Dateisystempfade, raw-OCR-Koerper, Prompts o. ae.
// Alle Berechnungen/Fristen kommen autoritativ vom Backend; das Frontend
// rechnet NICHTS neu und erfindet keine Geometrie.

export interface EvidenceBbox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface EvidenceRef {
  evidence_id: string;
  merged_evidence_ids?: string[];
  field_ref: string | null;
  document_version_id: string | null;
  original_filename: string | null;
  page: number | null;
  paragraph_index: number | null;
  table_index: number | null;
  source_type: string | null;
  snippet: string | null;
  confidence: number | null;
  requires_review: boolean;
  bbox: EvidenceBbox | null;
  precision: "coarse" | "none";
  geometry_normalized: boolean;
  /** Raum der `bbox`-Koordinaten: echte Benchmark-Bboxes sind PDF-Punkte
   *  der Original-Seite (`pdf_points`); `normalized` nur fuer Alt-/Testdaten. */
  bbox_space: "pdf_points" | "normalized";
  supports_exact_navigation: boolean;
  /** Lage aus dem Text belegt (Backend): exact = Wortlaut steht in der Box, approx = ungefähr, page = nur Seite. */
  location?: "exact" | "approx" | "page" | "none";
  text_verified?: boolean;
  /** Anteil des Wortlauts auf der Seite (0..1, 1 = zusammenhängend gefunden); null = nicht prüfbar. */
  text_match?: number | null;
}

export interface DetailField {
  value: unknown;
  status: string | null;
  explanation: string | null;
  evidence: string[];
}

export interface MoneyValue {
  amount: string | null;
  currency: string | null;
  status: string | null;
  explanation: string | null;
}

/** Berechnungsgrundlage eines autoritativen berechneten Feldes (aus dem
 *  akzeptierten STEP-9-Snapshot). Frontend rechnet nichts selbst. */
export interface CalcBasis {
  explanation: string | null;
  inputs: Record<string, string>;
}

export interface RenewalBoundaryDto {
  period_index: number;
  start_date: string | null;
  end_date: string | null;
  kind: string | null;
  explanation: string | null;
  review_required: boolean;
}

export interface CostCategoryDto {
  key: string;
  label: string;
  currency: string | null;
  amount: string | null;
  status: string | null;
  explanation: string | null;
  inputs: string[];
}

/** Netto/Brutto-Aufteilung der wiederkehrenden Kosten (deterministisch). */
export interface TaxBreakdownDto {
  computed: boolean;
  base_tax_basis: string | null;
  rate_percent: number | null;
  currency: string | null;
  monthly_net: string | null;
  monthly_gross: string | null;
  annual_net: string | null;
  annual_gross: string | null;
  monthly_tax: string | null;
  annual_tax: string | null;
  explanation: string | null;
  /**
   * Vertraglich direkt belegte Herkunft (z. B. "Zahlen direkt aus der
   * Vertragszusammenfassung übernommen (Seite 7)."). Nur gesetzt, wenn der
   * Zahlen-Satz deterministisch aus dem persistierten Dokumenttext wieder-
   * hergestellt wurde (keine KI-Berechnung, keine Erfindung).
   */
  source: string | null;
  /**
   * Verweist je Betrag auf den EvidenceRef fuer die Quell-Navigation
   * (monthly_net/anual_net/vat_rate/monthly_vat/annual_vat/monthly_gross/
   * annual_gross -> field_ref in data.evidence).
   */
  evidence_field_refs: Record<string, string>;
}

export interface PriceDevelopmentDto {
  key: string;
  label: string;
  text: string | null;
  evidence_field_ref: string | null;
  status: string | null;
  /** Deterministisch aus dem Fakten-Text geparste Fixpreis-Dauer (Jahre). */
  period_years: number | null;
}

export interface OverrideDto {
  key: string;
  value: Record<string, unknown> | null;
  note: string | null;
  created_at: string | null;
  is_development: boolean;
  /** UAT Re-Test (Defect 4): deutsche Bezeichnung statt rohem Key. */
  label_de: string | null;
}

export interface AuditEntryDto {
  id: string;
  key: string;
  action: string;
  value: Record<string, unknown> | null;
  fact_ref: string | null;
  note: string | null;
  created_at: string | null;
  is_development: boolean;
  actor_type: string | null;
  /** Vorheriger effektiver Wert desselben Feldes (fuer set/void-Ueberblick). */
  old_value: Record<string, unknown> | null;
  /** UAT Re-Test (Defect 4): deutsche Bezeichnung statt rohem Key. */
  label_de: string | null;
}

export interface ContractDatesSection {
  start_date: string | null;
  start_date_status: string | null;
  /** Ereignisbasierter Beginn (z. B. "Übergabedatum") – kein erfundener Termin. */
  start_condition: string | null;
  /** Manuell aufgelöstes (tatsächliches) Ereignis-Datum nach Bestätigung/Override. */
  overridden_start_date: string | null;
  calculated_end_date: string | null;
  calculated_end_status: string | null;
  calculated_end_basis: CalcBasis;
  latest_cancellation_date: string | null;
  latest_cancellation_status: string | null;
  latest_cancellation_basis: CalcBasis;
  next_renewal_date: string | null;
  next_renewal_status: string | null;
  next_renewal_basis: CalcBasis;
  automatic_renewal: boolean | null;
  current_status: string | null;
  current_status_explanation: string | null;
  days_until_end: number | null;
  days_until_latest_cancellation: number | null;
  renewal_boundaries: RenewalBoundaryDto[];
  review_required: boolean;
  /**
   * UAT Re-Test: Zahlungsbeginn (ereignisbasierte Bedingung, z. B. "3 Monate
   * nach Ablauf der Gewährleistung") + Mindestvertragslaufzeit – wiederher-
   * gestellt aus dem persistierten Dokumenttext mit Quell-Navigation.
   */
  payment_start_rule: string | null;
  payment_start_status: string | null;
  payment_start_evidence: string | null;
  minimum_duration_months: number | null;
  minimum_duration_evidence: string | null;
  /** UAT Re-Test: wörtlich dokumentiertes Vertragsende + Laufzeit (Jahre). */
  documented_end_date: string | null;
  duration_years: number | null;
  /** UAT Re-Test: kanonische Quell-Refs der Laufzeitdaten (recovered). */
  start_date_evidence: string | null;
  documented_end_evidence: string | null;
  duration_evidence: string | null;
  auto_renewal_evidence: string | null;
}

export interface ContractCostsSection {
  annual_recurring: MoneyValue;
  annual_recurring_basis: CalcBasis;
  source_period: string | null;
  monthly_recurring: MoneyValue;
  total_contract_value_status: string | null;
  currency_conflict: boolean;
  tax_basis: string | null;
  tax_rate_percent: number | null;
  category_totals: CostCategoryDto[];
  tax_breakdown: TaxBreakdownDto;
  price_development: PriceDevelopmentDto[];
  notes: string[];
  /**
   * UAT Re-Test (Defect Batch C): ehrliche, nachvollziehbare Erklärung, warum
   * die jährlichen Kosten gerade nicht automatisch stehen – gesetzt, wenn kein
   * verlässlicher Jahresbetrag vorliegt (z. B. Preise je Vertragsjahr).
   */
  availability: CostAvailabilityDto | null;
  /** UAT Round 2: belegter Preisplan (Staffeljahre), nie annualisiert. */
  scheduled_prices: ScheduledPriceDto[];
  /** UAT Round 2: bedingte/verbrauchsabhängige Positionen, getrennt. */
  variable_charges: VariableChargeDto[];
}

export interface ScheduledPriceDto {
  period_index: number | null;
  period_label: string | null;
  amount: string | number | null;
  currency: string | null;
  condition: string | null;
}

export interface VariableChargeDto {
  label: string;
  amount: string | number | null;
  currency: string | null;
  unit: string | null;
  unit_label_de: string | null;
  condition: string | null;
  note_de: string | null;
}

/** Ein belegter Kosten-Baustein der ehrlichen Kosten-Erklärung. */
export interface CostAvailabilityFactDto {
  key: string;
  label_de: string;
  value: string;
  period_hint: string | null;
  page: number | null;
  /** field_ref in data.evidence für die Quell-Navigation. */
  evidence_ref: string | null;
}

export interface CostAvailabilityDto {
  status: string;
  summary_de: string;
  currency_known: boolean;
  found_facts: CostAvailabilityFactDto[];
  missing_inputs: string[];
  manual_input_required: boolean;
  explanation_de: string | null;
}

export interface ScopeStatusItem {
  status: "included" | "excluded" | "not_established" | string;
  page: number | null;
  snippet: string | null;
  evidence_ref: string | null;
  /** Ja/Nein der KI-Analyse (nur Vorschlag; `status` entscheidet). */
  ai_suggestion?: boolean | null;
}

export interface ContractScopeSection {
  included_services: string[];
  excluded_services: string[];
  maintenance: boolean | null;
  inspection: boolean | null;
  repair: boolean | null;
  calibration: boolean | null;
  software_updates: boolean | null;
  remote_support: boolean | null;
  technical_support: boolean | null;
  spare_parts_included: boolean | null;
  consumables_included: boolean | null;
  emergency_service: boolean | null;
  /** UAT Re-Test (Defect 2): Drei-Zustand-Semantik des Leistungsumfangs. */
  scope_status: Record<string, ScopeStatusItem> | null;
  note_de: string | null;
}

export interface ContractSlaSection {
  response_time: string | null;
  resolution_time: string | null;
  service_hours: string | null;
  emergency_availability: string | null;
  availability_24_7: boolean | null;
  sla_notes: string | null;
}

export interface ContractEquipmentItem {
  id: string;
  equipment_id: string | null;
  device_name: string | null;
  manufacturer: string | null;
  model: string | null;
  serial_number: string | null;
  inventory_number: string | null;
  system_name: string | null;
  equipment_category: string | null;
  equipment_type: string | null;
  location: string | null;
  department: string | null;
  service_scope: string | null;
  coverage_start: string | null;
  coverage_end: string | null;
  included_services: string[];
  excluded_services: string[];
  sla_notes: string | null;
  identification_quality: string | null;
  relationship_quality: string | null;
  requires_review: boolean;
  review_reasons: string[];
  field_ref: string | null;
  page: number | null;
  source_type: string | null;
}

export interface DetailWorkItem {
  work_item_id: string;
  item_type: string;
  severity: string;
  status: string;
  title_de: string;
  why_de: string | null;
  action_hint_de: string | null;
  target_date: string | null;
  days_remaining: number | null;
  requires_review: boolean;
  source_warning_id: string | null;
  contract_equipment_id: string | null;
  equipment_id: string | null;
}

export interface DetailWarning {
  warning_type: string;
  severity: string;
  title_de: string;
  target_kind: string | null;
  target_date: string | null;
  days_remaining: number | null;
  requires_action: boolean;
  requires_review: boolean;
  action_state: string | null;
  /** Quellfelder (z. B. `dates.end_date`), verbinden die Warnung mit der Faktprüfung. */
  source_refs?: string[];
  /** Prüf-Warnung, deren Angaben eine Person geprüft hat. */
  review_resolved?: boolean;
  /** Widerspruch verständlich (nur Berechnungskonflikte). */
  conflict?: WarningConflict | null;
}

export interface WarningConflict {
  topic: string;
  title_de: string;
  question_de: string;
  explanation_de: string;
  /** Prüf-Angabe, in der die Entscheidung gespeichert wird. */
  fact_key: string | null;
  /** Zur Wahl stehende Werte (ISO-Datum) mit Herkunft; leer = nur Erklärung. */
  options: { key: string; label_de: string; value: string; detail_de: string; fact_keys: string[] }[];
  inputs?: { label_de: string; value: string }[];
  decided_value?: unknown;
  decided_by?: string | null;
}

export interface DetailDocument {
  document_version_id: string;
  role: string | null;
  original_filename: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  viewer_supported: boolean;
}

export interface ReviewSection {
  requires_manual_review: boolean;
  review_reasons: string[];
  data_freshness: "current" | "stale" | "none";
  warning_evaluation_as_of_date: string | null;
}

export type ImportStateKind =
  | "uploaded"
  | "processing"
  | "analysis_ok"
  | "analysis_partial"
  | "analysis_failed";

/** Ehrlicher Verarbeitungs-/Importzustand des Vertrags (failure-safe). */
export interface ImportStateDto {
  import_state: ImportStateKind | string;
  state_label_de: string;
  document_version_id: string | null;
  can_retry: boolean;
  message: string | null;
  analysis_status: string | null;
  requires_review: boolean;
}

export type FactReviewAction = "confirmed" | "corrected" | "voided" | "reopened";

/** Eine historische, append-only Prüf-Aktion zu einem materialen Fakt. */
export interface FactReviewDto {
  id: string;
  fact_key: string;
  /** UAT Re-Test: deutsche Bezeichnung in der Historie (kein roher Key). */
  fact_label_de: string;
  is_critical: boolean;
  action: FactReviewAction | string;
  action_label_de: string;
  original_value: unknown;
  previous_effective_value: unknown;
  new_effective_value: unknown;
  reviewer_display_name: string | null;
  reviewer_identity_type: string;
  authenticated_actor_id: string | null;
  note: string | null;
  evidence_ref: string | null;
  created_at: string | null;
}

/** Evidenz-Beleg zu einem materialen Fakt (für Quell-Navigation). */
export interface LinkedEvidenceDto {
  evidence_id: string | null;
  page: number | null;
  snippet: string | null;
  requires_review: boolean;
  supports_exact_navigation: boolean;
}

/** Aktueller Prüfzustand eines materialen Fakt (inkl. Original/Aktuell). */
export interface FactReviewStateDto {
  fact_key: string;
  label_de: string;
  present: boolean;
  state: "unreviewed" | "needs_review" | "confirmed" | "corrected" | "voided" | string;
  state_label_de: string;
  original_value: unknown;
  effective_value: unknown;
  reviewer_display_name: string | null;
  reviewer_identity_type: string | null;
  reviewed_at: string | null;
  evidence_ref: string | null;
  has_history: boolean;
  /** Warum die Angabe wieder offen ist (z. B. neuer Wert aus erneuter Erfassung). */
  reopen_note?: string | null;
  /** UAT Re-Test (Defect Batch F): Fakten-getragene Evidenz + Material-Relevanz. */
  evidence_count: number;
  linked_evidence: LinkedEvidenceDto[];
  linked_evidence_refs: string[];
  needs_evidence: boolean;
  is_critical: boolean;
  /** Sicherheit der KI zu ihrem Vorschlag (0..1, bester Beleg); null = keine Angabe. */
  ai_confidence?: number | null;
  /** Angabe aus einem Nachweis ohne feste Prüf-Angabe. */
  is_evidence_item?: boolean;
  /** Keine KI-Sicherheit: von festen Regeln wörtlich im Text gefunden. */
  found_by_rule?: boolean;
  /** Vertragsdaten-Feld der Angabe und dort gespeicherter Wert (deutsch); null = kein Feld/kein Wert. */
  register_field?: string | null;
  stored_value?: string | null;
  tier?: FieldTier;
  card?: string;
  is_calculated?: boolean;
  document_value?: unknown;
  version?: string | null;
}

/** Priorität eines Felds: wesentlich · weitere wichtige · optional. */
export type FieldTier = "essential" | "important" | "optional";
export type FieldStatus = "decided" | "open" | "conflict" | "changed" | "deferred" | "missing" | "absent" | "derived" | "waiting";
export type SourceState = "verified" | "located" | "unresolved" | "unavailable";

export interface FieldEvidenceDto {
  evidence_id: string;
  page: number | null;
  snippet: string | null;
  location: "exact" | "approx" | "page" | "none";
  text_verified: boolean;
  /** Anteil des Wortlauts, der auf der Seite steht (0..1); null = nicht prüfbar. */
  text_match?: number | null;
  confidence: number | null;
  extraction_method: string | null;
  document_version_id: string | null;
  original_filename: string | null;
  document_available: boolean;
  source_state: SourceState;
  source_state_label: string;
  excluded: boolean;
  exclusion_reason: string | null;
  exclusion_reason_label: string | null;
  exclusion_note: string | null;
  excluded_by: string | null;
  primary: boolean;
}

export interface FieldCandidateDto {
  key: string;
  display: string;
  value: unknown;
  is_current: boolean;
  sources: { source: "stored" | "document" | "conflict" | "analysis" | "finding"; label: string }[];
  evidence_ids: string[];
  inline_evidence: { page: number | null; quote: string | null }[];
  support_count: number;
  proposal_id: string | null;
  run_number: number | null;
  /** Analyse-Vorschlag: Lauf und Schlüssel, damit er direkt aus der Prüfung übernommen werden kann. */
  run_id?: string | null;
  proposal_key?: string | null;
  detail: string | null;
  confidence: number | null;
}

export interface FieldHistoryDto {
  at: string | null;
  kind: string;
  label: string;
  by: string | null;
  detail: string | null;
  from?: unknown;
  to?: unknown;
  alternatives?: { display: string; sources: string[] }[] | null;
}

/** Ein offizielles Feld der Vertragsakte mit Kandidaten und Nachweisen (Backend `field_review`). */
export interface FieldReviewFieldDto {
  fact_key: string;
  label: string;
  card: string;
  card_label: string;
  tier: FieldTier;
  tier_label: string;
  why: string;
  kind: "extracted" | "calculated";
  status: FieldStatus;
  status_label: string;
  reason: string | null;
  decision_needed: boolean;
  present: boolean;
  current: string | null;
  current_origin: "reviewed" | "document" | null;
  document_value: string | null;
  stored_value: string | null;
  register_field: string | null;
  candidates: FieldCandidateDto[];
  evidence: FieldEvidenceDto[];
  primary_evidence_id: string | null;
  source_state: SourceState | null;
  source_state_label: string | null;
  active_evidence_count: number;
  inputs: { fact_key: string; label: string; present: boolean; decided: boolean }[];
  ai_confidence: number | null;
  found_by_rule: boolean | null;
  is_critical: boolean;
  reviewed_at: string | null;
  reviewer: string | null;
  version: string | null;
  fact_state: string;
  history: FieldHistoryDto[];
}

export interface FieldFindingDto {
  finding_key: string;
  label: string;
  source_field: string;
  snippet: string | null;
  page: number | null;
  evidence_id: string | null;
  evidence_ids: string[];
  decision: "linked" | "note" | "dismissed" | null;
  target_fact_key: string | null;
  note: string | null;
  decided_by: string | null;
  contact: boolean;
  consequential: boolean;
  /** Partnerfeld (email/phone), wenn der Fund in die Lieferantendaten gehört. */
  partner_field?: "email" | "phone" | null;
  /** Bereits bei den Lieferantendaten ergänzt (Entscheidung „linked“ ohne Feld). */
  target_partner?: { id: string; name: string | null; field: string; label: string } | null;
  /** Wahrscheinlichste Angaben (Vorschläge, nie automatisch zugeordnet). */
  suggestions?: { fact_key: string; label: string; card_label: string; current: string | null; present: boolean }[];
}

/** Offener Analyse-Vorschlag ohne eigene Prüf-Angabe (z. B. Service-E-Mail, Kundennummer): Schritt der Stufe Optional. */
export interface AnalysisItemDto {
  key: string;
  label: string;
  section: string;
  kind: "new" | "deviating";
  current: string | null;
  proposed: string | null;
  confidence: number | null;
  page: number | null;
  quote: string | null;
  run_id: string;
  run_number: number;
  register_keys: string[];
}

export interface FieldStageDto {
  tier: FieldTier;
  label: string;
  total: number;
  open: number;
  decided: number;
  missing: number;
  conflicts: number;
  deferred: number;
}

export interface FieldReviewDto {
  stages: FieldStageDto[];
  essential_complete: boolean;
  essential_open: number;
  decisions_open: number;
  fields: FieldReviewFieldDto[];
  findings: FieldFindingDto[];
  findings_open: number;
  analysis_items?: AnalysisItemDto[];
  analysis_open?: number;
  findings_consequential: number;
  exclusion_reasons: { key: string; label: string }[];
}

/** Vertragsebene: Prüfstatus + Abschluss-Metadaten + Vollständigkeit. */
export interface ContractReviewDto {
  status: string;
  status_label_de: string;
  reviewer_display_name: string | null;
  reviewer_identity_type: string;
  authenticated_actor_id: string | null;
  reviewed_at: string | null;
  changed_noted_at: string | null;
  completion_note: string | null;
  relevant_count: number;
  reviewed_count: number;
  unresolved_count: number;
  /** UAT Re-Test (Defect Batch E): kritische, material-relevante Angaben. */
  critical_count: number;
  critical_reviewed_count: number;
  critical_unreviewed_count: number;
}

/** Anforderungs-Payload für POST /api/contracts/{id}/fact-reviews. */
export interface FactReviewRequest {
  fact_key: string;
  action: FactReviewAction;
  corrected_value?: unknown;
  system_value?: unknown;
  reviewer_display_name?: string | null;
  note?: string | null;
  evidence_ref?: string | null;
}

/** Anforderungs-Payload für POST .../review/start bzw. /review/complete. */
export interface ReviewLifecycleRequest {
  reviewer_display_name?: string | null;
  note?: string | null;
  acknowledge_unreviewed?: boolean;
}

export interface ContractDetailResponse {
  organization_slug: string;
  contract_id: string;
  is_archived: boolean;
  archived_at: string | null;
  contract_number: string | null;
  contract_title: string | null;
  supplier: string | null;
  register_number?: string | null;
  business_status?: string | null;
  /** Zugeordneter Vertragspartner aus den Stammdaten; null = nur Text aus dem Dokument. */
  partner?: { id: string; name: string; short_name: string } | null;
  /** Risiko: berechnet / bestätigt / von Hand festgelegt. */
  risk?: { computed: string | null; effective: string | null; override: { level: string; reason: string | null; by: string | null; at: string | null } | null; confirmed: { by: string | null; at: string | null } | null } | null;
  register_facts?: { contract_start?: string | null; term_model?: string | null; cancel_by: string | null; contract_end: string | null; annual_cost: { amount: string; currency: string } | null; service?: { scope_text: string | null; availability_percent: string | null; penalty_terms: string | null } } | null;
  /** Organisationszuordnung als Namen (für alle Rollen lesbar). */
  assignment?: ContractAssignment | null;
  /** Typspezifische Abschnitte; null = kein Vertragstyp (alle zeigen). */
  sections?: import("@/lib/contract-sections").ContractSections | null;
  status: string | null;
  risk_level: string | null;
  identity: Record<string, unknown>;
  dates: ContractDatesSection;
  costs: ContractCostsSection;
  scope: ContractScopeSection;
  sla: ContractSlaSection;
  equipment: ContractEquipmentItem[];
  review: ReviewSection;
  warnings: DetailWarning[];
  work_items: DetailWorkItem[];
  documents: DetailDocument[];
  evidence: EvidenceRef[];
  overrides: OverrideDto[];
  audit_log: AuditEntryDto[];
  /** Customer-Demo-Readiness: ehrlicher Importzustand + faktgenaue Prüfung. */
  import_state: ImportStateDto;
  fact_review_states: FactReviewStateDto[];
  fact_reviews: FactReviewDto[];
  contract_review: ContractReviewDto;
  field_review?: FieldReviewDto | null;
}

// Auswahl eines Quellen-Elements: navigiert den PDF-Viewer plus Overlay.
export interface SourceNavigationTarget {
  document_version_id: string | null;
  page: number | null;
  bbox: EvidenceBbox | null;
  bbox_space: "pdf_points" | "normalized";
  supports_exact_navigation: boolean;
  label: string;
  /** Verweis auf die Quellen-Evidenz (field_ref bspw. `termination.evidence`). */
  field_ref?: string | null;
  evidence_id?: string | null;
  /** Wortlaut steht nachweislich in der Box (Backend `location: exact`): grün markieren statt „ungefähre Lage“. */
  verified?: boolean;
}

// Deutsche Abschnitts-/Gruppen-Bezeichnungen fuer den Contract-360-Workspace.
// Mapping von Evidence-Gruppen (Praefix des field_ref) auf die Fach-Sektion.
export const EVIDENCE_GROUP_TO_SECTION: Record<string, string> = {
  identity: "Vertragsidentität",
  dates: "Laufzeit",
  termination: "Laufzeit & Kündigung",
  costs: "Finanzielle Konditionen",
  payment: "Finanzielle Konditionen",
  services: "Leistungsumfang",
  sla: "Service-Level",
};

export function evidenceGroup(ref: EvidenceRef | null | undefined): string | null {
  const fr = ref?.field_ref;
  if (!fr) return null;
  return fr.split(".")[0] ?? null;
}

export function evidenceGroupLabel(group: string | null): string {
  return (group && EVIDENCE_GROUP_TO_SECTION[group]) || "Quelle";
}

export const STATUS_LABEL_DETAIL: Record<string, string> = {
  active: "Aktiv",
  expiring_soon: "Bald auslaufend",
  expired: "Ausgelaufen",
  terminated: "Gekündigt",
  unknown: "Unbekannt",
};

export const RISK_LABEL_DETAIL: Record<string, string> = {
  low: "Niedrig",
  medium: "Mittel",
  high: "Hoch",
  unknown: "Unbekannt",
};

export const SEVERITY_LABEL: Record<string, string> = {
  critical: "Kritisch",
  high: "Hoch",
  medium: "Mittel",
  low: "Niedrig",
  info: "Info",
};

export interface ContractAssignment {
  /** Vertragstyp und Kategorie aus den Vertragsdaten (Bezeichnung). */
  contract_type?: string | null;
  contract_category?: string | null;
  /** Gerätearten mit Anzahl, z. B. „CT (2)“. */
  device_types?: string[];
  hospital: string | null;
  responsible_department: string | null;
  beneficiary_departments: string[];
  /** Historische Zuordnungen ohne dokumentierte Rolle. */
  other_departments: string[];
  cost_center: { code: string; name: string } | null;
  responsible: string | null;
  further_responsible: string[];
}

