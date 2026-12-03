-- Apply as the schema owner in one transaction.
CREATE TABLE app_platform.environment_graph_promotions (
    tenant_id uuid NOT NULL,
    environment_id uuid NOT NULL,
    source_revision integer NOT NULL CHECK (source_revision > 0),
    format_version smallint NOT NULL CHECK (format_version > 0),
    document jsonb NOT NULL,
    promoted_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, environment_id, source_revision),
    CONSTRAINT environment_graph_promotions_environment_fk
        FOREIGN KEY (tenant_id, environment_id) REFERENCES app_platform.environments (tenant_id, id)
);

ALTER TABLE app_platform.environment_graph_promotions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_platform.environment_graph_promotions
    FROM PUBLIC, anon, authenticated, authenticator, service_role,
         app_platform_fixture_reader, app_platform_fixture_draft_writer;
GRANT SELECT ON app_platform.environment_graph_promotions TO app_platform_fixture_draft_writer;
GRANT INSERT (tenant_id, environment_id, source_revision, format_version, document)
    ON app_platform.environment_graph_promotions TO app_platform_fixture_draft_writer;

CREATE POLICY fixture_graph_promotions_read ON app_platform.environment_graph_promotions
    FOR SELECT TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_graph_promotions_insert ON app_platform.environment_graph_promotions
    FOR INSERT TO app_platform_fixture_draft_writer
    WITH CHECK (
        -- The draft policy limits the source to Atlas and Juniper.
        EXISTS (
            SELECT 1
            FROM app_platform.environment_graph_drafts AS draft
            WHERE draft.tenant_id = environment_graph_promotions.tenant_id
              AND draft.environment_id = environment_graph_promotions.environment_id
              AND draft.revision = environment_graph_promotions.source_revision
              AND draft.format_version = environment_graph_promotions.format_version
              AND draft.document = environment_graph_promotions.document
        )
    );
