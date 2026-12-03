# App Platform Agent Contract

## Operational Flow

Run the local database checks through the package's Nx targets. Put the
PostgreSQL 15 or newer binaries (`initdb`, `pg_ctl`, `psql`, and `pg_dump`)
from a single installation on `PATH`. The test creates and removes a
disposable cluster with a private Unix socket.

Apply the versioned migration and seed in a single transaction with psql
error stopping enabled. Run the seed alone in a single transaction to
exercise replay. Use the fixture verification SQL to read back the data and
the isolation SQL for rollback-only constraint and privilege checks.

Run the explorer with `bun run nx run app-platform:start` and open
`http://127.0.0.1:5193`. Use `APP_PLATFORM_DB_SOCKET` for a disposable local
Postgres cluster initialized with the schema, seed, and fixture reader
migration. Apply the draft migration to the disposable database before
testing the editor. Set the socket setting to the absolute path of the
cluster's Unix socket directory.

For MangoVoice, apply the separately reviewed fixture reader migration through
the migration owner. Set the fixture reader's password outside the migration.
Give the local server `APP_PLATFORM_DB_PASSWORD` and the absolute
`APP_PLATFORM_DB_CA_FILE` for the Supabase root certificate. Keep these
settings in the server environment. The server connects as
`app_platform_fixture_reader` with TLS hostname and certificate verification.

Review the draft storage and write access migration separately before applying
it to MangoVoice. Set the draft writer password outside the migration and give
the local server `APP_PLATFORM_DB_WRITER_PASSWORD` through its environment.
The server uses the same CA file for the writer connection.

The Database publisher binds one disposable or hosted non-production target
using the server-only `APP_PLATFORM_PREVIEW_*` settings. Set
`APP_PLATFORM_PREVIEW_PROJECT=10000000-0000-4000-8000-000000000005` and
`APP_PLATFORM_PREVIEW_ENVIRONMENT=staging` to bind Atlas Ogentic Platform Staging.
Without that setting, the binding applies to Preview. Use the isolated
target's own database credentials and target ID. The MangoVoice base project
serves the fixture control plane.

The Apps API node includes a synthetic OpenAPI sample. To load another
approved generated contract, set the server-only
`APP_PLATFORM_API_ARTIFACTS_FILE` to an absolute path outside the checkout.
Use a JSON array with `id`, `label`, `tenant`, `project`, `environment`, `file`,
`repository`, `revision`, `path`, and `sha256` in each entry. Use the tenant slug,
project UUID, and environment name. Supply the absolute path of the local YAML, the `owner/repository`
name, the full source commit, the repository-relative artifact path, and the
SHA-256 digest of the approved bytes. Keep private artifacts and their manifest
outside the source tree. The service pipeline owns generation.

Follow the [Project cutover runbook](project-cutover.md) for fixture setup,
reviewed Ontology merges, and coordinated server and database rollout. Use the
SQL and HTTP checks to verify immutable revisions and fixture writer grants.

Build the public Preview demo locally with
`bun run nx run app-platform:publish --mode=hosted-demo`. The build uses
`fixtures/hosted-preview.json`, exported by `readGraph` from a disposable
Postgres cluster seeded with `db/fixtures/atlas-juniper.sql`. Export future
revisions only from disposable fixture databases. Deploy the contents of
`dist` with Amplify Gen 3 prebuilt deployment to the `ogentic-app-platform`
app in the Thom Engineering Sandbox. The hosted demo canvas saves drafts in
session storage.

Build the hosted editor and its Node.js API locally with
`bun run nx run app-platform:bundle-amplify`. Deploy `.amplify` to the
target Amplify environment as a prebuilt bundle. Set
`APP_PLATFORM_EDITOR_ORIGIN` to that environment's URL origin and keep
`APP_PLATFORM_EDITOR_KEY`, `APP_PLATFORM_DB_PASSWORD`, and
`APP_PLATFORM_DB_WRITER_PASSWORD` in Amplify runtime secrets. The hosted
reader and writer logins inherit the existing fixture roles. Production uses
`app_platform_amplify_prod_reader` and `app_platform_amplify_prod_writer`.
Set
`APP_PLATFORM_DB_POOLER_HOST` from Supabase and `APP_PLATFORM_DB_CA_PEM`
to the verified Supabase CA. The hosted server requires an editor session
for every API request and checks the request origin on writes.

## Required Verification Parameters Within Nested Context

Run `bun run nx run app-platform:typecheck` and `bun run nx run app-platform:test`.
Run `bun run nx run testing:test` for repository documentation changes.
Run `bun run nx show projects` for workspace metadata changes and
`bun run nx run app-platform:publish` for changes to the browser build.

## Required Invariants Within Folder Context

Keep `app_platform` private and scoped references enforced by the database.
Fixture principals have no Auth subjects. Fixture operations are terminal and
create no outbox rows. Leave live provider references empty in fixtures.
Bind the demo to loopback and keep database credentials out of the browser
and the checked-in source. Use the fixture reader for live data and resolving
draft scope. Use the draft writer to load and save draft documents. Live
graph edges come from stored relationships. Draft links belong to the design
document.
