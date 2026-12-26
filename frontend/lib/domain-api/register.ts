import type { StatusTone } from "@/components/ui/StatusBadge";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "@/lib/api";

export type FieldOrigin = "ai" | "manual" | "ai_confirmed" | "ai_corrected" | "imported_legacy" | "system";
export type BusinessStatus = "in_arbeit" | "gueltig" | "gekuendigt" | "beendet" | "geloescht";
export type TermModel = "fixed_term" | "terminable" | "terminable_min_term" | "auto_renewal" | "perpetual";
export type NoticeTo = "contract_end" | "month_end" | "quarter_end" | "half_year_end" | "year_end" | "anytime";
export type DurationUnit = "days" | "weeks" | "months" | "years";
export type RegisterValue = string | number | boolean | null;

export interface RegisterField {
  value: RegisterValue;
  label: string;
  group: "identity" | "organisation" | "term" | "reminder" | "termination";
  display: string | null;
  origin: FieldOrigin | null;
  source_field: string | null;
  extraction_id: string | null;
  ai_proposed_value: { value: RegisterValue; source_field: string | null; document?: string | null } | null;
  confirmed_by_name: string | null;
  confirmed_at: string | null;
  updated_by_name: string | null;
  updated_at: string | null;
  /** Von Hand aus einer markierten Dokumentstelle übernommen: Fundstelle. */
  document_source?: { document_version_id: string; page: number; quote: string } | null;
}

export interface RegisterTerms {
  status: "complete" | "incomplete" | "not_applicable";
  earliest_end: string | null;
  cancel_by: string | null;
  possible_end: string | null;
  actual_end: string | null;
  reminder_date: string | null;
  /** Alle Erinnerungstermine (erste + weitere), aufsteigend. */
  reminder_dates?: string[];
  missing: string[];
  explanation: string[];
}

export type ReminderUnit = "days" | "weeks" | "months";
export interface ReminderLead { value: number; unit: ReminderUnit }

export interface PartnerSuggestion {
  id: string;
  short_name: string;
  name1: string;
  city: string | null;
  score: number;
}

export interface ContractRegister {
  contract_id: string;
  register_number: string | null;
  business_status: BusinessStatus;
  business_status_label: string;
  allowed_transitions: { target: BusinessStatus; label: string }[];
  supplier_text: string | null;
  has_ai_analysis: boolean;
  review_pending: boolean;
  ended_on: string | null;
  fields: Record<string, RegisterField>;
  terms: RegisterTerms;
  /** Erste Erinnerung (leer = Standard) und weitere Erinnerungen. */
  /** Erinnerungen: Standard (Vertragstyp, sonst Organisation) und die eigenen Werte des Vertrags. */
  reminders?: { default_lead_months: number; default_leads?: ReminderLead[]; default_escalation_days?: number | null; default_source?: "contract_type" | "organization"; lead_months: number | null; extra_leads: ReminderLead[] };
  missing_for_valid: string[];
  as_of: string;
  partner_suggestions: PartnerSuggestion[];
  type_suggestion: { id: string; label: string; reason: string } | null;
  storage_location_label: string | null;
  retention: RetentionInfo;
  confidentiality: ConfidentialityInfo;
}

export interface RetentionInfo {
  years: number | null;
  source: "contract" | "contract_type" | null;
  contract_end: string | null;
  deletion_from: string | null;
}

export interface ConfidentialityInfo {
  is_confidential: boolean;
  type_confidential: boolean;
  effective: boolean;
  grants: { account_id: string; display_name: string }[];
}

export interface ContractRemarkRevision {
  body: string;
  author_name: string | null;
  written_at: string | null;
}

export interface ContractRemark {
  id: string;
  author_name: string | null;
  body: string;
  created_at: string | null;
  /** Letzte Bearbeitung (null = unverändert). */
  edited_at?: string | null;
  edited_by_name?: string | null;
  /** Stand für die Konfliktprüfung beim Bearbeiten. */
  version?: string;
  /** Frühere Fassungen, neueste zuerst. */
  revisions?: ContractRemarkRevision[];
}

export interface ContractHospitalLink {
  hospital_id: string;
  name: string;
  code: string;
  is_primary: boolean;
}

export const BUSINESS_STATUS_LABEL: Record<BusinessStatus, string> = {
  in_arbeit: "In Arbeit",
  gueltig: "Gültig",
  gekuendigt: "Gekündigt",
  beendet: "Beendet",
  geloescht: "Storniert",
};

/**
 * Farbe + Form + Wort je Vertragsstatus (Ruhe & Signal): Grün nur für den bestätigten Zustand „Gültig“,
 * Gelb für gekündigt (läuft aus), Blau für noch in Arbeit, Grau für beendet, Rot für storniert.
 */
