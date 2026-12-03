# App Platform

## Purpose

The `app-platform` Nx project owns the tenant control-plane schema, the
Atlas and Juniper fixtures, and the local environment graph explorer.

## Boundaries

Supabase Auth owns sign-in. The private `app_platform` schema owns tenant and
deployment metadata. AWS owns the eventual deployed resources, objects, and
vectors. The fixture records are synthetic, with empty provider references.
The explorer reads fixture data through a loopback server. Component labels
describe the records and capability types shown on the canvas. Draft edits
have their own storage and leave live records intact.

## Ontology

See the [platform ontology](platform-ontology.md) for identity, scope,
relationships, and the Atlas deployment walkthrough. The
[Design System reference](design-system.md) covers the built-in interface and
the project-authored library.

- The [migration](db/migrations/202612020001_create_app_platform.sql) defines
  principals, memberships, and the tenant-scoped repository and project hierarchy.
  Environments own deployment history and a nullable serving pointer.
- An operation points to a requester and can target a deployment. Audit
  events describe operations, and the outbox holds dispatch requests.
- Bucket and vector index bindings connect objects and chunks to the
  environment that owns them.
- The [seed](db/fixtures/atlas-juniper.sql) supplies deterministic control-plane
  states. The [fixture checks](db/verify/fixtures.sql) verify those states, and
  the [isolation checks](db/verify/isolation.sql) verify the database boundaries.
- The [fixture reader migration](db/migrations/20261202221150_allow_fixture_graph_reads.sql)
  scopes the explorer's database role to the two demo tenants. The
  [graph endpoint](src/server/graph-api.ts) reads one tenant, project, and
  environment at a time.
- The [live canvas](src/graph-view.tsx) shows the environment's recorded
  resource bindings. Details shows environment scope and deployment history
  or the selected resource. The
  [component catalog](src/graph-model.ts) maps supported records to CDK Blocks
  labels and retains native resource types for the rest.
- The [draft editor](src/draft-editor.tsx) opens a saved design or copies the
  live graph. It uses the [Block palette](src/draft-catalog.ts) and saves node
  types, names, positions, and links.
- The [draft migration](db/migrations/20261202223634_store_fixture_graph_drafts.sql)
  gives each fixture environment one shared draft. A
  [save revision](src/server/graph-drafts.ts) protects newer edits from stale
  browser tabs.
- The [node editor migration](db/migrations/20261203065915_store_fixture_node_editors.sql)
  stores project-wide display names, environment-specific settings, and template
  revisions for each stack. Match native resources across environments through
  verified logical identity mappings. A matching label alone does not join
  resources. Only the Database editor can publish, through its existing review
  flow.
- The Apps palette adds API nodes that inspect approved generated OpenAPI
  contracts and UI nodes that compose components with browser modules. The
  Design System stores reusable tokens, components, and layouts by project
  revision. UI drafts stay on their selected revision until an editor previews
  and adopts an update. The isolated preview uses fixtures.

## Project assets

Each project has one Ontology and one Design System. Every environment in that
project shares the same assets. Its UUID identifies it in the API, and the
project name is editable from Ontology. The [Ontology workspace](src/ontology-view.tsx)
shows entities and relationships on a graph. Details holds descriptions and
citations. UI nodes can pin an immutable Design System
revision. An Ontology import edits the Database ERD locally until Save ERD.

Atlas **Ogentic Platform** opens the App Platform Ontology and has its Design System
reference assets. See the [Project cutover runbook](project-cutover.md) for
the API contract, starter templates, and migration checks.

## Key Terms

- **Fixture principal** is a synthetic identity with no Supabase Auth subject.
- **Active deployment** is the build an environment records as serving.
- **Resource binding** maps a logical template resource to its provider reference.
- **Fixture reader** is the server's PostgreSQL role with column and row limits
  for the Atlas and Juniper graph.
- **Fixture draft writer** is the server's role for reading and saving design
  drafts within those two tenants.
