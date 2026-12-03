-- Dedicated Preview PostgreSQL only. Run in one transaction as the database owner.
-- Grant each group role to a separate server login after reviewing this migration.
CREATE ROLE app_platform_preview_observer NOLOGIN;
CREATE ROLE app_platform_preview_executor NOLOGIN;

CREATE SCHEMA app_preview AUTHORIZATION app_platform_preview_executor;
CREATE SCHEMA app_platform_preview;
REVOKE ALL ON SCHEMA app_preview, app_platform_preview FROM PUBLIC;

CREATE TABLE app_platform_preview.target (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()
);
INSERT INTO app_platform_preview.target DEFAULT VALUES;

CREATE TABLE app_platform_preview.operations (
    id text PRIMARY KEY CHECK (id ~ '^[0-9a-f]{64}$'),
    revision integer NOT NULL CHECK (revision > 0),
    baseline text NOT NULL CHECK (baseline ~ '^[0-9a-f]{64}$'),
    document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
    plan jsonb NOT NULL CHECK (jsonb_typeof(plan) = 'array'),
    status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'succeeded', 'failed')),
    observed_hash text CHECK (observed_hash ~ '^[0-9a-f]{64}$'),
    finished_at timestamptz,
    issue text,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK ((status = 'succeeded') = (observed_hash IS NOT NULL)),
    CHECK ((status IN ('succeeded', 'failed')) = (finished_at IS NOT NULL))
);
CREATE UNIQUE INDEX preview_one_operation_in_flight ON app_platform_preview.operations ((true))
    WHERE status IN ('queued', 'running');

GRANT USAGE ON SCHEMA app_preview, app_platform_preview
    TO app_platform_preview_observer, app_platform_preview_executor;
GRANT SELECT ON app_platform_preview.target, app_platform_preview.operations
    TO app_platform_preview_observer, app_platform_preview_executor;
GRANT INSERT (id, revision, baseline, document, plan), UPDATE (status, observed_hash, finished_at, issue)
    ON app_platform_preview.operations TO app_platform_preview_executor;

-- Bind this ID explicitly in the app server after provisioning the scoped logins.
SELECT id AS preview_target_id FROM app_platform_preview.target;
