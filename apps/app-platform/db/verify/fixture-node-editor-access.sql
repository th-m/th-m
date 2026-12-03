BEGIN;

INSERT INTO app_platform.tenants (id, slug, is_fixture)
VALUES ('90000000-0000-4000-8000-000000000030', 'node-editor-other-fixture', true);

INSERT INTO app_platform.repositories (id, tenant_id)
VALUES ('90000000-0000-4000-8000-000000000031', '90000000-0000-4000-8000-000000000030');

INSERT INTO app_platform.projects (id, tenant_id, repository_id, slug, nx_project, repo_path)
VALUES ('90000000-0000-4000-8000-000000000032', '90000000-0000-4000-8000-000000000030',
    '90000000-0000-4000-8000-000000000031', 'hidden-node-app', 'hidden-node-app', 'apps/hidden-node-app');

INSERT INTO app_platform.aws_targets (id, tenant_id, ownership, region)
VALUES ('90000000-0000-4000-8000-000000000033', '90000000-0000-4000-8000-000000000030', 'platform_managed', 'us-east-1');

INSERT INTO app_platform.environments (id, tenant_id, project_id, aws_target_id, name)
VALUES ('90000000-0000-4000-8000-000000000034', '90000000-0000-4000-8000-000000000030',
    '90000000-0000-4000-8000-000000000032', '90000000-0000-4000-8000-000000000033', 'preview');

INSERT INTO app_platform.resource_bindings (id, tenant_id, environment_id, kind, logical_key, status)
VALUES ('90000000-0000-4000-8000-000000000035', '90000000-0000-4000-8000-000000000030',
    '90000000-0000-4000-8000-000000000034', 'stack', 'hidden-node-stack', 'planned');

INSERT INTO app_platform.infrastructure_resource_identities (tenant_id, environment_id, binding_id, binding_kind, logical_node_id)
VALUES ('90000000-0000-4000-8000-000000000030', '90000000-0000-4000-8000-000000000034',
    '90000000-0000-4000-8000-000000000035', 'stack', '90000000-0000-4000-8000-000000000036');

INSERT INTO app_platform.infrastructure_node_names (tenant_id, project_id, node_key, display_name)
VALUES ('90000000-0000-4000-8000-000000000030', '90000000-0000-4000-8000-000000000032',
    'mapped:stack:90000000-0000-4000-8000-000000000036', 'Hidden node');

INSERT INTO app_platform.infrastructure_node_settings (tenant_id, environment_id, node_key, settings)
VALUES ('90000000-0000-4000-8000-000000000030', '90000000-0000-4000-8000-000000000034',
    'mapped:stack:90000000-0000-4000-8000-000000000036', '{}');

INSERT INTO app_platform.infrastructure_stack_templates (tenant_id, environment_id, stack_key, revision, template_body)
VALUES ('90000000-0000-4000-8000-000000000030', '90000000-0000-4000-8000-000000000034',
    'mapped:stack:90000000-0000-4000-8000-000000000036', 1, 'Resources: {}');

SET LOCAL ROLE app_platform_fixture_reader;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM app_platform.infrastructure_resource_identities
            WHERE tenant_id = '90000000-0000-4000-8000-000000000030')
        OR EXISTS (SELECT 1 FROM app_platform.infrastructure_node_names
            WHERE tenant_id = '90000000-0000-4000-8000-000000000030')
    THEN
        RAISE EXCEPTION 'Fixture reader can access another tenant''s node identities or names';
    END IF;
    BEGIN
        SELECT settings FROM app_platform.infrastructure_node_settings LIMIT 0;
        RAISE EXCEPTION 'Fixture reader can access draft node settings';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        SELECT template_body FROM app_platform.infrastructure_stack_templates LIMIT 0;
        RAISE EXCEPTION 'Fixture reader can access draft stack templates';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;

