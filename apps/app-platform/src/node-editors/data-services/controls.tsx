import { useState } from "react";
import type { ReactNode } from "react";
import type { NodeSettings } from "../../node-editor-data";
import type { NodeEditorProps } from "../contract";
import { settingText } from "./settings";

export type ServiceProps = Pick<NodeEditorProps, "edit" | "node" | "settings" | "changeSettings">;

export function TextField({ label, value, change, multiline, placeholder, type, limit }: {
  label: string;
  value: string;
  change: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
  type?: "email" | "url" | "text";
  limit?: number;
}) {
  return <label className="service-field">
    <span>{label}</span>
    {multiline
      ? <textarea aria-label={label} rows={5} value={value} placeholder={placeholder} maxLength={limit}
        onChange={(event) => change(event.target.value)} />
      : <input type={type ?? "text"} value={value} placeholder={placeholder} maxLength={limit}
        onChange={(event) => change(event.target.value)} />}
  </label>;
}

type Choice = string | { value: string; label: string };

export function ChoiceField({ label, value, options, change, disabled }: {
  label: string;
  value: string;
  options: readonly Choice[];
  change: (value: string) => void;
  disabled?: boolean;
}) {
  return <label className="service-field">
    <span>{label}</span>
    <select aria-label={label} value={value} disabled={disabled} onChange={(event) => change(event.target.value)}>
      {options.map((option) => {
        const key = typeof option === "string" ? option : option.value;
        return <option key={key} value={key}>{typeof option === "string" ? option : option.label}</option>;
      })}
    </select>
  </label>;
}

export function FlagField({ label, checked, change }: {
  label: string;
  checked: boolean;
  change: (value: boolean) => void;
}) {
  return <label className="service-flag">
    <input type="checkbox" checked={checked} onChange={(event) => change(event.target.checked)} />
    <span>{label}</span>
  </label>;
}

export function NumberField({ label, value, change, min, max, placeholder }: {
  label: string;
  value: number | "";
  change: (value: number | "") => void;
  min?: number;
  max?: number;
  placeholder?: string;
}) {
  return <label className="service-field">
    <span>{label}</span>
    <input type="number" value={value} min={min} max={max} step={min === undefined ? "any" : 1}
      placeholder={placeholder} onChange={(event) => {
        const number = event.target.valueAsNumber;
        change(Number.isFinite(number) ? number : "");
      }} />
  </label>;
}

export function ListField({ label, items, change, placeholder }: {
  label: string;
  items: string[];
  change: (value: string[]) => void;
  placeholder?: string;
}) {
  const [value, setValue] = useState("");
  const current = value.trim();
  function add() {
    if (!current || items.includes(current)) return;
    change([...items, current]);
    setValue("");
  }
  return <div className="service-field">
    <div className="service-inline">
      <TextField label={label} value={value} change={setValue} placeholder={placeholder} limit={1_024} />
      <button type="button" className="draft-button" onClick={add} disabled={!current || items.includes(current)}>Add</button>
    </div>
    {!!items.length && <ul className="service-chips" aria-label={label}>
      {items.map((item) => <li key={item}>
        <span>{item}</span>
        <button type="button" aria-label={`Remove ${item}`} onClick={() => change(items.filter((entry) => entry !== item))}>×</button>
      </li>)}
    </ul>}
  </div>;
}

export function ServiceFacts({ entries }: { entries: readonly [string, ReactNode][] }) {
  return <dl className="service-facts">
    {entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value == null || value === "" ? "Unavailable" : value}</dd></div>)}
  </dl>;
}

export function ServiceChoiceList({ label, values }: { label: string; values: string[] }) {
  return <section className="service-pane">
    <h3>{label}</h3>
    {values.length > 0 ? <ul className="service-values">{[...new Set(values)].map((value) => <li key={value}>{value}</li>)}</ul>
      : <p className="service-muted">None recorded.</p>}
  </section>;
}

export function settingNumber(settings: NodeSettings, key: string): number | "" {
  const value = settings[key];
  return typeof value === "number" ? value : "";
}

export function displaySetting(settings: NodeSettings, key: string): string {
  const value = settings[key];
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  return settingText(settings, key);
}
