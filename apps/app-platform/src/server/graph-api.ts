import { readFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import type { Connect, Plugin } from "vite";
import type { GraphSelection } from "../graph-data.ts";
import { draftBodyLimit, isDraftRevision, isId, isRecord, parseDraftSave, parsePromotionRequest } from "../draft-data.ts";
import { parseDataLinkSave, parseErdSave } from "../erd-data.ts";
import { hasTablerOutline } from "./tabler-assets.ts";
import { DatabaseChoiceUnavailable, DataLinkConflict, loadDataLink, loadErd, ModelConflict, saveDataLink, saveErd } from "./data-models.ts";
import { DraftConflict, loadGraphDraft, saveGraphDraft } from "./graph-drafts.ts";
import { InvalidPromotionDraft, loadPromotions, promoteGraphDraft, PromotionConflict, PromotionNotFound } from "./graph-promotions.ts";
import { findGraphProject, findGraphEnvironment, GraphSelectionNotFound, readGraph } from "./read-graph.ts";
import { createPreviewService, PreviewError } from "./preview-publish.ts";
import { nodeEditorBodyLimit } from "../node-editor-data.ts";
import { handleNodeEditor, NodeEditorRequestError } from "./node-editor-api.ts";
import { NodeEditorConflict } from "./node-editor-store.ts";
import { parseOntologySave } from "../ontology-data.ts";
import { loadOntology, OntologyConflict, saveOntology } from "./ontology-models.ts";
import { parseDesignSystemSave } from "../design-system/document.ts";
import { DesignSystemConflict, readDesignSystem, saveDesignSystem } from "./design-system-store.ts";
import { ApiArtifactError, createApiArtifactHandler } from "./api-artifacts.ts";

export const readerRole = "app_platform_fixture_reader";
export const draftWriterRole = "app_platform_fixture_draft_writer";
type FixtureRole = typeof readerRole | typeof draftWriterRole;
const mangoVoiceProject = "pyigzvmixtyywplntalv";
const mangoVoiceHost = `db.${mangoVoiceProject}.supabase.co`;
const workspaceRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const requestKeys = ["tenant", "project", "environment"] as const;

export function parseSelection(params: URLSearchParams): GraphSelection | null {
  const selection: GraphSelection = {};
  for (const [key, value] of params) {
    const field = requestKeys.find((name) => name === key);
    if (!field || selection[field] !== undefined || !value.trim() || value.length > 128) return null;
    selection[field] = value;
  }
  if ((selection.project && (!selection.tenant || !isId(selection.project))) || (selection.environment && !selection.project)) return null;
  return selection;
}

export function connectGraphDatabase(env: Record<string, string | undefined>, role: FixtureRole = readerRole): postgres.Sql {
  const writing = role === draftWriterRole;
  const amplify = env.APP_PLATFORM_DB_AMPLIFY === "true";
  const options = {
    database: "postgres",
    username: role,
    port: 5432,
    max: amplify ? 1 : 2,
    idle_timeout: 30,
    connect_timeout: 5,
    connection: { application_name: writing ? "app-platform-drafts" : "app-platform-graph", statement_timeout: 5000 },
  };

  // The socket path is for a disposable local fixture database.
  if (env.APP_PLATFORM_DB_SOCKET) {
    if (!isAbsolute(env.APP_PLATFORM_DB_SOCKET)) throw new Error("A local database socket requires an absolute path.");
    return postgres({ ...options, host: env.APP_PLATFORM_DB_SOCKET, password: "", ssl: false });
  }

  const password = writing ? env.APP_PLATFORM_DB_WRITER_PASSWORD : env.APP_PLATFORM_DB_PASSWORD;
  const caPath = env.APP_PLATFORM_DB_CA_FILE;
  const poolerHost = env.APP_PLATFORM_DB_POOLER_HOST;
  const ca = env.APP_PLATFORM_DB_CA_PEM || (caPath && isAbsolute(caPath) ? readFileSync(caPath) : undefined);
  if (!password || !ca) {
    throw new Error("MangoVoice fixture database settings are missing.");
  }
  if (poolerHost && !/^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(poolerHost)) {
    throw new Error("Use the Supabase session pooler host from the MangoVoice project.");
  }
  const host = poolerHost || mangoVoiceHost;
  const prefix = env.AMPLIFY_ENVIRONMENT_NAME === "production" ? "app_platform_amplify_prod" : "app_platform_amplify";
  const login = amplify ? `${prefix}_${writing ? "writer" : "reader"}` : role;
  return postgres({
    ...options,
    host,
    username: poolerHost ? `${login}.${mangoVoiceProject}` : login,
    password,
    ssl: {
      ca,
      servername: host,
      rejectUnauthorized: true,
    },
  });
}

class DraftRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function readJson(req: IncomingMessage, byteLimit: number): Promise<unknown> {
  if (req.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    throw new DraftRequestError(415, "This request requires JSON.");
  }
  const chunks: Uint8Array[] = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > byteLimit) {
      req.resume();
      throw new DraftRequestError(413, "This request is too large.");
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new DraftRequestError(400, "The request is not valid JSON.");
  }
}