SET LOCAL ROLE app_platform_fixture_draft_writer;
DO $$
DECLARE
    hidden_tenant constant uuid := '90000000-0000-4000-8000-000000000030';
    atlas_tenant constant uuid := '10000000-0000-4000-8000-000000000001';
    hidden_environment constant uuid := '90000000-0000-4000-8000-000000000034';
    hidden_app constant uuid := '90000000-0000-4000-8000-000000000032';
    node_key constant text := 'mapped:stack:90000000-0000-4000-8000-000000000036';
    probe text;
BEGIN
    IF EXISTS (SELECT 1 FROM app_platform.infrastructure_node_names WHERE tenant_id = hidden_tenant)
        OR EXISTS (SELECT 1 FROM app_platform.infrastructure_node_settings WHERE tenant_id = hidden_tenant)
        OR EXISTS (SELECT 1 FROM app_platform.infrastructure_stack_templates WHERE tenant_id = hidden_tenant)
    THEN
        RAISE EXCEPTION 'Fixture writer can access another tenant''s editor state';
    END IF;

    BEGIN
        INSERT INTO app_platform.infrastructure_node_names (tenant_id, project_id, node_key, display_name)
        VALUES (hidden_tenant, hidden_app, node_key, 'Hidden edit') ON CONFLICT DO NOTHING;
        RAISE EXCEPTION 'Fixture writer can insert a name for another tenant';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        INSERT INTO app_platform.infrastructure_node_settings (tenant_id, environment_id, node_key, settings)
        VALUES (hidden_tenant, hidden_environment, node_key, '{}') ON CONFLICT DO NOTHING;
        RAISE EXCEPTION 'Fixture writer can insert settings for another tenant';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
        INSERT INTO app_platform.infrastructure_stack_templates (tenant_id, environment_id, stack_key, revision, template_body)
        VALUES (hidden_tenant, hidden_environment, node_key, 2, 'Resources: {}');
        RAISE EXCEPTION 'Fixture writer can insert a stack template for another tenant';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    BEGIN
        INSERT INTO app_platform.infrastructure_node_names (tenant_id, project_id, node_key, display_name)
        VALUES (atlas_tenant, hidden_app, node_key, 'Cross-tenant edit');
        RAISE EXCEPTION 'Fixture writer can insert a name using another tenant''s project';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO app_platform.infrastructure_node_settings (tenant_id, environment_id, node_key, settings)
        VALUES (atlas_tenant, hidden_environment, node_key, '{}');
        RAISE EXCEPTION 'Fixture writer can insert settings using another tenant''s environment';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;

    FOREACH probe IN ARRAY ARRAY[
        'SELECT 1 FROM app_platform.infrastructure_resource_identities LIMIT 0',
        'UPDATE app_platform.infrastructure_node_names SET project_id=project_id WHERE false',
        'UPDATE app_platform.infrastructure_node_settings SET environment_id=environment_id WHERE false',
        'UPDATE app_platform.infrastructure_stack_templates SET template_body=template_body WHERE false',
        'DELETE FROM app_platform.infrastructure_stack_templates WHERE false',
        'UPDATE app_platform.resource_bindings SET logical_key=logical_key WHERE false',
        'UPDATE app_platform.environments SET active_deployment_id=NULL WHERE false'
    ] LOOP
        BEGIN
            EXECUTE probe;
            RAISE EXCEPTION 'Expected permission denied for %', probe;
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
    END LOOP;
END $$;

RESET ROLE;
DO $$
DECLARE
    denied_role text;
    relation text;
BEGIN
    FOREACH denied_role IN ARRAY ARRAY['anon', 'authenticated', 'authenticator', 'service_role'] LOOP
        FOREACH relation IN ARRAY ARRAY[
            'infrastructure_resource_identities',
            'infrastructure_node_names',
            'infrastructure_node_settings',
            'infrastructure_stack_templates'
        ] LOOP
            IF has_any_column_privilege(denied_role, 'app_platform.' || relation, 'SELECT, INSERT, UPDATE')
                OR has_table_privilege(denied_role, 'app_platform.' || relation, 'DELETE, TRUNCATE')
            THEN
                RAISE EXCEPTION '% can access app_platform.%', denied_role, relation;
            END IF;
        END LOOP;
    END LOOP;
END $$;

ROLLBACK;
