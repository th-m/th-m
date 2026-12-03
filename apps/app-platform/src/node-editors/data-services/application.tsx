import { useState } from "react";
import type { NodeSettings } from "../../node-editor-data";
import { isId } from "../../draft-data";
import { RelationDiagram } from "../ui";
import { isSecretArn } from "./config-data";
import { ChoiceField, displaySetting, FlagField, ListField, NumberField, ServiceFacts, settingNumber, TextField } from "./controls";
import type { ServiceProps } from "./controls";
import { authProviders, settingList, settingText } from "./settings";

const providerNames: Record<string, string> = {
  email: "Email and password", oidc: "OpenID Connect", google: "Google", apple: "Apple",
  facebook: "Facebook", amazon: "Amazon", saml: "SAML 2.0",
};

function changeAuthProvider(settings: NodeSettings, provider: string): NodeSettings {
  const next: NodeSettings = { ...settings, provider };
  if (provider !== "oidc") delete next.issuerUrl;
  if (provider !== "saml") delete next.metadataUrl;
  if (provider !== settings.provider || provider === "email" || provider === "saml") {
    delete next.clientId;
    delete next.secretRef;
  }
  return next;
}

function credentialReference(node: ServiceProps["node"], reference: string): string {
  if (!reference) return "";
  if (isId(reference.toLowerCase())) return linkedName(node, reference, "Secret") ?? "Unresolved Secret";
  return isSecretArn(reference) ? reference : "Invalid Secrets Manager reference";
}

export function SignInFlow({ node, settings }: ServiceProps) {
  const [selected, setSelected] = useState("store");
  const provider = providerNames[settingText(settings, "provider")];
  const store = settingText(settings, "store");
  const storeLabel = store === "builtin" ? "Built-in session store" : store === "cognito" ? "Cognito user pool" : "Identity store";
  const mfa = settingText(settings, "mfa");
  const groups = settingList(settings, "groups");
  const groupClaim = settingText(settings, "groupsClaim");
  const hasGroups = groups.length > 0 || !!groupClaim;
  const hasMfa = mfa && mfa !== "off";
  const nodes = [
    { id: "provider", label: provider || "Sign-in provider", detail: provider ? "Saved provider" : "No provider recorded" },
    ...(hasMfa ? [{ id: "mfa", label: "Multi-factor challenge", detail: mfa }] : []),
    { id: "store", label: storeLabel, detail: store ? "Saved store" : "No store recorded" },
    ...(hasGroups ? [{ id: "groups", label: "Groups", detail: groupClaim || groups.join(", ") }] : []),
    { id: "session", label: "Application session" },
  ];
  const path = nodes.filter((node) => node.id !== "groups");
  const edges = path.slice(1).map(({ id }, index) => ({ from: path[index].id, to: id }));
  if (hasGroups) edges.push({ from: "store", to: "groups" });
  const entries: [string, string][] = selected === "provider"
    ? [["Provider", provider], ["Issuer", settingText(settings, "issuerUrl")], ["Credential", credentialReference(node, settingText(settings, "secretRef"))]]
    : selected === "mfa" ? [["MFA policy", mfa]]
    : selected === "groups" ? [["Declared groups", groups.join(", ")], ["Provider claim", groupClaim]]
    : [["Store", storeLabel], ["Provider", provider], ["MFA policy", mfa]];
  return <div className="service-split">
    <RelationDiagram label="Sign-in flow" nodes={nodes} edges={edges} selected={selected} onSelect={setSelected} />
    <section className="service-pane">
      <h3>{nodes.find(({ id }) => id === selected)?.label}</h3>
      <ServiceFacts entries={entries} />
    </section>
  </div>;
}

