BEGIN;

INSERT INTO app_platform.tenants (id, slug, is_fixture)
VALUES ('90000000-0000-4000-8000-000000000003', 'promotion-verification-live', false),
       ('90000000-0000-4000-8000-000000000004', 'promotion-verification-other-fixture', true);

INSERT INTO app_platform.repositories (tenant_id)
SELECT id FROM app_platform.tenants
WHERE id IN ('90000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000004');

INSERT INTO app_platform.projects (tenant_id, repository_id, slug, nx_project, repo_path)
SELECT repository.tenant_id, repository.id, 'hidden-promotion-app', 'hidden-promotion-app', 'apps/hidden-promotion-app'
FROM app_platform.repositories AS repository
WHERE repository.tenant_id IN ('90000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000004');

INSERT INTO app_platform.aws_targets (tenant_id, ownership, region)
SELECT id, 'platform_managed', 'us-east-1'
FROM app_platform.tenants
WHERE id IN ('90000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000004');

INSERT INTO app_platform.environments (id, tenant_id, project_id, aws_target_id, name)
SELECT project.tenant_id, project.tenant_id, project.id, target.id, 'preview'
FROM app_platform.projects AS project
JOIN app_platform.aws_targets AS target USING (tenant_id)
WHERE project.tenant_id IN ('90000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000004');

INSERT INTO app_platform.environment_graph_drafts (tenant_id, environment_id, document)
SELECT tenant_id, id, '{"nodes":[],"edges":[]}'
FROM app_platform.environments
WHERE id IN ('90000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000004');

INSERT INTO app_platform.environment_graph_promotions (tenant_id, environment_id, source_revision, format_version, document)
SELECT tenant_id, environment_id, revision, format_version, document
FROM app_platform.environment_graph_drafts
WHERE environment_id IN ('90000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000004');

SET LOCAL ROLE app_platform_fixture_draft_writer;

DO $$
DECLARE
    atlas CONSTANT uuid := '10000000-0000-4000-8000-000000000001';
    preview CONSTANT uuid := '10000000-0000-4000-8000-000000000010';
    juniper_preview CONSTANT uuid := '20000000-0000-4000-8000-000000000010';
    blank CONSTANT jsonb := '{"nodes":[],"edges":[]}';
    saved app_platform.environment_graph_drafts%ROWTYPE;
    probe text;
BEGIN
    IF EXISTS (
        SELECT 1 FROM app_platform.environment_graph_promotions
        WHERE tenant_id NOT IN (atlas, '20000000-0000-4000-8000-000000000001')
    ) THEN
        RAISE EXCEPTION 'Writer could read promotion history outside the demo fixtures';
    END IF;

    INSERT INTO app_platform.environment_graph_drafts (tenant_id, environment_id, document)
    VALUES (atlas, preview, blank) ON CONFLICT DO NOTHING;

    SELECT * INTO STRICT saved FROM app_platform.environment_graph_drafts
    WHERE tenant_id = atlas AND environment_id = preview;

    INSERT INTO app_platform.environment_graph_promotions (tenant_id, environment_id, source_revision, format_version, document)
    VALUES (atlas, preview, saved.revision, saved.format_version, saved.document)
    ON CONFLICT DO NOTHING;

    IF NOT EXISTS (
        SELECT 1 FROM app_platform.environment_graph_promotions
        WHERE tenant_id = atlas AND environment_id = preview AND source_revision = saved.revision
          AND format_version = saved.format_version AND document = saved.document
    ) THEN
        RAISE EXCEPTION 'The exact saved draft was not recorded';
    END IF;

    FOREACH probe IN ARRAY ARRAY[
        format('(%L,%L,%L,%L,%L)', atlas, preview, saved.revision, saved.format_version, '{"nodes":[{}],"edges":[]}'),
        format('(%L,%L,%L,%L,%L)', atlas, preview, saved.revision + 1, saved.format_version, saved.document),
        format('(%L,%L,%L,%L,%L)', atlas, juniper_preview, saved.revision, saved.format_version, saved.document),
        format('(%L,%L,1,1,%L)', '90000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000003', blank),
        format('(%L,%L,1,1,%L)', '90000000-0000-4000-8000-000000000004', '90000000-0000-4000-8000-000000000004', blank)
    ] LOOP
        BEGIN
            EXECUTE 'INSERT INTO app_platform.environment_graph_promotions
                (tenant_id, environment_id, source_revision, format_version, document) VALUES ' || probe || ' ON CONFLICT DO NOTHING';
            RAISE EXCEPTION 'Promotion accepted an unauthorized scope or draft';
        EXCEPTION WHEN insufficient_privilege THEN
            NULL;
        END;
    END LOOP;

    FOREACH probe IN ARRAY ARRAY[
        'UPDATE app_platform.environment_graph_promotions SET source_revision = 2 WHERE false',
        'DELETE FROM app_platform.environment_graph_promotions WHERE false',
        'INSERT INTO app_platform.environment_graph_promotions (promoted_at) SELECT now() WHERE false',
        'UPDATE app_platform.environments SET active_deployment_id = NULL WHERE false',
        'UPDATE app_platform.deployments SET build_status = build_status WHERE false',
        'INSERT INTO app_platform.dispatch_outbox (operation_id) SELECT gen_random_uuid() WHERE false'
    ] LOOP
        BEGIN
            EXECUTE probe;
            RAISE EXCEPTION 'Expected permission denied for %', probe;
        EXCEPTION WHEN insufficient_privilege THEN
            NULL;
        END;
    END LOOP;
    RAISE NOTICE 'Promotion permissions verified for the fixture writer';
END
$$;

RESET ROLE;

DO $$
DECLARE
    denied_role text;
BEGIN
    FOREACH denied_role IN ARRAY ARRAY['app_platform_fixture_reader', 'anon', 'authenticated', 'authenticator', 'service_role'] LOOP
        IF has_table_privilege(denied_role, 'app_platform.environment_graph_promotions', 'SELECT')
            OR has_any_column_privilege(denied_role, 'app_platform.environment_graph_promotions', 'INSERT') THEN
            RAISE EXCEPTION 'Unexpected promotion access for %', denied_role;
        END IF;
    END LOOP;
END
$$;

ROLLBACK;
