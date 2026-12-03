import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { activeDeployment } from "../src/graph-model";
import { connectGraphDatabase, parseSelection } from "../src/server/graph-api";
import { GraphSelectionNotFound, readGraph } from "../src/server/read-graph";
import { verifyResourceObservations } from "./test-resource-observations";
import { verifyNodeEditorApi } from "./test-node-editor-api";
import { verifyObservabilityAndConfigurationApi } from "./test-observability-and-configuration-api";
import { verifyNodeEditorStorage } from "./test-node-editors";
import { verifyDraftApi } from "./test-drafts";
import { verifyPreviewApi } from "./test-preview";
import { verifyAppsApi } from "./test-app-designs";

const project = fileURLToPath(new URL("..", import.meta.url));
const directory = mkdtempSync("/tmp/thm-platform-");
const data = join(directory, "data");
const log = join(directory, "postgres.log");
const env = {
  PATH: process.env.PATH,
  LC_ALL: "C",
  PGHOST: directory,
  PGPORT: "5432",
  PGDATABASE: "postgres",
  PGUSER: "postgres",
  PGSSLMODE: "disable",
  PGCONNECT_TIMEOUT: "5",
};

function run(command: string, args: string[], input?: string) {
  const result = Bun.spawnSync([command, ...args], {
    cwd: project,
    env,
    stdin: input === undefined ? "ignore" : Buffer.from(input),
    stdout: "pipe",
    stderr: "pipe",
  });
  const stdout = result.stdout.toString();
  const stderr = result.stderr.toString();
  if (!result.success) {
    throw new Error([command, "exited with", result.exitCode, stdout, stderr].join(" "));
  }
  return { stdout, stderr };
}

function psql(args: string[], input?: string) {
  const result = run("psql", ["-X", "-w", "-v", "ON_ERROR_STOP=1", ...args], input);
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
}

function snapshot() {
  const { stdout } = run("pg_dump", [
    "-w", "--data-only", "--schema=app_platform", "--no-owner", "--no-privileges",
    "--exclude-table=app_platform.environment_graph_drafts",
    "--exclude-table=app_platform.environment_graph_promotions",
    "--exclude-table=app_platform.app_data_models",
    "--exclude-table=app_platform.environment_data_links",
    "--exclude-table=app_platform.ontology_models",
    "--exclude-table=app_platform.infrastructure_node_names",
    "--exclude-table=app_platform.infrastructure_node_settings",
    "--exclude-table=app_platform.infrastructure_stack_templates",
    "--exclude-table=app_platform.design_system_revisions",
  ]);
  // Patched pg_dump releases use a fresh psql script guard for every dump.
  return stdout.replace(/^\\(?:un)?restrict .*\n/gm, "");
}

