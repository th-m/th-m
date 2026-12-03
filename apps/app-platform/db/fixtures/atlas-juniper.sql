-- Run in a single transaction. Fixed primary keys make reruns insert-only.
SET LOCAL search_path = pg_catalog, app_platform;
SELECT
    CASE WHEN to_regclass('app_platform.projects') IS NOT NULL THEN 'projects' ELSE 'apps' END AS fixture_project_table,
    CASE WHEN to_regclass('app_platform.projects') IS NOT NULL THEN 'project_id' ELSE 'app_id' END AS fixture_project_column,
    CASE WHEN to_regclass('app_platform.projects') IS NOT NULL THEN 'ogentic-platform' ELSE 'docs-web' END AS atlas_project_slug
\gset
SET CONSTRAINTS app_platform.environment_active_deployment_fk DEFERRED;

INSERT INTO tenants (id, slug, is_fixture) VALUES
    ('10000000-0000-4000-8000-000000000001', 'atlas-demo', true),
    ('20000000-0000-4000-8000-000000000001', 'juniper-demo', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO principals (id, kind) VALUES
    ('10000000-0000-4000-8000-000000000002', 'fixture'),
    ('20000000-0000-4000-8000-000000000002', 'fixture')
ON CONFLICT (id) DO NOTHING;

INSERT INTO template_versions (template_key, version, manifest_digest) VALUES
    ('web-storage-search', '0.1.0', encode(sha256(convert_to('fixture:web-storage-search@0.1.0', 'UTF8')), 'hex'))
ON CONFLICT (template_key, version) DO NOTHING;

-- Refuse to attach fixtures to a live identity or reuse a different template manifest.
DO $$
BEGIN
    IF (SELECT count(*) FROM tenants WHERE is_fixture AND (id, slug) IN (
            ('10000000-0000-4000-8000-000000000001'::uuid, 'atlas-demo'),
            ('20000000-0000-4000-8000-000000000001'::uuid, 'juniper-demo')
        )) <> 2
        OR (SELECT count(*) FROM principals WHERE kind = 'fixture' AND id IN (
            '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002'
        )) <> 2
        OR NOT EXISTS (
            SELECT 1 FROM template_versions
            WHERE template_key = 'web-storage-search' AND version = '0.1.0'
              AND manifest_digest = encode(sha256(convert_to('fixture:web-storage-search@0.1.0', 'UTF8')), 'hex')
        )
    THEN
        RAISE EXCEPTION 'Atlas/Juniper fixture tenant, principal, or template key is already in use';
    END IF;
END
$$;

INSERT INTO tenant_memberships (tenant_id, principal_id, role) VALUES
    ('10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', 'owner'),
    ('20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', 'owner')
ON CONFLICT (tenant_id, principal_id) DO NOTHING;

-- Remote identifiers stay NULL, including GitHub IDs and the AWS role ARN.
INSERT INTO repositories (id, tenant_id) VALUES
    ('10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001'),
    ('20000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001')
ON CONFLICT (id) DO NOTHING;

INSERT INTO aws_targets (id, tenant_id, ownership, region) VALUES
    ('10000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', 'platform_managed', 'us-east-1'),
    ('20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001', 'platform_managed', 'us-east-1')
ON CONFLICT (id) DO NOTHING;

INSERT INTO :"fixture_project_table" (id, tenant_id, repository_id, slug, nx_project, repo_path) VALUES
    ('10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000003', :'atlas_project_slug', 'docs-web', 'apps/docs-web'),
    ('20000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000001',
     '20000000-0000-4000-8000-000000000003', 'studio-web', 'studio-web', 'apps/studio-web')
ON CONFLICT (id) DO NOTHING;

INSERT INTO environments (id, tenant_id, :"fixture_project_column", aws_target_id, name, active_deployment_id) VALUES
    ('10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000004', 'preview', NULL),
    ('10000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000004', 'production',
     '10000000-0000-4000-8000-000000000032'),
    ('10000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000004', 'staging', NULL),
    ('20000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-000000000001',
     '20000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000004', 'preview', NULL),
    ('20000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000001',
     '20000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000004', 'production', NULL)
ON CONFLICT (id) DO NOTHING;

-- The labels are hash inputs for synthetic Git revisions, source, and template inputs.
INSERT INTO deployments (
    id, tenant_id, environment_id, template_key, template_version, commit_sha,
    source_digest, template_input_hash, build_status, created_at
)
SELECT id::uuid, tenant_id::uuid, environment_id::uuid, 'web-storage-search', '0.1.0',
    left(encode(sha256(convert_to('fixture:commit:' || label, 'UTF8')), 'hex'), 40),
    encode(sha256(convert_to('fixture:source:' || label, 'UTF8')), 'hex'),
    encode(sha256(convert_to('fixture:inputs:' || label, 'UTF8')), 'hex'),
    status, created_at::timestamptz
FROM (VALUES
    ('10000000-0000-4000-8000-000000000030', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000010', 'atlas-preview', 'ready', '2026-12-01T09:00:00Z'),
    ('10000000-0000-4000-8000-000000000031', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000011', 'atlas-production-earlier', 'ready', '2026-12-01T10:00:00Z'),
    ('10000000-0000-4000-8000-000000000032', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000011', 'atlas-production-active', 'ready', '2026-12-01T11:00:00Z'),
    ('10000000-0000-4000-8000-000000000033', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000011', 'atlas-production-candidate', 'failed', '2026-12-01T12:00:00Z'),
    ('20000000-0000-4000-8000-000000000030', '20000000-0000-4000-8000-000000000001',
     '20000000-0000-4000-8000-000000000010', 'juniper-preview', 'ready', '2026-12-01T13:00:00Z')
) AS fixture(id, tenant_id, environment_id, label, status, created_at)
ON CONFLICT (id) DO NOTHING;

INSERT INTO operations (
    id, tenant_id, environment_id, deployment_id, requested_by, kind,
    idempotency_key, request_hash, status, status_details, created_at
)
SELECT fixture.id::uuid, deployment.tenant_id, deployment.environment_id, deployment.id,
    fixture.requested_by::uuid, 'deploy', fixture.request_key,
    encode(sha256(convert_to(fixture.request_key, 'UTF8')), 'hex'),
    fixture.status,
    CASE WHEN fixture.status = 'failed' THEN '{"code":"build_failed"}'::jsonb ELSE '{}'::jsonb END,
    deployment.created_at
FROM (VALUES
    ('10000000-0000-4000-8000-000000000040', '10000000-0000-4000-8000-000000000030',
     '10000000-0000-4000-8000-000000000002', 'fixture:atlas-preview', 'succeeded'),
    ('10000000-0000-4000-8000-000000000041', '10000000-0000-4000-8000-000000000031',
     '10000000-0000-4000-8000-000000000002', 'fixture:atlas-production-earlier', 'succeeded'),
    ('10000000-0000-4000-8000-000000000042', '10000000-0000-4000-8000-000000000032',
     '10000000-0000-4000-8000-000000000002', 'fixture:atlas-production-active', 'succeeded'),
    ('10000000-0000-4000-8000-000000000043', '10000000-0000-4000-8000-000000000033',
     '10000000-0000-4000-8000-000000000002', 'fixture:atlas-production-candidate', 'failed'),
    ('20000000-0000-4000-8000-000000000040', '20000000-0000-4000-8000-000000000030',
     '20000000-0000-4000-8000-000000000002', 'fixture:juniper-preview', 'succeeded')
) AS fixture(id, deployment_id, requested_by, request_key, status)
JOIN deployments AS deployment ON deployment.id = fixture.deployment_id::uuid
ON CONFLICT (id) DO NOTHING;

INSERT INTO audit_events (id, tenant_id, operation_id, actor_id, occurred_at, action)
SELECT fixture.id::uuid, operation.tenant_id, operation.id, operation.requested_by,
    operation.created_at + interval '2 minutes', fixture.action
FROM (VALUES
    ('10000000-0000-4000-8000-000000000050', '10000000-0000-4000-8000-000000000040', 'deploy.succeeded'),
    ('10000000-0000-4000-8000-000000000051', '10000000-0000-4000-8000-000000000041', 'deploy.succeeded'),
    ('10000000-0000-4000-8000-000000000052', '10000000-0000-4000-8000-000000000042', 'deploy.succeeded'),
    ('10000000-0000-4000-8000-000000000053', '10000000-0000-4000-8000-000000000043', 'deploy.failed'),
    ('20000000-0000-4000-8000-000000000050', '20000000-0000-4000-8000-000000000040', 'deploy.succeeded')
) AS fixture(id, operation_id, action)
JOIN operations AS operation ON operation.id = fixture.operation_id::uuid
ON CONFLICT (id) DO NOTHING;

INSERT INTO resource_bindings (id, tenant_id, environment_id, logical_key, kind, status) VALUES
    ('10000000-0000-4000-8000-000000000060', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000010', 'web-stack', 'stack', 'planned'),
    ('10000000-0000-4000-8000-000000000061', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000010', 'artifacts', 'object_bucket', 'planned'),
    ('10000000-0000-4000-8000-000000000062', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000010', 'document-search', 'vector_index', 'planned')
ON CONFLICT (id) DO NOTHING;

INSERT INTO object_artifacts (id, tenant_id, environment_id, bucket_binding_id, object_key, sha256) VALUES
    ('10000000-0000-4000-8000-000000000070', '10000000-0000-4000-8000-000000000001',
     '10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000061',
     'examples/getting-started.md', encode(sha256(convert_to('fixture:Atlas getting started document', 'UTF8')), 'hex'))
ON CONFLICT (id) DO NOTHING;

INSERT INTO vector_indexes (id, tenant_id, environment_id, resource_binding_id, model_version, dimensions, distance_metric)
VALUES ('10000000-0000-4000-8000-000000000071', '10000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000062',
    'fixture-embed-v1', 1024, 'cosine')
ON CONFLICT (id) DO NOTHING;

-- Use the fixture content digest as the version component of each local vector key.
INSERT INTO vector_entries (tenant_id, environment_id, vector_index_id, vector_key, object_artifact_id, chunk_number, status)
SELECT artifact.tenant_id, artifact.environment_id, vector_index.id,
    artifact.sha256 || ':' || chunk.number || ':' || vector_index.model_version,
    artifact.id, chunk.number, 'indexed'
FROM object_artifacts AS artifact
JOIN vector_indexes AS vector_index USING (tenant_id, environment_id)
CROSS JOIN (VALUES (0), (1)) AS chunk(number)
WHERE artifact.id = '10000000-0000-4000-8000-000000000070'
  AND vector_index.id = '10000000-0000-4000-8000-000000000071'
ON CONFLICT (tenant_id, environment_id, vector_index_id, vector_key) DO NOTHING;

SET CONSTRAINTS app_platform.environment_active_deployment_fk IMMEDIATE;
