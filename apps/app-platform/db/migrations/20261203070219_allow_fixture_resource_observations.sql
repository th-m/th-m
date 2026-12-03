-- Expose only the display metadata recorded for the explorer's fixture resources.
-- The existing fixture-tenant policy excludes all other tenant identities.
GRANT SELECT (tenant_id, environment_id, bucket_binding_id, object_key, version_id)
    ON app_platform.object_artifacts TO app_platform_fixture_reader;
GRANT SELECT (tenant_id, environment_id, resource_binding_id, model_version, dimensions, distance_metric)
    ON app_platform.vector_indexes TO app_platform_fixture_reader;

CREATE POLICY fixture_graph_object_artifacts ON app_platform.object_artifacts
    FOR SELECT TO app_platform_fixture_reader
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_graph_vector_indexes ON app_platform.vector_indexes
    FOR SELECT TO app_platform_fixture_reader
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));