export const BUSINESS_STATUS_TONE: Record<BusinessStatus, StatusTone> = {
  in_arbeit: "information",
  gueltig: "success",
  gekuendigt: "warning",
  beendet: "neutral",
  geloescht: "critical",
};

export const TERM_MODEL_LABEL: Record<TermModel, string> = {
  fixed_term: "Feste Laufzeit",
  terminable: "Kündbarer Vertrag",
  terminable_min_term: "Kündbarer Vertrag mit Mindestlaufzeit",
  auto_renewal: "Automatische Verlängerung",
  perpetual: "Unbefristet (ohne Ende)",
};

export const NOTICE_TO_LABEL: Record<NoticeTo, string> = {
  contract_end: "zum Vertrags-/Periodenende",
  month_end: "zum Monatsende",
  quarter_end: "zum Quartalsende",
  half_year_end: "zum Halbjahresende",
  year_end: "zum Jahresende",
  anytime: "jederzeit",
};

export const DURATION_UNIT_LABEL: Record<DurationUnit, string> = {
  days: "Tag(e)",
  weeks: "Woche(n)",
  months: "Monat(e)",
  years: "Jahr(e)",
};

export const ORIGIN_LABEL: Record<FieldOrigin, string> = {
  ai: "KI · Vorschlag",
  manual: "Manuell",
  ai_confirmed: "KI · bestätigt",
  ai_corrected: "KI · korrigiert",
  imported_legacy: "Importiert",
  system: "System",
};

function orgQuery(organizationSlug: string) {
  return `organization_slug=${encodeURIComponent(organizationSlug)}`;
}

function contractPath(contractId: string, suffix: string, organizationSlug: string) {
  return `/api/contracts/${encodeURIComponent(contractId)}/${suffix}?${orgQuery(organizationSlug)}`;
}

export function getContractRegister(organizationSlug: string, contractId: string) {
  return apiGet<ContractRegister>(contractPath(contractId, "register", organizationSlug));
}

/** Angaben zum Vertragspartner, die die KI im Vertrag gefunden hat (nur lesen; zum Vorbelegen von „Neuer Partner“). */
export interface PartnerPrefill {
  values: Partial<Record<"email" | "phone" | "street" | "postal_code" | "city" | "country" | "po_box" | "po_box_postal_code" | "fax" | "website" | "vat_id" | "short_name" | "name1", string>>;
  sources: { field: string; label: string; page: number | null; quote: string | null }[];
}

export function getPartnerPrefill(organizationSlug: string, contractId: string) {
  return apiGet<PartnerPrefill>(contractPath(contractId, "partner-prefill", organizationSlug));
}

export function updateContractRegister(
  organizationSlug: string,
  contractId: string,
  payload: { changes: Record<string, RegisterValue>; confirm?: string[] },
) {
  return apiPatch<ContractRegister>(contractPath(contractId, "register", organizationSlug), {
    changes: payload.changes,
    confirm: payload.confirm ?? [],
  });
}

export interface DocumentPageText {
  page: number;
  /** Seiten mit gelesenem Text. */
  pages: number[];
  /** Text der Seite, so wie MedFlux sie gelesen hat (auch Texterkennung); null = nicht gelesen. */
  text: string | null;
  /** Felder, die aus einer markierten Stelle übernommen werden können. */
  fields: { key: string; label: string }[];
}

export interface DocumentCapture {
  field_key: string;
  document_version_id: string;
  page: number;
  quote: string;
}

export function saveReminderLeads(organizationSlug: string, contractId: string, extraLeads: ReminderLead[]) {
  return apiPut<ContractRegister>(contractPath(contractId, "reminders", organizationSlug), { extra_leads: extraLeads });
}

export function getDocumentPageText(organizationSlug: string, contractId: string, documentVersionId: string, page: number) {
  return apiGet<DocumentPageText>(contractPath(contractId, `documents/${encodeURIComponent(documentVersionId)}/pages/${page}/text`, organizationSlug));
}

/** Nur lesen: wie der Wert aus der markierten Stelle gespeichert würde. */
export function previewDocumentCapture(organizationSlug: string, contractId: string, body: DocumentCapture) {
  return apiPost<{ preview: string; page: number; quote: string }>(contractPath(contractId, "register/from-document", organizationSlug), { ...body, dry_run: true });
}

export function captureFromDocument(organizationSlug: string, contractId: string, body: DocumentCapture) {
  return apiPost<ContractRegister>(contractPath(contractId, "register/from-document", organizationSlug), body);
}

