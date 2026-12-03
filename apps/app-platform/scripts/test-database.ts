import { atlasProjectId, juniperProjectId, projectWithoutEnvironmentId } from "./fixture-projects";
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
import { mergePrelude, proposeMerge, readApprovedReview } from "./review-ontology-merges";
import { ontologyToErd, parseOntology } from "../src/ontology-data";
import type { SavedOntology } from "../src/ontology-data";
import { parseDesignSystemDocument } from "../src/design-system/document";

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
    "--exclude-table=app_platform.project_data_models",
    "--exclude-table=app_platform.environment_data_links",
    "--exclude-table=app_platform.ontology_models",
    "--exclude-table=app_platform.ontology_merge_sources",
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
  psql(["--single-transaction", "-f", "db/migrations/20261203060920_track_graph_status_changes.sql"]);
  psql(["--single-transaction", "-f", "db/migrations/20261203061144_store_fixture_ontology_models.sql"]);
  psql(["--single-transaction", "-f", "db/migrations/20261203065915_store_fixture_node_editors.sql"]);
  psql(["--single-transaction", "-f", "db/migrations/20261203070219_allow_fixture_resource_observations.sql"]);
  psql(["--single-transaction", "-f", "db/migrations/20261203073928_store_fixture_design_system.sql"]);
  const referenceSeed = "db/fixtures/platform-reference-assets.sql";
  psql(["--single-transaction", "-f", referenceSeed]);
  const cutover = "db/migrations/20261203091819_project_ownership_and_single_ontology.sql";
  const tenantId = "90000000-0000-4000-8000-000000000070";
  const repoId = "90000000-0000-4000-8000-000000000071";
  const projectId = "90000000-0000-4000-8000-000000000072";
  const sources: SavedOntology[] = [
    { id: "90000000-0000-4000-8000-000000000073", name: "Source one", revision: 1, document: {
      description: "", entities: [{ id: "90000000-0000-4000-8000-000000000075", name: "Author", attributes: [] }], relationships: [],
    } },
    { id: "90000000-0000-4000-8000-000000000074", name: "Source two", revision: 3, document: {
      description: "", entities: [{ id: "90000000-0000-4000-8000-000000000076", name: "Article", attributes: [] }], relationships: [],
    } },
  ];
  psql(["--single-transaction"], `
    INSERT INTO app_platform.tenants (id, slug, is_fixture) VALUES ('${tenantId}', 'merge-rehearsal', true);
    INSERT INTO app_platform.repositories (id, tenant_id) VALUES ('${repoId}', '${tenantId}');
    INSERT INTO app_platform.apps (id, tenant_id, repository_id, slug, nx_project, repo_path)
    VALUES ('${projectId}', '${tenantId}', '${repoId}', 'merge-rehearsal', 'merge-rehearsal', 'apps/merge-rehearsal');
    INSERT INTO app_platform.ontology_models (tenant_id, app_id, id, name, revision, document)
    VALUES ${sources.map(({ id, name, revision, document }) =>
      `('${tenantId}', '${projectId}', '${id}', '${name}', ${revision}, '${JSON.stringify(document)}')`).join(", ")};
  `);
  const mergeInput = { tenantId, projectId, sources };
  const proposal = proposeMerge(mergeInput);
  assert.deepEqual(proposal.conflicts, []);
  assert.deepEqual(proposal.result?.document.entities.map(({ name }) => name), ["Author", "Article"]);
  const incompatible = structuredClone(mergeInput);
  incompatible.sources[1].document.entities[0].name = "Author";
  incompatible.sources[1].document.entities[0].attributes = [{
    id: "90000000-0000-4000-8000-000000000077", name: "name", type: "string", key: "none", required: true,
  }];
  assert.equal(proposeMerge(incompatible).result, null);
  assert.throws(() => psql(["--single-transaction", "-f", cutover]), /needs one reviewed merge/);
  const approved = readApprovedReview({ ...mergeInput, result: proposal.result });
  const runCutover = (review: typeof approved) =>
    psql(["--single-transaction", "-f", "-", "-f", cutover], mergePrelude([review]));
  const stale = structuredClone(approved);
  stale.sources[1].document.description = "Different saved content";
  assert.throws(() => runCutover(stale), /merge inputs changed/);
  assert.equal(run("psql", ["-XqAt", "-c", "SELECT to_regclass('app_platform.apps') IS NOT NULL"]).stdout.trim(), "t");
  runCutover(approved);
  const renameAtlas = "db/migrations/20261203092521_rename_atlas_project_to_ogentic_platform.sql";
  psql(["--single-transaction", "-f", renameAtlas]);
  psql(["--single-transaction", "-f", renameAtlas]);
  function readLocal<T>(query: string) {
    return JSON.parse(run("psql", ["-XqAt", "-c", query]).stdout) as T;
  }
  const merged = readLocal<SavedOntology>(`
    SELECT jsonb_build_object('id', id, 'name', name, 'revision', revision, 'document', document)
    FROM app_platform.ontology_models WHERE tenant_id = '${tenantId}' AND project_id = '${projectId}'
  `);
  assert.deepEqual(merged, { ...approved.result, revision: 4 });
  assert.deepEqual(readLocal<SavedOntology[]>(`
    SELECT jsonb_agg(jsonb_build_object('id', model_id, 'name', name, 'revision', revision, 'document', document) ORDER BY model_id)
    FROM app_platform.ontology_merge_sources WHERE tenant_id = '${tenantId}' AND project_id = '${projectId}'
  `), sources);
  assert.deepEqual(readLocal(`
    SELECT jsonb_build_array(
      has_table_privilege('app_platform_fixture_draft_writer', 'app_platform.ontology_merge_sources', 'SELECT'),
      has_any_column_privilege('app_platform_fixture_draft_writer', 'app_platform.ontology_models', 'INSERT'),
      has_column_privilege('app_platform_fixture_draft_writer', 'app_platform.ontology_models', 'document', 'UPDATE')
    )
  `), [false, false, true]);
  assert.ok(parseDesignSystemDocument(readLocal(`
    SELECT document FROM app_platform.design_system_revisions WHERE tenant_id = '${tenantId}' AND project_id = '${projectId}'
  `)), "Populate only the missing Design System");
  const readReference = (project: string) => readLocal<SavedOntology["document"]>(`
    SELECT document FROM app_platform.ontology_models WHERE project_id = '${project}'
  `);
  const atlasOntology = readReference(atlasProjectId);
  const juniperOntology = readReference(juniperProjectId);
  assert.ok(parseOntology(atlasOntology)?.entities.some(({ name }) => name === "Project"));
  psql(["--single-transaction", "-f", "db/migrations/20261203093401_ontology_workspace_project_identity.sql"]);
  for (const [project, before] of [[atlasProjectId, atlasOntology], [juniperProjectId, juniperOntology]] as const) {
    const documented = readReference(project);
    assert.equal(documented.entities.length, 27);
    assert.ok(documented.entities.every(({ description }) => description?.trim()));
    assert.ok(parseOntology(documented));
    assert.deepEqual(ontologyToErd(documented), ontologyToErd(before));
  }
  const readAllAssets = () => readLocal(`
    SELECT jsonb_build_object(
      'ontology', (SELECT jsonb_agg(to_jsonb(o) ORDER BY tenant_id, project_id) FROM app_platform.ontology_models o),
      'design', (SELECT jsonb_agg(to_jsonb(d) ORDER BY tenant_id, project_id, revision) FROM app_platform.design_system_revisions d)
    )
  `);
  const assets = readAllAssets();
  psql(["--single-transaction", "-f", referenceSeed]);
  assert.deepEqual(readAllAssets(), assets);
  console.log("Project cutover rejected missing and stale reviews, preserved source history, and verified starter and fixture assets.");
  psql(["-f", "db/verify/isolation.sql", "-f", "db/verify/fixture-graph-access.sql", "-f", "db/verify/fixture-draft-access.sql"]);
  psql(["--single-transaction"], `
    REVOKE SELECT (status_changed_at) ON app_platform.deployments, app_platform.resource_bindings
      FROM app_platform_fixture_reader;
    REVOKE SELECT (tenant_id, environment_id, bucket_binding_id, object_key, version_id)
      ON app_platform.object_artifacts FROM app_platform_fixture_reader;
    REVOKE SELECT (tenant_id, environment_id, resource_binding_id, model_version, dimensions, distance_metric)
      ON app_platform.vector_indexes FROM app_platform_fixture_reader;
  `);
  const limited = connectGraphDatabase({ APP_PLATFORM_DB_SOCKET: directory });
  try {
    const { graph } = await readGraph(limited, {});
    assert.ok(graph?.deployments.length);
    assert.equal(graph.deployments[0].statusChangedAt, null);
    assert.equal(graph.resources[0].statusChangedAt, null);
  } finally {
    await limited.end({ timeout: 1 });
  }
  await verifyResourceObservations(directory, false);
  psql(["--single-transaction"], `
    GRANT SELECT (status_changed_at) ON app_platform.deployments, app_platform.resource_bindings
      TO app_platform_fixture_reader;
    GRANT SELECT (tenant_id, environment_id, bucket_binding_id, object_key, version_id)
      ON app_platform.object_artifacts TO app_platform_fixture_reader;
    GRANT SELECT (tenant_id, environment_id, resource_binding_id, model_version, dimensions, distance_metric)
      ON app_platform.vector_indexes TO app_platform_fixture_reader;
  `);
  await verifyResourceObservations(directory);
  psql(["-f", verify]);
  const initial = snapshot();

  psql(["--single-transaction", "-f", seed, "-f", referenceSeed]);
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
    assert.deepEqual(atlas.catalog[0].projects[0].environments, ["preview", "staging", "production"]);
    assert.deepEqual(atlas.selection, { tenant: "atlas-demo", project: atlasProjectId, environment: "preview" });
    assert.ok(atlas.graph);
    assert.equal(atlas.graph.project.id, atlasProjectId);
    assert.equal(atlas.graph.project.displayName, "Ogentic Platform");
    assert.equal(atlas.catalog[0].projects[0].displayName, "Ogentic Platform");
    await assert.rejects(readGraph(reader, {
      tenant: "atlas-demo", project: "docs-web", environment: "preview",
    }), GraphSelectionNotFound);
    assert.equal(atlas.graph.resources.length, 3);
    const [latest] = atlas.graph.deployments;
    assert.ok(latest);
    assert.equal(latest.statusChangedAt, "2026-12-01T09:02:00.000Z");
    assert.ok(atlas.graph.resources.every(({ statusChangedAt }) => statusChangedAt === null));
    assert.equal(activeDeployment(atlas.graph), undefined);

    const { graph: production } = await readGraph(reader, {
      tenant: "atlas-demo", project: atlasProjectId, environment: "production",
    });
    assert.ok(production);
    assert.deepEqual(production.deployments.map(({ status }) => status), ["failed", "ready", "ready"]);
    assert.equal(activeDeployment(production)?.id, production.environment.activeDeploymentId);

    const { graph: staging } = await readGraph(reader, {
      tenant: "atlas-demo", project: atlasProjectId, environment: "staging",
    });
    assert.ok(staging);
    assert.notEqual(staging.environment.id, production.environment.id);
    assert.equal(staging.environment.activeDeploymentId, null);
    assert.deepEqual(staging.deployments, []);

    const { graph: empty } = await readGraph(reader, {
      tenant: "juniper-demo", project: juniperProjectId, environment: "production",
    });
    assert.ok(empty);
    assert.equal(activeDeployment(empty), undefined);
    assert.equal(empty.resources.length, 0);

    await assert.rejects(readGraph(reader, {
      tenant: "atlas-demo", project: juniperProjectId, environment: "production",
    }), GraphSelectionNotFound);
    assert.equal(parseSelection(new URLSearchParams("tenant=atlas-demo&environment=preview")), null);
    console.log("The fixture reader returned the expected graph and rejected mismatched scopes.");
  } finally {
    await reader.end({ timeout: 1 });
  }
  psql([], `
    INSERT INTO app_platform.projects (id, tenant_id, repository_id, slug, nx_project, repo_path)
    SELECT '${projectWithoutEnvironmentId}', tenant_id, repository_id, 'zzz-data-no-environment', 'zzz-data-no-environment', 'apps/zzz-data-no-environment'
    FROM app_platform.projects WHERE id = '${atlasProjectId}';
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
  psql(["--single-transaction"], `
    DELETE FROM app_platform.design_system_revisions WHERE project_id IN (
      SELECT id FROM app_platform.projects WHERE slug = 'zzz-data-no-environment'
    );
    DELETE FROM app_platform.ontology_models WHERE project_id IN (
      SELECT id FROM app_platform.projects WHERE slug = 'zzz-data-no-environment'
    );
    DELETE FROM app_platform.projects WHERE slug = 'zzz-data-no-environment';
  `);
  assert.equal(snapshot(), initial, "Draft saves, promotions, or Data writes changed live schema data");
  console.log("Live app_platform data is identical after draft saves, promotions, and Data writes.");
} finally {
  if (existsSync(join(data, "postmaster.pid"))) {
    run("pg_ctl", ["-D", data, "-w", "-t", "15", "-m", "fast", "stop"]);
  }
  rmSync(directory, { recursive: true, force: true });
}
