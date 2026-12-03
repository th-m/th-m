import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import postgres from "postgres";
import { isId } from "../draft-data.ts";
import { parseErd } from "../erd-data.ts";
import type { ErdDocument, SavedErd } from "../erd-data.ts";
import type { PreviewChange, PreviewOperation, PreviewReview, PreviewStatus } from "../preview-data.ts";
import { emptySchema, managedSchema, previewPlan } from "./preview-plan.ts";

type Config = Record<string, string | undefined>;
type Scope = { tenant: string; project: string; environment: string };
type Row = {
  id: string; revision: number; status: PreviewOperation["status"]; baseline: string;
  document: ErdDocument; plan: PreviewChange[]; observed_hash: string | null; issue: string | null;
};
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const toOperation = (row: Row): PreviewOperation => ({ id: row.id, revision: row.revision, status: row.status, issue: row.issue ?? undefined });

export class PreviewError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function openConnection(writing: boolean, env: Config) {
  const socket = env.APP_PLATFORM_PREVIEW_SOCKET;
  const role = writing ? "app_platform_preview_executor" : "app_platform_preview_observer";
  const options = {
    max: 2, connect_timeout: 5, idle_timeout: 20,
    connection: { statement_timeout: 15000, lock_timeout: 4000, application_name: "app-platform-preview" },
  };
  if (socket) {
    if (!isAbsolute(socket) || !env.APP_PLATFORM_DB_SOCKET) throw new Error("Preview socket is for disposable local tests.");
    return postgres({ ...options, host: socket, database: "app_platform_preview_local", username: role + "_login", ssl: false });
  }
  const url = new URL((writing ? env.APP_PLATFORM_PREVIEW_EXECUTOR_URL : env.APP_PLATFORM_PREVIEW_OBSERVER_URL) ?? "");
  const username = decodeURIComponent(url.username);
  const mangoVoiceMain = "pyigzvmixtyywplntalv";
  if (!["postgres:", "postgresql:"].includes(url.protocol) || url.search || url.hash
    || url.hostname.includes(mangoVoiceMain) || username.endsWith("." + mangoVoiceMain)) {
    throw new Error("Use a dedicated non-production database connection.");
  }
  return postgres({
    ...options, host: url.hostname, port: Number(url.port || "5432"),
    database: decodeURIComponent(url.pathname.slice(1)), username,
    password: decodeURIComponent(url.password),
    ssl: { rejectUnauthorized: true, servername: url.hostname,
      ...(env.APP_PLATFORM_PREVIEW_CA_FILE ? { ca: readFileSync(env.APP_PLATFORM_PREVIEW_CA_FILE) } : {}) },
  });
}

async function catalog(sql: postgres.ISql) {
  const relations = await sql<{ name: string; kind: string }[]>`
    SELECT c.relname AS name, c.relkind AS kind
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname=${managedSchema} AND c.relkind NOT IN ('i', 'I')
    ORDER BY c.relname COLLATE "C"
  `;
  const columns = await sql<{ name: string; relation: string; type: string }[]>`
    SELECT a.attname AS name, c.relname AS relation, pg_catalog.format_type(a.atttypid, a.atttypmod) AS type,
           a.attnotnull, a.attgenerated, a.attidentity, pg_catalog.pg_get_expr(d.adbin,d.adrelid) AS definition
    FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid=a.attrelid
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
    WHERE n.nspname=${managedSchema} AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped
    ORDER BY c.relname COLLATE "C", a.attname COLLATE "C"
  `;
  const constraints = await sql`
    SELECT c.relname, k.conname, pg_catalog.pg_get_constraintdef(k.oid) AS definition, k.convalidated
    FROM pg_catalog.pg_constraint k JOIN pg_catalog.pg_class c ON c.oid=k.conrelid
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname=${managedSchema} ORDER BY c.relname COLLATE "C", k.conname COLLATE "C"
  `;
  const extras = await sql`
    SELECT c.relname, 'index' AS kind, i.relname AS name, pg_catalog.pg_get_indexdef(i.oid) AS definition
    FROM pg_catalog.pg_index x JOIN pg_catalog.pg_class c ON c.oid=x.indrelid
    JOIN pg_catalog.pg_class i ON i.oid=x.indexrelid
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname=${managedSchema}
    UNION ALL
    SELECT c.relname, 'trigger', t.tgname, pg_catalog.pg_get_triggerdef(t.oid)
    FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid
    JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname=${managedSchema} AND NOT t.tgisinternal
    ORDER BY 1, 2, 3
  `;
  return { digest: hash([relations, columns, constraints, extras]), empty: relations.length === 0,
    tables: relations.filter(({ kind }) => kind === "r" || kind === "p").map(({ name }) => ({
      name, columns: columns.filter(({ relation }) => relation === name).map((field) => field.name + " · " + field.type),
    })) };
}

