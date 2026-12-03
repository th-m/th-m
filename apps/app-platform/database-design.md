# Tenant app platform database design

Proposed Postgres model for the [tenant app platform](architecture-plan.md). The `app_platform` schema holds the control plane. Supabase Auth owns sign-in. AWS stores deployed resources, object bytes, and vectors.

## Tenants, repositories, and environments

```mermaid
erDiagram
    direction TB
    AUTH_USERS |o--o| PRINCIPALS : authenticates
    PRINCIPALS ||--o{ TENANT_MEMBERSHIPS : holds
    TENANTS ||--o{ TENANT_MEMBERSHIPS : grants
    TENANTS ||--o{ REPOSITORIES : connects
    TENANTS ||--o{ AWS_TARGETS : configures
    REPOSITORIES ||--o{ PROJECTS : contains
    PROJECTS ||--o{ ENVIRONMENTS : defines
    AWS_TARGETS ||--o{ ENVIRONMENTS : hosts
    AUTH_USERS {
        uuid id PK
    }
    PRINCIPALS {
        uuid id PK
        uuid auth_user_id FK, UK
        text kind
    }
    TENANTS {
        uuid id PK
        text slug UK
        boolean is_fixture
    }
    TENANT_MEMBERSHIPS {
        uuid tenant_id PK, FK
        uuid principal_id PK, FK
        text role
        timestamptz revoked_at
    }
    REPOSITORIES {
        uuid id PK
        uuid tenant_id FK
        bigint github_repository_id
        bigint github_installation_id
    }
    AWS_TARGETS {
        uuid id PK
        uuid tenant_id FK
        text ownership
        text region
        text deploy_role_arn
    }
    PROJECTS {
        uuid id PK
        uuid tenant_id FK
        uuid repository_id FK
        text nx_project
        text repo_path
    }
    ENVIRONMENTS {
        uuid id PK
        uuid tenant_id FK
        uuid project_id FK
        uuid aws_target_id FK
        text name
    }
```

`AUTH_USERS` is the existing Supabase `auth.users` table. A real principal links to one Auth subject. Fixture principals have no Auth subject. Revocation removes access while preserving the principal and membership for audit. AWS targets can point to platform-managed or customer-connected accounts. The AWS role is referenced by ARN and assumed with short-lived credentials.

## Templates, deployments, and operations

```mermaid
erDiagram
    direction TB
    ENVIRONMENTS ||--o{ DEPLOYMENTS : builds
    ENVIRONMENTS |o--o| DEPLOYMENTS : serves
    TEMPLATE_VERSIONS ||--o{ DEPLOYMENTS : specifies
    ENVIRONMENTS ||--o{ OPERATIONS : receives
    DEPLOYMENTS |o--o{ OPERATIONS : targets
    OPERATIONS ||--o| DISPATCH_OUTBOX : dispatches
    OPERATIONS |o--o{ AUDIT_EVENTS : explains
    DEPLOYMENTS {
        uuid id PK
        uuid environment_id FK
        text commit_sha
        text source_digest
        text amplify_deployment_id
        text build_status
    }
    TEMPLATE_VERSIONS {
        text template_key PK
        text version PK
        text manifest_digest
    }
    OPERATIONS {
        uuid id PK
        uuid tenant_id FK
        uuid environment_id FK
        uuid deployment_id FK
        uuid requested_by FK
        text kind
        text idempotency_key
        text status
    }
    DISPATCH_OUTBOX {
        uuid operation_id PK, FK
        text qualified_function_arn
        timestamptz available_at
        timestamptz lease_until
        timestamptz dispatched_at
    }
    AUDIT_EVENTS {
        uuid id PK
        uuid tenant_id FK
        uuid operation_id FK
        uuid actor_id FK
        timestamptz occurred_at
        text action
    }
```

Deployments record the source digest, template version, provider ID, and build status. The environment owns a nullable active deployment reference and the Amplify app and environment IDs. Update the active reference after the provider confirms the alias target. Operations record the request hash, provider execution ARN, and safe status details. A provider timeout can move an operation to `reconciling` until its outcome is known.

## AWS resources, objects, and vectors

```mermaid
erDiagram
    direction TB
    ENVIRONMENTS ||--o{ RESOURCE_BINDINGS : provisions
    RESOURCE_BINDINGS ||--o{ OBJECT_ARTIFACTS : stores
    RESOURCE_BINDINGS ||--o| VECTOR_INDEXES : describes
    OBJECT_ARTIFACTS ||--o{ VECTOR_ENTRIES : supplies
    VECTOR_INDEXES ||--o{ VECTOR_ENTRIES : indexes
    RESOURCE_BINDINGS {
        uuid id PK
        uuid environment_id FK
        text logical_key
        text kind
        text provider_ref
        timestamptz observed_at
    }
    OBJECT_ARTIFACTS {
        uuid id PK
        uuid bucket_binding_id FK
        text object_key
        text version_id
        text sha256
    }
    VECTOR_INDEXES {
        uuid id PK
        uuid resource_binding_id FK, UK
        text model_version
        int dimensions
        text distance_metric
    }
    VECTOR_ENTRIES {
        uuid vector_index_id PK, FK
        text vector_key PK
        uuid object_artifact_id FK
        int chunk_number
        text status
    }
```

