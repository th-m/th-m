-- Apply as the control-plane schema owner in one transaction.
CREATE TABLE app_platform.ontology_models (
    tenant_id uuid NOT NULL,
    app_id uuid NOT NULL,
    id uuid NOT NULL,
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 96 AND name = btrim(name)),
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
    document jsonb NOT NULL CHECK (
        octet_length(document::text) <= 262144
        AND jsonb_typeof(document) = 'object'
        AND document ?& ARRAY['description', 'entities', 'relationships']
        AND document - 'description' - 'entities' - 'relationships' = '{}'::jsonb
        AND jsonb_typeof(document -> 'description') = 'string'
        AND jsonb_typeof(document -> 'entities') = 'array'
        AND jsonb_typeof(document -> 'relationships') = 'array'
    ),
    PRIMARY KEY (tenant_id, app_id, id),
    FOREIGN KEY (tenant_id, app_id) REFERENCES app_platform.apps (tenant_id, id)
);

CREATE UNIQUE INDEX ontology_models_app_name_idx
    ON app_platform.ontology_models (tenant_id, app_id, lower(name));

ALTER TABLE app_platform.ontology_models ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_platform.ontology_models FROM PUBLIC, anon, authenticated, authenticator,
    service_role, app_platform_fixture_reader, app_platform_fixture_draft_writer;
GRANT SELECT, INSERT (tenant_id, app_id, id, name, document), UPDATE (name, revision, document)
    ON app_platform.ontology_models TO app_platform_fixture_draft_writer;

CREATE POLICY fixture_ontology_models ON app_platform.ontology_models
    FOR ALL TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants))
    WITH CHECK (tenant_id IN (SELECT id FROM app_platform.tenants));
