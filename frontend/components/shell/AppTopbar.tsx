"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import OrganizationScopePicker from "@/components/OrganizationScopePicker";
import { useAuth } from "@/components/auth/AuthProvider";
import NotificationCenter from "@/components/shell/NotificationCenter";
import ThemeToggle from "@/components/shell/ThemeToggle";
import Breadcrumbs, { type Crumb } from "@/components/ui/Breadcrumbs";
import { ROLE_LABELS, type AccountRole } from "@/lib/auth-types";
import { Icon, pageFor } from "./navigation";
import { DESIGN_STYLES, TEXT_SIZES, stepTextSize, usePreferences, type Density, type DesignStyle, type ListTextSize, type TextSize, type ThemePreference } from "./preferences";

interface Props {
  onOpenMenu: () => void;
  onOpenPalette: () => void;
  onOpenDeveloper?: () => void;
}

export default function AppTopbar({ onOpenMenu, onOpenPalette, onOpenDeveloper }: Props) {
  const pathname = usePathname();
  const { account, membership, role, logout, previewOf, setPreviewRole } = useAuth();
  const [prefs, updatePrefs] = usePreferences();
  const menuRef = useRef<HTMLDetailsElement>(null);
  const page = pageFor(pathname);

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !menu.open) return;
      menu.open = false;
      menu.querySelector<HTMLElement>("summary")?.focus();
    };
    menu.addEventListener("keydown", onKey);
    return () => menu.removeEventListener("keydown", onKey);
  }, [account?.id]);

  useEffect(() => { if (menuRef.current) menuRef.current.open = false; }, [pathname]);

  const crumbs: Crumb[] = [];
  if (page.group && page.item && page.item.href !== "/") crumbs.push({ label: page.group.label });
  if (page.item && page.title !== page.item.label) crumbs.push({ label: page.item.label, href: page.item.href });
  crumbs.push({ label: page.title });

  return (
    <header className="shell-topbar">
      <button type="button" className="btn btn-ghost btn-icon shell-menu-button" onClick={onOpenMenu} aria-label="Navigation öffnen">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="shell-icon"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
      </button>
      <div className="shell-topbar-title">{pathname === "/" ? null : <Breadcrumbs items={crumbs} />}</div>

      <button type="button" className="shell-search" onClick={onOpenPalette} aria-label="Suchen und Befehle (Strg+K)">
        <Icon name="search" />
        <span>Suchen…</span>
        <kbd>Strg K</kbd>
      </button>

      <div className="shell-topbar-actions">
        {membership ? <OrganizationScopePicker /> : null}
        {membership ? (
          <button type="button" className="btn btn-ai shell-assistant-button" onClick={() => window.dispatchEvent(new Event("medflux:assistant-toggle"))}>
            <svg viewBox="0 0 24 24" aria-hidden="true" className="shell-icon"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg>
            <span>KI-Assistent</span>
          </button>
        ) : null}
        {account?.is_developer && prefs.developerMode && onOpenDeveloper ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenDeveloper} aria-label="Entwicklerdetails öffnen">DEV</button>
        ) : null}
        <Link className="btn btn-ghost btn-icon" href="/hilfe" aria-label="Hilfe" title="Hilfe und Tastenkürzel"><Icon name="help" /></Link>
        <ThemeToggle />
        {account && membership ? <NotificationCenter /> : null}
        {account && role ? (
          <details ref={menuRef} className="shell-menu">
            <summary className="shell-user" aria-label="Kontomenü öffnen">
              <span className="shell-avatar">
                {account.profile_photo_data_url ? <Image src={account.profile_photo_data_url} alt="" width={32} height={32} unoptimized /> : account.display_name.slice(0, 1).toUpperCase()}
              </span>
              <span className="shell-user-text"><strong>{account.display_name}</strong><small>{account.is_developer ? "Entwicklung" : ROLE_LABELS[role]}</small></span>
            </summary>
            <div className="shell-menu-panel shell-menu-panel--account">
              <div className="shell-menu-head"><strong>{account.display_name}</strong><small>{account.email}</small></div>
              <div className="shell-menu-links">
                <Link href="/profile">Mein Profil</Link>
                <Link href="/hilfe">Hilfe & Tastenkürzel</Link>
                {role === "admin" || account.is_developer ? <Link href="/admin">Verwaltung</Link> : null}
                {account.is_developer ? <Link href="/developer">Entwicklung</Link> : null}
              </div>
              {previewOf || role === "admin" ? (
                <label className="shell-preview-role">Ansicht als Rolle
                  <select value={previewOf ? role ?? "" : ""} onChange={(event) => setPreviewRole((event.target.value || null) as AccountRole | null)}>
                    <option value="">Eigene Rolle</option>
                    <option value="contract_manager">{ROLE_LABELS.contract_manager}</option>
                    <option value="reviewer">{ROLE_LABELS.reviewer}</option>
                    <option value="viewer">{ROLE_LABELS.viewer}</option>
                  </select>
                </label>
              ) : null}
              <fieldset className="shell-prefs">
                <legend>Darstellung</legend>
                <div className="shell-style" role="radiogroup" aria-label="Darstellungsart">
                  <span className="shell-zoom-label">Darstellungsart</span>
                  {DESIGN_STYLES.map((item) => (
                    <button key={item.value} type="button" role="radio" aria-checked={prefs.designStyle === item.value} className={`btn btn-sm${prefs.designStyle === item.value ? " btn-primary" : ""}`} onClick={() => updatePrefs({ designStyle: item.value as DesignStyle })}>{item.label}</button>
                  ))}
                </div>
                <div className="shell-zoom" role="group" aria-label="Größe der Darstellung">
                  <span className="shell-zoom-label">Größe</span>
                  <button type="button" className="btn btn-sm" aria-label="Kleiner" disabled={prefs.textSize === TEXT_SIZES[0].value} onClick={() => updatePrefs({ textSize: stepTextSize(prefs.textSize, -1) })}>−</button>
                  <output className="shell-zoom-value" aria-live="polite">{TEXT_SIZES.find((item) => item.value === prefs.textSize)?.percent.toString().replace(".", ",")} %</output>
                  <button type="button" className="btn btn-sm" aria-label="Größer" disabled={prefs.textSize === TEXT_SIZES[TEXT_SIZES.length - 1].value} onClick={() => updatePrefs({ textSize: stepTextSize(prefs.textSize, 1) })}>+</button>
                  <button type="button" className="btn btn-sm btn-ghost" disabled={prefs.textSize === "normal"} onClick={() => updatePrefs({ textSize: "normal" })}>Normal</button>
                </div>
                <label>Größe in Listen und Tabellen
                  <select value={prefs.listTextSize} onChange={(event) => updatePrefs({ listTextSize: event.target.value as ListTextSize })}>
                    <option value="same">Wie die Größe oben</option>
                    {TEXT_SIZES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                </label>
                <div className="shell-prefs-pair">
                  <label>Design
                    <select value={prefs.theme} onChange={(event) => updatePrefs({ theme: event.target.value as ThemePreference })}>
                      <option value="light">Hell</option>
                      <option value="dark">Dunkel</option>
                      <option value="system">Wie System</option>
                    </select>
                  </label>
                  <label>Dichte
                    <select value={prefs.density} onChange={(event) => updatePrefs({ density: event.target.value as Density })}>
                      <option value="comfortable">Komfortabel</option>
                      <option value="compact">Kompakt</option>
                    </select>
                  </label>
                </div>
              </fieldset>
              {account.is_developer ? (
                <label className="shell-check">
                  <input type="checkbox" checked={prefs.developerMode} onChange={(event) => updatePrefs({ developerMode: event.target.checked })} />
                  Entwicklermodus (Kontext und API-Zeiten)
                </label>
              ) : null}
              <button type="button" className="btn" onClick={() => void logout()}>Abmelden</button>
            </div>
          </details>
        ) : null}
      </div>
    </header>
  );
}
