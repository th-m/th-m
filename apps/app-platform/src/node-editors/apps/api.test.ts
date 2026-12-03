import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApiArtifactHandler, parseApiArtifact } from "../../server/api-artifacts.ts";
import { sampleApiArtifactId, validateApiSettings, type ApiArtifactSummary } from "./api-data.ts";

const scope = { tenant: "design-tenant", project: "90000000-0000-4000-8000-000000000091", environment: "preview" };
const checkedInSample = new URL("../../../fixtures/api/sample-directory.openapi.yaml", import.meta.url);
const mockedSource = {
  id: "approved-directory",
  label: "Approved directory",
  sample: false,
  repository: "example/directory",
  revision: "a".repeat(40),
  path: "gen/openapi.yaml",
  sha256: "b".repeat(64),
} satisfies ApiArtifactSummary;

function allowScope() {
  return Promise.resolve();
}

function fixtureContract(inputType = "string", outputType = "string") {
  return {
    openapi: "3.0.3",
    info: { title: "Local contract", version: "1.0" },
    security: [{ LocalBearer: [] }],
    paths: {
      "/items": {
        parameters: [{ name: "limit", in: "query", schema: { type: "string" } }],
        post: {
          operationId: "createItem",
          parameters: [{ name: "limit", in: "query", schema: { type: "integer" } }],
          requestBody: { content: { "application/json": { schema: { $ref: "#/components/schemas/Input" } } } },
          responses: {
            "202": { description: "Accepted", content: { "application/json": { schema: { $ref: "#/components/schemas/Output" } } } },
            "2XX": { description: "Other success" },
            default: { description: "Unspecified status" },
          },
        },
      },
      "/public": {
        get: { operationId: "listPublic", security: [], responses: { "200": { description: "OK" } } },
      },
    },
    components: {
      securitySchemes: { LocalBearer: { type: "http", scheme: "bearer" } },
      schemas: {
        Input: { type: "object", properties: { value: { type: inputType } } },
        Output: {
          type: "object",
          properties: { value: { type: outputType }, followup: { $ref: "#/components/schemas/Output" } },
        },
      },
    },
  };
}

function parse(document: unknown) {
  return parseApiArtifact(Buffer.from(JSON.stringify(document)), mockedSource);
}

