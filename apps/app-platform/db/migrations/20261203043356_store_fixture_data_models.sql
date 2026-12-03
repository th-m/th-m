-- Apply as the schema owner in one transaction.
CREATE TABLE app_platform.app_data_models (
    tenant_id uuid NOT NULL,
    app_id uuid NOT NULL,
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    format_version smallint NOT NULL DEFAULT 1 CHECK (format_version > 0),
    document jsonb NOT NULL CHECK (
        octet_length(document::text) <= 262144
        AND jsonb_typeof(document) = 'object'
        AND document ?& ARRAY['tables', 'foreignKeys']
        AND document - 'tables' - 'foreignKeys' = '{}'::jsonb
        AND jsonb_typeof(document -> 'tables') = 'array'
        AND jsonb_typeof(document -> 'foreignKeys') = 'array'
    ),
    PRIMARY KEY (tenant_id, app_id),
    FOREIGN KEY (tenant_id, app_id) REFERENCES app_platform.apps (tenant_id, id)
);

CREATE TABLE app_platform.environment_data_links (
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    node_id uuid,
    node_label text,
    CHECK ((node_id IS NULL) = (node_label IS NULL)),
    CHECK (node_label IS NULL OR char_length(node_label) BETWEEN 1 AND 96),
    PRIMARY KEY (tenant_id, environment_id),
    FOREIGN KEY (tenant_id, environment_id) REFERENCES app_platform.environments (tenant_id, id)
);

ALTER TABLE app_platform.app_data_models ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_platform.environment_data_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_platform.app_data_models, app_platform.environment_data_links
    FROM PUBLIC, anon, authenticated, authenticator, service_role,
         app_platform_fixture_reader, app_platform_fixture_draft_writer;
GRANT SELECT ON app_platform.app_data_models, app_platform.environment_data_links
    TO app_platform_fixture_draft_writer;
GRANT INSERT (tenant_id, app_id, document), UPDATE (revision, document)
    ON app_platform.app_data_models TO app_platform_fixture_draft_writer;
GRANT INSERT (tenant_id, environment_id, node_id, node_label), UPDATE (revision, node_id, node_label)
    ON app_platform.environment_data_links TO app_platform_fixture_draft_writer;

-- The tenant SELECT policy exposes only the Atlas and Juniper fixture identities to this role.
CREATE POLICY fixture_data_models ON app_platform.app_data_models
    FOR ALL TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants))
    WITH CHECK (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_data_links ON app_platform.environment_data_links
    FOR ALL TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants))
    WITH CHECK (
        tenant_id IN (SELECT id FROM app_platform.tenants)
        AND (
            node_id IS NULL OR EXISTS (
                SELECT 1
                FROM app_platform.environment_graph_drafts AS draft
                WHERE draft.tenant_id = environment_data_links.tenant_id
                  AND draft.environment_id = environment_data_links.environment_id
                  AND draft.document @> jsonb_build_object('nodes', jsonb_build_array(jsonb_build_object(
                      'id', environment_data_links.node_id::text,
                      'label', environment_data_links.node_label,
                      'type', '@aws-cdk-blocks/bb-database@1.0.0#Database'
                  )))
            )
        )
    );
