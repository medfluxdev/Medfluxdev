import { apiDelete, apiDownload, apiGet, apiPost, apiPut, scopedApiUrl } from "@/lib/api";

export type ColumnType = "text" | "date" | "money" | "number" | "bool" | "status" | "enum" | "account";
export type FilterOp = "empty" | "not_empty" | "in" | "contains" | "range" | "within_days" | "due_within_days" | "overdue" | "me" | "is";

export interface GridColumn {
  key: string;
  label: string;
  type: ColumnType;
  default: boolean;
  groupable: boolean;
  options?: { value: string; label: string }[];
}

export interface GridFilter {
  column: string;
  op: FilterOp;
  value?: unknown;
}

export interface GridSpec {
  columns: string[];
  filters: GridFilter[];
  sort: { column: string; dir: "asc" | "desc" } | null;
  group_by: string[];
  q: string | null;
  include_deleted: boolean;
  /** Archiv-Ansicht: nur archivierte Verträge. */
  archived?: boolean;
}

/** Summen mit Abdeckung: `sums[key]` ist null, wenn kein Wert bekannt ist (nicht 0). */
export interface MoneyTotals {
  count: number;
  currency?: string;
  sums: Record<string, string | null>;
  coverage?: Record<string, { known: number; missing: number }>;
  other_currencies?: Record<string, Record<string, string>>;
}

export interface GridGroup extends MoneyTotals {
  path: (string | number | boolean | null)[];
  labels: string[];
}

export interface GridResponse {
  /** Anzeigenamen für Kennungs-Filterwerte („id:<uuid>“, z. B. Vertragspartner). */
  filter_labels?: Record<string, string>;
  as_of: string;
  spec: GridSpec;
  total: number;
  totals: MoneyTotals;
  groups: GridGroup[];
  items: { contract_id: string; values: Record<string, string | number | boolean | null>; group: (string | number | boolean | null)[] }[];
  tree?: TreeHospital[];
}

export interface SavedViewDto {
  id: string;
  name: string;
  config: GridSpec;
  is_global: boolean;
  is_system: boolean;
  /** Schlüssel der Standardansicht (z. B. "review", "archive"), für Links ?ansicht=. */
  system_key?: string | null;
  is_own: boolean;
  created_by_name: string | null;
  view_kind?: "register" | "contracts";
}

export interface ListViewDto {
  id: string;
  name: string;
  config: { query: string };
  is_global: boolean;
  is_own: boolean;
}

export interface TreeHospital {
  hospital: string | null;
  label: string;
  count: number;
  departments: { department: string | null; label: string; count: number }[];
}

export interface PortfolioItem {
  label: string;
  value: string | null;
  count: number;
  annual_cost: string | null;
  cost_current_year: string | null;
  known?: number;
  missing?: number;
  /** Gerätetyp: Verträge mit mehreren Gerätearten (Kosten gleichmäßig aufgeteilt), Geräteanzahl, Kosten je Gerät. */
  shared_count?: number;
  devices_known?: number;
  devices_missing?: number;
  cost_per_device?: string | null;
}

/** Kennzahl-Betrag mit Abdeckung: value null = nichts bekannt (nicht 0). */
export interface CoverageAmount {
  value: string | null;
  currency: string;
  known: number;
  missing: number;
  other_currencies: Record<string, string>;
}

export interface PortfolioReport {
  as_of: string;
  definitions?: { running: string; annual_cost: string };
  totals: {
    contracts: number;
    running: number;
    in_progress?: number;
    perpetual?: number;
    annual_cost: string | null;
    cost_current_year: string | null;
    income_current_year: string | null;
    amounts?: Record<"annual_cost" | "cost_current_year" | "income_current_year", CoverageAmount>;
  };
  by_status: { status: string; label: string; count: number }[];
  cost_by: Record<string, PortfolioItem[]>;
  dimensions: { key: string; label: string }[];
  cost_by_year: { year: number; expense: string | null; income: string | null; is_projection: boolean }[];
  cost_by_year_coverage?: { known: number; total: number };
  deadlines_by_month: { month: string; notice: number; other: number }[];
  upcoming: { contract_id: string; register_number: string | null; short_description: string | null; due_date: string; title: string; kind: string }[];
  supplier_concentration: { partner: string; share_percent: string } | null;
  insights: { key: string; label: string; count: number; filter: GridFilter; filters?: GridFilter[]; severity?: "critical" | "warning" }[];
}

export const EMPTY_SPEC: GridSpec = { columns: [], filters: [], sort: null, group_by: [], q: null, include_deleted: false, archived: false };

function org(organizationSlug: string) {
  return `organization_slug=${encodeURIComponent(organizationSlug)}`;
}