describe("API node approved artifact registry", () => {
  test("verifies the published sample and exposes a browse-only contract and fingerprints", async () => {
    const handler = createApiArtifactHandler({ env: {}, assertScope: allowScope });
    const available = await handler(scope);
    expect(available).toEqual([expect.objectContaining({ id: sampleApiArtifactId, sample: true, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) })]);
    const detail = await handler(scope, sampleApiArtifactId);
    if (Array.isArray(detail)) throw new Error("The result should be the approved artifact.");
    expect(detail.title).toBe("Sample Directory");
    expect(detail.operations.map(({ operationId }) => operationId)).toEqual(["listDirectoryEntries", "createDirectoryEntry"]);
    expect(detail.operations[0]).toEqual(expect.objectContaining({
      security: [{ SampleBearer: [] }],
      inputFingerprint: expect.stringMatching(/^[a-f0-9]{64}$/),
      outputFingerprint: expect.stringMatching(/^[a-f0-9]{64}$/),
    }));
    expect(detail.operations[1].responses.map(({ status }) => status)).toEqual(["201", "401"]);
    expect(JSON.stringify(detail)).not.toContain("servers");
  });

  test("applies graph scope validation before exposing artifact choices or provenance", async () => {
    const handler = createApiArtifactHandler({
      env: { APP_PLATFORM_API_ARTIFACTS_FILE: "/unreadable/config.json" },
      assertScope: async () => { throw new Error("Unknown environment"); },
    });
    await expect(handler(scope)).rejects.toThrow("Unknown environment");
    await expect(handler(scope, sampleApiArtifactId)).rejects.toThrow("Unknown environment");
    await expect(createApiArtifactHandler({ env: {} })(scope)).rejects.toMatchObject({ status: 503 });
  });

  test("keeps external artifacts in their registered scope and fails closed on digest drift", async () => {
    const directory = await mkdtemp(join(tmpdir(), "app-platform-api-test-"));
    try {
      const registryPath = join(directory, "catalog.json");
      const artifactPath = join(directory, "external-api.yaml");
      const bytes = await readFile(checkedInSample);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      const { sample: _, ...entry } = mockedSource;
      const record = { ...entry, ...scope, file: artifactPath, sha256 };
      await writeFile(registryPath, JSON.stringify([record]));
      await writeFile(artifactPath, bytes);
      const handler = createApiArtifactHandler({ env: { APP_PLATFORM_API_ARTIFACTS_FILE: registryPath }, assertScope: allowScope });
      const available = await handler(scope);
      expect(available).toEqual([
        expect.objectContaining({ id: sampleApiArtifactId }),
        { ...mockedSource, sha256 },
      ]);
      expect(JSON.stringify(available)).not.toContain(directory);
      const other = { ...scope, environment: "live" };
      expect(await handler(other)).toEqual([expect.objectContaining({ id: sampleApiArtifactId })]);
      for (const differentScope of [other, { ...scope, tenant: "other" }, { ...scope, project: "90000000-0000-4000-8000-000000000092" }]) {
        await expect(handler(differentScope, entry.id)).rejects.toMatchObject({ status: 404 });
      }
      await expect(handler(scope, "../external-api.yaml")).rejects.toMatchObject({ status: 400 });
      await expect(handler(scope, entry.id)).resolves.toMatchObject({ artifact: { id: entry.id, sha256 } });
      await writeFile(artifactPath, Buffer.concat([bytes, Buffer.from("\n# Modified fixture\n")]));
      await expect(handler(scope, entry.id)).rejects.toMatchObject({ status: 409 });
      await writeFile(artifactPath, Buffer.alloc(512 * 1024 + 1));
      await expect(handler(scope, entry.id)).rejects.toMatchObject({ status: 503 });
      await writeFile(registryPath, JSON.stringify([record, record]));
      await expect(handler(scope)).rejects.toMatchObject({ status: 503 });
      await writeFile(registryPath, JSON.stringify([{ ...record, file: "relative.yaml" }]));
      await expect(handler(scope)).rejects.toMatchObject({ status: 503 });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  test("validates persisted artifact identifiers and digest shape while allowing existing references", () => {
    expect(validateApiSettings({})).toBeUndefined();
    expect(validateApiSettings({ artifactId: sampleApiArtifactId })).toBeUndefined();
    expect(validateApiSettings({ artifactId: sampleApiArtifactId, artifactSha256: mockedSource.sha256 })).toBeUndefined();
    expect(validateApiSettings({ artifactId: "https://example.com/openapi.yaml" })).toBeDefined();
    expect(validateApiSettings({ artifactSha256: mockedSource.sha256 })).toBeDefined();
    expect(validateApiSettings({ artifactId: sampleApiArtifactId, artifactSha256: "unapproved" })).toBeDefined();
    expect(validateApiSettings({ file: "/tmp/local.yaml" })).toBeDefined();
  });
});

describe("API operation contract projection", () => {
  test("uses effective parameters and security while preserving the declared status codes", () => {
    const { operations } = parse(fixtureContract());
    expect(operations[0].parameters).toEqual([{ name: "limit", in: "query", schema: { type: "integer" } }]);
    expect(operations[0].security).toEqual([{ LocalBearer: [] }]);
    expect(operations[0].responses.map(({ status }) => status)).toEqual(["202", "2XX", "default"]);
    expect(operations[1].security).toEqual([]);
  });

  test("fingerprints are deterministic and respond independently to recursive input/output schema changes", () => {
    const document = fixtureContract();
    const original = parse(document).operations[0];
    const reordered = JSON.parse(JSON.stringify(document, function (_property, value) {
      if (!value || typeof value !== "object" || Array.isArray(value)) return value;
      return Object.fromEntries(Object.keys(value).reverse().map((key) => [key, value[key]]));
    }));
    expect(parse(reordered).operations.find(({ operationId }) => operationId === original.operationId)).toMatchObject({
      inputFingerprint: original.inputFingerprint, outputFingerprint: original.outputFingerprint,
    });
    const inputChanged = parse(fixtureContract("integer")).operations[0];
    expect(inputChanged.inputFingerprint).not.toBe(original.inputFingerprint);
    expect(inputChanged.outputFingerprint).toBe(original.outputFingerprint);
    const outputChanged = parse(fixtureContract("string", "integer")).operations[0];
    expect(outputChanged.inputFingerprint).toBe(original.inputFingerprint);
    expect(outputChanged.outputFingerprint).not.toBe(original.outputFingerprint);
  });

  test("rejects external and unresolved references before rendering an artifact", () => {
    for (const reference of ["https://example.invalid/openapi.yaml#/Thing", "other.yaml#/Thing", "#/missing", "#/components/~3", "#/%FF"]) {
      const document = fixtureContract();
      document.paths["/items"].post.requestBody.content["application/json"].schema.$ref = reference;
      expect(() => parse(document)).toThrow(/reference/);
    }
  });

  test("rejects duplicate operation IDs, non-local YAML aliases and invalid UTF-8", () => {
    const document = fixtureContract();
    document.paths["/public"].get.operationId = document.paths["/items"].post.operationId;
    expect(() => parse(document)).toThrow("distinct operation ID");
    for (const input of [
      Buffer.from("openapi: 3.0.3\ninfo: &info {title: Test, version: '1'}\ncopy: *info\npaths: {}\n"),
      Buffer.from("openapi: 3.0.3\ninfo: {title: Test, title: Copy, version: '1'}\npaths: {}\n"),
      Buffer.from([255, 254, 0]),
    ]) expect(() => parseApiArtifact(input, mockedSource)).toThrow("invalid or unsupported YAML");
  });
});
