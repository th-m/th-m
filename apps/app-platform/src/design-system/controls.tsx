import type { ReactNode } from "react";

export type SelectOption = string | { value: string; label: string };

export function TextBox({ label, value, change, maxLength = 100, type = "text" }: {
  label: string;
  value: string;
  change: (value: string) => void;
  maxLength?: number;
  type?: "text" | "color";
}) {
  return <label className="design-field">
    <span>{label}</span>
    <input type={type} value={value} maxLength={maxLength} onChange={(event) => change(event.target.value)} />
  </label>;
}

export function SelectBox({ label, value, choices, change, disabled }: {
  label: string;
  value: string;
  choices: readonly SelectOption[];
  change: (value: string) => void;
  disabled?: boolean;
}) {
  return <label className="design-field">
    <span>{label}</span>
    <select value={value} onChange={(event) => change(event.target.value)} disabled={disabled}>
      {choices.map((choice) => {
        const entry = typeof choice === "string" ? { value: choice, label: choice } : choice;
        return <option key={entry.value} value={entry.value}>{entry.label}</option>;
      })}
    </select>
  </label>;
}

export function FlagBox({ label, checked, change }: { label: string; checked: boolean; change: (value: boolean) => void }) {
  return <label className="design-check">
    <input type="checkbox" checked={checked} onChange={(event) => change(event.target.checked)} /> {label}
  </label>;
}

export function moveItem<T>(items: T[], index: number, amount: -1 | 1): T[] {
  const destination = index + amount;
  if (destination < 0 || destination >= items.length) return items;
  const list = [...items];
  const [item] = list.splice(index, 1);
  list.splice(destination, 0, item);
  return list;
}

export function OrderControls({ label, index, count, move, remove }: {
  label: string;
  index: number;
  count: number;
  move: (amount: -1 | 1) => void;
  remove: () => void;
}) {
  return <div className="design-order">
    <button type="button" className="draft-button" disabled={index === 0} aria-label={`Move ${label} up`} onClick={() => move(-1)}>↑</button>
    <button type="button" className="draft-button" disabled={index === count - 1} aria-label={`Move ${label} down`} onClick={() => move(1)}>↓</button>
    <button type="button" className="draft-button" aria-label={`Remove ${label}`} onClick={remove}>Remove</button>
  </div>;
}

export function IssueList({ heading, issues }: { heading: string; issues: string[] }) {
  return issues.length === 0 ? null : <section className="design-notice" aria-label={heading}>
    <strong>{heading}</strong>
    <ul>{issues.map((issue, index) => <li key={`${issue}:${index}`}>{issue}</li>)}</ul>
  </section>;
}

export function DesignPanel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="design-panel"><h3>{title}</h3>{children}</section>;
}