Resource bindings map a logical template resource to its AWS identity and last observed status. Object rows describe immutable S3 versions. Vector entries map each indexed chunk to its object and index. Check bucket and index binding kinds when writing their metadata.

## Integrity and access

| Rule | Database contract |
| --- | --- |
| Tenant and environment scope | Every tenant-owned table carries `tenant_id` even where omitted from a diagram. Use composite foreign keys on `(tenant_id, id)` and `(tenant_id, environment_id, id)` for scoped references. Deployments, operations, S3 objects, and vectors can refer only to parents in their scope. |
| Tenant identity | Resolve the verified Supabase subject to a principal and check an active membership in each request. Use a unique tenant slug and project UUID in requests, and unique environment names per project. Keep fixture identities ineligible for real sign-in. |
| Idempotent operations | Uniquely bind `(tenant_id, idempotency_key)` to one request hash. A partial unique index admits one in-flight provision, deploy, promote, or rollback operation per environment. `reconciling` holds that slot. |
| Serving deployment | The active deployment foreign key includes tenant and environment. The API updates it transactionally with the observed alias result and audit event. |
| Storage lineage | Scope object uniqueness to bucket binding, key, and version. Give vector keys a stable derivation from object version, chunk, and model release. Keep model dimensions and distance metric with the index. |
| Private schema | Keep `app_platform` outside exposed Data API schemas. Revoke `PUBLIC` and browser-role access. Separate migration, API, dispatcher, and worker privileges. Use row policies for tenant reads and transaction-local context derived after membership checks. |
| Audit retention | Keep audit events append-only for runtime roles. Store action, actor, tenant, operation, and timestamp. Redact credentials and signed URLs before writing provider details. |

Index the foreign keys and the initial access paths, especially the tenant project list, environment deployment history, dispatch queue, and tenant audit timeline. Enforce membership at the API boundary even when Postgres also filters tenant rows. [Supabase API security](https://supabase.com/docs/guides/api/securing-your-api) · [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Seed dataset

Use deterministic fixture IDs and mark both tenants `is_fixture`. The portal can show a healthy preview, an active production deployment, an available rollback, a failed build, and an empty environment. Fixtures have terminal operations, zero dispatch rows, and empty live provider references.

| Fixture | Records and expected behavior |
| --- | --- |
| Atlas Demo | `atlas-demo` owns **Ogentic Platform**. Preview has one ready deployment. Production has an earlier ready deployment, an active ready deployment, and a failed candidate. Record one planned stack, one object bucket binding, one vector index binding, and one example document with two indexed chunks. |
| Juniper Demo | `juniper-demo` owns **Studio Web**. Preview has one ready deployment. Production has an empty history. Its principal has no Atlas membership. |
| Shared catalog | Both projects use `web-storage-search@0.1.0`. The template has a stable manifest digest. |

Expected counts within the fixture scope are 2 tenants, 2 principals, 2 memberships, 2 repository records, 2 AWS targets, 2 projects, 5 environments, 1 template version, 5 deployments, 5 terminal operations, 5 audit events, 3 resource bindings, 1 object, 1 vector index, 2 vector entries, and 0 outbox rows. The metadata lets the console exercise search and history states before AWS provisioning.

## Apply and verify in the experiment project

1. Connect to the supplied `db.<project-ref>.supabase.co:5432` endpoint with an isolated `psql` invocation and `sslmode=verify-full` using the project CA. Load the credential through the client prompt or a process-specific secret. Verify the database, login, TLS, and existing schema before writing. Supabase direct access defaults to IPv6 unless the project's IPv4 add-on is enabled. [Direct connections](https://supabase.com/docs/guides/database/connecting-to-postgres) · [Postgres SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement)
2. Apply the versioned migration and seed in an error-stopping transaction. Limit both to `app_platform`. Use stable unique keys so a second seed run converges without replacing live rows or enqueuing work. If the connection drops around commit, inspect the migration state and fixture counts before retrying.
3. Verify expected counts and active deployment joins, rerun the seed, and check the counts again. In rollback-only verification transactions, confirm that cross-tenant and cross-environment links fail. Verify that the Data API roles lack schema access and that fixtures have no outbox rows.

The direct connection probe failed at DNS before authentication. Schema creation, seed execution, and live verification are pending.
