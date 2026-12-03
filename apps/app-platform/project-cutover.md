# Project cutover

App Platform uses Project for the tenant-scoped record that owns environments.
The control plane stores it in `app_platform.projects`. The Atlas fixture
shows **Ogentic Platform** and keeps its original UUID, environment IDs,
saved ERD, drafts, promotions, and Design System revision pins. The
Infrastructure **Apps** category contains the API and UI node types. Amplify
application IDs are provider IDs.

## API and server configuration

- Use the project UUID as the `project` request parameter, selection value, and
  manifest scope. The graph catalog returns `catalog[].projects` with `id` and
  `displayName`. The legacy database slug supports fixture replay.
- `GET /api/ontology?tenant=atlas-demo&project=10000000-0000-4000-8000-000000000005` returns the saved
  Ontology object and the project display name. A PUT supplies the Ontology ID,
  title, document, and expected revision, plus `projectName` when it changes.
  The Database editor imports this model into the working ERD and persists
  the import when the editor chooses Save ERD.
- `GET /api/design-system?tenant=atlas-demo&project=10000000-0000-4000-8000-000000000005` returns one
  Design System's current document and revision history. The optional
  `revision` parameter selects a historical revision.
- Set `APP_PLATFORM_PREVIEW_PROJECT` to the project UUID for the Database Publish target. Update
  callers and server configuration in the same rollout as the migration.

## Rehearse and review

1. Rehearse against a disposable database restored from the deployment target
   or a local database created by the [Nx test](scripts/test-database.ts).
   For a fresh fixture database, apply the base migration and the
   [Atlas and Juniper seed](db/fixtures/atlas-juniper.sql) together. Apply the
   intermediate migrations in order through
   [Design System storage](db/migrations/20261203073928_store_fixture_design_system.sql).
   Load the [fixture reference assets](db/fixtures/platform-reference-assets.sql)
   before applying the [cutover migration](db/migrations/20261203091819_project_ownership_and_single_ontology.sql)
   and its [Atlas fixture rename](db/migrations/20261203092521_rename_atlas_project_to_ogentic_platform.sql).
   Finish with the [Ontology workspace migration](db/migrations/20261203093401_ontology_workspace_project_identity.sql).
   The reference seed inserts only missing assets for the two fixture projects.
   Existing project-specific designs take precedence.
2. For an existing environment, make an owner backup of the private schema.
   Capture tenant and project IDs, revision histories, and existing UI pins.
   Check Atlas for its App Platform Ontology and Design System content. If the reference assets are missing, include the fixture seed in
   the cutover transaction. If authored assets already occupy the slot, review
   the combined Ontology or an appended Design System revision with the owner
   before rollout. Preserve pinned Design System revisions.
3. As the schema owner, export the saved Ontologies for every project with more
   than one model. Run this query on the pre-cutover schema and save the JSON
   result privately as `merge-input.json`.

   ```sql
   SELECT coalesce(jsonb_agg(to_jsonb(projects)), '[]'::jsonb)
   FROM (
       SELECT tenant_id AS "tenantId", app_id AS "projectId",
           jsonb_agg(jsonb_build_object('id', id, 'name', name,
               'revision', revision, 'document', document) ORDER BY id) AS sources
       FROM app_platform.ontology_models
       GROUP BY tenant_id, app_id
       HAVING count(*) > 1
   ) AS projects;
   ```

4. Run the proposal command from this package. Review each result together with
   its source documents. The proposal combines distinct entities and
   relationships, remaps matching attributes, and reports incompatible
   definitions for manual resolution. Save an approved copy as
   `approved-merges.json` with the `conflicts` values removed. Keep each scope's
   source documents and revisions unchanged and use an existing source ID in
   the chosen result. Use an empty array when every project already has one
   model or fewer.

   ```sh
   bun scripts/review-ontology-merges.ts propose merge-input.json > proposed-merges.json
   bun scripts/review-ontology-merges.ts approve approved-merges.json > approved-merges.sql
   ```

5. Pause old clients and writers during cutover. Use owner credentials
   through the existing private connection settings. Apply the review prelude
   and the cutover migration in one error-stopping transaction. Insert the
   reviewed fixture seed as an additional `-f` before the migration if needed.
   The migration verifies the complete review inputs again under lock.
   The resulting revision advances past all the merged sources. Original
   documents are retained in the owner-only `ontology_merge_sources` table.

   ```sh
   psql -X -v ON_ERROR_STOP=1 --single-transaction \
     -f approved-merges.sql \
     -f db/migrations/20261203091819_project_ownership_and_single_ontology.sql \
     -f db/migrations/20261203092521_rename_atlas_project_to_ogentic_platform.sql \
     -f db/migrations/20261203093401_ontology_workspace_project_identity.sql
   ```

6. Update approved artifact manifests and Database Publish configuration to use
   UUIDs. Start the coordinated client and server build. Check project and
   environment switching, the two fixture projects' assets, and one
   unmodified existing UI revision pin. Verify the fixture reader and draft
   writer remain restricted to their established scopes. Confirm resources
   and deployment history against the backup. If the transaction fails,
   PostgreSQL rolls it back. To revert a committed cutover, pause writers
   and restore the pre-cutover snapshot with the previous client and server
   together. Capture any post-cutover writes for reconciliation before
   restoring.

## Acceptance checks

- Requests accept project UUIDs and reject old slugs. Renaming a project updates
  the display name while preserving its UUID and related records.
- A missing or stale merge review fails without changing the schema. An
  approved merge preserves every source for owner audit and leaves one active
  Ontology at a new revision.
- Fresh projects get one general-purpose Ontology and Design System pair.
  Existing projects with only one asset gain the missing asset.
- The Atlas and Juniper reference data is independently project-scoped.
  Atlas retains all existing Design System revisions and UI pins.
- Concurrent saves yield one winning revision. Importing an Ontology does not
  change the saved ERD before Save ERD.
