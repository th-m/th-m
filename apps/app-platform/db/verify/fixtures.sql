BEGIN READ ONLY;
SET LOCAL search_path = pg_catalog, app_platform;

DO $$
DECLARE
    atlas CONSTANT uuid := '10000000-0000-4000-8000-000000000001';
    juniper CONSTANT uuid := '20000000-0000-4000-8000-000000000001';
    atlas_owner CONSTANT uuid := '10000000-0000-4000-8000-000000000002';
    juniper_owner CONSTANT uuid := '20000000-0000-4000-8000-000000000002';
    expected record;
    actual bigint;
BEGIN
    FOR expected IN SELECT * FROM (VALUES
        ('tenant_memberships', 2), ('repositories', 2), ('aws_targets', 2), ('projects', 2),
        ('environments', 5), ('deployments', 5), ('operations', 5), ('audit_events', 5),
        ('resource_bindings', 3), ('object_artifacts', 1), ('vector_indexes', 1), ('vector_entries', 2),
        ('dispatch_outbox', 0)
    ) AS counts(table_name, row_count)
    LOOP
        EXECUTE format('SELECT count(*) FROM app_platform.%I WHERE tenant_id IN ($1, $2)', expected.table_name)
            INTO actual USING atlas, juniper;
        IF actual <> expected.row_count THEN
            RAISE EXCEPTION '%: expected % fixture rows, found %', expected.table_name, expected.row_count, actual;
        END IF;
        RAISE NOTICE '%: %', expected.table_name, actual;
    END LOOP;

    IF (SELECT count(*) FROM tenants WHERE is_fixture AND (id, slug) IN ((atlas, 'atlas-demo'), (juniper, 'juniper-demo'))) <> 2
        OR (SELECT count(*) FROM principals WHERE id IN (atlas_owner, juniper_owner)
            AND kind = 'fixture' AND auth_user_id IS NULL) <> 2
        OR (SELECT count(*) FROM tenant_memberships WHERE (tenant_id, principal_id) IN ((atlas, atlas_owner), (juniper, juniper_owner))
            AND role = 'owner' AND revoked_at IS NULL) <> 2
        OR (SELECT count(*) FROM tenant_memberships WHERE principal_id IN (atlas_owner, juniper_owner)) <> 2
        OR NOT EXISTS (SELECT 1 FROM template_versions WHERE template_key = 'web-storage-search' AND version = '0.1.0'
            AND manifest_digest = encode(sha256(convert_to('fixture:web-storage-search@0.1.0', 'UTF8')), 'hex'))
    THEN
        RAISE EXCEPTION 'Unexpected fixture identity, membership, or template';
    END IF;
    RAISE NOTICE 'tenants: 2, principals: 2, template_versions: 1';

    FOR expected IN SELECT * FROM (VALUES
        (atlas, 'ogentic-platform', 'preview', 1, 0, NULL),
        (atlas, 'ogentic-platform', 'staging', 0, 0, NULL),
        (atlas, 'ogentic-platform', 'production', 2, 1, '10000000-0000-4000-8000-000000000032'),
        (juniper, 'studio-web', 'preview', 1, 0, NULL),
        (juniper, 'studio-web', 'production', 0, 0, NULL)
    ) AS history(tenant_id, project_slug, environment_name, ready_count, failed_count, active_id)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM projects AS project
            JOIN environments AS environment ON (project.tenant_id, project.id) = (environment.tenant_id, environment.project_id)
            LEFT JOIN deployments AS deployment
                ON (environment.tenant_id, environment.id) = (deployment.tenant_id, deployment.environment_id)
            WHERE (project.tenant_id, project.slug, environment.name) =
                (expected.tenant_id, expected.project_slug, expected.environment_name)
              AND environment.active_deployment_id IS NOT DISTINCT FROM expected.active_id::uuid
            GROUP BY environment.id
            HAVING count(*) FILTER (WHERE deployment.build_status = 'ready') = expected.ready_count
                AND count(*) FILTER (WHERE deployment.build_status = 'failed') = expected.failed_count
                AND count(*) FILTER (WHERE deployment.id = environment.active_deployment_id
                    AND deployment.build_status = 'ready') = CASE WHEN expected.active_id IS NULL THEN 0 ELSE 1 END
        ) THEN
            RAISE EXCEPTION 'Unexpected fixture history or active deployment for %/%', expected.project_slug, expected.environment_name;
        END IF;
    END LOOP;

    IF (SELECT count(*) FROM operations AS operation
        JOIN deployments AS deployment ON (deployment.tenant_id, deployment.environment_id, deployment.id) =
            (operation.tenant_id, operation.environment_id, operation.deployment_id)
        WHERE operation.tenant_id IN (atlas, juniper) AND operation.kind = 'deploy'
          AND (deployment.build_status, operation.status) IN (('ready', 'succeeded'), ('failed', 'failed'))
          AND (deployment.template_key, deployment.template_version) = ('web-storage-search', '0.1.0')
          AND operation.requested_by = CASE WHEN operation.tenant_id = atlas THEN atlas_owner ELSE juniper_owner END
    ) <> 5 OR (SELECT count(DISTINCT deployment_id) FROM operations WHERE tenant_id IN (atlas, juniper)) <> 5
        OR (SELECT count(DISTINCT operation.id) FROM audit_events AS event
            JOIN operations AS operation ON (event.tenant_id, event.operation_id) = (operation.tenant_id, operation.id)
            WHERE event.tenant_id IN (atlas, juniper)
              AND event.actor_id = operation.requested_by AND event.action = 'deploy.' || operation.status
        ) <> 5
    THEN
        RAISE EXCEPTION 'Expected one terminal operation and one matching audit event per deployment';
    END IF;
    RAISE NOTICE 'Terminal operations: 4 succeeded, 1 failed';

    IF EXISTS (
        SELECT 1 FROM repositories WHERE tenant_id IN (atlas, juniper)
          AND (github_repository_id IS NOT NULL OR github_installation_id IS NOT NULL)
        UNION ALL SELECT 1 FROM aws_targets WHERE tenant_id IN (atlas, juniper) AND deploy_role_arn IS NOT NULL
        UNION ALL SELECT 1 FROM environments WHERE tenant_id IN (atlas, juniper)
          AND (amplify_app_id IS NOT NULL OR amplify_environment_id IS NOT NULL)
        UNION ALL SELECT 1 FROM deployments WHERE tenant_id IN (atlas, juniper) AND amplify_deployment_id IS NOT NULL
        UNION ALL SELECT 1 FROM operations WHERE tenant_id IN (atlas, juniper) AND provider_execution_arn IS NOT NULL
        UNION ALL SELECT 1 FROM resource_bindings WHERE tenant_id IN (atlas, juniper)
          AND (provider_ref IS NOT NULL OR observed_at IS NOT NULL)
        UNION ALL SELECT 1 FROM object_artifacts WHERE tenant_id IN (atlas, juniper) AND version_id IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Fixture contains a live provider reference or observation';
    END IF;
    RAISE NOTICE 'Fixture provider references and observations: all NULL';

    IF (SELECT count(*) FROM resource_bindings AS binding
        JOIN environments AS environment ON (binding.tenant_id, binding.environment_id) = (environment.tenant_id, environment.id)
        WHERE binding.tenant_id = atlas AND environment.name = 'preview' AND binding.status = 'planned'
          AND (binding.logical_key, binding.kind) IN (('web-stack', 'stack'), ('artifacts', 'object_bucket'), ('document-search', 'vector_index'))
    ) <> 3 OR (SELECT count(*) FROM vector_entries AS entry
        JOIN object_artifacts AS artifact ON (entry.tenant_id, entry.environment_id, entry.object_artifact_id) =
            (artifact.tenant_id, artifact.environment_id, artifact.id)
        JOIN vector_indexes AS vector_index ON (entry.tenant_id, entry.environment_id, entry.vector_index_id) =
            (vector_index.tenant_id, vector_index.environment_id, vector_index.id)
        WHERE entry.tenant_id = atlas AND entry.status = 'indexed' AND entry.chunk_number IN (0, 1)
          AND artifact.object_key = 'examples/getting-started.md'
          AND (vector_index.model_version, vector_index.dimensions, vector_index.distance_metric) = ('fixture-embed-v1', 1024, 'cosine')
          AND entry.vector_key = artifact.sha256 || ':' || entry.chunk_number || ':' || vector_index.model_version
    ) <> 2
    THEN
        RAISE EXCEPTION 'Unexpected Atlas preview storage or vector lineage';
    END IF;
END
$$;

SELECT tenant.slug AS tenant, project.slug AS project, environment.name AS environment,
       count(history.id) FILTER (WHERE history.build_status = 'ready') AS ready,
       count(history.id) FILTER (WHERE history.build_status = 'failed') AS failed,
       active.id AS active_deployment, active.build_status AS active_build
FROM tenants AS tenant
JOIN projects AS project ON tenant.id = project.tenant_id
JOIN environments AS environment ON (project.tenant_id, project.id) = (environment.tenant_id, environment.project_id)
LEFT JOIN deployments AS history ON (environment.tenant_id, environment.id) = (history.tenant_id, history.environment_id)
LEFT JOIN deployments AS active ON (environment.tenant_id, environment.id, environment.active_deployment_id) =
    (active.tenant_id, active.environment_id, active.id)
WHERE tenant.is_fixture AND tenant.slug IN ('atlas-demo', 'juniper-demo')
GROUP BY tenant.slug, project.slug, environment.name, active.id, active.build_status
ORDER BY tenant.slug, project.slug, environment.name;

COMMIT;
