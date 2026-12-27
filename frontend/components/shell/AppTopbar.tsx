"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import OrganizationScopePicker from "@/components/OrganizationScopePicker";
import { useAuth } from "@/components/auth/AuthProvider";
import AccountMenu from "@/components/shell/AccountMenu";
import NotificationCenter from "@/components/shell/NotificationCenter";
import ThemeToggle from "@/components/shell/ThemeToggle";
import Breadcrumbs, { type Crumb } from "@/components/ui/Breadcrumbs";
import { Icon, pageFor } from "./navigation";
import { usePreferences } from "./preferences";

interface Props {
  onOpenMenu: () => void;
  onOpenPalette: () => void;
  onOpenDeveloper?: () => void;
}

export default function AppTopbar({ onOpenMenu, onOpenPalette, onOpenDeveloper }: Props) {
  const pathname = usePathname();
  const { account, membership } = useAuth();
  const [prefs] = usePreferences();
  const page = pageFor(pathname);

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
        <AccountMenu />
      </div>
    </header>
  );
}
