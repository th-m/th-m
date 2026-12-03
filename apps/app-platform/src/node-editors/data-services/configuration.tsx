import { useState } from "react";
import type { NodeSettings } from "../../node-editor-data";
import { RelationDiagram } from "../ui";
import {
  ChoiceField, displaySetting, FlagField, NumberField, ServiceFacts, TextField,
} from "./controls";
import type { ServiceProps } from "./controls";
import { settingText } from "./settings";

export function EmailEditor({ settings, edit, changeSettings }: ServiceProps) {
  const sender = settingText(settings, "sender");
  const senderRef = settingText(settings, "senderRef");
  const subject = settingText(settings, "subject");
  const body = settingText(settings, "body");
  const change = (key: string, value: string) => changeSettings({ ...settings, [key]: value });
  return <div className="service-split">
    <section className="service-pane">
      <h3>Sample message</h3>
      <ServiceFacts entries={[
        ["From", sender || senderRef || "Sender unconfigured"],
        ["Verification", sender || senderRef ? "No verification recorded" : "Sender missing"],
        ["Subject", subject || "Welcome to the workspace"],
      ]} />
      <article className="service-mail">
        <p>{body || "Your workspace is ready. This is a sample notification."}</p>
      </article>
    </section>
    {edit && <section className="service-pane">
      <h3>Sender and sample</h3>
      <TextField label="Sender address" type="email" value={sender} limit={254} change={(value) => change("sender", value)} />
      <TextField label="Sender identity reference" value={senderRef} change={(value) => change("senderRef", value)} />
      <TextField label="Sample subject" value={subject} limit={200} change={(value) => change("subject", value)} />
      <TextField label="Sample body" value={body} multiline limit={4_000} change={(value) => change("body", value)} />
    </section>}
  </div>;
}

type SettingValue = string | number | boolean;
type EnvironmentOverride = { environment: string; value: SettingValue };

function savedOverrides(settings: NodeSettings): EnvironmentOverride[] {
  const { overrides } = settings;
  if (!Array.isArray(overrides)) return [];
  return overrides.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    if (typeof item.environment !== "string") return [];
    const value = item.value;
    return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
      ? [{ environment: item.environment, value }] : [];
  });
}

function shownValue(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return "Unavailable";
  return value === "" ? "Empty string" : String(value);
}

function valueForType(type: string | undefined): SettingValue {
  if (type === "boolean") return false;
  if (type === "json") return "{}";
  return "";
}

function AppValueField({ label, value, type, change }: {
  label: string;
  value: unknown;
  type: string;
  change: (value: SettingValue) => void;
}) {
  switch (type) {
    case "boolean":
      return <ChoiceField label={label} value={String(value === true)} options={["false", "true"]}
        change={(next) => change(next === "true")} />;
    case "number":
      return <NumberField label={label} value={typeof value === "number" ? value : ""} change={change} />;
    case "json":
      return <TextField label={`${label} (JSON object or array)`} value={typeof value === "string" ? value : ""}
        multiline limit={4_000} change={change} />;
    default:
      return <TextField label={label} value={typeof value === "string" ? value : ""} limit={4_000} change={change} />;
  }
}

export function AppSettingEditor({ settings, edit, changeSettings }: ServiceProps) {
  const [newEnvironment, setNewEnvironment] = useState("");
  const key = settingText(settings, "key");
  const type = settingText(settings, "valueType") || "string";
  const overrides = savedOverrides(settings);
  const update = (name: string, value: NodeSettings[string]) => changeSettings({ ...settings, [name]: value });
  const validEnvironment = /^[A-Za-z_][\w-]{0,99}$/.test(newEnvironment) &&
    !overrides.some(({ environment }) => environment === newEnvironment) && overrides.length < 20;
  return <div className="service-split">
    <section className="service-pane">
      <h3>Value summary</h3>
      <ServiceFacts entries={[
        ["Key", key],
        ["Design value", shownValue(settings.value)],
        ["Source", Object.hasOwn(settings, "value") ? edit ? "Current draft" : "Saved design" : "No design value recorded"],
        ["Effective value", "No runtime value recorded"],
      ]} />
      {!!overrides.length && <table className="service-table">
        <caption>{edit ? "Draft environment overrides" : "Saved environment overrides"}</caption>
        <thead><tr><th scope="col">Environment</th><th scope="col">Design value</th></tr></thead>
        <tbody>
          {overrides.map(({ environment, value }) => <tr key={environment}><td>{environment}</td><td>{shownValue(value)}</td></tr>)}
        </tbody>
      </table>}
    </section>
    {edit ? <section className="service-pane">
      <h3>Setting definition</h3>
      <TextField label="Setting key" value={key} limit={100} change={(value) => update("key", value)} />
      <TextField label="Description" value={settingText(settings, "description")} limit={1_024} change={(value) => update("description", value)} />
      <ChoiceField label="Value type" value={type} options={["string", "number", "boolean", "json"]}
        change={(valueType) => changeSettings({
          ...settings, valueType, value: valueForType(valueType),
          overrides: overrides.map(({ environment }) => ({ environment, value: valueForType(valueType) })),
        })} />
      <AppValueField label="Non-sensitive value" type={type} value={settings.value} change={(value) => update("value", value)} />
      {overrides.map(({ environment, value }) => <div key={environment} className="service-inline">
        <AppValueField label={`${environment} override`} type={type} value={value}
          change={(next) => update("overrides", overrides.map((item) => item.environment === environment ? { environment, value: next } : item))} />
        <button type="button" className="draft-button" aria-label={`Remove ${environment} override`}
          onClick={() => update("overrides", overrides.filter((entry) => entry.environment !== environment))}>Remove</button>
      </div>)}
      <div className="service-inline">
        <TextField label="Override environment" value={newEnvironment} limit={100} change={setNewEnvironment} />
        <button type="button" className="draft-button" disabled={!validEnvironment} onClick={() => {
          update("overrides", [...overrides, { environment: newEnvironment, value: valueForType(type) }]);
          setNewEnvironment("");
        }}>Add override</button>
      </div>
    </section> : settingText(settings, "description") && <section className="service-pane">
      <h3>Setting definition</h3><p>{settingText(settings, "description")}</p>
    </section>}
  </div>;
}