function specParam(spec: Partial<GridSpec>) {
  return `spec=${encodeURIComponent(JSON.stringify(spec))}`;
}

export function getGridColumns(organizationSlug: string) {
  return apiGet<{ columns: GridColumn[] }>(`/api/register/columns?${org(organizationSlug)}`);
}

export function getGrid(organizationSlug: string, spec: Partial<GridSpec>, page: { offset: number; limit: number; includeTree?: boolean }) {
  const tree = page.includeTree ? "&include_tree=true" : "";
  return apiGet<GridResponse>(`/api/register/grid?${org(organizationSlug)}&${specParam(spec)}&offset=${page.offset}&limit=${page.limit}${tree}`);
}

/** Zahlen für die Reiter der Vertragsliste (sichtbarer Bereich, ohne gelöschte). */
export function getGridCounts(organizationSlug: string) {
  return apiGet<{ bestand: number; review: number; archive: number }>(`/api/register/grid/counts?${org(organizationSlug)}`);
}

export function getGridValues(organizationSlug: string, column: string, spec: Partial<GridSpec>) {
  return apiGet<{ column: string; values: { value: string; label: string; count: number }[] }>(
    `/api/register/grid/values?${org(organizationSlug)}&column=${encodeURIComponent(column)}&${specParam(spec)}`,
  );
}

export function getGridTree(organizationSlug: string, spec: Partial<GridSpec>) {
  return apiGet<{ total: number; hospitals: TreeHospital[] }>(`/api/register/grid/tree?${org(organizationSlug)}&${specParam(spec)}`);
}

export function downloadGridXlsx(organizationSlug: string, spec: Partial<GridSpec>, title: string) {
  return apiDownload(`/api/register/grid/export.xlsx?${org(organizationSlug)}&${specParam(spec)}&title=${encodeURIComponent(title)}`, 120000);
}

export function listSavedViews(organizationSlug: string) {
  return apiGet<{ items: SavedViewDto[]; can_manage_global: boolean }>(`/api/register/views?${org(organizationSlug)}`);
}

export function createSavedView(organizationSlug: string, payload: { name: string; config: Partial<GridSpec>; is_global: boolean }) {
  return apiPost<SavedViewDto>(`/api/register/views?${org(organizationSlug)}`, payload);
}

export function listContractListViews(organizationSlug: string) {
  return apiGet<{ items: ListViewDto[]; can_manage_global: boolean }>(`/api/register/views?${org(organizationSlug)}&kind=contracts`);
}

export function createContractListView(organizationSlug: string, name: string, query: string) {
  return apiPost<ListViewDto>(`/api/register/views?${org(organizationSlug)}`, { name, config: { query }, is_global: false, view_kind: "contracts" });
}

export function updateSavedView(organizationSlug: string, viewId: string, payload: { name: string; config: Partial<GridSpec> }) {
  return apiPut<SavedViewDto>(`/api/register/views/${encodeURIComponent(viewId)}?${org(organizationSlug)}`, payload);
}

export function deleteSavedView(organizationSlug: string, viewId: string) {
  return apiDelete<{ deleted: boolean }>(`/api/register/views/${encodeURIComponent(viewId)}?${org(organizationSlug)}`);
}

export function getPortfolioReport(organizationSlug: string) {
  return apiGet<PortfolioReport>(`/api/register/reports/portfolio?${org(organizationSlug)}`);
}

export type DrilldownLevel = "hospital" | "department" | "contract";

export interface DrilldownBucket {
  label: string;
  value: string;
  count: number;
  annual_cost: string | null;
  cost_current_year: string | null;
  known: number;
  missing: number;
}

export interface DrilldownContract {
  contract_id: string;
  register_number: string | null;
  short_description: string | null;
  partner: string | null;
  currency: string;
  annual_cost: string | null;
  cost_current_year: string | null;
  term_status: string | null;
}

export interface DrilldownReport {
  as_of: string;
  level: DrilldownLevel;
  path: { level: "hospital" | "department"; label: string; value: string; name: string }[];
  items: (DrilldownBucket | DrilldownContract)[];
  count: number;
  truncated: boolean;
  totals: { value: string | null; currency: string; known: number; missing: number; other_currencies: Record<string, string> };
  register_filter: { column: string; op: string; value: string[] }[];
}

export function getDrilldown(organizationSlug: string, hospital?: string, department?: string) {
  const params = new URLSearchParams();
  if (hospital !== undefined) params.set("hospital", hospital);
  if (department !== undefined) params.set("department", department);
  const extra = params.toString();
  return apiGet<DrilldownReport>(`/api/register/reports/drilldown?${org(organizationSlug)}${extra ? `&${extra}` : ""}`);
}

