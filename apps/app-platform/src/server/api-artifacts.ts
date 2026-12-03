import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";
import { isId } from "../draft-data.ts";
import {
  isApiArtifactDigest, isApiArtifactId, sampleApiArtifactId, type ApiArtifactDetail, type ApiArtifactScope,
  type ApiArtifactSummary, type ApiJson, type ApiObject, type ApiOperation,
} from "../node-editors/apps/api-data.ts";

const maxArtifactBytes = 512 * 1024;
const maxRegistryBytes = 64 * 1024;
const methods = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];
const samplePath = "apps/app-platform/fixtures/api/sample-directory.openapi.yaml";
const sample = {
  file: fileURLToPath(new URL("../../fixtures/api/sample-directory.openapi.yaml", import.meta.url)),
  artifact: {
    id: sampleApiArtifactId,
    label: "Sample Directory",
    sample: true,
    repository: "th-m/th-m",
    revision: "sample-v1",
    path: samplePath,
    sha256: "4ae5eef6cc63ecc3d8a77e2f667e46788b16784d122fd630bab16a590ec59759",
  },
};

type RegistryEntry = { scope: ApiArtifactScope; file: string; artifact: ApiArtifactSummary };

export class ApiArtifactError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "ApiArtifactError";
  }
}

function invalid(message: string): never {
  throw new ApiArtifactError(422, message);
}

function asObject(value: unknown): ApiObject | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as ApiObject : undefined;
}

function object(value: unknown, message: string): ApiObject {
  return asObject(value) ?? invalid(message);
}

function boundedString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength && !/[\u0000-\u001f\u007f]/u.test(value);
}

function hash(bytes: string | Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function readLocalFile(file: string, maxBytes: number, message: string): Promise<Buffer> {
  try {
    const handle = await open(file, constants.O_RDONLY | constants.O_NONBLOCK);
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > maxBytes) throw new Error("Invalid file");
      const bytes = Buffer.allocUnsafe(stat.size + 1);
      let offset = 0;
      while (offset < bytes.length) {
        const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
        if (!bytesRead) break;
        offset += bytesRead;
      }
      if (offset !== stat.size) throw new Error("File size changed");
      return bytes.subarray(0, offset);
    } finally {
      await handle.close();
    }
  } catch {
    throw new ApiArtifactError(503, message);
  }
}

function parseDirectory(value: unknown): RegistryEntry[] {
  const invalidRegistry = () => new ApiArtifactError(503, "The server's API artifact registry is invalid.");
  if (!Array.isArray(value) || value.length > 32) throw invalidRegistry();
  const scopes = new Set<string>();
  return value.map((row) => {
    const { id, label, tenant, project, environment, file, repository, revision, path, sha256 } = asObject(row) ?? {};
    if (
      !isApiArtifactId(id) || id === sampleApiArtifactId || !boundedString(label, 120) ||
      !boundedString(tenant, 128) || !isId(project) || !boundedString(environment, 128) ||
      !boundedString(file, 4096) || !isAbsolute(file) ||
      typeof repository !== "string" || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository) ||
      typeof revision !== "string" || !/^[0-9a-f]{40}$/.test(revision) ||
      !boundedString(path, 1024) || isAbsolute(path) || path.split("/").some((part) => !part || part === "." || part === "..") ||
      !isApiArtifactDigest(sha256)
    ) throw invalidRegistry();
    const scope = { tenant, project, environment };
    const key = JSON.stringify([tenant, project, environment, id]);
    if (scopes.has(key)) throw invalidRegistry();
    scopes.add(key);
    return { scope, file, artifact: { id, label, sample: false, repository, revision, path, sha256 } };
  });
}

async function readDirectory(location: string | undefined): Promise<RegistryEntry[]> {
  if (!location) return [];
  if (!isAbsolute(location)) throw new ApiArtifactError(503, "The API artifact registry requires an absolute path.");
  const bytes = await readLocalFile(location, maxRegistryBytes, "The server's API artifact registry could not be read.");
  let document: unknown;
  try {
    document = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new ApiArtifactError(503, "The server's API artifact registry is invalid.");
  }
  return parseDirectory(document);
}

