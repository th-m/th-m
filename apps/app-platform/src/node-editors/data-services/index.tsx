import { useState } from "react";
import type { ComponentType } from "react";
import type { NodeEditorProps } from "../contract";
import { EditorTabs } from "../ui";
import { AgentCapabilities, AgentSettings, AuthSettings, KnowledgeSettings, RetrievalFlow, SignInFlow } from "./application";
import { AppSettingEditor, EmailEditor, SecretBindings, SecretSettings } from "./configuration";
import type { ServiceProps } from "./controls";
import { isDataServiceKind } from "./settings";
import type { DataServiceKind } from "./settings";
import { BucketObjects, BucketSettings, KeyDesign, KeySettings, VectorFlow, VectorSettings } from "./storage";
import "./style.css";

export { validateDataServices } from "./settings";

type DesignViews = {
  primary: { label: string; View: ComponentType<ServiceProps> };
  secondary?: { label: string; View: ComponentType<ServiceProps> };
};

const views: Record<DataServiceKind, DesignViews> = {
  KVStore: { primary: { label: "Key design", View: KeyDesign }, secondary: { label: "Settings", View: KeySettings } },
  FileBucket: { primary: { label: "Objects", View: BucketObjects }, secondary: { label: "Settings", View: BucketSettings } },
  "S3 vector index": { primary: { label: "Index flow", View: VectorFlow }, secondary: { label: "Settings", View: VectorSettings } },
  Auth: { primary: { label: "Sign-in flow", View: SignInFlow }, secondary: { label: "Settings", View: AuthSettings } },
  Agent: { primary: { label: "Capabilities", View: AgentCapabilities }, secondary: { label: "Prompt and settings", View: AgentSettings } },
  KnowledgeBase: { primary: { label: "Retrieval flow", View: RetrievalFlow }, secondary: { label: "Sources and settings", View: KnowledgeSettings } },
  EmailClient: { primary: { label: "Message preview", View: EmailEditor } },
  AppSetting: { primary: { label: "Value summary", View: AppSettingEditor } },
  Secret: { primary: { label: "Bindings", View: SecretBindings }, secondary: { label: "Reference settings", View: SecretSettings } },
};

function ServiceViews({ definition, ...props }: ServiceProps & { definition: DesignViews }) {
  const [active, setActive] = useState(definition.primary.label);
  const { primary, secondary } = definition;
  return <section className="data-service-editor">
    {secondary && <EditorTabs tabs={[primary.label, secondary.label]} active={active} onChange={setActive} />}
    <div hidden={active !== primary.label}><primary.View {...props} /></div>
    {secondary && <div hidden={active !== secondary.label}><secondary.View {...props} /></div>}
  </section>;
}

export function DataServicesEditor({ kind, ...props }: NodeEditorProps) {
  return isDataServiceKind(kind)
    ? <ServiceViews {...props} key={`${kind}:${props.node.id}`} definition={views[kind]} />
    : null;
}
