"use client";

import { useId, type ReactNode } from "react";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Zierzeichen vor dem Text (`aria-hidden`); der Text trägt die Bedeutung. */
  icon?: ReactNode;
}

/**
 * Segmentschalter für wenige Werte (2–4) mit sofortiger Wirkung. Echte Radio-Felder: Tab führt
 * zur Gruppe, die Pfeiltasten wechseln die Auswahl.
 */
export default function SegmentedControl<T extends string>({ labelledBy, value, options, onChange }: {
  /** id der sichtbaren Beschriftung. */
  labelledBy: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
}) {
  const name = useId();
  return <div className="segmented" role="radiogroup" aria-labelledby={labelledBy}>
    {options.map((option) => <label key={option.value} className="segmented-option">
      <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
      <span>{option.icon}{option.label}</span>
    </label>)}
  </div>;
}