export function SecretBindings({ node, settings }: ServiceProps) {
  const [selected, setSelected] = useState("secret");
  const incoming = [...new Map(node.inputs.map((item) => [item.id, item])).values()];
  const outgoing = [...new Map(node.outputs.map((item) => [item.id, item])).values()];
  const nodes = [
    ...incoming.map(({ id, name, type }) => ({ id: `input:${id}`, label: name, detail: type })),
    { id: "secret", label: node.name, detail: "Secret reference" },
    ...outgoing.map(({ id, name, type }) => ({ id: `output:${id}`, label: name, detail: type })),
  ];
  const edges = [
    ...incoming.map(({ id }) => ({ from: `input:${id}`, to: "secret", label: "Input" })),
    ...outgoing.map(({ id }) => ({ from: "secret", to: `output:${id}`, label: "Output" })),
  ];
  const item = nodes.find(({ id }) => id === selected);
  return <div className="service-split">
    <RelationDiagram label="Secret bindings" nodes={nodes} edges={edges} selected={selected} onSelect={setSelected} />
    <section className="service-pane">
      <h3>{item?.label || node.name}</h3>
      <ServiceFacts entries={selected === "secret"
        ? [["Provider reference", settingText(settings, "providerRef")], ["Recorded consumers", String(outgoing.length)]]
        : [["Connection", item?.detail]]} />
      <h4>Rotation and versions</h4>
      <p className="service-muted">No recorded rotation or version metadata is available.</p>
    </section>
  </div>;
}

export function SecretSettings({ settings, edit, changeSettings }: ServiceProps) {
  const mode = settingText(settings, "mode") || "managed";
  return <section className="service-pane">
    <h3>Secret reference</h3>
    {edit ? <>
      <ChoiceField label="Secret mode" value={mode}
        options={[{ value: "managed", label: "Managed secret" }, { value: "existing", label: "Reference existing secret" }]}
        change={(next) => {
          const updated: NodeSettings = { ...settings, mode: next };
          if (next === "existing") {
            delete updated.generate;
            delete updated.secretName;
          } else delete updated.providerRef;
          changeSettings(updated);
        }} />
      {mode === "existing" ? <TextField label="AWS Secrets Manager ARN" value={settingText(settings, "providerRef")}
        change={(value) => changeSettings({ ...settings, providerRef: value })} limit={600} />
        : <>
          <TextField label="Managed secret name" value={settingText(settings, "secretName")}
            change={(value) => changeSettings({ ...settings, secretName: value })} limit={512} />
          <FlagField label="Generate an initial value" checked={settings.generate === true}
            change={(value) => changeSettings({ ...settings, generate: value })} />
        </>}
      <FlagField label="Allow runtime write" checked={settings.allowRuntimeWrite === true}
        change={(value) => changeSettings({ ...settings, allowRuntimeWrite: value })} />
    </> : <ServiceFacts entries={[["Mode", settingText(settings, "mode")], ["Name", settingText(settings, "secretName")],
      ["Provider reference", settingText(settings, "providerRef")], ["Generate on first deploy", displaySetting(settings, "generate")],
      ["Allow runtime write", displaySetting(settings, "allowRuntimeWrite")]]} />}
  </section>;
}
