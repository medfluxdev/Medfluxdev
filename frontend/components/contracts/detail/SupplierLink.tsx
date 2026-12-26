"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { QuickCreatePartner } from "@/components/master-data/lazy";
import PartnerSuggestions from "@/components/master-data/PartnerSuggestions";
import type { FormValues } from "@/components/master-data/types";
import InlineAlert from "@/components/ui/InlineAlert";
import { useToast } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api";
import { getContractRegister, getPartnerPrefill, updateContractRegister, type ContractRegister } from "@/lib/domain-api/register";
import { announceRegisterChange } from "@/lib/register-events";
import { usePermissions } from "@/lib/use-permissions";

/**
 * Nach der Prüfung des Vertragspartners: gleich mit den Lieferantendaten verbinden – ohne die Prüfung zu verlassen.
 * Verknüpft: Lieferant mit Link zu den Stammdaten und den Funden aus dem Vertrag (E-Mail, Telefon, Anschrift).
 * Noch nicht verknüpft: ähnliche Lieferanten zum Zuordnen oder „Neuen Lieferanten anlegen“ (vorbelegt aus dem Vertrag).
 * Nichts wird automatisch verknüpft; die Zuordnung ist immer eine Entscheidung der Person.
 */
export default function SupplierLink({ contractId, orgSlug, supplierName, onLinked }: {
  contractId: string;
  orgSlug: string;
  /** Geprüfter Name des Vertragspartners (für die Vorbelegung). */
  supplierName: string | null;
  onLinked?: () => void;
}) {
  const toast = useToast();
  const { can } = usePermissions();
  const [register, setRegister] = useState<ContractRegister | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preset, setPreset] = useState<FormValues | null>(null);

  const load = useCallback(() => {
    getContractRegister(orgSlug, contractId).then((result) => { setRegister(result); setFailed(false); }).catch(() => setFailed(true));
  }, [contractId, orgSlug]);
  useEffect(load, [load]);

  const rawId = register?.fields.partner_id?.value;
  const partnerId = typeof rawId === "string" && rawId ? rawId : null;
  const partnerLabel = register?.fields.partner_id?.display ?? null;
  const { role, account } = useAuth();
  // Wie in den Vertragsdaten: Vertragsmanagement und Administration ändern die Zuordnung.
  const canLink = Boolean(account?.is_developer || role === "admin" || role === "contract_manager");

  async function link(id: string) {
    setBusy(true);
    setError(null);
    try {
      await updateContractRegister(orgSlug, contractId, { changes: { partner_id: id } });
      toast("Lieferant mit dem Vertrag verknüpft.", "success");
      announceRegisterChange();
      load();
      onLinked?.();
    } catch (err) {
      setError(err instanceof ApiError && err.message ? err.message : "Die Verknüpfung konnte nicht gespeichert werden.");
    } finally {
      setBusy(false);
    }
  }

  // „Neuen Lieferanten anlegen“: Name aus der Prüfung, dazu alles, was die Analyse belegt gefunden hat (Adresse, Telefon, E-Mail).
  async function startCreate() {
    const name = supplierName ?? register?.supplier_text ?? "";
    const base: FormValues = { short_name: name, name1: name };
    try {
      const found = await getPartnerPrefill(orgSlug, contractId);
      setPreset({ ...base, ...found.values });
    } catch {
      setPreset(base);
    }
  }

  if (failed) return null;
  if (!register) return <p className="vp-muted" aria-live="polite">Lieferantendaten werden geladen …</p>;

  return <section className="vp-other vp-supplier" aria-label="Lieferantendaten">
    <p className="vp-other-title">Lieferantendaten</p>
    {error ? <InlineAlert tone="critical" role="alert">{error}</InlineAlert> : null}
    {partnerId ? <>
      <p className="vp-muted">Verknüpft mit <b>{partnerLabel ?? "Lieferant"}</b> aus den Stammdaten. <Link className="vp-link" href={`/stammdaten/vertragspartner?id=${encodeURIComponent(partnerId)}`}>Lieferant öffnen</Link></p>
      <PartnerSuggestions orgSlug={orgSlug} partnerId={partnerId} contractId={contractId} />
    </> : <>
      <p className="vp-muted">Dieser Vertrag ist noch keinem Lieferanten aus den Stammdaten zugeordnet. Mit der Zuordnung stehen Kontaktdaten und alle Verträge des Lieferanten zusammen.</p>
      {register.partner_suggestions.length ? <ul className="vp-suggest" aria-label="Ähnliche Lieferanten">
        {register.partner_suggestions.map((item) => <li key={item.id} className="vp-suggest-item">
          <b>{item.short_name}</b>
          <span>{item.city ? `${item.city} · ` : ""}Übereinstimmung {Math.round(item.score * 100)} %</span>
          {canLink ? <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void link(item.id)} aria-label={`${item.short_name} zuordnen`}>Zuordnen</button> : null}
        </li>)}
      </ul> : <p className="vp-muted">Kein ähnlicher Lieferant in den Stammdaten gefunden.</p>}
      {canLink && can("partner.edit") ? <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void startCreate()}>Neuen Lieferanten anlegen</button> : null}
    </>}
    {preset ? <QuickCreatePartner organizationSlug={orgSlug} open preset={preset} onClose={() => setPreset(null)}
      onCreated={({ id }) => { setPreset(null); void link(id); }} /> : null}
  </section>;
}