try {
  run("initdb", ["-D", data, "--auth=trust", "--username=postgres", "--no-locale", "--encoding=UTF8"]);
  run("pg_ctl", [
    "-D", data, "-l", log, "-w", "-t", "15",
    "-o", `-c listen_addresses='' -c unix_socket_directories=${directory} -c unix_socket_permissions=0700`,
    "start",
  ]);

  psql([], `
    DO $$
    BEGIN
      IF inet_server_addr() IS NOT NULL OR current_setting('listen_addresses') <> '' THEN
        RAISE EXCEPTION 'Expected a socket-only local PostgreSQL cluster';
      END IF;
    END
    $$;
    SELECT version() AS local_postgres;

    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE authenticator LOGIN NOINHERIT;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT anon, authenticated, service_role TO authenticator;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
  `);

  const seed = "db/fixtures/atlas-juniper.sql";
  const verify = "db/verify/fixtures.sql";
  psql(["--single-transaction", "-f", "db/migrations/202612020001_create_app_platform.sql", "-f", seed]);
  psql(["--single-transaction", "-f", "db/migrations/20261202221150_allow_fixture_graph_reads.sql"]);
  psql(["--single-transaction", "-f", "db/migrations/20261202223634_store_fixture_graph_drafts.sql"]);
  psql(["--single-transaction", "-f", "db/migrations/20261202225937_store_fixture_graph_promotions.sql"]);
  psql(["--single-transaction", "-f", "db/migrations/20261203043356_store_fixture_data_models.sql"]);
  const legacyReader = connectGraphDatabase({ APP_PLATFORM_DB_SOCKET: directory });
  try {
    const { graph } = await readGraph(legacyReader, {});
    assert.ok(graph?.deployments.length);
    assert.equal(graph.deployments[0].statusChangedAt, null);
    assert.equal(graph.resources[0].statusChangedAt, null);
  } finally {
    await legacyReader.end({ timeout: 1 });
  }
  psql(["--single-transaction", "-f", "db/migrations/20261203060920_track_graph_status_changes.sql"]);
  psql(["--single-transaction", "-f", "db/migrations/20261203061144_store_fixture_ontology_models.sql"]);
  psql(["-f", "db/verify/isolation.sql", "-f", "db/verify/fixture-graph-access.sql", "-f", "db/verify/fixture-draft-access.sql"]);
  await verifyResourceObservations(directory, false);
  psql(["--single-transaction", "-f", "db/migrations/20261203065915_store_fixture_node_editors.sql"]);
  psql(["--single-transaction", "-f", "db/migrations/20261203070219_allow_fixture_resource_observations.sql"]);
  psql(["--single-transaction", "-f", "db/migrations/20261203073928_store_fixture_design_system.sql"]);
  await verifyResourceObservations(directory);
  psql(["-f", verify]);
  const initial = snapshot();

  psql(["--single-transaction", "-f", seed]);
  psql(["-f", verify]);
  assert.equal(snapshot(), initial, "The seed rerun changed schema data");
  console.log("Complete app_platform data readback is identical after rerunning the seed.");

  psql(["-f", "db/verify/fixture-promotion-access.sql"]);
  psql(["-f", "db/verify/fixture-data-access.sql", "-f", "db/verify/fixture-node-editor-access.sql"]);
  psql(["-f", "db/verify/fixture-resource-observations.sql"]);
  psql(["-f", "db/verify/fixture-design-system-access.sql"]);
  await verifyNodeEditorStorage(directory);
  psql([], `
    BEGIN;
    DO $$
    DECLARE
      resource_id constant uuid := '10000000-0000-4000-8000-000000000060';
      pending_at timestamptz;
      changed_at timestamptz;
    BEGIN
      UPDATE app_platform.resource_bindings SET status = 'deploying'
      WHERE id = resource_id RETURNING status_changed_at INTO pending_at;
      IF pending_at IS NULL THEN
        RAISE EXCEPTION 'A deploying resource is missing its status timestamp';
      END IF;
      UPDATE app_platform.resource_bindings SET status = status
      WHERE id = resource_id RETURNING status_changed_at INTO changed_at;
      IF changed_at IS DISTINCT FROM pending_at THEN
        RAISE EXCEPTION 'A repeated status changed the timestamp';
      END IF;
      PERFORM pg_sleep(0.001);
      UPDATE app_platform.resource_bindings SET status = 'destroying'
      WHERE id = resource_id RETURNING status_changed_at INTO changed_at;
      IF changed_at IS NULL OR changed_at <= pending_at THEN
        RAISE EXCEPTION 'A destroying resource is missing its latest timestamp';
      END IF;
    END $$;
    ROLLBACK;
  `);
  assert.equal(snapshot(), initial, "The isolation transaction changed schema data");
  console.log("Complete app_platform data readback is identical after the isolation rollback.");

  const reader = connectGraphDatabase({ APP_PLATFORM_DB_SOCKET: directory });
  try {
    const atlas = await readGraph(reader, {});
    assert.deepEqual(atlas.catalog.map(({ slug }) => slug), ["atlas-demo", "juniper-demo"]);
    assert.deepEqual(atlas.catalog[0].apps[0].environments, ["preview", "staging", "production"]);
    assert.deepEqual(atlas.selection, { tenant: "atlas-demo", app: "docs-web", environment: "preview" });
    assert.ok(atlas.graph);
    assert.equal(atlas.graph.resources.length, 3);
    const [latest] = atlas.graph.deployments;
    assert.ok(latest);
    assert.equal(latest.statusChangedAt, "2026-12-01T09:02:00.000Z");
    assert.ok(atlas.graph.resources.every(({ statusChangedAt }) => statusChangedAt === null));
    assert.equal(activeDeployment(atlas.graph), undefined);

    const { graph: production } = await readGraph(reader, {
      tenant: "atlas-demo", app: "docs-web", environment: "production",
    });
    assert.ok(production);
    assert.deepEqual(production.deployments.map(({ status }) => status), ["failed", "ready", "ready"]);
    assert.equal(activeDeployment(production)?.id, production.environment.activeDeploymentId);

    const { graph: staging } = await readGraph(reader, {
      tenant: "atlas-demo", app: "docs-web", environment: "staging",
    });
    assert.ok(staging);
    assert.notEqual(staging.environment.id, production.environment.id);
    assert.equal(staging.environment.activeDeploymentId, null);
    assert.deepEqual(staging.deployments, []);

    const { graph: empty } = await readGraph(reader, {
      tenant: "juniper-demo", app: "studio-web", environment: "production",
    });
    assert.ok(empty);
    assert.equal(activeDeployment(empty), undefined);
    assert.equal(empty.resources.length, 0);

    await assert.rejects(readGraph(reader, {
      tenant: "atlas-demo", app: "studio-web", environment: "production",
    }), GraphSelectionNotFound);
    assert.equal(parseSelection(new URLSearchParams("tenant=atlas-demo&environment=preview")), null);
    console.log("The fixture reader returned the expected graph and rejected mismatched scopes.");
  } finally {
    await reader.end({ timeout: 1 });
  }
  psql([], `
    INSERT INTO app_platform.apps (tenant_id, repository_id, slug, nx_project, repo_path)
    SELECT tenant_id, repository_id, 'zzz-data-no-environment', 'zzz-data-no-environment', 'apps/zzz-data-no-environment'
    FROM app_platform.apps WHERE slug = 'docs-web';
  `);
  await verifyDraftApi(directory);
  await verifyNodeEditorApi(directory);
  await verifyAppsApi(directory);
  await verifyObservabilityAndConfigurationApi(directory);
  psql(["-c", "CREATE DATABASE app_platform_preview_local"]);
  psql(["-d", "app_platform_preview_local", "--single-transaction", "-f", "db/preview/0001_managed_preview.sql"]);
  psql(["-d", "app_platform_preview_local"], `
    CREATE ROLE app_platform_preview_observer_login LOGIN;
    CREATE ROLE app_platform_preview_executor_login LOGIN;
    GRANT app_platform_preview_observer TO app_platform_preview_observer_login;
    GRANT app_platform_preview_executor TO app_platform_preview_executor_login;
  `);
  await verifyPreviewApi(directory);
  psql([], "DELETE FROM app_platform.apps WHERE slug = 'zzz-data-no-environment'");
  assert.equal(snapshot(), initial, "Draft saves, promotions, or Data writes changed live schema data");
  console.log("Live app_platform data is identical after draft saves, promotions, and Data writes.");
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    run("pg_ctl", ["-D", data, "-w", "-t", "15", "-m", "fast", "stop"]);
  }
  rmSync(directory, { recursive: true, force: true });
}
