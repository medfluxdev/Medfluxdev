"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import Badge from "@/components/ui/Badge";
import FilterSelect from "@/components/ui/FilterSelect";
import Popover from "@/components/ui/Popover";
import SegmentedControl, { type SegmentOption } from "@/components/ui/SegmentedControl";
import { ROLE_LABELS, type AccountRole } from "@/lib/auth-types";
import { Icon, isActive, type IconName } from "./navigation";
import { DESIGN_STYLES, LIST_PATH, TEXT_SIZES, stepTextSize, usePreferences, type Density, type ListTextSize, type ThemePreference } from "./preferences";

const THEMES: SegmentOption<ThemePreference>[] = [
  { value: "light", label: "Hell" },
  { value: "dark", label: "Dunkel" },
  { value: "system", label: "System" },
];

// Nur diese zwei Stufen kennen Oberfläche und Server (api/routes/profile.py).
const DENSITIES: SegmentOption<Density>[] = [
  { value: "compact", label: "Kompakt" },
  { value: "comfortable", label: "Komfortabel" },
];

const PREVIEW_ROLES: AccountRole[] = ["contract_manager", "reviewer", "viewer"];

/** Konto oben rechts: Person, Seiten, „Ansicht als Rolle“, Darstellung, Entwicklermodus, Abmelden. */
export default function AccountMenu() {
  const pathname = usePathname();
  const { account, role, logout, previewOf, setPreviewRole } = useAuth();
  const [prefs, updatePrefs] = usePreferences();
  const id = useId();

  if (!account || !role) return null;

  // Lange Adressen brechen nach dem @ um statt mitten im Wort.
  const [mailUser, ...mailDomain] = account.email.split("@");

  const roleLabel = account.is_developer ? "Entwicklung" : ROLE_LABELS[role];
  const avatar = account.profile_photo_data_url
    ? <Image src={account.profile_photo_data_url} alt="" width={44} height={44} unoptimized />
    : account.display_name.slice(0, 1).toUpperCase();

  const links: { href: string; label: string; icon: IconName }[] = [
    { href: "/profile", label: "Mein Profil", icon: "profile" },
    { href: "/hilfe", label: "Hilfe & Tastenkürzel", icon: "help" },
  ];
  if (role === "admin" || account.is_developer) links.push({ href: "/admin", label: "Verwaltung", icon: "admin" });
  if (account.is_developer) links.push({ href: "/developer", label: "Entwicklung", icon: "developer" });

  const atSmallest = prefs.textSize === TEXT_SIZES[0].value;
  const atLargest = prefs.textSize === TEXT_SIZES[TEXT_SIZES.length - 1].value;
  const percent = TEXT_SIZES.find((item) => item.value === prefs.textSize)?.percent.toString().replace(".", ",");
  // An den Enden bleibt der Knopf fokussierbar (aria-disabled statt disabled), tut aber nichts.
  const step = (direction: 1 | -1) => {
    const next = stepTextSize(prefs.textSize, direction);
    if (next !== prefs.textSize) updatePrefs({ textSize: next });
  };

  return (
    <Popover
      className="account-menu"
      triggerClassName="shell-user"
      triggerLabel={`${account.display_name}, ${roleLabel} – Kontomenü öffnen`}
      panelLabel="Kontomenü"
      align="end"
      caret={false}
      animated
      closeOnFocusOut
      closeKey={pathname}
      label={<>
        <span className="shell-avatar">{avatar}</span>
        <span className="shell-user-text"><strong>{account.display_name}</strong><small>{roleLabel}</small></span>
      </>}
    >
      {(close) => <>
        <div className="account-person">
          <span className="shell-avatar">{avatar}</span>
          <div className="account-person-text">
            <div className="account-person-name">
              <strong>{account.display_name}</strong>
              <Badge tone={previewOf ? "warning" : "neutral"}>{previewOf ? `Vorschau: ${roleLabel}` : roleLabel}</Badge>
            </div>
            <small>{mailDomain.length ? <>{mailUser}@<wbr />{mailDomain.join("@")}</> : mailUser}</small>
          </div>
        </div>

        <ul className="account-section account-links">
          {links.map((link) => <li key={link.href}>
            <Link href={link.href} className="account-item" aria-current={isActive(pathname, link.href) ? "page" : undefined} onClick={close}>
              <Icon name={link.icon} />{link.label}
            </Link>
          </li>)}
        </ul>

        {previewOf || role === "admin" ? (
          <div className="account-section">
            <p className="account-heading" aria-hidden="true"><Icon name="eye" />Ansicht als Rolle</p>
            <FilterSelect
              label="Ansicht als Rolle"
              value={previewOf ? role : ""}
              onChange={(value) => setPreviewRole((value || null) as AccountRole | null)}
              options={[
                { value: "", label: `Eigene Rolle (${ROLE_LABELS[previewOf ?? role]})` },
                ...PREVIEW_ROLES.map((value) => ({ value, label: ROLE_LABELS[value] })),
              ]}
            />
          </div>
        ) : null}

        <div className="account-section" role="group" aria-labelledby={`${id}-display`}>
          <p className="account-heading" id={`${id}-display`}>Darstellung</p>
          <div className="account-setting">
            <span className="account-setting-label" id={`${id}-style`}>Darstellungsart</span>
            <SegmentedControl labelledBy={`${id}-style`} value={prefs.designStyle} options={DESIGN_STYLES} onChange={(designStyle) => updatePrefs({ designStyle })} />
          </div>
          <div className="account-setting">
            <span className="account-setting-label" id={`${id}-theme`}>Design</span>
            <SegmentedControl labelledBy={`${id}-theme`} value={prefs.theme} options={THEMES} onChange={(theme) => updatePrefs({ theme })} />
          </div>
          <div className="account-setting">
            <span className="account-setting-label" id={`${id}-density`}>Dichte</span>
            <SegmentedControl labelledBy={`${id}-density`} value={prefs.density} options={DENSITIES} onChange={(density) => updatePrefs({ density })} />
          </div>
          <div className="account-setting">
            <span className="account-setting-label" aria-hidden="true">Größe</span>
            <div className="account-size">
              <div className="account-stepper" role="group" aria-label="Größe der Darstellung">
                <button type="button" aria-label="Kleiner" aria-disabled={atSmallest || undefined} onClick={() => step(-1)}>−</button>
                <output aria-live="polite">{percent} %</output>
                <button type="button" aria-label="Größer" aria-disabled={atLargest || undefined} onClick={() => step(1)}>+</button>
              </div>
              <button type="button" className="btn btn-sm btn-ghost account-reset" aria-label="Auf Normal (100 %) zurücksetzen" title="Auf Normal (100 %) zurücksetzen" aria-disabled={prefs.textSize === "normal" || undefined} onClick={() => updatePrefs({ textSize: "normal" })}>
                <Icon name="reset" /><span className="account-reset-text">Normal</span>
              </button>
            </div>
          </div>
          <div className="account-setting account-setting--stacked">
            <span className="account-setting-label" aria-hidden="true">Größe in Listen und Tabellen</span>
            <FilterSelect
              label="Größe in Listen und Tabellen"
              value={prefs.listTextSize === "same" ? "" : prefs.listTextSize}
              onChange={(value) => updatePrefs({ listTextSize: (value || "same") as ListTextSize })}
              options={[{ value: "", label: "Wie die Größe oben" }, ...TEXT_SIZES.map(({ value, label }) => ({ value, label }))]}
            />
            {prefs.listTextSize !== "same" && LIST_PATH.test(pathname)
              ? <small className="account-note">Auf dieser Seite gilt die Listengröße.</small>
              : null}
          </div>
        </div>

        {account.is_developer ? (
          <div className="account-section">
            <label className="account-switch">
              <Icon name="activity" />
              <span className="account-switch-text">
                <span id={`${id}-dev`}>Entwicklermodus</span>
                <small id={`${id}-dev-hint`}>Kontext und API-Zeiten</small>
              </span>
              <input type="checkbox" role="switch" className="switch-input" checked={prefs.developerMode} aria-labelledby={`${id}-dev`} aria-describedby={`${id}-dev-hint`} onChange={(event) => updatePrefs({ developerMode: event.target.checked })} />
              <span className="switch" aria-hidden="true" />
            </label>
          </div>
        ) : null}

        <div className="account-section">
          <button type="button" className="account-item account-logout" onClick={() => void logout()}>
            <Icon name="logout" />Abmelden
          </button>
        </div>
      </>}
    </Popover>
  );
}
