# App Platform ontology

This is the reference for App Platform's own concepts. Use it to determine which
project or environment owns a record, what a saved or promoted design represents,
and which deployment the environment identifies as serving.

The structure follows Stanford's [Ontology Development 101](https://protege.stanford.edu/publications/ontology_development/ontology101.pdf).
Start with questions the model must answer, then define the concepts and
relationships that answer them. PostgreSQL and the application validators
enforce the rules described here. [W3C SHACL](https://www.w3.org/TR/shacl/)
provides a validation reference if an RDF export gains a consumer.

## Relationships

```mermaid
flowchart LR
    Tenant["Tenant"] -->|"owns repositories"| Repo["Repository"]
    Repo -->|"contains projects in the same tenant"| Project["Project"]
    Tenant -->|"owns infrastructure targets"| Target["AWS target"]
    Project -->|"defines environments"| Env["Environment"]
    Env -->|"selects one same-tenant target"| Target
    Env -->|"has at most one current draft"| Draft["Infrastructure draft"]
    Draft -->|"copies a saved revision into history"| Promotion["Promoted graph snapshot"]
    Env -->|"owns deployment history"| Deploy["Deployment"]
    Env -->|"points to zero or one serving deployment"| Deploy
    Env -->|"owns recorded resources"| Resource["Resource binding"]
    Draft -->|"contains nodes and directed links"| Node["Draft node"]
    Node -->|"UI node has environment-scoped settings"| UI["UI draft"]
    Project -->|"owns one"| Ontology["Ontology"]
    Project -->|"owns one"| System["Design System"]
    System -->|"holds immutable revisions"| DS["Design System revision"]
    Project -->|"can save one"| ERD["ERD"]
    Ontology -->|"can be imported into"| ERD
    UI -->|"may select one same-project revision"| DS
    Env -->|"scopes contract approval"| API["Approved API artifact"]
    API -->|"describes operations"| Op["API operation"]
    UI -->|"HTTP module may pin an operation"| Op
```

The arrows show ownership and references. They do not show an execution order.
For the physical tables and data lineage, see the [database design notes](database-design.md).
Use the [control-plane migration](db/migrations/202612020001_create_app_platform.sql)
and the [Project cutover migration](db/migrations/20261203091819_project_ownership_and_single_ontology.sql) for current ownership constraints.

## Core concepts and identity

| Concept | Ownership and identity | Relationships and enforcement |
| --- | --- | --- |
| Tenant, principal, membership | A tenant has a UUID and a unique slug. A principal has a UUID and at most one Supabase Auth user. A membership is keyed by tenant and principal. | A tenant grants access through memberships. SQL requires an Auth user for a user principal and an empty Auth subject for a fixture principal. The [fixture policies](db/migrations/20261202221150_allow_fixture_graph_reads.sql) scope demo reads. |
| Repository, project, AWS target | Each record belongs to one tenant. A project UUID identifies the record in APIs. Its editable display name appears in the picker. The Nx project is unique within the tenant and repository. | A project belongs to one repository. Each environment names one AWS target. SQL uses tenant-scoped foreign keys for both relationships. [Schema](db/migrations/202612020001_create_app_platform.sql) |
| Environment | A project owns zero or more environments. A name is unique within the tenant and project. | The environment owns deployments, operations, and resource bindings. Its nullable serving pointer targets a deployment in that same environment. The [environment reader](src/server/read-graph.ts) resolves tenant, project, and environment together. |
| Deployment and template version | A deployment has a UUID in its tenant and environment, a source commit and digests, and a build status. A template version is keyed by template key and version. | Deployment history holds multiple builds. The serving pointer selects at most one. Build status and serving selection are separate facts. [Schema](db/migrations/202612020001_create_app_platform.sql), [selection helper](src/graph-model.ts) |
| Operation, audit event, dispatch request | An operation has a UUID and a tenant-scoped idempotency key. It references a same-tenant requester membership and an optional deployment in its own environment. | Audit events can record an actor or operation. An operation can have one dispatch row. Demo operations represent recorded terminal outcomes. [Schema](db/migrations/202612020001_create_app_platform.sql), [fixture verification](db/verify/fixtures.sql) |
| Resource binding | A recorded stack, bucket, or vector index has a UUID, a kind, and a logical key unique within its environment. | An optional provider reference identifies deployed infrastructure. Object artifacts and vector indexes refer to bindings of the appropriate kind and scope. [Schema](db/migrations/202612020001_create_app_platform.sql), [graph reader](src/server/read-graph.ts) |
| Infrastructure draft and directed link | A tenant and environment have at most one saved draft document. Inside it, each node has an ID, type, name, and position, and each link has a source and target. | The validator checks IDs, node types, and endpoints. A link must join two distinct nodes in that document. Optimistic revision checks protect concurrent saves. [Draft migration](db/migrations/20261202223634_store_fixture_graph_drafts.sql), [draft validator](src/draft-data.ts), [draft store](src/server/graph-drafts.ts) |
| Promoted graph snapshot | The key is tenant, environment, and source draft revision. History can retain multiple snapshots. | Promotion reads and checks the current saved revision under the draft lock, then stores its graph document. The greatest source revision is the current intended graph. Repeating a successful promotion recognizes the existing snapshot and reports the current intended revision. [Promotion store](src/server/graph-promotions.ts), [promotion migration](db/migrations/20261202225937_store_fixture_graph_promotions.sql) |
| Logical node, node settings, stack template | A verified mapping can associate a native binding with a project-level logical identity. Names are keyed by tenant, project, and logical node key. Settings are keyed by tenant, environment, and logical node key. A template revision adds owning stack and revision. | Draft-only keys derive from saved draft node IDs. Matching display names do not establish identity. An editor can select the owning stack in its graph scope. The store and API enforce scope and optimistic revision checks. [Node editor migration](db/migrations/20261203065915_store_fixture_node_editors.sql), [node editor API](src/server/node-editor-api.ts) |
| Approved API artifact and operation | Approval uses tenant, project, environment, and artifact ID in the server registry. Repository, commit, path, and SHA-256 identify the approved bytes. An operation is identified by its ID within that contract. | The API editor stores an artifact pin. A UI HTTP module can pin the artifact digest, operation ID, and input and output fingerprints. The server checks changed pins against the scoped artifact. [Registry](src/server/api-artifacts.ts), [API types](src/node-editors/apps/api-data.ts), [node editor API](src/server/node-editor-api.ts) |
| UI draft and Design System revision | A UI draft is a composition in an environment-scoped UI node's settings. A Design System revision is keyed by tenant, project, and revision. | A UI draft may select one revision from the same project. A revision contains reusable tokens, components, and layouts. The library is append-only and available from the project's environments. See [Design System](design-system.md), [UI document](src/node-editors/apps/ui-document.ts), and [revision migration](db/migrations/20261203073928_store_fixture_design_system.sql). |
| Authored ontology model, ERD, Database link | The Ontology workspace stores models by tenant, project, and model ID. A saved ERD belongs to the platform. An environment can select one Database block for it. | Customers author entities and field relationships in the Ontology workspace. Import adds entities and relationships to the working ERD. The ERD updates in storage on Save ERD. SQL and the data model API scope the Database link to the environment. [Ontology model](src/ontology-data.ts), [ERD merge](src/ontology-erd.ts), [data model API](src/server/data-models.ts) |

Atlas **Ogentic Platform** opens the App Platform reference in its Ontology workspace.
The fixture also supplies an independent copy for Juniper **Studio Web**.
Select an entity or arrow on the graph to edit it in Details. An entity can
have a short definition and citations with notes about how each term applies.
The graph follows the authored field references. For example,
`Environment.active_deployment_id` points to `Deployment.id`, and
`Deployment.environment_id` points back to the owning environment.

The curated terms include the Schema.org Project definition, W3C PROV-O
Activity for executed work, and OpenAPI’s Operation Object for API contracts.
Citations are part of the Ontology document and its export. ERD import
continues to use entities, attributes, and field references. [Schema.org
Project](https://schema.org/Project) · [W3C PROV-O Activity](https://www.w3.org/TR/prov-o/#Activity)
· [OpenAPI Operation Object](https://spec.openapis.org/oas/v3.0.3#operation-object)

Other projects initialize with a Category and Item example. Projects with
multiple legacy Ontologies move to a single owner-reviewed revision, with the
inputs preserved in the migration archive.

## Saved, promoted, and serving

| Question | Where to look | Meaning |
| --- | --- | --- |
| What did an editor save? | Current environment draft and its revision | The graph design saved with nodes, layout, and links. Node editor settings and stack template revisions have their own stores. |
| What design is intended for the environment? | Highest promoted source revision | A snapshot of the graph document for that saved draft revision. A newer saved draft can exist alongside it. |
| What is serving? | Environment's active deployment pointer | The selected deployment, or no serving deployment when the pointer is empty. The newest record in history can have a different status. |

In the [Atlas fixtures](db/fixtures/atlas-juniper.sql), **Ogentic Platform** Preview
has one ready deployment in its history and an empty serving pointer.
Production has two ready deployments and a newer failed candidate. Its pointer
selects the ready `atlas-production-active` fixture. The seed uses synthetic
revisions and provider references are empty. [Fixture assertions](db/verify/fixtures.sql)

The [local draft verification](scripts/test-drafts.ts) saves an Atlas Preview
draft, promotes that saved revision, reads it back in history, and compares the
live graph across the operation. This provides a worked example of a saved
revision becoming intended configuration while the serving pointer keeps its
previous value. The [live canvas](src/graph-view.tsx) shows recorded resources
as cards and deployment history in Details. The live canvas currently contains
resource cards without edges. Draft links come from the saved graph document.

Two other version relationships matter in the Customer Directory example.
The [sample UI](src/node-editors/apps/ui-document.ts) selects an project-scoped
Design System revision and can pin the approved search operation for its own
environment. Picking another Design System revision updates the UI draft
when the editor saves it. See the [worked Design System example](design-system.md#customer-directory).

## Prioritized proposals

1. **Use one set of lifecycle terms across the platform.** Preview and Production
   demonstrate that a ready build, a promoted design, and a serving deployment
   are different states. Audit the labels in the graph, inspector, and editors
   against the table above. Verify a save, a promotion, and a failed candidate
   with the fixture suite and confirm each state has an unambiguous label.
2. **Make node identity and scope easier to inspect.** The current model has
   project-level names and environment-level settings, with native identities
   linked through explicit mappings. Evaluate showing these scopes in Details.
   Verify a pair of explicitly mapped bindings and two unrelated bindings with
   the same display name. [Identity tests](scripts/test-node-editors.ts)
3. **Check example drift when contracts change.** The handbook points to
   validators and migrations and the fixture suite already checks the main
   cases. Evaluate checking the named Preview and Production examples and the
   revision-pin walkthrough together whenever those sources change. Keep the
   existing fixture checks as the executable source of truth.
