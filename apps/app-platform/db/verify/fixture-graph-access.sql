BEGIN;

-- Add a real tenant and an unrelated fixture with child rows, then roll them back.
INSERT INTO app_platform.tenants (slug, is_fixture)
VALUES ('graph-verification-real', false), ('graph-verification-other-fixture', true);

INSERT INTO app_platform.repositories (tenant_id)
SELECT id FROM app_platform.tenants WHERE slug IN ('graph-verification-real', 'graph-verification-other-fixture');

INSERT INTO app_platform.projects (tenant_id, repository_id, slug, nx_project, repo_path)
SELECT repository.tenant_id, repository.id, 'hidden-app', 'hidden-app', 'apps/hidden-app'
FROM app_platform.repositories AS repository
JOIN app_platform.tenants AS tenant ON tenant.id = repository.tenant_id
WHERE tenant.slug IN ('graph-verification-real', 'graph-verification-other-fixture');

INSERT INTO app_platform.aws_targets (tenant_id, ownership, region)
SELECT id, 'platform_managed', 'us-east-1' FROM app_platform.tenants
WHERE slug IN ('graph-verification-real', 'graph-verification-other-fixture');

INSERT INTO app_platform.environments (tenant_id, project_id, aws_target_id, name)
SELECT project.tenant_id, project.id, target.id, 'preview'
FROM app_platform.projects AS project JOIN app_platform.aws_targets AS target USING (tenant_id)
WHERE project.slug = 'hidden-app';

INSERT INTO app_platform.deployments
    (tenant_id, environment_id, template_key, template_version, commit_sha, source_digest, template_input_hash, build_status)
SELECT environment.tenant_id, environment.id, 'web-storage-search', '0.1.0',
       repeat('a', 40), repeat('b', 64), repeat('c', 64), 'ready'
FROM app_platform.environments AS environment JOIN app_platform.projects AS project ON project.id = environment.project_id
WHERE project.slug = 'hidden-app';

INSERT INTO app_platform.resource_bindings (tenant_id, environment_id, logical_key, kind, status)
SELECT environment.tenant_id, environment.id, 'hidden-bucket', 'object_bucket', 'planned'
FROM app_platform.environments AS environment JOIN app_platform.projects AS project ON project.id = environment.project_id
WHERE project.slug = 'hidden-app';

CREATE FUNCTION pg_temp.expect_denied(statement text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE statement;
    RAISE EXCEPTION 'Expected permission denied for %', statement;
EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'Permission denied as expected for %', statement;
END
$$;

SET LOCAL ROLE app_platform_fixture_reader;

DO $$
BEGIN
    IF (SELECT array_agg(slug ORDER BY slug) FROM app_platform.tenants)
        IS DISTINCT FROM ARRAY['atlas-demo', 'juniper-demo']
        OR (SELECT count(id) FROM app_platform.projects) <> 2
        OR (SELECT count(id) FROM app_platform.environments) <> 5
        OR (SELECT count(id) FROM app_platform.deployments) <> 5
        OR (SELECT count(id) FROM app_platform.resource_bindings) <> 3
    THEN
        RAISE EXCEPTION 'Fixture reader returned unexpected tenant or child rows';
    END IF;

    PERFORM pg_temp.expect_denied('SELECT provider_ref FROM app_platform.resource_bindings');
    PERFORM pg_temp.expect_denied('SELECT amplify_deployment_id FROM app_platform.deployments');
    PERFORM pg_temp.expect_denied('SELECT id FROM app_platform.principals');
    PERFORM pg_temp.expect_denied('INSERT INTO app_platform.tenants (slug) VALUES (''unauthorized'')');
    PERFORM pg_temp.expect_denied('UPDATE app_platform.projects SET slug = ''unauthorized''');
    PERFORM pg_temp.expect_denied('DELETE FROM app_platform.environments');
END
$$;

RESET ROLE;
UPDATE app_platform.tenants SET is_fixture = false WHERE slug = 'atlas-demo';
SET LOCAL ROLE app_platform_fixture_reader;

DO $$
BEGIN
    IF (SELECT array_agg(slug) FROM app_platform.tenants) IS DISTINCT FROM ARRAY['juniper-demo']
        OR (SELECT count(id) FROM app_platform.projects) <> 1
        OR (SELECT count(id) FROM app_platform.environments) <> 2
        OR (SELECT count(id) FROM app_platform.deployments) <> 1
        OR (SELECT count(id) FROM app_platform.resource_bindings) <> 0
    THEN
        RAISE EXCEPTION 'Unmarking Atlas did not hide the tenant and all child rows';
    END IF;
END
$$;

ROLLBACK;
