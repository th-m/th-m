BEGIN;

INSERT INTO app_platform.tenants (slug, is_fixture)
VALUES ('draft-verification-live', false), ('draft-verification-other-fixture', true);

INSERT INTO app_platform.repositories (tenant_id)
SELECT id FROM app_platform.tenants WHERE slug IN ('draft-verification-live', 'draft-verification-other-fixture');

INSERT INTO app_platform.projects (tenant_id, repository_id, slug, nx_project, repo_path)
SELECT repository.tenant_id, repository.id, 'hidden-draft-app', 'hidden-draft-app', 'apps/hidden-draft-app'
FROM app_platform.repositories AS repository
JOIN app_platform.tenants AS tenant ON tenant.id = repository.tenant_id
WHERE tenant.slug IN ('draft-verification-live', 'draft-verification-other-fixture');

INSERT INTO app_platform.aws_targets (tenant_id, ownership, region)
SELECT id, 'platform_managed', 'us-east-1' FROM app_platform.tenants
WHERE slug IN ('draft-verification-live', 'draft-verification-other-fixture');

INSERT INTO app_platform.environments (id, tenant_id, project_id, aws_target_id, name)
SELECT CASE WHEN tenant.is_fixture THEN '90000000-0000-4000-8000-000000000001'::uuid
            ELSE '90000000-0000-4000-8000-000000000002'::uuid END,
       project.tenant_id, project.id, target.id, 'preview'
FROM app_platform.projects AS project
JOIN app_platform.aws_targets AS target USING (tenant_id)
JOIN app_platform.tenants AS tenant ON tenant.id = project.tenant_id
WHERE project.slug = 'hidden-draft-app';

INSERT INTO app_platform.environment_graph_drafts (tenant_id, environment_id, document)
SELECT tenant_id, id, '{"nodes":[],"edges":[]}' FROM app_platform.environments
WHERE id IN ('90000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000002');

SELECT set_config('app_platform.verify_hidden_tenant', id::text, true)
FROM app_platform.tenants WHERE slug = 'draft-verification-other-fixture';

SET LOCAL ROLE app_platform_fixture_draft_writer;

DO $$
DECLARE
    probe text;
    atlas CONSTANT uuid := '10000000-0000-4000-8000-000000000001';
    blank CONSTANT jsonb := '{"nodes":[],"edges":[]}';
BEGIN
    IF EXISTS (SELECT 1 FROM app_platform.environment_graph_drafts)
        OR (SELECT count(id) FROM app_platform.tenants) <> 2 THEN
        RAISE EXCEPTION 'Writer can see a tenant or draft outside the two fixtures';
    END IF;

    INSERT INTO app_platform.environment_graph_drafts (tenant_id, environment_id, document)
    VALUES (atlas, '10000000-0000-4000-8000-000000000010', blank),
           (atlas, '10000000-0000-4000-8000-000000000011', blank);

    IF (SELECT count(*) FROM app_platform.environment_graph_drafts) <> 2 THEN
        RAISE EXCEPTION 'Preview and production did not get independent draft rows';
    END IF;

    BEGIN
        INSERT INTO app_platform.environment_graph_drafts (tenant_id, environment_id, document)
        VALUES (atlas, '20000000-0000-4000-8000-000000000010', blank);
        RAISE EXCEPTION 'Cross-tenant environment accepted';
    EXCEPTION WHEN foreign_key_violation THEN
        RAISE NOTICE 'Cross-tenant draft environment rejected';
    END;

    BEGIN
        INSERT INTO app_platform.environment_graph_drafts (tenant_id, environment_id, document)
        VALUES (current_setting('app_platform.verify_hidden_tenant')::uuid,
                '90000000-0000-4000-8000-000000000001', blank)
        ON CONFLICT DO NOTHING;
        RAISE EXCEPTION 'Unrelated fixture accepted';
    EXCEPTION WHEN insufficient_privilege THEN
        RAISE NOTICE 'Unrelated fixture rejected by draft write policy';
    END;

    FOREACH probe IN ARRAY ARRAY[
        'SELECT id FROM app_platform.deployments',
        'UPDATE app_platform.environments SET name = name WHERE false',
        'INSERT INTO app_platform.dispatch_outbox (operation_id) SELECT gen_random_uuid() WHERE false',
        'DELETE FROM app_platform.environment_graph_drafts WHERE false'
    ] LOOP
        BEGIN
            EXECUTE probe;
            RAISE EXCEPTION 'Expected permission denied for %', probe;
        EXCEPTION WHEN insufficient_privilege THEN
            RAISE NOTICE 'Permission denied as expected for %', probe;
        END;
    END LOOP;
END
$$;

RESET ROLE;
SET LOCAL ROLE app_platform_fixture_reader;

DO $$
BEGIN
    PERFORM 1 FROM app_platform.environment_graph_drafts;
    RAISE EXCEPTION 'The live graph reader can read design drafts';
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'The live graph reader has no draft privileges';
END
$$;

ROLLBACK;