export function downloadPortfolioXlsx(organizationSlug: string) {
  return apiDownload(`/api/register/reports/portfolio.xlsx?${org(organizationSlug)}`, 120000);
}

export function coverPdfUrl(organizationSlug: string, contractId: string) {
  return scopedApiUrl(`/api/contracts/${encodeURIComponent(contractId)}/cover.pdf?${org(organizationSlug)}`);
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export type RenewalUrgency = "missed" | "critical" | "soon" | "planned" | "unknown" | "none";

export interface RenewalListItem {
  contract_id: string;
  register_number: string | null;
  short_description: string | null;
  partner: string | null;
  cancel_by: string;
  days_left: number;
  urgency: RenewalUrgency;
  possible_end: string | null;
  annual_cost: string | null;
  responsible: string | null;
  device_types?: string[];
  /** „verlängert sich um 12 Monate“ bzw. „läuft aus“ – nur aus gepflegten Angaben. */
  renewal_text?: string | null;
  decision: { decision: string; label: string; status: string } | null;
}

export interface RenewalBrief {
  contract_id: string;
  register_number: string | null;
  short_description: string | null;
  business_status: string;
  term_model: string | null;
  as_of: string;
  urgency: RenewalUrgency;
  days_left: number | null;
  cancel_by: string | null;
  current_end: string | null;
  next_end_if_no_action: string | null;
  if_no_action: string;
  annual_cost: string | null;
  renewal_cost: string | null;
  price_adjustment_notes: string[];
  partner: string | null;
  partner_contracts: { contract_id: string; register_number: string | null; short_description: string | null }[];
  responsible: string | null;
  reminder_recipient: string | null;
  documents: number;
  review_pending: boolean;
  open_deadlines: { due_date: string; title: string }[];
  decision: {
    id: string; decision: string; label: string; status: string; note: string | null; by: string; at: string | null;
    /** Erster offener Umsetzungsschritt und Fortschritt (nur offene Entscheidungen). */
    next_step?: import("./lifecycle").DecisionStep | null;
    steps_done?: number | null;
    steps_total?: number | null;
  } | null;
  hints: { kind: "action" | "check" | "info"; text: string; reason: string; target?: unknown }[];
  explanation: string[];
}

export interface NotEvaluableItem {
  contract_id: string;
  register_number: string | null;
  short_description: string | null;
  reason: string;
}

export interface ReviewQueueItem { contract_id: string; register_number: string | null; short_description: string | null; required_open: number }

/** Verträge mit offenen Pflichtangaben der Prüfung, gleiche Zahlen wie im Vertragskopf. `total` = alle gefundenen, `complete` = alle infrage kommenden Verträge wurden untersucht. */
export function getReviewQueue(organizationSlug: string, limit = 5) {
  return apiGet<{ items: ReviewQueueItem[]; total: number; complete: boolean }>(`/api/register/review-queue?${org(organizationSlug)}&limit=${limit}`);
}

export function listRenewals(organizationSlug: string, days = 0) {
  return apiGet<{ as_of: string; days: number; items: RenewalListItem[]; not_evaluable?: NotEvaluableItem[] }>(`/api/register/renewals?${org(organizationSlug)}&days=${days}`);
}

export interface ContentSearchResult {
  query: string;
  terms: { term: string; alternatives: string[] }[];
  semantic: boolean;
  items: {
    contract_id: string;
    register_number: string | null;
    short_description: string | null;
    hits: { document_version_id: string; document: string; document_valid: boolean; page: number; snippet: string; match: "text" | "semantic" }[];
  }[];
}

export function searchContents(organizationSlug: string, q: string) {
  return apiGet<ContentSearchResult>(`/api/register/content-search?${org(organizationSlug)}&q=${encodeURIComponent(q)}`, undefined, 60000);
}

export function getContentSearchStatus(organizationSlug: string) {
  return apiGet<{ documents: number; indexed: number; without_text: number; semantic_model: string | null }>(`/api/register/content-search/status?${org(organizationSlug)}`);
}

export function getRenewalSummary(organizationSlug: string, contractId: string) {
  return apiGet<{ available: boolean; text: string | null; message: string | null; model?: string }>(
    `/api/contracts/${encodeURIComponent(contractId)}/renewal-brief/summary?${org(organizationSlug)}`, undefined, 180000,
  );
}

export function getRenewalBrief(organizationSlug: string, contractId: string) {
  return apiGet<RenewalBrief>(`/api/contracts/${encodeURIComponent(contractId)}/renewal-brief?${org(organizationSlug)}`);
}
