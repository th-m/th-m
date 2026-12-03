import { isMap, isScalar, parseDocument } from "yaml";
import type { YAMLMap } from "yaml";
import { durableSettings, isDurableConfigProperty } from "./durable-config.ts";
import type { DurableConfig } from "./durable-config.ts";

type TemplateTarget = {
  doc: ReturnType<typeof parseDocument>;
  resource: YAMLMap;
  properties?: YAMLMap;
  config?: YAMLMap;
};

function linkedFunction(body: string, logicalId: string): TemplateTarget | string {
  if (!body.trim() || !logicalId) return "Choose a Lambda function in the owning stack to stage DurableConfig.";
  try {
    const doc = parseDocument(body, { version: "1.1", schema: "core", uniqueKeys: true });
    if (doc.errors.length || !isMap(doc.contents)) return "Resolve the stack template syntax before staging DurableConfig.";
    const resources = doc.contents.get("Resources", true);
    const resource = isMap(resources) && resources.get(logicalId, true);
    if (!isMap(resource) || resource.get("Type") !== "AWS::Lambda::Function") {
      return "Choose an AWS::Lambda::Function resource in the owning stack.";
    }
    const properties = resource.get("Properties", true);
    if (properties !== undefined && (!isMap(properties) || properties.tag)) {
      return "Edit the linked Lambda’s dynamic Properties directly in the stack template.";
    }
    const config = properties?.get("DurableConfig", true);
    if (config !== undefined && (!isMap(config) || config.tag || config.items.some(({ key, value }) =>
      !isScalar(key) || typeof key.value !== "string" || !isDurableConfigProperty(key.value)
      || !isScalar(value) || Boolean(value.tag)))) {
      return "Edit the linked Lambda’s dynamic or unsupported DurableConfig directly in the stack template.";
    }
    return { doc, resource, properties, config };
  } catch {
    return "The linked Lambda function could not be read from the template.";
  }
}

export function describeDurableTemplate(body: string, logicalId: string): {
  issue?: string;
  configuration?: DurableConfig;
  eventFunction?: boolean;
  hasFunctionName?: boolean;
} {
  const target = linkedFunction(body, logicalId);
  if (typeof target === "string") return { issue: target };
  const values = target.config && Object.fromEntries(target.config.items.map(({ key, value }) =>
    [isScalar(key) ? key.value : undefined, isScalar(value) ? value.value : undefined]));
  return {
    eventFunction: !target.config,
    configuration: values ? durableSettings(values) : undefined,
    hasFunctionName: Boolean(target.properties?.has("FunctionName")),
  };
}

export function stageDurableTemplate(body: string, logicalId: string, configuration: DurableConfig): string {
  const safeConfiguration = durableSettings(configuration);
  if (!safeConfiguration) throw new Error("Check the durable execution settings.");
  const target = linkedFunction(body, logicalId);
  if (typeof target === "string") throw new Error(target);
  const { doc, resource } = target;
  const properties = target.properties ?? doc.createNode({});
  const config = target.config ?? doc.createNode({});
  for (const key of ["ExecutionTimeout", "RetentionPeriodInDays", "KMSKeyArn"] as const) {
    const value = safeConfiguration[key];
    if (value === undefined) config.delete(key);
    else config.set(key, value);
  }
  if (!target.config) properties.set("DurableConfig", config);
  if (!target.properties) resource.set("Properties", properties);
  if (body.trimStart().startsWith("{")) {
    try {
      JSON.parse(body);
      return JSON.stringify(doc.toJS({ maxAliasCount: 0 }), null, 2) + "\n";
    } catch {
      // YAML can also start with a flow mapping.
    }
  }
  return doc.toString();
}
