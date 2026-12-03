-- Apply once as the migration owner in a single transaction.
CREATE SCHEMA app_platform;
REVOKE ALL ON SCHEMA app_platform FROM PUBLIC, anon, authenticated, authenticator, service_role;
SET LOCAL search_path = app_platform, pg_catalog;

CREATE TABLE tenants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    is_fixture boolean NOT NULL DEFAULT false
);

CREATE TABLE principals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id uuid UNIQUE REFERENCES auth.users (id),
    kind text NOT NULL CHECK (kind IN ('user', 'fixture')),
    CHECK ((kind = 'fixture') = (auth_user_id IS NULL))
);

CREATE TABLE tenant_memberships (
    tenant_id uuid NOT NULL REFERENCES tenants (id),
    principal_id uuid NOT NULL REFERENCES principals (id),
    role text NOT NULL CHECK (role IN ('owner', 'developer', 'viewer')),
    revoked_at timestamptz,
    PRIMARY KEY (tenant_id, principal_id)
);
CREATE INDEX tenant_memberships_principal_idx ON tenant_memberships (principal_id);

CREATE TABLE repositories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants (id),
    github_repository_id bigint CHECK (github_repository_id > 0),
    github_installation_id bigint CHECK (github_installation_id > 0),
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, github_repository_id),
    CHECK ((github_repository_id IS NULL) = (github_installation_id IS NULL))
);

CREATE TABLE aws_targets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants (id),
    ownership text NOT NULL CHECK (ownership IN ('platform_managed', 'customer_connected')),
    region text NOT NULL CHECK (btrim(region) <> ''),
    deploy_role_arn text,
    UNIQUE (tenant_id, id)
);

CREATE TABLE apps (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    repository_id uuid NOT NULL,
    slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    nx_project text NOT NULL CHECK (btrim(nx_project) <> ''),
    repo_path text NOT NULL CHECK (btrim(repo_path) <> ''),
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, slug),
    UNIQUE (tenant_id, repository_id, nx_project),
    CONSTRAINT apps_repository_fk
        FOREIGN KEY (tenant_id, repository_id) REFERENCES repositories (tenant_id, id)
);

CREATE TABLE environments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    app_id uuid NOT NULL,
    aws_target_id uuid NOT NULL,
    name text NOT NULL CHECK (btrim(name) <> ''),
    amplify_app_id text,
    amplify_environment_id text,
    active_deployment_id uuid,
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, app_id, name),
    CONSTRAINT environments_app_fk
        FOREIGN KEY (tenant_id, app_id) REFERENCES apps (tenant_id, id),
    CONSTRAINT environments_aws_target_fk
        FOREIGN KEY (tenant_id, aws_target_id) REFERENCES aws_targets (tenant_id, id)
);
CREATE INDEX environments_aws_target_idx ON environments (tenant_id, aws_target_id);

CREATE TABLE template_versions (
    template_key text NOT NULL CHECK (btrim(template_key) <> ''),
    version text NOT NULL CHECK (btrim(version) <> ''),
    manifest_digest text NOT NULL CHECK (manifest_digest ~ '^[0-9a-f]{64}$'),
    PRIMARY KEY (template_key, version)
);

CREATE TABLE deployments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    template_key text NOT NULL,
    template_version text NOT NULL,
    commit_sha text NOT NULL CHECK (commit_sha ~ '^[0-9a-f]{40}$'),
    source_digest text NOT NULL CHECK (source_digest ~ '^[0-9a-f]{64}$'),
    template_input_hash text NOT NULL CHECK (template_input_hash ~ '^[0-9a-f]{64}$'),
    amplify_deployment_id text,
    build_status text NOT NULL CHECK (build_status IN ('queued', 'building', 'ready', 'failed', 'canceled')),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, environment_id, id),
    CONSTRAINT deployments_environment_fk
        FOREIGN KEY (tenant_id, environment_id) REFERENCES environments (tenant_id, id),
    FOREIGN KEY (template_key, template_version) REFERENCES template_versions (template_key, version)
);
CREATE INDEX deployments_history_idx ON deployments (tenant_id, environment_id, created_at DESC, id);
CREATE INDEX deployments_template_idx ON deployments (template_key, template_version);

-- The fixture inserts the environment and its deployment in the same transaction.
ALTER TABLE environments ADD CONSTRAINT environment_active_deployment_fk
    FOREIGN KEY (tenant_id, id, active_deployment_id)
    REFERENCES deployments (tenant_id, environment_id, id) DEFERRABLE INITIALLY IMMEDIATE;

CREATE TABLE operations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    deployment_id uuid,
    requested_by uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('provision', 'deploy', 'promote', 'rollback', 'index_object')),
    idempotency_key text NOT NULL CHECK (btrim(idempotency_key) <> ''),
    request_hash text NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    status text NOT NULL CHECK (status IN ('queued', 'running', 'reconciling', 'succeeded', 'failed', 'canceled')),
    provider_execution_arn text,
    status_details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(status_details) = 'object'),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, environment_id, id),
    CONSTRAINT operations_idempotency_key UNIQUE (tenant_id, idempotency_key),
    CONSTRAINT operations_environment_fk
        FOREIGN KEY (tenant_id, environment_id) REFERENCES environments (tenant_id, id),
    CONSTRAINT operations_deployment_fk
        FOREIGN KEY (tenant_id, environment_id, deployment_id) REFERENCES deployments (tenant_id, environment_id, id),
    CONSTRAINT operations_requester_fk
        FOREIGN KEY (tenant_id, requested_by) REFERENCES tenant_memberships (tenant_id, principal_id)
);
CREATE INDEX operations_deployment_idx ON operations (tenant_id, environment_id, deployment_id);
CREATE INDEX operations_requester_idx ON operations (tenant_id, requested_by);
CREATE UNIQUE INDEX operations_one_release_in_flight_idx ON operations (tenant_id, environment_id)
    WHERE kind IN ('provision', 'deploy', 'promote', 'rollback')
      AND status IN ('queued', 'running', 'reconciling');