export function AuthSettings({ settings, edit, changeSettings, node }: ServiceProps) {
  const store = settingText(settings, "store") || "cognito";
  const provider = settingText(settings, "provider") || (store === "builtin" ? "oidc" : "email");
  const currentSecret = settingText(settings, "secretRef");
  const secretOptions = linkedChoices(node, "Secret");
  const hasGraphSecret = isId(currentSecret.toLowerCase());
  const unresolvedSecret = hasGraphSecret && !secretOptions.some(({ value }) => value === currentSecret);
  const update = (key: string, value: NodeSettings[string]) => changeSettings({ ...settings, [key]: value });
  if (!edit) return <section className="service-pane">
    <h3>Saved sign-in settings</h3>
    <ServiceFacts entries={[["Store", settingText(settings, "store")], ["Provider", providerNames[settingText(settings, "provider")]],
      ["Provider client ID", settingText(settings, "clientId")], ["Credential reference", credentialReference(node, currentSecret)],
      ["Groups", settingList(settings, "groups").join(", ")], ["Groups claim", settingText(settings, "groupsClaim")]]} />
    {unresolvedSecret && <p className="service-notice">The saved Secret is unresolved in this graph.</p>}
  </section>;
  return <section className="service-pane">
    <h3>Sign-in settings</h3>
    <ChoiceField label="Identity store" value={store}
      options={[{ value: "cognito", label: "Cognito" }, { value: "builtin", label: "Built-in sessions" }]}
      change={(next) => {
        const updated: NodeSettings = { ...changeAuthProvider(settings, next === "builtin" ? "oidc" : provider), store: next };
        if (next === "builtin") {
          delete updated.mfa;
          delete updated.groups;
          delete updated.metadataUrl;
        } else delete updated.groupsClaim;
        changeSettings(updated);
      }} />
    <ChoiceField label="Sign-in provider" value={provider}
      options={authProviders.filter((value) => store !== "builtin" || value === "oidc")
        .map((value) => ({ value, label: providerNames[value] }))}
      change={(next) => changeSettings(changeAuthProvider(settings, next))} />
    {provider === "oidc" && <TextField label="OIDC issuer URL" type="url" value={settingText(settings, "issuerUrl")}
      change={(value) => update("issuerUrl", value)} />}
    {provider === "saml" && <TextField label="SAML metadata URL" type="url" value={settingText(settings, "metadataUrl")}
      change={(value) => update("metadataUrl", value)} />}
    {provider !== "email" && provider !== "saml" && <>
      <TextField label="Provider client ID" value={settingText(settings, "clientId")} change={(value) => update("clientId", value)} />
      {(secretOptions.length > 0 || hasGraphSecret) && <ChoiceField label="Linked Secret" value={hasGraphSecret ? currentSecret : ""}
        options={[{ value: "", label: "None" },
          ...(unresolvedSecret ? [{ value: currentSecret, label: "Unresolved Secret" }] : []), ...secretOptions]}
        change={(value) => update("secretRef", value)} />}
      <TextField label="Secrets Manager ARN" value={hasGraphSecret ? "" : currentSecret}
        placeholder="Or use an existing Secret ARN" change={(value) => update("secretRef", value)} />
      {currentSecret && !hasGraphSecret && !isSecretArn(currentSecret) && <p className="service-notice">Enter a Secrets Manager ARN.</p>}
    </>}
    {store === "cognito" ? <>
      <ChoiceField label="Multi-factor authentication" value={settingText(settings, "mfa") || "off"}
        options={["off", "optional", "required"]} change={(value) => update("mfa", value)} />
      <ListField label="User pool groups" items={settingList(settings, "groups")} change={(value) => update("groups", value)} />
    </> : <TextField label="Provider groups claim" value={settingText(settings, "groupsClaim")}
      change={(value) => update("groupsClaim", value)} />}
  </section>;
}

function linkedChoices(node: ServiceProps["node"], expectedType?: string) {
  return [...new Map([...node.inputs, ...node.outputs]
    .filter(({ type }) => !expectedType || type.split(" · ")[0] === expectedType)
    .map(({ id, name }) => [id, { value: id, label: name }])).values()];
}

function linkedName(node: ServiceProps["node"], reference: string, expectedType?: string) {
  return [...node.inputs, ...node.outputs].find(({ id, type }) =>
    id === reference && (!expectedType || type.split(" · ")[0] === expectedType))?.name;
}