/** KI-Vorschlag ignorieren: der gepflegte Wert bleibt; derselbe Wert wird nicht erneut vorgeschlagen. */
export function dismissRegisterProposal(organizationSlug: string, contractId: string, fieldKey: string) {
  return apiPost<ContractRegister>(
    contractPath(contractId, `register/proposals/${encodeURIComponent(fieldKey)}/dismiss`, organizationSlug),
    {},
  );
}

export function acceptRegisterProposal(organizationSlug: string, contractId: string, fieldKey: string) {
  return apiPost<ContractRegister>(
    contractPath(contractId, `register/proposals/${encodeURIComponent(fieldKey)}/accept`, organizationSlug),
    {},
  );
}

export function changeContractStatus(
  organizationSlug: string,
  contractId: string,
  payload: {
    target: BusinessStatus;
    effective_date?: string | null;
    terminated_on?: string | null;
    note?: string | null;
    acknowledge_unreviewed?: boolean;
  },
) {
  return apiPost<ContractRegister>(contractPath(contractId, "status", organizationSlug), payload);
}

export function createRegisterContract(
  organizationSlug: string,
  payload: { hospital_id?: string | null; values: Record<string, RegisterValue> },
) {
  return apiPost<ContractRegister>(`/api/contracts?${orgQuery(organizationSlug)}`, payload);
}

export function listContractRemarks(organizationSlug: string, contractId: string) {
  return apiGet<{ items: ContractRemark[] }>(contractPath(contractId, "remarks", organizationSlug));
}

export function addContractRemark(organizationSlug: string, contractId: string, body: string) {
  return apiPost<{ items: ContractRemark[] }>(contractPath(contractId, "remarks", organizationSlug), { body });
}

export function editContractRemark(organizationSlug: string, contractId: string, remarkId: string, body: string, expectedVersion?: string) {
  return apiPatch<{ items: ContractRemark[] }>(contractPath(contractId, `remarks/${encodeURIComponent(remarkId)}`, organizationSlug), { body, expected_version: expectedVersion ?? null });
}

/** Notiz löschen (weich: verschwindet aus der Liste, bleibt mit „wer/wann“ erhalten); 409 bei veraltetem Stand. */
export function deleteContractRemark(organizationSlug: string, contractId: string, remarkId: string, expectedVersion?: string) {
  const path = contractPath(contractId, `remarks/${encodeURIComponent(remarkId)}`, organizationSlug);
  return apiDelete<{ items: ContractRemark[] }>(expectedVersion ? `${path}&expected_version=${encodeURIComponent(expectedVersion)}` : path);
}

export function getContractHospitals(organizationSlug: string, contractId: string) {
  return apiGet<{ items: ContractHospitalLink[] }>(contractPath(contractId, "hospitals", organizationSlug));
}

export function updateContractHospitals(
  organizationSlug: string,
  contractId: string,
  payload: { hospital_ids: string[]; primary_hospital_id: string | null },
) {
  return apiPut<{ items: ContractHospitalLink[] }>(contractPath(contractId, "hospitals", organizationSlug), payload);
}

export function updateContractConfidentiality(
  organizationSlug: string,
  contractId: string,
  payload: { is_confidential: boolean; grant_account_ids: string[] },
) {
  return apiPut<ContractRegister>(contractPath(contractId, "confidentiality", organizationSlug), payload);
}

/** Ergebnis der Nachweisprüfung je Nachweis (der Wert selbst steht in der Faktprüfung). */
export type EvidenceReviewStatus = "confirmed" | "document" | "medflux" | "manual" | "skipped";

export interface EvidenceReviewItem {
  evidence_id: string;
  fact_key: string | null;
  status: EvidenceReviewStatus;
  status_label: string;
  note: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string;
}

export function listEvidenceReviews(organizationSlug: string, contractId: string) {
  return apiGet<{ items: EvidenceReviewItem[] }>(contractPath(contractId, "evidence-reviews", organizationSlug));
}

export function saveEvidenceReview(
  organizationSlug: string,
  contractId: string,
  payload: { evidence_id: string; status: EvidenceReviewStatus; fact_key?: string | null; note?: string | null },
) {
  return apiPut<{ items: EvidenceReviewItem[] }>(contractPath(contractId, "evidence-reviews", organizationSlug), payload);
}

/** Ende einer Prüfrunde: die Zusammenfassung kommt in den Verlauf. */
export function logEvidenceRound(organizationSlug: string, contractId: string, counts: Partial<Record<EvidenceReviewStatus, number>>) {
  return apiPost<{ summary: string }>(contractPath(contractId, "evidence-reviews/round", organizationSlug), counts);
}
