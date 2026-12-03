-- Apply as the schema owner in one transaction. Set the writer password out of band.
CREATE TABLE app_platform.environment_graph_drafts (
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    format_version smallint NOT NULL DEFAULT 1 CHECK (format_version > 0),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    document jsonb NOT NULL CHECK (
        octet_length(document::text) <= 262144
        AND jsonb_typeof(document) = 'object'
        AND document ?& ARRAY['nodes', 'edges']
        AND document - 'nodes' - 'edges' = '{}'::jsonb
        AND jsonb_typeof(document -> 'nodes') = 'array'
        AND jsonb_typeof(document -> 'edges') = 'array'
    ),
    PRIMARY KEY (tenant_id, environment_id),
    CONSTRAINT environment_graph_drafts_environment_fk
        FOREIGN KEY (tenant_id, environment_id) REFERENCES app_platform.environments (tenant_id, id)
);

ALTER TABLE app_platform.environment_graph_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_platform.environment_graph_drafts
    FROM PUBLIC, anon, authenticated, authenticator, service_role, app_platform_fixture_reader;

CREATE ROLE app_platform_fixture_draft_writer
    LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS
    CONNECTION LIMIT 5 PASSWORD NULL;

GRANT USAGE ON SCHEMA app_platform TO app_platform_fixture_draft_writer;
GRANT SELECT (id) ON app_platform.tenants TO app_platform_fixture_draft_writer;
GRANT SELECT ON app_platform.environment_graph_drafts TO app_platform_fixture_draft_writer;
GRANT INSERT (tenant_id, environment_id, document)
    ON app_platform.environment_graph_drafts TO app_platform_fixture_draft_writer;
GRANT UPDATE (revision, document) ON app_platform.environment_graph_drafts TO app_platform_fixture_draft_writer;

CREATE POLICY fixture_draft_writer_tenants ON app_platform.tenants
    FOR SELECT TO app_platform_fixture_draft_writer
    USING (
        is_fixture AND (id, slug) IN (
            ('10000000-0000-4000-8000-000000000001'::uuid, 'atlas-demo'),
            ('20000000-0000-4000-8000-000000000001'::uuid, 'juniper-demo')
        )
    );

CREATE POLICY fixture_drafts_read ON app_platform.environment_graph_drafts
    FOR SELECT TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_drafts_insert ON app_platform.environment_graph_drafts
    FOR INSERT TO app_platform_fixture_draft_writer
    WITH CHECK (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_drafts_update ON app_platform.environment_graph_drafts
    FOR UPDATE TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants))
    WITH CHECK (tenant_id IN (SELECT id FROM app_platform.tenants));
