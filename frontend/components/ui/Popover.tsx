"use client";

import { useCallback, useEffect, useId, useRef, useState, type FocusEvent, type ReactNode } from "react";

/** Dauer des Ausblendens bei `animated`; passt zur Animation der Fläche (--duration-fast). */
const EXIT_MS = 120;

interface Props {
  /** Sichtbarer Text des Knopfs. */
  label: ReactNode;
  /** Name der aufgeklappten Fläche für Screenreader. */
  panelLabel: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  /** Knopf hervorheben, wenn eine Auswahl aktiv ist. */
  active?: boolean;
  align?: "start" | "end";
  wide?: boolean;
  className?: string;
  /** Eigene Klasse des Knopfs statt `btn` (z. B. gestrichelter Hinzufügen-Knopf). */
  triggerClassName?: string;
  /** Zugänglicher Name des Knopfs, wenn der sichtbare Text allein nicht reicht. */
  triggerLabel?: string;
  /** Pfeil ▾ hinter dem Text (Standard: ja). */
  caret?: boolean;
  /** Beim ersten Anzeigen geöffnet (z. B. Sprung über ?feld=). */
  defaultOpen?: boolean;
  /** Ausblenden mitzeigen: die Fläche bleibt beim Schließen kurz (Klasse `is-leaving`) im Dokument. */
  animated?: boolean;
  /** Schließen, sobald der Fokus die Fläche verlässt (z. B. Tab über das letzte Element). */
  closeOnFocusOut?: boolean;
  /** Ändert sich der Wert (z. B. die Seitenadresse), schließt die Fläche, ohne den Fokus zu verschieben. */
  closeKey?: string;
}

// Aufklappfläche unter einem Knopf (Filterauswahl, Darstellung): nicht modal, Escape schließt und
// gibt den Fokus an den Knopf zurück, ein Klick daneben schließt.
export default function Popover({ label, panelLabel, children, active = false, align = "start", wide = false, className, triggerClassName, triggerLabel, caret = true, defaultOpen = false, animated = false, closeOnFocusOut = false, closeKey }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);

  // Beim Ausblenden bleibt die Fläche noch EXIT_MS stehen.
  const [shown, setShown] = useState(defaultOpen);
  if (animated && open && !shown) setShown(true);
  const leaving = animated && !open && shown;
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setShown(false), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  const lastCloseKey = useRef(closeKey);
  useEffect(() => {
    if (lastCloseKey.current === closeKey) return;
    lastCloseKey.current = closeKey;
    setOpen(false);
  }, [closeKey]);

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    const next = event.relatedTarget;
    if (!(next instanceof Element) || event.currentTarget.contains(next)) return;
    // Ein Dialog (Strg+K, Kürzelübersicht) gibt den Fokus beim Schließen hierher zurück.
    if (next.closest('[role="dialog"]')) return;
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      // Hat ein Element darin Esc schon verbraucht (offene Auswahlliste), bleibt die Fläche offen.
      // preventDefault sagt den Fensterkürzeln dahinter, dass dieses Esc verbraucht ist.
      if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); close(); }
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onPointer); document.removeEventListener("keydown", onKey); };
  }, [close, open]);

  return <div className={["popover", className].filter(Boolean).join(" ")} ref={root} onBlur={closeOnFocusOut ? onBlur : undefined}>
    <button
      ref={button}
      type="button"
      className={`${triggerClassName ?? "btn"} popover-trigger${active ? " popover-trigger--active" : ""}`}
      aria-label={triggerLabel}
      aria-expanded={open}
      aria-controls={open ? panelId : undefined}
      onClick={() => setOpen((value) => !value)}
    >
      {label}{caret ? <> <span aria-hidden="true">▾</span></> : null}
    </button>
    {open || leaving ? <div id={panelId} role="group" aria-label={panelLabel} className={`popover-panel popover-panel--${align}${wide ? " popover-panel--wide" : ""}${leaving ? " is-leaving" : ""}`}>
      {typeof children === "function" ? children(close) : children}
    </div> : null}
  </div>;
}
