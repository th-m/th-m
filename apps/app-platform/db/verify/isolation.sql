BEGIN;
SET LOCAL search_path = pg_catalog, app_platform;

-- Each rejected statement rolls back to its own subtransaction. An unrelated
-- failure still fails the check because both SQLSTATE and constraint must match.
CREATE FUNCTION pg_temp.expect_rejection(statement text, expected_state text, expected_constraint text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    actual_constraint text;
    actual_message text;
BEGIN
    EXECUTE statement;
    RAISE EXCEPTION 'Expected rejection from %', expected_constraint;
EXCEPTION WHEN foreign_key_violation OR unique_violation THEN
    GET STACKED DIAGNOSTICS actual_constraint = CONSTRAINT_NAME, actual_message = MESSAGE_TEXT;
    -- OrioleDB can report an internal name in CONSTRAINT_NAME while the error
    -- message names the unique constraint or index that rejected the statement.
    IF SQLSTATE <> expected_state OR NOT (
        actual_constraint = expected_constraint OR (
            expected_state = '23505'
            AND actual_message = format('duplicate key value violates unique constraint "%s"', expected_constraint)
        )
    ) THEN
        RAISE;
    END IF;
    RAISE NOTICE 'Rejected by % (%)', expected_constraint, SQLSTATE;
END
$$;

DO $$
BEGIN
    PERFORM pg_temp.expect_rejection($test$
        UPDATE apps SET repository_id = '20000000-0000-4000-8000-000000000003'
        WHERE id = '10000000-0000-4000-8000-000000000005'
    $test$, '23503', 'apps_repository_fk');

    PERFORM pg_temp.expect_rejection($test$
        UPDATE environments SET aws_target_id = '20000000-0000-4000-8000-000000000004'
        WHERE id = '10000000-0000-4000-8000-000000000010'
    $test$, '23503', 'environments_aws_target_fk');

    PERFORM pg_temp.expect_rejection($test$
        UPDATE environments SET active_deployment_id = '20000000-0000-4000-8000-000000000030'
        WHERE id = '10000000-0000-4000-8000-000000000011'
    $test$, '23503', 'environment_active_deployment_fk');

    PERFORM pg_temp.expect_rejection($test$
        UPDATE environments SET active_deployment_id = '10000000-0000-4000-8000-000000000030'
        WHERE id = '10000000-0000-4000-8000-000000000011'
    $test$, '23503', 'environment_active_deployment_fk');

    PERFORM pg_temp.expect_rejection($test$
        UPDATE operations SET deployment_id = '10000000-0000-4000-8000-000000000030'
        WHERE id = '10000000-0000-4000-8000-000000000042'
    $test$, '23503', 'operations_deployment_fk');

    PERFORM pg_temp.expect_rejection($test$
        UPDATE operations SET requested_by = '20000000-0000-4000-8000-000000000002'
        WHERE id = '10000000-0000-4000-8000-000000000042'
    $test$, '23503', 'operations_requester_fk');

    PERFORM pg_temp.expect_rejection($test$
        UPDATE audit_events SET operation_id = '20000000-0000-4000-8000-000000000040'
        WHERE id = '10000000-0000-4000-8000-000000000052'
    $test$, '23503', 'audit_events_operation_fk');

    PERFORM pg_temp.expect_rejection($test$
        UPDATE object_artifacts SET bucket_binding_id = '10000000-0000-4000-8000-000000000060'
        WHERE id = '10000000-0000-4000-8000-000000000070'
    $test$, '23503', 'object_artifacts_bucket_fk');

    PERFORM pg_temp.expect_rejection($test$
        UPDATE vector_indexes SET resource_binding_id = '10000000-0000-4000-8000-000000000061'
        WHERE id = '10000000-0000-4000-8000-000000000071'
    $test$, '23503', 'vector_indexes_binding_fk');

    -- A valid production bucket and object still cannot supply a preview index.
    INSERT INTO resource_bindings (id, tenant_id, environment_id, logical_key, kind, status) VALUES
        ('10000000-0000-4000-8000-000000000090', '10000000-0000-4000-8000-000000000001',
         '10000000-0000-4000-8000-000000000011', 'verification-bucket', 'object_bucket', 'planned');
    INSERT INTO object_artifacts (id, tenant_id, environment_id, bucket_binding_id, object_key, sha256) VALUES
        ('10000000-0000-4000-8000-000000000091', '10000000-0000-4000-8000-000000000001',
         '10000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000090',
         'verification.md', repeat('a', 64));
    PERFORM pg_temp.expect_rejection($test$
        UPDATE vector_entries SET object_artifact_id = '10000000-0000-4000-8000-000000000091'
        WHERE vector_index_id = '10000000-0000-4000-8000-000000000071' AND chunk_number = 0
    $test$, '23503', 'vector_entries_object_fk');

    PERFORM pg_temp.expect_rejection($test$
        INSERT INTO dispatch_outbox (operation_id, tenant_id, environment_id, qualified_function_arn) VALUES
            ('10000000-0000-4000-8000-000000000042', '10000000-0000-4000-8000-000000000001',
             '10000000-0000-4000-8000-000000000010', 'fixture:verification-only')
    $test$, '23503', 'dispatch_outbox_operation_fk');

    PERFORM pg_temp.expect_rejection($test$
        UPDATE operations SET idempotency_key = 'fixture:atlas-preview', request_hash = repeat('b', 64)
        WHERE id = '10000000-0000-4000-8000-000000000042'
    $test$, '23505', 'operations_idempotency_key');

    UPDATE operations SET status = 'reconciling' WHERE id = '10000000-0000-4000-8000-000000000042';
    PERFORM pg_temp.expect_rejection($test$
        UPDATE operations SET status = 'queued', kind = 'rollback'
        WHERE id = '10000000-0000-4000-8000-000000000041'
    $test$, '23505', 'operations_one_release_in_flight_idx');
END
$$;

DO $$
DECLARE
    api_role text;
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_namespace AS namespace
        CROSS JOIN LATERAL aclexplode(namespace.nspacl) AS grant_entry
        WHERE namespace.nspname = 'app_platform' AND grant_entry.grantee = 0
    ) OR EXISTS (
        SELECT 1 FROM pg_class AS relation
        JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
        CROSS JOIN LATERAL aclexplode(relation.relacl) AS grant_entry
        WHERE namespace.nspname = 'app_platform' AND grant_entry.grantee = 0
    ) THEN
        RAISE EXCEPTION 'PUBLIC has an app_platform grant';
    END IF;

    IF (SELECT count(*) FROM pg_class AS relation
        JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
        WHERE namespace.nspname = 'app_platform' AND relation.relkind = 'r' AND relation.relrowsecurity
          AND relation.relname NOT IN ('environment_graph_drafts', 'environment_graph_promotions',
                                       'app_data_models', 'environment_data_links', 'ontology_models')
    ) <> 16 THEN
        RAISE EXCEPTION 'Expected row-level security on all 16 Phase 1 tables';
    END IF;

    IF to_regclass('app_platform.ontology_models') IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM pg_class
        WHERE oid = to_regclass('app_platform.ontology_models') AND relrowsecurity
    ) THEN
        RAISE EXCEPTION 'Expected row-level security on ontology models';
    END IF;

    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'authenticator', 'service_role']
    LOOP
        IF has_schema_privilege(api_role, 'app_platform', 'USAGE, CREATE') OR EXISTS (
            SELECT 1 FROM pg_tables AS table_info
            WHERE table_info.schemaname = 'app_platform'
              AND has_table_privilege(api_role, format('%I.%I', table_info.schemaname, table_info.tablename),
                  'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
        ) THEN
            RAISE EXCEPTION '% has app_platform schema or table privileges', api_role;
        END IF;

        EXECUTE format('SET LOCAL ROLE %I', api_role);
        BEGIN
            PERFORM id FROM app_platform.tenants LIMIT 1;
            RAISE EXCEPTION '% can read app_platform.tenants', api_role;
        EXCEPTION WHEN insufficient_privilege THEN
            RAISE NOTICE '%: schema and table privileges absent, SELECT denied (42501)', api_role;
        END;
        RESET ROLE;
    END LOOP;
    RAISE NOTICE 'PUBLIC grants absent, row-level security enabled on 16 Phase 1 tables';
END
$$;

ROLLBACK;
