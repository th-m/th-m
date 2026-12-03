-- Apply as the control-plane schema owner in one transaction.
CREATE TABLE app_platform.design_system_revisions (
    tenant_id uuid NOT NULL,
    app_id uuid NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    document jsonb NOT NULL CHECK (
        octet_length(document::text) <= 262144
        AND jsonb_typeof(document) = 'object'
        AND document ?& ARRAY['version', 'tokens', 'components', 'layouts']
        AND document - ARRAY['version', 'tokens', 'components', 'layouts'] = '{}'::jsonb
        AND document -> 'version' = '1'::jsonb
        AND jsonb_typeof(document -> 'tokens') = 'array'
        AND jsonb_typeof(document -> 'components') = 'array'
        AND jsonb_typeof(document -> 'layouts') = 'array'
    ),
    PRIMARY KEY (tenant_id, app_id, revision),
    FOREIGN KEY (tenant_id, app_id) REFERENCES app_platform.apps (tenant_id, id)
);

ALTER TABLE app_platform.design_system_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_platform.design_system_revisions FROM PUBLIC, anon, authenticated, authenticator,
    service_role, app_platform_fixture_reader, app_platform_fixture_draft_writer;
GRANT SELECT, INSERT ON app_platform.design_system_revisions TO app_platform_fixture_draft_writer;

CREATE POLICY fixture_design_system_read ON app_platform.design_system_revisions
    FOR SELECT TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_design_system_append ON app_platform.design_system_revisions
    FOR INSERT TO app_platform_fixture_draft_writer
    WITH CHECK (tenant_id IN (SELECT id FROM app_platform.tenants));