CREATE TABLE dispatch_outbox (
    operation_id uuid PRIMARY KEY,
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    qualified_function_arn text NOT NULL CHECK (btrim(qualified_function_arn) <> ''),
    available_at timestamptz NOT NULL DEFAULT now(),
    lease_until timestamptz,
    dispatched_at timestamptz,
    CONSTRAINT dispatch_outbox_operation_fk
        FOREIGN KEY (tenant_id, environment_id, operation_id)
        REFERENCES operations (tenant_id, environment_id, id)
);
CREATE INDEX dispatch_outbox_pending_idx ON dispatch_outbox (available_at, operation_id)
    WHERE dispatched_at IS NULL;

CREATE TABLE audit_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL REFERENCES tenants (id),
    operation_id uuid,
    actor_id uuid NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    action text NOT NULL CHECK (btrim(action) <> ''),
    CONSTRAINT audit_events_operation_fk
        FOREIGN KEY (tenant_id, operation_id) REFERENCES operations (tenant_id, id),
    CONSTRAINT audit_events_actor_fk
        FOREIGN KEY (tenant_id, actor_id) REFERENCES tenant_memberships (tenant_id, principal_id)
);
CREATE INDEX audit_events_timeline_idx ON audit_events (tenant_id, occurred_at DESC, id);
CREATE INDEX audit_events_operation_idx ON audit_events (tenant_id, operation_id);
CREATE INDEX audit_events_actor_idx ON audit_events (tenant_id, actor_id);

CREATE TABLE resource_bindings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    logical_key text NOT NULL CHECK (btrim(logical_key) <> ''),
    kind text NOT NULL CHECK (kind IN ('stack', 'object_bucket', 'vector_index')),
    provider_ref text,
    status text NOT NULL CHECK (status IN ('planned', 'ready', 'failed', 'deleted')),
    observed_at timestamptz,
    UNIQUE (tenant_id, environment_id, id, kind),
    UNIQUE (tenant_id, environment_id, logical_key),
    CONSTRAINT resource_bindings_environment_fk
        FOREIGN KEY (tenant_id, environment_id) REFERENCES environments (tenant_id, id)
);

CREATE TABLE object_artifacts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    bucket_binding_id uuid NOT NULL,
    binding_kind text GENERATED ALWAYS AS ('object_bucket'::text) STORED,
    object_key text NOT NULL CHECK (btrim(object_key) <> ''),
    version_id text,
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    UNIQUE (tenant_id, environment_id, id),
    UNIQUE NULLS NOT DISTINCT (tenant_id, environment_id, bucket_binding_id, object_key, version_id),
    CONSTRAINT object_artifacts_bucket_fk
        FOREIGN KEY (tenant_id, environment_id, bucket_binding_id, binding_kind)
        REFERENCES resource_bindings (tenant_id, environment_id, id, kind)
);

CREATE TABLE vector_indexes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    resource_binding_id uuid NOT NULL,
    binding_kind text GENERATED ALWAYS AS ('vector_index'::text) STORED,
    model_version text NOT NULL CHECK (btrim(model_version) <> ''),
    dimensions integer NOT NULL CHECK (dimensions > 0),
    distance_metric text NOT NULL CHECK (distance_metric IN ('cosine', 'euclidean')),
    UNIQUE (tenant_id, environment_id, id),
    UNIQUE (tenant_id, environment_id, resource_binding_id),
    CONSTRAINT vector_indexes_binding_fk
        FOREIGN KEY (tenant_id, environment_id, resource_binding_id, binding_kind)
        REFERENCES resource_bindings (tenant_id, environment_id, id, kind)
);

CREATE TABLE vector_entries (
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    vector_index_id uuid NOT NULL,
    vector_key text NOT NULL CHECK (btrim(vector_key) <> ''),
    object_artifact_id uuid NOT NULL,
    chunk_number integer NOT NULL CHECK (chunk_number >= 0),
    status text NOT NULL CHECK (status IN ('pending', 'indexed', 'failed', 'deleted')),
    PRIMARY KEY (tenant_id, environment_id, vector_index_id, vector_key),
    UNIQUE (tenant_id, environment_id, vector_index_id, object_artifact_id, chunk_number),
    CONSTRAINT vector_entries_index_fk
        FOREIGN KEY (tenant_id, environment_id, vector_index_id) REFERENCES vector_indexes (tenant_id, environment_id, id),
    CONSTRAINT vector_entries_object_fk
        FOREIGN KEY (tenant_id, environment_id, object_artifact_id) REFERENCES object_artifacts (tenant_id, environment_id, id)
);
CREATE INDEX vector_entries_object_idx ON vector_entries (tenant_id, environment_id, object_artifact_id);

REVOKE ALL ON ALL TABLES IN SCHEMA app_platform FROM PUBLIC, anon, authenticated, authenticator, service_role;

-- Reserve table access for the migration owner until runtime roles and policies exist.
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE principals ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE repositories ENABLE ROW LEVEL SECURITY;
ALTER TABLE aws_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE apps ENABLE ROW LEVEL SECURITY;
ALTER TABLE environments ENABLE ROW LEVEL SECURITY;
ALTER TABLE template_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE deployments ENABLE ROW LEVEL SECURITY;
ALTER TABLE operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE resource_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE object_artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE vector_indexes ENABLE ROW LEVEL SECURITY;
ALTER TABLE vector_entries ENABLE ROW LEVEL SECURITY;