export function AgentCapabilities({ node, settings }: ServiceProps) {
  const [selected, setSelected] = useState("agent");
  const model = settingText(settings, "model");
  const tools = settingList(settings, "tools");
  const knowledge = settingList(settings, "knowledge");
  const approvals = settingList(settings, "approvals");
  const nodes = [
    { id: "model", label: model || "Model", detail: model ? "Saved model" : "Model not recorded" },
    { id: "agent", label: node.name, detail: "Agent" },
    ...tools.map((ref) => ({
      id: `tool:${ref}`, label: linkedName(node, ref) ?? ref,
      detail: [linkedName(node, ref) ? "Linked tool" : "Unresolved tool", approvals.includes(ref) ? "Approval required" : ""]
        .filter(Boolean).join(" · "),
    })),
    ...knowledge.map((ref) => ({
      id: `knowledge:${ref}`, label: linkedName(node, ref, "KnowledgeBase") ?? ref,
      detail: linkedName(node, ref, "KnowledgeBase") ? "Linked knowledge" : "Unresolved knowledge reference",
    })),
  ];
  const edges = [
    { from: "model", to: "agent" },
    ...tools.map((ref) => ({ from: "agent", to: `tool:${ref}`, label: approvals.includes(ref) ? "Approval" : "Tool" })),
    ...knowledge.map((ref) => ({ from: "agent", to: `knowledge:${ref}`, label: "Knowledge" })),
  ];
  const item = nodes.find(({ id }) => id === selected);
  return <div className="service-split">
    <RelationDiagram label="Agent capabilities" nodes={nodes} edges={edges} selected={selected} onSelect={setSelected} />
    <section className="service-pane">
      <h3>{item?.label ?? node.name}</h3>
      <ServiceFacts entries={[["Status", item?.detail], ["Approval", selected.startsWith("tool:")
        ? approvals.includes(selected.slice(5)) ? "Required" : "No approval rule recorded"
        : `${approvals.length} tool rules`]]} />
    </section>
  </div>;
}

export function AgentSettings({ node, settings, edit, changeSettings }: ServiceProps) {
  const tools = settingList(settings, "tools");
  const knowledge = settingList(settings, "knowledge");
  const approvals = settingList(settings, "approvals");
  const unresolved = [...new Set([...tools.filter((ref) => !linkedName(node, ref)),
    ...knowledge.filter((ref) => !linkedName(node, ref, "KnowledgeBase"))])];
  const toolChoices = linkedChoices(node).filter(({ value }) => !tools.includes(value));
  const knowledgeChoices = linkedChoices(node, "KnowledgeBase").filter(({ value }) => !knowledge.includes(value));
  return <section className="service-pane">
    <h3>Model and prompt</h3>
    {edit ? <>
      <TextField label="Model ID" value={settingText(settings, "model")} change={(value) => changeSettings({ ...settings, model: value })} />
      <TextField label="System prompt" value={settingText(settings, "prompt")} multiline limit={8_000}
        change={(value) => changeSettings({ ...settings, prompt: value })} />
      <ListField label="Tool references" items={tools} change={(value) => changeSettings({
        ...settings, tools: value, approvals: approvals.filter((ref) => value.includes(ref)),
      })} />
      {toolChoices.length > 0 && <ChoiceField label="Add linked tool" value=""
        options={[{ value: "", label: "Choose a linked node" }, ...toolChoices]}
        change={(value) => { if (value) changeSettings({ ...settings, tools: [...tools, value] }); }} />}
      <ListField label="Knowledge references" items={knowledge} change={(value) => changeSettings({ ...settings, knowledge: value })} />
      {knowledgeChoices.length > 0 && <ChoiceField label="Add linked knowledge source" value=""
        options={[{ value: "", label: "Choose a KnowledgeBase" }, ...knowledgeChoices]}
        change={(value) => { if (value) changeSettings({ ...settings, knowledge: [...knowledge, value] }); }} />}
      {tools.length > 0 && <fieldset><legend>Tool approval</legend>
        {tools.map((ref) => <FlagField key={ref} label={linkedName(node, ref) ?? ref}
          checked={approvals.includes(ref)} change={(checked) => changeSettings({
            ...settings, approvals: checked ? [...approvals, ref] : approvals.filter((item) => item !== ref),
          })} />)}
      </fieldset>}
    </> : <>
      <ServiceFacts entries={[["Model", settingText(settings, "model")],
        ["Tools", tools.map((ref) => linkedName(node, ref) ?? ref).join(", ")],
        ["Knowledge", knowledge.map((ref) => linkedName(node, ref, "KnowledgeBase") ?? ref).join(", ")],
        ["Approval rules", approvals.map((ref) => linkedName(node, ref) ?? ref).join(", ")]]} />
      <pre className="service-code">{settingText(settings, "prompt") || "No saved prompt."}</pre>
    </>}
    {unresolved.length > 0 && <p className="service-notice">Unresolved in this graph · {unresolved.join(", ")}</p>}
  </section>;
}