export function createApiArtifactHandler({
  env = process.env,
  assertScope,
}: {
  env?: Record<string, string | undefined>;
  assertScope?: (scope: ApiArtifactScope) => Promise<unknown>;
}) {
  return async (scope: ApiArtifactScope, artifactId?: string): Promise<ApiArtifactSummary[] | ApiArtifactDetail> => {
    if (!isId(scope.project) || ![scope.tenant, scope.environment].every((value) => boundedString(value, 128))) {
      throw new ApiArtifactError(400, "A tenant, project, and environment are required.");
    }
    if (artifactId !== undefined && !isApiArtifactId(artifactId)) {
      throw new ApiArtifactError(400, "Choose an approved API artifact.");
    }
    if (!assertScope) throw new ApiArtifactError(503, "API artifact scope validation is unavailable.");
    await assertScope(scope);
    const entries = (await readDirectory(env.APP_PLATFORM_API_ARTIFACTS_FILE)).filter((entry) =>
      entry.scope.tenant === scope.tenant && entry.scope.project === scope.project && entry.scope.environment === scope.environment
    );
    const available = [sample, ...entries];
    if (artifactId === undefined) return available.map(({ artifact }) => artifact);
    const entry = available.find(({ artifact }) => artifact.id === artifactId);
    if (!entry) throw new ApiArtifactError(404, "That API artifact is unavailable for this environment.");
    const bytes = await readLocalFile(entry.file, maxArtifactBytes, "The approved API artifact could not be read.");
    if (hash(bytes) !== entry.artifact.sha256) {
      throw new ApiArtifactError(409, "The API artifact bytes do not match the approved digest.");
    }
    return parseApiArtifact(bytes, entry.artifact);
  };
}

function inspectJson(root: unknown): ApiObject {
  let count = 0;
  function inspect(value: unknown, depth: number) {
    count++;
    if (count > 30_000 || depth > 48) invalid("The API artifact exceeds the supported document complexity.");
    if (value === null || typeof value === "string" || typeof value === "boolean") return;
    if (typeof value === "number" && Number.isFinite(value)) return;
    if (Array.isArray(value)) {
      for (const item of value) inspect(item, depth + 1);
      return;
    }
    if (typeof value !== "object" || value === undefined) invalid("The API artifact must contain JSON-compatible values.");
    for (const [key, item] of Object.entries(value)) {
      if (["__proto__", "constructor", "prototype"].includes(key)) invalid("The API artifact contains an unsupported mapping key.");
      inspect(item, depth + 1);
    }
  }
  inspect(root, 0);
  return object(root, "The API artifact must be an OpenAPI object.");
}

function resolveReference(root: ApiObject, reference: ApiJson): ApiJson {
  if (typeof reference !== "string" || !reference.startsWith("#/")) {
    invalid("The API artifact uses a reference outside its local document.");
  }
  let pointer: string;
  try {
    pointer = decodeURIComponent(reference.slice(2));
  } catch {
    return invalid("The API artifact has an invalid reference.");
  }
  let current: ApiJson = root;
  for (const token of pointer.split("/")) {
    if (/~(?![01])/.test(token)) invalid("The API artifact has an invalid reference.");
    const key = token.replaceAll("~1", "/").replaceAll("~0", "~");
    if (Array.isArray(current)) {
      if (!/^(0|[1-9]\d*)$/.test(key) || !Object.hasOwn(current, key)) invalid("The API artifact has an unresolved reference.");
      current = current[Number(key)];
    } else {
      const parent = asObject(current);
      if (!parent || !Object.hasOwn(parent, key)) invalid("The API artifact has an unresolved reference.");
      current = parent[key];
    }
  }
  return current;
}

function visitReferences(value: ApiJson, visitor: (reference: ApiJson) => void) {
  if (Array.isArray(value)) {
    for (const item of value) visitReferences(item, visitor);
  } else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (key === "$ref" || key === "operationRef") visitor(item);
      else visitReferences(item, visitor);
    }
  }
}

