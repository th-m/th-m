BEGIN;

INSERT INTO app_platform.tenants (id, slug, is_fixture)
VALUES ('90000000-0000-4000-8000-000000000005', 'data-verification-live', false),
       ('90000000-0000-4000-8000-000000000006', 'data-verification-other-fixture', true);

INSERT INTO app_platform.repositories (tenant_id)
SELECT id FROM app_platform.tenants
WHERE slug IN ('data-verification-live', 'data-verification-other-fixture');

INSERT INTO app_platform.projects (id, tenant_id, repository_id, slug, nx_project, repo_path)
SELECT repository.tenant_id, repository.tenant_id, repository.id, 'hidden-data-app', 'hidden-data-app', 'apps/hidden-data-app'
FROM app_platform.repositories AS repository
WHERE repository.tenant_id IN ('90000000-0000-4000-8000-000000000005', '90000000-0000-4000-8000-000000000006');

INSERT INTO app_platform.project_data_models (tenant_id, project_id, document)
SELECT tenant_id, id, '{"tables":[],"foreignKeys":[]}' FROM app_platform.projects WHERE slug = 'hidden-data-app';

SET LOCAL ROLE app_platform_fixture_draft_writer;
DO $$
DECLARE
    atlas CONSTANT uuid := '10000000-0000-4000-8000-000000000001';
    atlas_app CONSTANT uuid := '10000000-0000-4000-8000-000000000004';
    atlas_preview CONSTANT uuid := '10000000-0000-4000-8000-000000000010';
    other_fixture CONSTANT uuid := '90000000-0000-4000-8000-000000000006';
    probe text;
BEGIN
    IF EXISTS (SELECT 1 FROM app_platform.project_data_models WHERE tenant_id IN (
        '90000000-0000-4000-8000-000000000005', other_fixture
    )) THEN
        RAISE EXCEPTION 'Writer can read a hidden data model';
    END IF;

    BEGIN
        INSERT INTO app_platform.project_data_models (tenant_id, project_id, document)
        VALUES (other_fixture, other_fixture, '{"tables":[],"foreignKeys":[]}')
        ON CONFLICT DO NOTHING;
        RAISE EXCEPTION 'Writer can insert a hidden data model';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    BEGIN
        INSERT INTO app_platform.project_data_models (tenant_id, project_id, document)
        VALUES (atlas, other_fixture, '{"tables":[],"foreignKeys":[]}')
        ON CONFLICT DO NOTHING;
        RAISE EXCEPTION 'Writer can use an project outside the selected tenant';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;

    BEGIN
        INSERT INTO app_platform.environment_data_links (tenant_id, environment_id, node_id, node_label)
        VALUES (atlas, atlas_preview, atlas_app, 'Unsaved Database')
        ON CONFLICT DO NOTHING;
        RAISE EXCEPTION 'Writer can link a block absent from the saved draft';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    FOREACH probe IN ARRAY ARRAY[
        'UPDATE app_platform.project_data_models SET project_id=project_id WHERE false',
        'UPDATE app_platform.environment_data_links SET environment_id=environment_id WHERE false',
        'DELETE FROM app_platform.project_data_models WHERE false',
        'DELETE FROM app_platform.environment_data_links WHERE false',
        'UPDATE app_platform.environments SET active_deployment_id=NULL WHERE false',
        'UPDATE app_platform.environment_graph_promotions SET source_revision=1 WHERE false',
        'INSERT INTO app_platform.dispatch_outbox (operation_id) SELECT gen_random_uuid() WHERE false'
    ] LOOP
        BEGIN
            EXECUTE probe;
            RAISE EXCEPTION 'Expected permission denied for %', probe;
        EXCEPTION WHEN insufficient_privilege THEN NULL;
        END;
    END LOOP;
    RAISE NOTICE 'Fixture Data writer scope and permissions verified';
END
$$;
RESET ROLE;

DO $$
DECLARE
    denied_role text;
    relation text;
BEGIN
    FOREACH denied_role IN ARRAY ARRAY['app_platform_fixture_reader', 'anon', 'authenticated', 'authenticator', 'service_role'] LOOP
        FOREACH relation IN ARRAY ARRAY['app_platform.project_data_models', 'app_platform.environment_data_links'] LOOP
            IF has_table_privilege(denied_role, relation, 'SELECT')
                OR has_any_column_privilege(denied_role, relation, 'INSERT, UPDATE') THEN
                RAISE EXCEPTION 'Unexpected Data access for % on %', denied_role, relation;
            END IF;
        END LOOP;
    END LOOP;
END
$$;

ROLLBACK;
