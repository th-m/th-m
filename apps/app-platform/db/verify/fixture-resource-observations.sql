BEGIN;

INSERT INTO app_platform.tenants (slug, is_fixture)
VALUES ('observations-verification-real', false), ('observations-verification-other-fixture', true);

INSERT INTO app_platform.repositories (tenant_id)
SELECT id FROM app_platform.tenants WHERE slug LIKE 'observations-verification-%';

INSERT INTO app_platform.projects (tenant_id, repository_id, slug, nx_project, repo_path)
SELECT repository.tenant_id, repository.id, 'hidden-observations', 'hidden-observations', 'apps/hidden-observations'
FROM app_platform.repositories AS repository JOIN app_platform.tenants AS tenant ON tenant.id = repository.tenant_id
WHERE tenant.slug LIKE 'observations-verification-%';

INSERT INTO app_platform.aws_targets (tenant_id, ownership, region)
SELECT id, 'platform_managed', 'us-east-1' FROM app_platform.tenants WHERE slug LIKE 'observations-verification-%';

INSERT INTO app_platform.environments (tenant_id, project_id, aws_target_id, name)
SELECT project.tenant_id, project.id, target.id, 'preview'
FROM app_platform.projects AS project JOIN app_platform.aws_targets AS target USING (tenant_id)
WHERE project.slug = 'hidden-observations';

INSERT INTO app_platform.resource_bindings (tenant_id, environment_id, logical_key, kind, status)
SELECT environment.tenant_id, environment.id, binding.logical_key, binding.kind, 'planned'
FROM app_platform.environments AS environment JOIN app_platform.projects AS project ON project.id = environment.project_id
CROSS JOIN (VALUES ('hidden-bucket', 'object_bucket'), ('hidden-index', 'vector_index')) AS binding(logical_key, kind)
WHERE project.slug = 'hidden-observations';

INSERT INTO app_platform.object_artifacts (tenant_id, environment_id, bucket_binding_id, object_key, sha256)
SELECT tenant_id, environment_id, id, 'hidden-object', repeat('f', 64)
FROM app_platform.resource_bindings WHERE logical_key = 'hidden-bucket';

INSERT INTO app_platform.vector_indexes (tenant_id, environment_id, resource_binding_id, model_version, dimensions, distance_metric)
SELECT tenant_id, environment_id, id, 'hidden-model', 8, 'euclidean'
FROM app_platform.resource_bindings WHERE logical_key = 'hidden-index';

CREATE FUNCTION pg_temp.expect_observation_denied(statement text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE statement;
    RAISE EXCEPTION 'Expected permission denied for %', statement;
EXCEPTION WHEN insufficient_privilege THEN
    NULL;
END
$$;

SET LOCAL ROLE app_platform_fixture_reader;

DO $$
BEGIN
    IF (SELECT array_agg(object_key) FROM app_platform.object_artifacts)
        IS DISTINCT FROM ARRAY['examples/getting-started.md']
        OR (SELECT array_agg(model_version) FROM app_platform.vector_indexes)
        IS DISTINCT FROM ARRAY['fixture-embed-v1']
    THEN
        RAISE EXCEPTION 'Fixture resource observations crossed tenant scope';
    END IF;

    PERFORM pg_temp.expect_observation_denied('SELECT sha256 FROM app_platform.object_artifacts');
    PERFORM pg_temp.expect_observation_denied('SELECT id FROM app_platform.object_artifacts');
    PERFORM pg_temp.expect_observation_denied('SELECT id FROM app_platform.vector_indexes');
    PERFORM pg_temp.expect_observation_denied('SELECT vector_key FROM app_platform.vector_entries');
    PERFORM pg_temp.expect_observation_denied('SELECT provider_ref FROM app_platform.resource_bindings');
    PERFORM pg_temp.expect_observation_denied('UPDATE app_platform.object_artifacts SET object_key = ''unauthorized''');
    PERFORM pg_temp.expect_observation_denied('DELETE FROM app_platform.vector_indexes');
END
$$;

RESET ROLE;
UPDATE app_platform.tenants SET is_fixture = false WHERE slug = 'atlas-demo';
SET LOCAL ROLE app_platform_fixture_reader;

DO $$
BEGIN
    IF EXISTS (SELECT object_key FROM app_platform.object_artifacts)
        OR EXISTS (SELECT model_version FROM app_platform.vector_indexes)
    THEN
        RAISE EXCEPTION 'Unmarking Atlas must hide its resource observations';
    END IF;
END
$$;

RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_observation_denied('SELECT object_key FROM app_platform.object_artifacts');
SELECT pg_temp.expect_observation_denied('SELECT model_version FROM app_platform.vector_indexes');

ROLLBACK;