export function RetrievalFlow({ node, settings }: ServiceProps) {
  const [selected, setSelected] = useState("index");
  const source = settingText(settings, "source");
  const index = settingText(settings, "index");
  const chunking = settingText(settings, "chunking");
  const linkedIndex = linkedName(node, index, "S3 vector index");
  const nodes = [
    { id: "source", label: source || "Document source", detail: source ? "Saved source" : "Unresolved" },
    ...(chunking === "none" ? [] : [{ id: "chunk", label: "Chunk", detail: chunking || "Strategy unavailable" }]),
    { id: "embed", label: "Embed" },
    { id: "index", label: linkedIndex || index || "Vector index", detail: linkedIndex ? "Linked" : "Unresolved in this graph" },
    { id: "results", label: "Retrieved chunks" },
  ];
  const edges = nodes.slice(1).map(({ id }, index) => ({ from: nodes[index].id, to: id }));
  const item = nodes.find(({ id }) => id === selected);
  return <div className="service-split">
    <RelationDiagram label="Knowledge retrieval flow" nodes={nodes} edges={edges} selected={selected} onSelect={setSelected} />
    <section className="service-pane">
      <h3>{item?.label ?? "Retrieval"}</h3>
      {item?.detail && <p className="service-muted">{item.detail}</p>}
      <p className="service-muted">Ingestion status unavailable. No run records are available in this view.</p>
      <table className="service-table">
        <caption>Sample retrieval results</caption>
        <thead><tr><th scope="col">Source</th><th scope="col">Chunk</th></tr></thead>
        <tbody><tr><td>setup.md</td><td>Connect a workspace to begin.</td></tr></tbody>
      </table>
    </section>
  </div>;
}

export function KnowledgeSettings({ node, settings, edit, changeSettings }: ServiceProps) {
  const sourceType = settingText(settings, "sourceType") || "workspace";
  const index = settingText(settings, "index");
  const indexes = linkedChoices(node, "S3 vector index");
  const linkedIndex = indexes.find(({ value }) => value === index);
  const update = (key: string, value: string) => changeSettings({ ...settings, [key]: value });
  return <section className="service-pane">
    <h3>Retrieval settings</h3>
    {edit ? <>
      <ChoiceField label="Document source type" value={sourceType} options={[{ value: "workspace", label: "Workspace folder" }, "s3"]}
        change={(value) => changeSettings({ ...settings, sourceType: value, source: "" })} />
      <TextField label="Document source" value={settingText(settings, "source")}
        placeholder={sourceType === "s3" ? "s3://bucket/prefix" : "docs/reference"} change={(value) => update("source", value)} />
      <ChoiceField label="Chunking strategy" value={settingText(settings, "chunking") || "semantic"}
        options={["semantic", "fixed", "none"]} change={(value) => update("chunking", value)} />
      {indexes.length > 0 && <ChoiceField label="Linked vector index" value={linkedIndex?.value ?? ""}
        options={[{ value: "", label: "None" }, ...indexes]} change={(value) => update("index", value)} />}
      <TextField label="Vector index reference" value={linkedIndex ? "" : index}
        placeholder="Or enter an external index reference" change={(value) => update("index", value)} />
    </> : <ServiceFacts entries={[["Source", settingText(settings, "source")],
      ["Chunking", settingText(settings, "chunking")], ["Index", linkedIndex?.label ?? index]]} />}
    {index && !linkedIndex && <p className="service-notice">Index reference is unresolved in this graph.</p>}
  </section>;
}
