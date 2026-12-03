-- Apply as the control-plane schema owner in one transaction.
ALTER TABLE app_platform.deployments ADD COLUMN status_changed_at timestamptz;
ALTER TABLE app_platform.resource_bindings
    ADD COLUMN status_changed_at timestamptz,
    DROP CONSTRAINT resource_bindings_status_check,
    ADD CONSTRAINT resource_bindings_status_check
        CHECK (status IN ('planned', 'deploying', 'ready', 'failed', 'destroying', 'deleted'));

-- Only backfill deployment states that have a matching recorded transition.
UPDATE app_platform.deployments AS deployment
SET status_changed_at = transition.occurred_at
FROM (
    SELECT operation.tenant_id, operation.environment_id, operation.deployment_id, event.action,
           max(event.occurred_at) AS occurred_at
    FROM app_platform.operations AS operation
    JOIN app_platform.audit_events AS event
        ON (event.tenant_id, event.operation_id) = (operation.tenant_id, operation.id)
    WHERE operation.kind = 'deploy' AND event.action IN ('deploy.succeeded', 'deploy.failed')
    GROUP BY operation.tenant_id, operation.environment_id, operation.deployment_id, event.action
) AS transition
WHERE (deployment.tenant_id, deployment.environment_id, deployment.id) =
    (transition.tenant_id, transition.environment_id, transition.deployment_id)
  AND transition.action = CASE deployment.build_status
      WHEN 'ready' THEN 'deploy.succeeded'
      WHEN 'failed' THEN 'deploy.failed'
  END
  AND transition.occurred_at >= deployment.created_at;

ALTER TABLE app_platform.deployments ALTER COLUMN status_changed_at SET DEFAULT clock_timestamp();
ALTER TABLE app_platform.resource_bindings ALTER COLUMN status_changed_at SET DEFAULT clock_timestamp();

CREATE FUNCTION app_platform.record_graph_status_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    NEW.status_changed_at := clock_timestamp();
    RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION app_platform.record_graph_status_change() FROM PUBLIC;

CREATE TRIGGER deployment_status_changed
    BEFORE UPDATE OF build_status ON app_platform.deployments
    FOR EACH ROW WHEN (OLD.build_status IS DISTINCT FROM NEW.build_status)
    EXECUTE FUNCTION app_platform.record_graph_status_change();
CREATE TRIGGER resource_status_changed
    BEFORE UPDATE OF status ON app_platform.resource_bindings
    FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION app_platform.record_graph_status_change();

GRANT SELECT (status_changed_at) ON app_platform.deployments, app_platform.resource_bindings
    TO app_platform_fixture_reader;
