import { isAlias, isMap, isScalar, isSeq, LineCounter, parseDocument } from "yaml";
import { durablePropertyError, isDurableConfigProperty } from "./durable-config.ts";

export type TemplateDiagnostic = { line: number; column: number; offset: number; message: string; severity: "error" | "warning" };
export type TemplateDecl = { id: string; type?: string; line: number };
export type TemplateEdge = { from: string; to: string; label: "Ref" | "GetAtt" | "DependsOn" };
export type TemplateInspection = {
  resources: TemplateDecl[];
  parameters: TemplateDecl[];
  outputs: TemplateDecl[];
  edges: TemplateEdge[];
  diagnostics: TemplateDiagnostic[];
};

const pseudoParameters = new Set(["AWS::AccountId", "AWS::NotificationARNs", "AWS::NoValue", "AWS::Partition",
  "AWS::Region", "AWS::StackId", "AWS::StackName", "AWS::URLSuffix"]);
const secretFields = /^(?:accesskeyid|apikey|clientsecret|masteruserpassword|password|privatekey|secretaccesskey|secretstring|token)$/i;
const dynamicSecret = /^\{\{resolve:(?:secretsmanager|ssm-secure):[^}]+\}\}$/;
const shortTags = new Set(["!Ref", "!GetAtt", "!And", "!Base64", "!Cidr", "!Condition", "!Equals", "!FindInMap",
  "!ForEach", "!GetAZs", "!If", "!ImportValue", "!Join", "!Length", "!Not", "!Or", "!Select", "!Split", "!Sub",
  "!ToJsonString", "!Transform"]);

function shortString(node: unknown): string | undefined {
  return isScalar(node) && typeof node.value === "string" ? node.value : undefined;
}

function nodeOffset(node: unknown): number {
  return (isMap(node) || isSeq(node) || isScalar(node) || isAlias(node)) ? node.range?.[0] ?? 0 : 0;
}

function reference(node: unknown, kind: TemplateEdge["label"]): string | undefined {
  if (kind === "GetAtt") {
    if (isSeq(node) && node.items.length === 2 && shortString(node.items[1])) return shortString(node.items[0]);
    const text = shortString(node);
    const dot = text?.indexOf(".");
    return text && dot !== undefined && dot > 0 && dot < text.length - 1 ? text.slice(0, dot) : undefined;
  }
  return shortString(node);
}

