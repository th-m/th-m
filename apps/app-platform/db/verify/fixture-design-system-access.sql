BEGIN;

INSERT INTO app_platform.tenants (id, slug, is_fixture)
VALUES ('90000000-0000-4000-8000-000000000040', 'hidden-design-system-tenant', true);

INSERT INTO app_platform.repositories (id, tenant_id)
VALUES ('90000000-0000-4000-8000-000000000041', '90000000-0000-4000-8000-000000000040');

INSERT INTO app_platform.apps (id, tenant_id, repository_id, slug, nx_project, repo_path)
VALUES ('90000000-0000-4000-8000-000000000042', '90000000-0000-4000-8000-000000000040',
    '90000000-0000-4000-8000-000000000041', 'hidden-design-app', 'hidden-design-app', 'apps/hidden-design-app');

INSERT INTO app_platform.design_system_revisions (tenant_id, app_id, revision, document)
VALUES ('90000000-0000-4000-8000-000000000040', '90000000-0000-4000-8000-000000000042',
    1, '{"version":1,"tokens":[],"components":[],"layouts":[]}');

DO $$
DECLARE
    role_name text;
BEGIN
    FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'authenticator', 'service_role', 'app_platform_fixture_reader'] LOOP
        IF has_table_privilege(role_name, 'app_platform.design_system_revisions', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') THEN
            RAISE EXCEPTION 'Unexpected Design System access for %', role_name;
        END IF;
    END LOOP;
END $$;

SET LOCAL ROLE app_platform_fixture_draft_writer;
DO $$
DECLARE
    hidden_tenant constant uuid := '90000000-0000-4000-8000-000000000040';
    hidden_app constant uuid := '90000000-0000-4000-8000-000000000042';
    empty_design constant jsonb := '{"version":1,"tokens":[],"components":[],"layouts":[]}';
    atlas_tenant constant uuid := '10000000-0000-4000-8000-000000000001';
    atlas_app constant uuid := '10000000-0000-4000-8000-000000000005';
BEGIN
    INSERT INTO app_platform.design_system_revisions (tenant_id, app_id, revision, document)
    SELECT atlas_tenant, atlas_app, coalesce(max(revision), 0) + 1, empty_design
    FROM app_platform.design_system_revisions WHERE tenant_id = atlas_tenant AND app_id = atlas_app;

    IF EXISTS (SELECT 1 FROM app_platform.design_system_revisions WHERE tenant_id = hidden_tenant)
        OR NOT EXISTS (SELECT 1 FROM app_platform.design_system_revisions WHERE tenant_id = atlas_tenant AND app_id = atlas_app)
        OR has_table_privilege(current_user, 'app_platform.design_system_revisions', 'UPDATE, DELETE, TRUNCATE')
    THEN
        RAISE EXCEPTION 'Design System visibility or revision immutability is incorrect';
    END IF;

    BEGIN
        INSERT INTO app_platform.design_system_revisions (tenant_id, app_id, revision, document)
        VALUES (hidden_tenant, hidden_app, 2, empty_design);
        RAISE EXCEPTION 'Fixture writer can append a revision for an out-of-scope tenant';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    BEGIN
        INSERT INTO app_platform.design_system_revisions (tenant_id, app_id, revision, document)
        VALUES (atlas_tenant, hidden_app, 2, empty_design);
        RAISE EXCEPTION 'Fixture writer can combine a tenant with another tenant’s app';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
END $$;

ROLLBACK;
