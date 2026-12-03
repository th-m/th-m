-- Apply as the control-plane schema owner in one transaction.
CREATE TABLE app_platform.infrastructure_resource_identities (
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    binding_id uuid NOT NULL,
    binding_kind text NOT NULL,
    logical_node_id uuid NOT NULL,
    PRIMARY KEY (tenant_id, environment_id, binding_id),
    UNIQUE (tenant_id, environment_id, binding_kind, logical_node_id),
    FOREIGN KEY (tenant_id, environment_id, binding_id, binding_kind)
        REFERENCES app_platform.resource_bindings (tenant_id, environment_id, id, kind) ON DELETE CASCADE
);

CREATE TABLE app_platform.infrastructure_node_names (
    tenant_id uuid NOT NULL,
    app_id uuid NOT NULL,
    node_key text NOT NULL CHECK (
        node_key ~ '^(draft:|bound:(stack|object_bucket|vector_index):|mapped:(stack|object_bucket|vector_index):)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ),
    display_name text NOT NULL CHECK (
        char_length(display_name) BETWEEN 1 AND 96 AND display_name = btrim(display_name)
        AND display_name !~ '[[:cntrl:]]'
    ),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    PRIMARY KEY (tenant_id, app_id, node_key),
    FOREIGN KEY (tenant_id, app_id) REFERENCES app_platform.apps (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE app_platform.infrastructure_node_settings (
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    node_key text NOT NULL CHECK (
        node_key ~ '^(draft:|bound:(stack|object_bucket|vector_index):|mapped:(stack|object_bucket|vector_index):)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ),
    settings jsonb NOT NULL CHECK (jsonb_typeof(settings) = 'object' AND octet_length(settings::text) <= 65536),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    PRIMARY KEY (tenant_id, environment_id, node_key),
    FOREIGN KEY (tenant_id, environment_id) REFERENCES app_platform.environments (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE app_platform.infrastructure_stack_templates (
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    stack_key text NOT NULL CHECK (
        stack_key ~ '^(draft:|bound:stack:|mapped:stack:)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ),
    revision integer NOT NULL CHECK (revision > 0),
    template_body text NOT NULL CHECK (btrim(template_body) <> '' AND octet_length(template_body) <= 131072),
    PRIMARY KEY (tenant_id, environment_id, stack_key, revision),
    FOREIGN KEY (tenant_id, environment_id) REFERENCES app_platform.environments (tenant_id, id) ON DELETE CASCADE
);

ALTER TABLE app_platform.infrastructure_resource_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_platform.infrastructure_node_names ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_platform.infrastructure_node_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_platform.infrastructure_stack_templates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON app_platform.infrastructure_resource_identities, app_platform.infrastructure_node_names,
    app_platform.infrastructure_node_settings, app_platform.infrastructure_stack_templates
    FROM PUBLIC, anon, authenticated, authenticator, service_role,
        app_platform_fixture_reader, app_platform_fixture_draft_writer;

GRANT SELECT ON app_platform.infrastructure_resource_identities, app_platform.infrastructure_node_names
    TO app_platform_fixture_reader;
GRANT SELECT, INSERT (tenant_id, app_id, node_key, display_name), UPDATE (display_name, revision)
    ON app_platform.infrastructure_node_names TO app_platform_fixture_draft_writer;
GRANT SELECT, INSERT (tenant_id, environment_id, node_key, settings), UPDATE (settings, revision)
    ON app_platform.infrastructure_node_settings TO app_platform_fixture_draft_writer;
GRANT SELECT, INSERT (tenant_id, environment_id, stack_key, revision, template_body)
    ON app_platform.infrastructure_stack_templates TO app_platform_fixture_draft_writer;

CREATE POLICY fixture_infrastructure_identity_read ON app_platform.infrastructure_resource_identities
    FOR SELECT TO app_platform_fixture_reader
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_infrastructure_names_read ON app_platform.infrastructure_node_names
    FOR SELECT TO app_platform_fixture_reader
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_infrastructure_names_write ON app_platform.infrastructure_node_names
    FOR ALL TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants))
    WITH CHECK (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_infrastructure_settings_write ON app_platform.infrastructure_node_settings
    FOR ALL TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants))
    WITH CHECK (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_infrastructure_templates_write ON app_platform.infrastructure_stack_templates
    FOR ALL TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants))
    WITH CHECK (tenant_id IN (SELECT id FROM app_platform.tenants));
