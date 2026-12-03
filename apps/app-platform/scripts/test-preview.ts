import { atlasProjectId } from "./fixture-projects";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import postgres from "postgres";
import { createFixtureGraphHandler } from "../src/server/graph-api";
import type { ErdDocument, ErdField, ErdTable, SavedErd } from "../src/erd-data";
import type { PreviewOperation, PreviewReview, PreviewStatus } from "../src/preview-data";

const makeField = (name: string, key: ErdField["key"] = "none"): ErdField =>
  ({ id: randomUUID(), name, key, nullable: key !== "primary", type: "text" });
const makeTable = (name: string, fields: ErdField[] = [makeField("id", "primary")]): ErdTable =>
  ({ id: randomUUID(), name, x: 0, y: 0, fields });

export async function verifyPreviewApi(socket: string) {
  const db = postgres({ database: "app_platform_preview_local", host: socket, username: "postgres", ssl: false });
  const observer = postgres({
    database: "app_platform_preview_local", host: socket, username: "app_platform_preview_observer_login", ssl: false,
  });
  const [target] = await db<{ id: string }[]>`SELECT id FROM app_platform_preview.target`;
  const handler = createFixtureGraphHandler({
    APP_PLATFORM_DB_SOCKET: socket, APP_PLATFORM_PREVIEW_SOCKET: socket, APP_PLATFORM_PREVIEW_ENVIRONMENT: "staging",
    APP_PLATFORM_PREVIEW_TENANT: "atlas-demo", APP_PLATFORM_PREVIEW_PROJECT: atlasProjectId, APP_PLATFORM_PREVIEW_TARGET_ID: target.id,
  });
  let loseConfirmation: { operationId: string; controller: AbortController } | undefined;
  const server = createServer((req, res) => {
    const dropped = loseConfirmation;
    if (dropped && req.url?.startsWith("/api/database-preview/confirm?")
      && req.headers["x-test-lost-response"] === "true") {
      const end = res.end.bind(res);
      res.end = ((body?: string) => {
        if (res.statusCode !== 202) return end(body);
        void (async () => {
          try {
            for (let attempt = 0; attempt < 70; attempt++) {
              const [receipt] = await db<{ status: string }[]>`
                SELECT status FROM app_platform_preview.operations WHERE id=${dropped.operationId}
              `;
              if (receipt?.status === "succeeded") break;
              await Bun.sleep(100);
            }
          } finally {
            dropped.controller.abort();
            res.destroy();
          }
        })().catch(() => undefined);
        return res;
      }) as typeof res.end;
    }
    handler.middleware(req, res, () => { res.writeHead(404).end(); });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  const scope = `?tenant=atlas-demo&project=${atlasProjectId}&environment=staging`;
  const base = origin + "/api/database-preview";
  const modelUrl = origin + `/api/data-model?tenant=atlas-demo&project=${atlasProjectId}`;
  const request = (url: string, body: unknown, method = "POST") => fetch(url, {
    method, headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(body),
  });
  const status = async (): Promise<PreviewStatus> => (await fetch(base + scope)).json();
  async function save(document: ErdDocument, expectedRevision: number | null): Promise<SavedErd> {
    const r = await request(modelUrl, { document, expectedRevision }, "PUT");
    assert.equal(r.status, 200, await r.clone().text());
    return r.json();
  }
  async function review(revision: number): Promise<PreviewReview> {
    const r = await request(base + "/review" + scope, { revision });
    assert.equal(r.status, 200, await r.clone().text());
    return r.json();
  }
  async function waitFor(id: string, expected: PreviewOperation["status"]) {
    for (let attempt = 0; attempt < 70; attempt++) {
      const current = await status();
      if (current.operation?.id === id && current.operation.status === expected) return current;
      await Bun.sleep(100);
    }
    assert.fail("Preview operation did not reach " + expected + ": " + JSON.stringify(await status()));
  }
  async function confirm(saved: SavedErd, candidate: PreviewReview) {
    const r = await request(base + "/confirm" + scope, { revision: saved.revision, reviewId: candidate.id });
    assert.equal(r.status, 202, await r.clone().text());
    return r.json() as Promise<PreviewOperation>;
  }
  async function clearSavedModel() {
    const ctl = postgres({ host: socket, database: "postgres", user: "postgres", ssl: false });
    try {
      await ctl`DELETE FROM app_platform.project_data_models
        WHERE project_id=${atlasProjectId}`;
    } finally { await ctl.end(); }
  }
  try {
    const readBefore = await status();
    assert.equal(readBefore.state, "healthy", JSON.stringify(readBefore));
    assert.deepEqual(readBefore.tables, []);
    for (const environment of ["preview", "production"]) {
      const other = scope.replace("staging", environment);
      assert.equal((await (await fetch(base + other)).json()).state, "unbound");
      assert.equal((await request(base + "/review" + other, { revision: 1 })).status, 409);
      assert.equal((await request(base + "/confirm" + other, { revision: 1, reviewId: "a".repeat(64) })).status, 409);
    }
    assert.equal((await request(base + "/review" + scope.replace("atlas-demo", "juniper-demo"), { revision: 1 })).status, 409);
    await assert.rejects(observer`CREATE TABLE app_preview.forbidden (id integer)`);
    await clearSavedModel();
    const parent = makeTable('Document "quoted"');
    const saved = await save({ tables: [parent], foreignKeys: [] }, null);
    const proposal = await review(saved.revision);
    assert.equal(proposal.changes.length, 1);
    assert.deepEqual((await status()).tables, [], "review executed DDL");
    const [first, duplicate] = await Promise.all([confirm(saved, proposal), confirm(saved, proposal)]);
    assert.equal(first.id, duplicate.id);
    const done = await waitFor(first.id, "succeeded");
    assert.equal(done.revision, saved.revision);
    assert.equal(done.document?.tables[0].name, parent.name);
    await db`INSERT INTO app_preview.${db(parent.name)} (id) VALUES ('sentinel')`;
    const child = makeTable("DocumentVersion", [makeField("document_id")]);
    const schema: ErdDocument = {
      tables: [{ ...parent, fields: [...parent.fields, makeField("checksum")] }, child],
      foreignKeys: [{ id: randomUUID(), sourceField: child.fields[0].id, targetField: parent.fields[0].id }],
    };
    const next = await save(schema, saved.revision);
    const second = await review(next.revision);
    assert.equal(second.changes.length, 3);
    const stale = await request(base + "/confirm" + scope, { revision: saved.revision, reviewId: proposal.id });
    assert.equal(stale.status, 409);
    const lostResponse = new AbortController();
    loseConfirmation = { operationId: second.id, controller: lostResponse };
    await assert.rejects(fetch(base + "/confirm" + scope, {
      method: "POST", headers: { "Content-Type": "application/json", Origin: origin, "x-test-lost-response": "true" },
      body: JSON.stringify({ revision: next.revision, reviewId: second.id }), signal: lostResponse.signal,
    }), { name: "AbortError" });
    loseConfirmation = undefined;
    await waitFor(second.id, "succeeded");
    const repeated = await confirm(next, second);
    assert.equal(repeated.status, "succeeded");
    const [ledger] = await db<{ count: string }[]>`SELECT count(*)::text AS count FROM app_platform_preview.operations`;
    assert.equal(ledger.count, "2");
    const [row] = await db<{ id: string; checksum: string | null }[]>`
      SELECT id,checksum FROM app_preview.${db(parent.name)} WHERE id='sentinel'
    `;
    assert.equal(row.id, "sentinel");
    assert.equal(row.checksum, null);
    await assert.rejects(db`INSERT INTO app_preview."DocumentVersion" (document_id) VALUES ('absent')`);
    const layoutOnly = await save({ ...schema, tables: schema.tables.map((table) => ({ ...table, x: 150, iconId: "table" })) }, next.revision);
    assert.deepEqual((await review(layoutOnly.revision)).changes, []);
    const renamed = await save({ ...schema, tables: schema.tables.map((table) => table.id === parent.id ? { ...table, name: "Renamed" } : table) }, layoutOnly.revision);
    const rejected = await review(renamed.revision);
    assert.match(rejected.blocked[0], /Rename table/);
    assert.equal((await request(base + "/confirm" + scope, { revision: renamed.revision, reviewId: rejected.id })).status, 422);

    // PostgreSQL rejects the second addition. The first addition and receipt must both roll back.
    await db.unsafe(`CREATE FUNCTION public.reject_preview_test() RETURNS event_trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_event_trigger_ddl_commands() WHERE object_identity='app_preview.reject_me') THEN
          RAISE EXCEPTION 'Expected isolated test failure' USING ERRCODE='23514';
        END IF;
      END $$`);
    await db`CREATE EVENT TRIGGER reject_preview_test ON ddl_command_end WHEN TAG IN ('CREATE TABLE') EXECUTE FUNCTION public.reject_preview_test()`;
    const bad = await save({ ...schema, tables: [...schema.tables, makeTable("rollback_me"), makeTable("reject_me")] }, renamed.revision);
    const failure = await review(bad.revision);
    await confirm(bad, failure);
    await waitFor(failure.id, "failed");
    assert.equal((await status()).tables?.some(({ name }) => name === "rollback_me" || name === "reject_me"), false);

    await db`ALTER TABLE app_preview."DocumentVersion" ADD COLUMN drift text`;
    assert.equal((await status()).state, "drifted");
    assert.equal((await request(base + "/review" + scope, { revision: bad.revision })).status, 409);
    console.log("Staging publish verified scope, additive DDL, confirmation, lost-response recovery, rollback and drift on a separate disposable database.");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await handler.close();
    await clearSavedModel();
    await observer.end();
    await db.end();
  }
}