export function inspectTemplate(body: string): TemplateInspection {
  const result: TemplateInspection = { resources: [], parameters: [], outputs: [], edges: [], diagnostics: [] };
  if (!body.trim()) return result;
  const lineCounter = new LineCounter();

  function addDiagnostic(message: string, offset: number, severity: TemplateDiagnostic["severity"] = "error") {
    if (result.diagnostics.length >= 100) return;
    const pos = lineCounter.linePos(Math.max(0, offset));
    result.diagnostics.push({ line: pos.line || 1, column: pos.col || 1, offset, message, severity });
  }
  if (body.length > 256_000) {
    addDiagnostic("Template exceeds the editor size limit.", 0);
    return result;
  }

  try {
    const doc = parseDocument(body, { lineCounter, version: "1.1", schema: "core", uniqueKeys: true });
    for (const error of doc.errors) addDiagnostic(error.message.split("\n")[0], error.pos[0]);
    for (const warning of doc.warnings) {
      const tag = warning.message.match(/Unresolved tag:\s*(\S+)/)?.[1];
      if (!tag || !shortTags.has(tag)) addDiagnostic(warning.message.split("\n")[0], warning.pos[0], "warning");
    }
    if (doc.errors.length) return result;
    if (!isMap(doc.contents)) {
      addDiagnostic("A CloudFormation template must be a map.", nodeOffset(doc.contents));
      return result;
    }
    const resources = doc.contents.get("Resources", true);
    const parameters = doc.contents.get("Parameters", true);
    const outputs = doc.contents.get("Outputs", true);
    if (!isMap(resources) || !resources.items.length) {
      addDiagnostic("Add a Resources map containing at least one resource.", nodeOffset(resources));
    }

    function validateDurableProperties(properties: unknown) {
      if (!isMap(properties)) return;
      const config = properties.get("DurableConfig", true);
      if (config === undefined || isAlias(config) || (isMap(config) || isSeq(config) || isScalar(config)) && config.tag) return;
      if (!isMap(config)) {
        addDiagnostic("DurableConfig must describe the Lambda execution settings.", nodeOffset(config));
        return;
      }
      const intrinsic = config.items.length === 1 && shortString(config.items[0].key);
      if (typeof intrinsic === "string" && (intrinsic === "Ref" || intrinsic.startsWith("Fn::"))) return;
      if (!config.has("ExecutionTimeout")) {
        addDiagnostic("DurableConfig requires ExecutionTimeout.", nodeOffset(config));
      }
      for (const { key, value } of config.items) {
        const name = shortString(key);
        if (!name || !isDurableConfigProperty(name)) {
          addDiagnostic("DurableConfig contains an unsupported property.", nodeOffset(key));
          continue;
        }
        if (isAlias(value) || (isMap(value) || isSeq(value) || isScalar(value)) && value.tag) continue;
        if (isMap(value) && value.items.length === 1) {
          const functionName = shortString(value.items[0].key);
          if (functionName === "Ref" || functionName?.startsWith("Fn::")) continue;
        }
        if (name === "KMSKeyArn" && shortString(value) === "") continue;
        const issue = durablePropertyError(name, isScalar(value) ? value.value : value);
        if (issue) addDiagnostic(issue, nodeOffset(value));
      }
    }

    function readDefinitions(section: unknown, named: string): TemplateDecl[] {
      if (section === undefined) return [];
      if (!isMap(section)) {
        addDiagnostic(`${named} must be a map.`, nodeOffset(section));
        return [];
      }
      const declarations: TemplateDecl[] = [];
      for (const { key, value } of section.items) {
        const id = shortString(key);
        if (!id || !/^[A-Za-z][A-Za-z0-9]{0,254}$/.test(id)) {
          addDiagnostic(`${named} entries require an alphanumeric logical ID.`, nodeOffset(key));
          continue;
        }
        if (!isMap(value)) {
          addDiagnostic(`${named} entry ${id} must be a map.`, nodeOffset(key));
          continue;
        }
        const type = shortString(value.get("Type", true));
        const line = lineCounter.linePos(nodeOffset(key)).line || 1;
        if (named === "Resources" && (!type || !/^(?:Custom::[A-Za-z0-9_@-]+|[A-Za-z0-9]+::[A-Za-z0-9]+::[A-Za-z0-9]+)$/.test(type))) {
          addDiagnostic(`${id} needs a valid resource Type, such as AWS::S3::Bucket or Custom::Resource.`, nodeOffset(key));
        }
        if (named === "Resources" && type === "AWS::Lambda::Function") validateDurableProperties(value.get("Properties", true));
        if (named === "Parameters") {
          if (!type) addDiagnostic(`${id} needs a parameter Type.`, nodeOffset(key));
          const noEcho = value.get("NoEcho", true);
          const fallback = value.get("Default", true);
          if (isScalar(noEcho) && String(noEcho.value).toLowerCase() === "true"
            && isScalar(fallback) && String(fallback.value ?? "").trim()) {
            addDiagnostic(`Remove the plaintext default from NoEcho parameter ${id}.`, nodeOffset(fallback));
          }
        }
        if (named === "Outputs" && !value.has("Value")) addDiagnostic(`${id} needs an output Value.`, nodeOffset(key));
        declarations.push({ id, type, line });
      }
      return declarations;
    }

    result.resources = readDefinitions(resources, "Resources");
    result.parameters = readDefinitions(parameters, "Parameters");
    result.outputs = readDefinitions(outputs, "Outputs");
    const resourceIds = new Set(result.resources.map(item => item.id));
    const parameterIds = new Set(result.parameters.map(item => item.id));

    for (const name of parameterIds) {
      if (resourceIds.has(name)) addDiagnostic(`${name} names both a resource and a parameter.`, 0);
    }

    const seenEdges = new Set<string>();
    function addReference(owner: string | null, kind: TemplateEdge["label"], targetNode: unknown, at: unknown) {
      const target = reference(targetNode, kind);
      if (!target) {
        addDiagnostic(`Could not resolve a static ${kind} dependency.`, nodeOffset(at), kind === "DependsOn" ? "error" : "warning");
        return;
      }
      if (kind === "Ref" && (parameterIds.has(target) || pseudoParameters.has(target))) return;
      if (!resourceIds.has(target) || owner === target) {
        addDiagnostic(owner === target ? `${owner} references itself via ${kind}.` : `${kind} refers to unknown resource ${target}.`, nodeOffset(at));
        return;
      }
      if (!owner || !resourceIds.has(owner)) return;
      const key = `${owner}/${target}/${kind}`;
      if (seenEdges.has(key)) return;
      seenEdges.add(key);
      result.edges.push({ from: owner, to: target, label: kind });
    }

    let visited = 0;
    function visit(value: unknown, owner: string | null, depth = 0) {
      if (++visited > 25_000 || depth > 100) {
        if (visited === 25_001 || depth === 101) {
          addDiagnostic("Template is too complex for a complete dependency view.", nodeOffset(value));
        }
        return;
      }
      if (isAlias(value)) {
        addDiagnostic("YAML aliases cannot be represented as static dependencies.", nodeOffset(value), "warning");
        return;
      }
      if (isMap(value) || isSeq(value) || isScalar(value)) {
        if (value.tag === "!Ref" || value.tag === "!GetAtt") {
          addReference(owner, value.tag === "!Ref" ? "Ref" : "GetAtt", value, value);
          return;
        }
      }
      if (isSeq(value)) {
        for (const item of value.items) visit(item, owner, depth + 1);
        return;
      }
      if (isMap(value)) {
        for (const item of value.items) {
          const key = shortString(item.key);
          const literal = shortString(item.value)?.trim();
          if (key && secretFields.test(key.replace(/[-_]/g, "")) && literal && isScalar(item.value)
            && !shortTags.has(item.value.tag ?? "") && !dynamicSecret.test(literal)) {
            addDiagnostic(`Use a secret reference for ${key}.`, nodeOffset(item.value));
          }
          if (value.items.length === 1 && (key === "Ref" || key === "Fn::GetAtt")) {
            addReference(owner, key === "Ref" ? "Ref" : "GetAtt", item.value, item.key);
          } else {
            visit(item.value, owner, depth + 1);
          }
        }
      }
    }

    if (isMap(resources)) {
      for (const { key, value } of resources.items) {
        const owner = shortString(key);
        if (!owner || !isMap(value)) continue;
        const dependsOn = value.get("DependsOn", true);
        if (isSeq(dependsOn)) {
          for (const item of dependsOn.items) addReference(owner, "DependsOn", item, item);
        } else if (dependsOn !== undefined) {
          addReference(owner, "DependsOn", dependsOn, dependsOn);
        }
        visit(value, owner);
      }
    }
    if (isMap(outputs)) {
      for (const pair of outputs.items) visit(pair.value, null);
    }
    const adjacency = new Map<string, string[]>();
    for (const edge of result.edges) adjacency.set(edge.from, [...(adjacency.get(edge.from) ?? []), edge.to]);
    const active = new Set<string>();
    const finished = new Set<string>();
    function detectCycle(resource: string): boolean {
      if (active.has(resource)) return true;
      if (finished.has(resource)) return false;
      active.add(resource);
      const cyclic = (adjacency.get(resource) ?? []).some(detectCycle);
      active.delete(resource);
      finished.add(resource);
      return cyclic;
    }
    if (result.resources.some(resource => detectCycle(resource.id))) {
      addDiagnostic("The statically resolved resource dependencies contain a cycle.", nodeOffset(resources));
    }
  } catch {
    addDiagnostic("Template syntax could not be analyzed.", 0);
  }
  return result;
}

export function validateTemplate(body: string): string | undefined {
  if (!body.trim()) return "Enter a CloudFormation template before saving.";
  const diagnostic = inspectTemplate(body).diagnostics.find(item => item.severity === "error");
  if (diagnostic) return `Line ${diagnostic.line}: ${diagnostic.message}`;
}
