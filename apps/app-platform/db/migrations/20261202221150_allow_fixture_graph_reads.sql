-- Apply as the schema owner in one transaction. Set the login password out of band.
CREATE ROLE app_platform_fixture_reader
    LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS
    CONNECTION LIMIT 5 PASSWORD NULL;

GRANT USAGE ON SCHEMA app_platform TO app_platform_fixture_reader;
GRANT SELECT (id, slug) ON app_platform.tenants TO app_platform_fixture_reader;
GRANT SELECT (id, tenant_id, slug, nx_project, repo_path)
    ON app_platform.apps TO app_platform_fixture_reader;
GRANT SELECT (id, tenant_id, app_id, name, active_deployment_id)
    ON app_platform.environments TO app_platform_fixture_reader;
GRANT SELECT (id, tenant_id, environment_id, template_key, template_version, commit_sha, build_status, created_at)
    ON app_platform.deployments TO app_platform_fixture_reader;
GRANT SELECT (id, tenant_id, environment_id, logical_key, kind, status)
    ON app_platform.resource_bindings TO app_platform_fixture_reader;

-- Only these two fixture identities may be read, even if more fixture tenants are added.
CREATE POLICY fixture_graph_tenants ON app_platform.tenants
    FOR SELECT TO app_platform_fixture_reader
    USING (
        is_fixture AND (id, slug) IN (
            ('10000000-0000-4000-8000-000000000001'::uuid, 'atlas-demo'),
            ('20000000-0000-4000-8000-000000000001'::uuid, 'juniper-demo')
        )
    );

-- The subqueries use the tenants policy, so unmarking a tenant hides its child rows.
CREATE POLICY fixture_graph_apps ON app_platform.apps
    FOR SELECT TO app_platform_fixture_reader
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_graph_environments ON app_platform.environments
    FOR SELECT TO app_platform_fixture_reader
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_graph_deployments ON app_platform.deployments
    FOR SELECT TO app_platform_fixture_reader
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_graph_resources ON app_platform.resource_bindings
    FOR SELECT TO app_platform_fixture_reader
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));
