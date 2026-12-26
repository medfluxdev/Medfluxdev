"use client";

import { forwardRef, useEffect, useRef, useState, type ChangeEvent, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "defaultValue" | "min" | "max"> & {
  /** ISO-Datum JJJJ-MM-TT oder leer. */
  value: string;
  /** Wie bei `<input>`: `event.target.value` ist ein ISO-Datum oder "" (leer/unvollständig). */
  onChange?: (event: ChangeEvent<HTMLInputElement>) => void;
  min?: string;
  max?: string;
};

const CALENDAR = <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>;

/** ISO → TT.MM.JJJJ (unvollständige oder fremde Werte bleiben unverändert). */
export function isoToGerman(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : iso;
}

/** TT.MM.JJJJ (auch T.M.JJ, Trennzeichen . / -) → ISO; null bei ungültigem Datum. */
export function germanToIso(text: string): string | null {
  const match = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/.exec(text.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Erstes Datumsfeld unter `root` mit ungültiger Eingabe (unmögliches oder unvollständiges Datum, außerhalb von min/max).
 * Für Speichern-Knöpfe ohne `<form>`: ein solches Feld meldet als Wert "" und würde sonst das gespeicherte Datum leeren.
 */
export function firstInvalidDate(root: ParentNode | null): HTMLInputElement | null {
  return Array.from(root?.querySelectorAll<HTMLInputElement>(".date-input > input[type=text]") ?? []).find((input) => input.validity.customError) ?? null;
}

/** Nur Ziffern eintippen: Punkte werden nach Tag und Monat automatisch gesetzt. */
function autoDots(raw: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return isoToGerman(raw.slice(0, 10));
  const clean = raw.replace(/[^\d./-]/g, "").replace(/[/-]/g, ".");
  if (clean.includes(".")) return clean.slice(0, 10);
  const digits = clean.slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
}

/**
 * Datumsfeld nach deutschem Standard: Eingabe als TT.MM.JJJJ, dazu ein Kalender-Knopf.
 * Austausch für `<input type="date">`: `value` und `event.target.value` bleiben ISO (JJJJ-MM-TT).
 */
const DateInput = forwardRef<HTMLInputElement, Props>(function DateInput({ value, onChange, min, max, className, disabled, required, id, ...rest }, outerRef) {
  const [text, setText] = useState(isoToGerman(value));
  const field = useRef<HTMLInputElement | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  // Wert von außen (Laden, Zurücksetzen): Anzeige nachziehen, aber eine gerade getippte, noch gültige Eingabe nicht überschreiben.
  useEffect(() => {
    setText((current) => (germanToIso(current) === value || (value === "" && current !== "" && germanToIso(current) === null) ? current : isoToGerman(value)));
  }, [value]);

  function emit(iso: string, source: HTMLInputElement) {
    if (!onChange) return;
    const target = { ...source, value: iso, name: source.name, id: source.id } as unknown as HTMLInputElement;
    onChange({ target, currentTarget: target, type: "change" } as unknown as ChangeEvent<HTMLInputElement>);
  }

  function validity(next: string): string {
    if (next.trim() === "") return "";
    const iso = germanToIso(next);
    if (!iso) return "Bitte ein Datum als TT.MM.JJJJ eingeben.";
    if (min && iso < min) return `Das Datum darf nicht vor dem ${isoToGerman(min)} liegen.`;
    if (max && iso > max) return `Das Datum darf nicht nach dem ${isoToGerman(max)} liegen.`;
    return "";
  }

  useEffect(() => { field.current?.setCustomValidity(validity(text)); });

  function change(event: ChangeEvent<HTMLInputElement>) {
    const typed = autoDots(event.target.value);
    setText(typed);
    const iso = germanToIso(typed);
    emit(iso ?? "", event.target);
  }

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const iso = event.target.value;
    setText(isoToGerman(iso));
    if (field.current) emit(iso, field.current);
  }

  function openPicker() {
    const node = picker.current;
    if (!node) return;
    node.value = germanToIso(text) ?? "";
    if (min) node.min = min;
    if (max) node.max = max;
    if (typeof node.showPicker === "function") node.showPicker();
    else node.focus();
  }

  return <span className={["date-input", className].filter(Boolean).join(" ")}>
    <input {...rest} ref={(node) => { field.current = node; if (typeof outerRef === "function") outerRef(node); else if (outerRef) outerRef.current = node; }} id={id} type="text" inputMode="numeric" autoComplete="off" placeholder="TT.MM.JJJJ" maxLength={10}
      value={text} onChange={change} disabled={disabled} required={required}
      onBlur={(event) => { const iso = germanToIso(text); if (iso) setText(isoToGerman(iso)); rest.onBlur?.(event); }} />
    <button type="button" className="date-input-btn" onClick={openPicker} disabled={disabled} aria-label="Kalender öffnen" tabIndex={-1}>{CALENDAR}</button>
    <input ref={picker} type="date" className="date-input-native" tabIndex={-1} aria-hidden="true" onChange={pick} />
  </span>;
});

export default DateInput;