export function createFixtureGraphHandler(env: Record<string, string | undefined>, hostedOrigin?: string) {
  const previewService = createPreviewService(env);
  let reader: postgres.Sql | undefined;
  let writer: postgres.Sql | undefined;
  const readApiArtifact = createApiArtifactHandler({ env, assertScope: ({ tenant, project, environment }) => {
    reader ??= connectGraphDatabase(env);
    return findGraphEnvironment(reader, tenant, project, environment);
  } });

  const graphMiddleware: Connect.NextHandleFunction = async (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const draft = url.pathname === "/api/graph-draft";
    const promotions = url.pathname === "/api/graph-promotions";
    const nodeEditor = url.pathname === "/api/node-editor";
    const model = url.pathname === "/api/data-model";
    const dataLink = url.pathname === "/api/data-link";
    const data = model || dataLink;
    const ontology = url.pathname === "/api/ontology";
    const designSystem = url.pathname === "/api/design-system";
    const apiArtifacts = url.pathname === "/api/api-artifacts";
    const preview = url.pathname === "/api/database-preview";
    const review = url.pathname === "/api/database-preview/review";
    const confirm = url.pathname === "/api/database-preview/confirm";
    const previewWrite = (review || confirm) && req.method === "POST";
    if (url.pathname !== "/api/graph" && !draft && !promotions && !data && !ontology && !designSystem
        && !apiArtifacts && !nodeEditor && !preview && !review && !confirm) {
      next();
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    const send = (status: number, body: unknown) => {
      if (res.destroyed) return;
      res.statusCode = status;
      res.end(JSON.stringify(body));
    };
    const host = req.headers.host ?? "";
    const origin = req.headers.origin;
    const allowedOrigin = hostedOrigin ?? (/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(host) ? `http://${host}` : undefined);
    if (!allowedOrigin || (origin && origin !== allowedOrigin)) {
      send(403, { error: "The graph requires a same-origin request." });
      return;
    }
    const saving = draft && req.method === "PUT";
    const promoting = promotions && req.method === "POST";
    const documentEndpoint = data || ontology || designSystem || nodeEditor;
    const savingData = documentEndpoint && req.method === "PUT";
    if (review || confirm ? !previewWrite : req.method !== "GET" && !saving && !promoting && !savingData) {
      res.setHeader("Allow", draft || documentEndpoint ? "GET, PUT" : promotions ? "GET, POST" : review || confirm ? "POST" : "GET");
      send(405, { error: "This endpoint does not accept that method." });
      return;
    }
    if ((saving || promoting || savingData || previewWrite) && origin !== allowedOrigin) {
      send(403, { error: "Design changes require a same-origin request." });
      return;
    }
    let requestedRevision: number | undefined;
    if (((promotions && !promoting) || (designSystem && !savingData)) && url.searchParams.has("revision")) {
      const [raw, ...duplicates] = url.searchParams.getAll("revision");
      const revision = Number(raw);
      if (duplicates.length || !/^[1-9][0-9]{0,9}$/.test(raw) || !isDraftRevision(revision)) {
        send(400, { error: designSystem ? "Choose a valid Design System revision." : "Choose a valid promoted revision." });
        return;
      }
      requestedRevision = revision;
      url.searchParams.delete("revision");
    }
    const artifact = apiArtifacts ? url.searchParams.getAll("artifact") : [];
    if (artifact.length > 1 || (artifact[0] !== undefined && !artifact[0])) {
      send(400, { error: "Choose one approved API artifact." });
      return;
    }
    if (apiArtifacts) url.searchParams.delete("artifact");
    const node = nodeEditor ? url.searchParams.getAll("node") : [];
    const mode = nodeEditor ? url.searchParams.getAll("mode") : [];
    const stack = nodeEditor ? url.searchParams.getAll("stack") : [];
    if (nodeEditor) {
      if (node.length > 1 || (node[0] !== undefined && !isId(node[0])) || mode.length !== node.length
          || (mode[0] !== undefined && mode[0] !== "draft" && mode[0] !== "live")
          || stack.length > 1 || (stack[0] !== undefined && (!node.length || savingData || !isId(stack[0])))
          || (savingData && !node.length)) {
        send(400, { error: "Choose a valid node and editor view." });
        return;
      }
      for (const field of ["node", "mode", "stack"]) url.searchParams.delete(field);
    }
    const selection = parseSelection(url.searchParams);
    if (!selection) {
      send(400, { error: "Choose a valid tenant, project, and environment." });
      return;
    }
    try {
      reader ??= connectGraphDatabase(env);
      if (url.pathname === "/api/graph") {
        send(200, await readGraph(reader, selection));
        return;
      }
      const { tenant, project, environment } = selection;
      if (apiArtifacts) {
        if (!tenant || !project || !environment) throw new DraftRequestError(400, "Choose an environment for the API artifact.");
        send(200, await readApiArtifact({ tenant, project, environment }, artifact[0]));
        return;
      }
      if (designSystem) {
        if (!tenant || !project || environment) throw new DraftRequestError(400, "Choose a tenant and project for the Design System.");
        const scope = await findGraphProject(reader, tenant, project);
        writer ??= connectGraphDatabase(env, draftWriterRole);
        if (savingData) {
          const save = parseDesignSystemSave(await readJson(req, draftBodyLimit));
          if (!save) throw new DraftRequestError(422, "Check the Design System tokens, components, and layouts.");
          send(200, await saveDesignSystem(writer, scope, save));
        } else {
          const result = await readDesignSystem(writer, scope, requestedRevision);
          if (requestedRevision !== undefined && !result.current) {
            throw new DraftRequestError(404, "That Design System revision was not found for this project.");
          }
          send(200, result);
        }
        return;
      }
      if (ontology) {
        if (!tenant || !project || environment) throw new DraftRequestError(400, "Choose a tenant and project for the ontology.");
        const scope = await findGraphProject(reader, tenant, project);
        writer ??= connectGraphDatabase(env, draftWriterRole);
        if (savingData) {
          const save = parseOntologySave(await readJson(req, draftBodyLimit));
          if (!save) throw new DraftRequestError(422, "Check the project name, entities, relationships, and appearance.");
          if (save.document.entities.some(({ iconId }) => iconId && !hasTablerOutline(iconId))) {
            throw new DraftRequestError(422, "Choose an icon from the Tabler catalog.");
          }
          send(200, await saveOntology(writer, scope, save));
        } else {
          const saved = await loadOntology(writer, scope);
          if (!saved) throw new DraftRequestError(503, "This project’s Ontology has not been initialized.");
          send(200, saved);
        }
        return;
      }
      if (preview || previewWrite) {
        if (!tenant || !project || !environment) throw new DraftRequestError(400, "Choose a tenant, project, and environment.");
        const scope = { tenant, project, environment };
        if (!previewService.matches(scope)) {
          if (preview) { send(200, { state: "unbound" }); return; }
          throw new DraftRequestError(409, "This environment has no verified database binding for Publish.");
        }
        const projectScope = await findGraphEnvironment(reader, tenant, project, environment);
        if (preview) { send(200, await previewService.status(scope)); return; }
        const input = await readJson(req, 1024);
        if (!isRecord(input, confirm ? ["revision", "reviewId"] : ["revision"]) || !isDraftRevision(input.revision)
          || (confirm && (typeof input.reviewId !== "string" || !/^[a-f0-9]{64}$/.test(input.reviewId)))) {
          throw new DraftRequestError(400, "Choose a saved ERD revision and review.");
        }
        writer ??= connectGraphDatabase(env, draftWriterRole);
        const saved = await loadErd(writer, projectScope);
        if (!saved || saved.revision !== input.revision) throw new DraftRequestError(409, "The saved ERD changed. Reload it and review again.");
        send(confirm ? 202 : 200, confirm
          ? await previewService.confirm(scope, saved, input.reviewId as string)
          : await previewService.review(scope, saved));
        return;
      }
      if (model) {
        if (!tenant || !project || environment) {
          send(400, { error: "Choose a tenant and project for the ERD." });
          return;
        }
        const save = savingData ? parseErdSave(await readJson(req, draftBodyLimit)) : null;
        if (savingData && !save) throw new DraftRequestError(400, "The ERD contains invalid tables, fields, foreign keys, or a revision.");
        if (save?.document.tables.some(({ iconId }) => iconId && !hasTablerOutline(iconId))) {
          throw new DraftRequestError(400, "Choose an icon from the Tabler outline catalog.");
        }
        const scope = await findGraphProject(reader, tenant, project);
        writer ??= connectGraphDatabase(env, draftWriterRole);
        send(200, save ? await saveErd(writer, scope, save) : await loadErd(writer, scope));
        return;
      }
      if (!tenant || !project || !environment) {
        send(400, { error: "Design graphs require a tenant, project, and environment." });
        return;
      }
      if (nodeEditor) {
        const scope = await findGraphEnvironment(reader, tenant, project, environment);
        writer ??= connectGraphDatabase(env, draftWriterRole);
        send(200, await handleNodeEditor({
          reader, writer, scope, selection: { tenant, project, environment }, nodeId: node[0],
          mode: mode[0] === "live" || mode[0] === "draft" ? mode[0] : undefined,
          stackId: stack[0], workspaceRoot, body: savingData ? await readJson(req, nodeEditorBodyLimit) : undefined,
          readApprovedArtifact: async (id) => {
            try {
              const detail = await readApiArtifact({ tenant, project, environment }, id);
              return Array.isArray(detail) ? undefined : detail;
            } catch (error) {
              if (error instanceof ApiArtifactError && error.status === 404) return undefined;
              throw error;
            }
          },
        }));
        return;
      }
      if (dataLink) {
        const save = savingData ? parseDataLinkSave(await readJson(req, 1024)) : null;
        if (savingData && !save) throw new DraftRequestError(400, "Choose a saved Database block or clear the link.");
        const scope = await findGraphEnvironment(reader, tenant, project, environment);
        writer ??= connectGraphDatabase(env, draftWriterRole);
        send(200, save ? await saveDataLink(writer, scope, save) : await loadDataLink(writer, scope));
        return;
      }
      const save = saving ? parseDraftSave(await readJson(req, draftBodyLimit)) : null;
      if (saving && !save) throw new DraftRequestError(400, "The draft contains invalid nodes, links, or a revision.");
      const promotionRevision = promoting ? parsePromotionRequest(await readJson(req, 1024)) : null;
      if (promoting && promotionRevision === null) {
        throw new DraftRequestError(400, "Choose a saved revision to promote.");
      }
      const scope = await findGraphEnvironment(reader, tenant, project, environment);
      writer ??= connectGraphDatabase(env, draftWriterRole);
      if (promotionRevision !== null) {
        send(200, await promoteGraphDraft(writer, scope, promotionRevision));
      } else if (promotions) {
        send(200, await loadPromotions(writer, scope, requestedRevision));
      } else {
        send(200, save ? await saveGraphDraft(writer, scope, save) : await loadGraphDraft(writer, scope));
      }
    } catch (error) {
      if (error instanceof DraftRequestError || error instanceof PreviewError || error instanceof NodeEditorRequestError || error instanceof ApiArtifactError) {
        send(error.status, { error: error.message });
      } else if (error instanceof NodeEditorConflict || error instanceof DesignSystemConflict) {
        send(409, { error: error.message });
      } else if (error instanceof DraftConflict) {
        send(409, { error: "A newer revision is saved. Your unsaved edits are still here." });
      } else if (error instanceof PromotionConflict) {
        send(409, { error: "The confirmed draft revision is no longer current. Reload and review the saved draft." });
      } else if (error instanceof InvalidPromotionDraft) {
        send(422, { error: "The saved draft contains an unsupported graph format, nodes, or connections." });
      } else if (error instanceof PromotionNotFound) {
        send(404, { error: "That promoted revision was not found in the selected environment." });
      } else if (error instanceof ModelConflict) {
        send(409, { error: "A newer ERD revision is saved. Your edits are still here." });
      } else if (error instanceof OntologyConflict) {
        send(409, { error: "A newer model revision is saved. Reload the model before saving again." });
      } else if (ontology && error instanceof postgres.PostgresError && error.code === "23505") {
        send(409, { error: "An ontology model with this name already exists in this project." });
      } else if (ontology && error instanceof postgres.PostgresError && error.code === "42P01") {
        send(503, { error: "Ontology storage is unavailable in this database." });
      } else if (ontology && error instanceof postgres.PostgresError && error.code === "23514") {
        send(413, { error: "This ontology model is too large to save." });
      } else if (designSystem && error instanceof postgres.PostgresError && error.code === "42P01") {
        send(503, { error: "Design System storage is unavailable on this fixture database." });
      } else if (designSystem && error instanceof postgres.PostgresError && error.code === "23514") {
        send(422, { error: "This Design System document exceeds the storage limits or is invalid." });
      } else if (error instanceof DataLinkConflict) {
        send(409, { error: "The Database link changed. Reload it and review your choice." });
      } else if (error instanceof DatabaseChoiceUnavailable) {
        send(422, { error: "That Database block is unavailable in the saved Infrastructure draft." });
      } else if (data && error instanceof postgres.PostgresError && error.code === "42P01") {
        send(503, { error: "Data model storage is unavailable. Apply the Data migration to this fixture database." });
      } else if (model && error instanceof postgres.PostgresError && error.code === "23514") {
        send(413, { error: "This ERD is too large to save." });
      } else if (promotions && error instanceof postgres.PostgresError && error.code === "42P01") {
        send(503, { error: "Promotion storage is unavailable. Apply the promotion migration to this fixture database." });
      } else if (error instanceof GraphSelectionNotFound) {
        send(404, { error: "That project or environment was not found for the selected tenant." });
      } else if (preview || previewWrite) {
        send(503, { error: "The configured database could not be reached. Check its binding and try again." });
      } else {
        if (hostedOrigin) console.error("Fixture graph request failed", url.pathname, (error as { code?: string })?.code ?? "unknown");
        send(503, { error: "The fixture database is unavailable. Check the server’s database settings and retry." });
      }
    }
  };

  return {
    middleware: graphMiddleware,
    start: previewService.start,
    async close() {
      await Promise.all([reader?.end({ timeout: 1 }), writer?.end({ timeout: 1 }), previewService.close()]);
      reader = undefined;
      writer = undefined;
    },
  };
}

export function fixtureGraphApi(env: Record<string, string>): Plugin {
  const graph = createFixtureGraphHandler(env);
  return {
    name: "app-platform-fixture-graph",
    configureServer(server) {
      server.middlewares.use(graph.middleware);
      graph.start();
      server.httpServer?.once("close", () => void graph.close());
    },
    configurePreviewServer(server) {
      server.middlewares.use(graph.middleware);
      graph.start();
      server.httpServer.once("close", () => void graph.close());
    },
    closeBundle: graph.close,
  };
}