function canonicalJson(value: ApiJson): string {
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (value !== null && typeof value === "object") {
    return "{" + Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + canonicalJson(value[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}

function fingerprint(root: ApiObject, contract: ApiJson) {
  const references: ApiObject = Object.create(null);
  const pending: ApiJson[] = [];
  visitReferences(contract, (reference) => pending.push(reference));
  for (const reference of pending) {
    if (typeof reference !== "string" || Object.hasOwn(references, reference)) continue;
    const target = resolveReference(root, reference);
    references[reference] = target;
    visitReferences(target, (nested) => pending.push(nested));
  }
  return hash(canonicalJson({ contract, references }));
}

function resolvedObject(root: ApiObject, value: ApiJson, message: string): ApiObject {
  let definition = object(value, message);
  const seen = new Set<ApiJson>();
  while (definition.$ref !== undefined) {
    if (seen.has(definition.$ref) || seen.size === 48) invalid("The API artifact has an unresolved reference chain.");
    seen.add(definition.$ref);
    definition = object(resolveReference(root, definition.$ref), message);
  }
  return definition;
}

function parametersFor(root: ApiObject, path: ApiObject, operation: ApiObject) {
  const parameters = new Map<string, ApiObject>();
  for (const list of [path.parameters, operation.parameters]) {
    if (list === undefined) continue;
    if (!Array.isArray(list)) invalid("API operation parameters must be an array.");
    for (const item of list) {
      const parameter = resolvedObject(root, item, "An API parameter must be an object.");
      if (!boundedString(parameter.name, 512) || !["path", "query", "header", "cookie"].includes(String(parameter.in))) {
        invalid("An API parameter has an invalid name or location.");
      }
      parameters.set(JSON.stringify([parameter.in, parameter.name]), parameter);
    }
  }
  return [...parameters.entries()].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0).map(([, parameter]) => parameter);
}

function securityFor(value: ApiJson | undefined, definitions: ApiObject): Record<string, string[]>[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) invalid("API security requirements must be an array.");
  return value.map((requirement) => {
    const alternatives = object(requirement, "An API security requirement must be an object.");
    return Object.fromEntries(Object.entries(alternatives).map(([key, scopes]) => {
      if (!Object.hasOwn(definitions, key) || !Array.isArray(scopes) || !scopes.every((scope) => typeof scope === "string")) {
        invalid("An API security requirement uses an invalid scheme or scope.");
      }
      return [key, scopes];
    }));
  });
}

export function parseApiArtifact(bytes: Buffer, artifact: ApiArtifactSummary): ApiArtifactDetail {
  if (bytes.length > maxArtifactBytes) invalid("The API artifact exceeds the supported file size.");
  let parsed: unknown;
  try {
    const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const doc = parseDocument(source, { schema: "core", strict: true, uniqueKeys: true });
    if (doc.errors.length || doc.warnings.length) invalid("The API artifact contains invalid or unsupported YAML.");
    parsed = doc.toJS({ maxAliasCount: 0 });
  } catch {
    return invalid("The API artifact contains invalid or unsupported YAML.");
  }
  const root = inspectJson(parsed);
  const { openapi } = root;
  if (typeof openapi !== "string" || !/^3\.0\.\d+$/.test(openapi)) invalid("Only OpenAPI 3.0 artifacts are supported.");
  const info = object(root.info, "The API artifact must declare its title and version.");
  const { title, version } = info;
  if (!boundedString(title, 240) || !boundedString(version, 128)) invalid("The API artifact must declare its title and version.");
  const components = root.components === undefined ? {} : object(root.components, "The API artifact contains invalid components.");
  const schemas = components.schemas === undefined ? {} : object(components.schemas, "The API artifact contains invalid schemas.");
  visitReferences(root, (reference) => { resolveReference(root, reference); });
  const declaredSchemes = components.securitySchemes === undefined ? {} :
    object(components.securitySchemes, "The API artifact contains invalid security schemes.");
  const securitySchemes = Object.fromEntries(Object.entries(declaredSchemes).map(([key, value]) =>
    [key, resolvedObject(root, value, "An API security scheme must be an object.")]
  ));

  const paths = object(root.paths, "The API artifact must declare its operation paths.");
  const operations: ApiOperation[] = [];
  const ids = new Set<string>();
  for (const [path, item] of Object.entries(paths)) {
    if (path.startsWith("x-")) continue;
    if (!path.startsWith("/") || !boundedString(path, 1024)) invalid("The API artifact contains an invalid operation path.");
    const pathItem = resolvedObject(root, item, "The API artifact contains an invalid path item.");
    for (const method of methods) {
      if (!Object.hasOwn(pathItem, method)) continue;
      const operation = object(pathItem[method], "An API operation must be an object.");
      const { operationId } = operation;
      if (!boundedString(operationId, 240) || ids.has(operationId)) invalid("Each API operation must have a distinct operation ID.");
      if (ids.size === 256) invalid("The API artifact exceeds the supported operation count.");
      ids.add(operationId);

      const parameters = parametersFor(root, pathItem, operation);
      const requestBody = operation.requestBody === undefined ? undefined :
        resolvedObject(root, operation.requestBody, "An API request body must be an object.");
      const responses = Object.entries(object(operation.responses, "An API operation must declare its responses."))
        .filter(([status]) => !status.startsWith("x-"))
        .map(([status, response]) => {
          if (!/^(default|[1-5](\d\d|XX))$/.test(status)) invalid("An API response has an invalid status.");
          return { status, definition: resolvedObject(root, response, "An API response must be an object.") };
        }).sort((left, right) => left.status.localeCompare(right.status, "en"));
      if (!responses.length) invalid("An API operation must declare its responses.");
      const security = securityFor(operation.security === undefined ? root.security : operation.security, securitySchemes);
      const requiredSchemes = Object.fromEntries(security.flatMap((alternative) =>
        Object.keys(alternative).map((key) => [key, securitySchemes[key]])
      ));
      operations.push({
        operationId, method: method.toUpperCase(), path,
        summary: typeof operation.summary === "string" ? operation.summary : "",
        parameters, requestBody, responses, security,
        inputFingerprint: fingerprint(root, { path, method, parameters, requestBody: requestBody ?? null, security, requiredSchemes }),
        outputFingerprint: fingerprint(root, Object.fromEntries(responses.map(({ status, definition }) => [status, definition]))),
      });
    }
  }
  return { artifact, openapi, title, version, operations, schemas, securitySchemes };
}