export function createPreviewService(env: Config) {
  const targetId = env.APP_PLATFORM_PREVIEW_TARGET_ID;
  const tenant = env.APP_PLATFORM_PREVIEW_TENANT;
  const project = env.APP_PLATFORM_PREVIEW_PROJECT;
  const environment = env.APP_PLATFORM_PREVIEW_ENVIRONMENT ?? "preview";
  const configured = !!((environment === "preview" || environment === "staging")
    && tenant && isId(project) && targetId && isId(targetId) && (env.APP_PLATFORM_PREVIEW_SOCKET
    || (env.APP_PLATFORM_PREVIEW_EXECUTOR_URL && env.APP_PLATFORM_PREVIEW_OBSERVER_URL)));
  let observer: postgres.Sql | undefined;
  let executor: postgres.Sql | undefined;
  let worker: ReturnType<typeof setInterval> | undefined;
  let working = false;

  const matches = (scope: Scope) => configured && scope.tenant === tenant && scope.project === project && scope.environment === environment;
  function assertScope(scope: Scope) {
    if (!matches(scope)) throw new PreviewError(409, "This environment has no verified database binding for Publish.");
  }

  async function identity(sql: postgres.ISql, writing = false) {
    const role = writing ? "app_platform_preview_executor" : "app_platform_preview_observer";
    const [target] = await sql<{ id: string; name: string; allowed: boolean }[]>`
      SELECT id, current_database() || '/app_preview' AS name,
        pg_catalog.pg_has_role(current_user, ${role}, 'usage') AND NOT r.rolsuper AND NOT r.rolcreaterole AND NOT r.rolbypassrls AS allowed
      FROM app_platform_preview.target CROSS JOIN pg_catalog.pg_roles r WHERE r.rolname=current_user
    `;
    if (!target || !target.allowed || target.id !== targetId) throw new PreviewError(409, "The database identity or role does not match its binding.");
    return target.name;
  }

  async function latest(sql: postgres.ISql) {
    const [row] = await sql<Row[]>`
      SELECT * FROM app_platform_preview.operations WHERE status='succeeded' ORDER BY finished_at DESC LIMIT 1
    `;
    return row;
  }

  async function baseline(sql: postgres.ISql) {
    const applied = await latest(sql);
    const observed = await catalog(sql);
    const matches = applied ? applied.observed_hash === observed.digest : observed.empty;
    return { applied, observed, matches };
  }

  async function buildReview(sql: postgres.ISql, saved: SavedErd, database: string) {
    const previous = await baseline(sql);
    if (!previous.matches) throw new PreviewError(409, "The observed schema differs from its applied baseline. Review the target before publishing.");
    const draft = previewPlan(previous.applied?.document ?? emptySchema, saved.document);
    const { digest } = previous.observed;
    const id = hash([targetId, saved.revision, digest, saved.document]);
    return { review: { ...draft, id, database, revision: saved.revision }, digest };
  }

  async function status(scope: Scope): Promise<PreviewStatus> {
    if (!matches(scope)) return { state: "unbound" };
    try {
      observer ??= openConnection(false, env);
      return await observer.begin("isolation level repeatable read read only", async (sql): Promise<PreviewStatus> => {
        const database = await identity(sql);
        const result = await baseline(sql);
        const [op] = await sql<Row[]>`SELECT * FROM app_platform_preview.operations ORDER BY created_at DESC LIMIT 1`;
        return { state: result.matches ? "healthy" : "drifted", database, observedAt: new Date().toISOString(),
          revision: result.applied?.revision, document: result.matches ? result.applied?.document ?? emptySchema : undefined,
          tables: result.observed.tables, operation: op && toOperation(op) };
      });
    } catch {
      return { state: "unreachable" };
    }
  }

  async function review(scope: Scope, saved: SavedErd): Promise<PreviewReview> {
    assertScope(scope);
    observer ??= openConnection(false, env);
    return observer.begin("isolation level repeatable read read only", async (sql) =>
      (await buildReview(sql, saved, await identity(sql))).review);
  }

  async function lock(sql: postgres.ISql) {
    await sql`SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(current_database()), pg_catalog.hashtext(${managedSchema}))`;
  }

  async function confirm(scope: Scope, saved: SavedErd, reviewId: string): Promise<PreviewOperation> {
    assertScope(scope);
    executor ??= openConnection(true, env);
    const operation = await executor.begin(async (sql) => {
      const database = await identity(sql, true);
      await lock(sql);
      const [existing] = await sql<Row[]>`SELECT * FROM app_platform_preview.operations WHERE id=${reviewId}`;
      if (existing) return toOperation(existing);
      const result = await buildReview(sql, saved, database);
      if (result.review.id !== reviewId) throw new PreviewError(409, "This review is stale. Review the saved ERD again.");
      const { changes, blocked } = result.review;
      if (blocked.length || !changes.length) throw new PreviewError(422, blocked[0] ?? "There are no schema changes to publish.");
      const [inProgress] = await sql`SELECT id FROM app_platform_preview.operations WHERE status IN ('queued','running')`;
      if (inProgress) throw new PreviewError(409, "A database publish is already in progress.");
      const [queued] = await sql<Row[]>`
        INSERT INTO app_platform_preview.operations (id,revision,baseline,document,plan) VALUES
        (${reviewId},${saved.revision},${result.digest},${sql.json(JSON.parse(JSON.stringify(saved.document)))},${sql.json(JSON.parse(JSON.stringify(changes)))})
        RETURNING *
      `;
      return toOperation(queued);
    });
    start();
    return operation;
  }

  async function processNext() {
    if (!configured || working) return;
    working = true;
    let attempted: string | undefined;
    try {
      executor ??= openConnection(true, env);
      attempted = await executor.begin(async (sql) => {
        await identity(sql, true);
        await lock(sql);
        const [next] = await sql<{ id: string }[]>`
          UPDATE app_platform_preview.operations SET status='running'
          WHERE id=(SELECT id FROM app_platform_preview.operations WHERE status IN ('queued','running') LIMIT 1)
          RETURNING id
        `;
        return next?.id;
      });
      const operationId = attempted;
      if (!operationId) return;
      await executor.begin(async (sql) => {
        await identity(sql, true);
        await lock(sql);
        const [op] = await sql<Row[]>`
          SELECT * FROM app_platform_preview.operations WHERE id=${operationId} AND status='running' FOR UPDATE
        `;
        if (!op) return;
        const previous = await baseline(sql);
        if (!previous.matches || op.baseline !== previous.observed.digest) throw new PreviewError(409, "The target schema changed after review.");
        const document = parseErd(op.document);
        if (!document) throw new PreviewError(422, "The saved ERD is invalid.");
        const plan = previewPlan(previous.applied?.document ?? emptySchema, document);
        if (plan.blocked.length || hash(op.plan.map(({ description, sql }) => [description, sql])) !== hash(plan.changes.map(({ description, sql }) => [description, sql]))) {
          throw new PreviewError(422, "The stored schema plan no longer matches the confirmed changes.");
        }
        await sql`SET LOCAL ROLE app_platform_preview_executor`;
        for (const change of plan.changes) await sql.unsafe(change.sql);
        const observed = await catalog(sql);
        // Apply DDL and its receipt together. An uncertain commit can be checked from this row.
        await sql`
          UPDATE app_platform_preview.operations SET status='succeeded', observed_hash=${observed.digest}, finished_at=clock_timestamp()
          WHERE id=${op.id}
        `;
      });
    } catch (error) {
      const definite = error instanceof PreviewError || (error instanceof postgres.PostgresError && /^(22|23|42)/.test(error.code));
      const failedId = attempted;
      if (failedId && definite && executor) {
        await executor.begin(async (sql) => {
          await identity(sql, true);
          await lock(sql);
          await sql`
            UPDATE app_platform_preview.operations SET status='failed', finished_at=clock_timestamp(),
              issue=${error instanceof PreviewError ? error.message : "PostgreSQL rejected the schema changes. Review the saved design and target."}
            WHERE id=${failedId} AND status IN ('queued','running')
          `;
        }).catch(() => undefined);
      }
    } finally { working = false; }
  }

  function start() {
    if (!configured || worker) return;
    worker = setInterval(() => void processNext(), 1000);
    worker.unref();
    void processNext();
  }

  return { matches, status, review, confirm, start, processNext, async close() {
    if (worker) clearInterval(worker);
    worker = undefined;
    await Promise.all([observer?.end({ timeout: 1 }), executor?.end({ timeout: 1 })]);
  } };
}
