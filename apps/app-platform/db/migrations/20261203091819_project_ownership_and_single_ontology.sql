-- Run as the schema owner in one transaction. Apply any reviewed merge prelude in that transaction.
LOCK TABLE app_platform.apps, app_platform.ontology_models IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
    reviews jsonb := coalesce(nullif(current_setting('app_platform.reviewed_ontology_merges', true), ''), '[]')::jsonb;
    affected record;
    review jsonb;
    saved_sources jsonb;
    latest_revision integer;
BEGIN
    IF jsonb_typeof(reviews) <> 'array' OR jsonb_array_length(reviews) <> (
        SELECT count(*) FROM (
            SELECT 1 FROM app_platform.ontology_models GROUP BY tenant_id, app_id HAVING count(*) > 1
        ) duplicates
    ) THEN
        RAISE EXCEPTION 'Every project with multiple Ontologies needs one reviewed merge';
    END IF;

    FOR affected IN
        SELECT tenant_id, app_id FROM app_platform.ontology_models GROUP BY tenant_id, app_id HAVING count(*) > 1
    LOOP
        SELECT value INTO STRICT review
        FROM jsonb_array_elements(reviews)
        WHERE value ->> 'tenantId' = affected.tenant_id::text AND value ->> 'projectId' = affected.app_id::text;

        SELECT jsonb_agg(jsonb_build_object('id', id, 'revision', revision, 'name', name, 'document', document) ORDER BY id), max(revision)
        INTO saved_sources, latest_revision
        FROM app_platform.ontology_models WHERE tenant_id = affected.tenant_id AND app_id = affected.app_id;

        IF saved_sources IS DISTINCT FROM (review -> 'sources') THEN
            RAISE EXCEPTION 'Reviewed Ontology merge inputs changed for project %', affected.app_id;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(saved_sources) AS source WHERE source ->> 'id' = review #>> '{result,id}')
            OR jsonb_typeof(review #> '{result,document,entities}') IS DISTINCT FROM 'array' THEN
            RAISE EXCEPTION 'Reviewed Ontology merge result is invalid for project %', affected.app_id;
        END IF;
        IF jsonb_array_length(review #> '{result,document,entities}') NOT BETWEEN 1 AND 64
            OR latest_revision = 2147483647 THEN
            RAISE EXCEPTION 'Reviewed Ontology merge exceeds the supported limits for project %', affected.app_id;
        END IF;
    END LOOP;
END $$;

ALTER TABLE app_platform.apps RENAME TO projects;
ALTER TABLE app_platform.projects RENAME CONSTRAINT apps_pkey TO projects_pkey;
ALTER TABLE app_platform.projects RENAME CONSTRAINT apps_repository_fk TO projects_repository_fk;
ALTER TABLE app_platform.projects RENAME CONSTRAINT apps_tenant_id_id_key TO projects_tenant_id_id_key;
ALTER TABLE app_platform.projects RENAME CONSTRAINT apps_tenant_id_slug_key TO projects_tenant_id_slug_key;
ALTER TABLE app_platform.projects RENAME CONSTRAINT apps_tenant_id_repository_id_nx_project_key TO projects_tenant_id_repository_id_nx_project_key;
ALTER POLICY fixture_graph_apps ON app_platform.projects RENAME TO fixture_graph_projects;
ALTER TABLE app_platform.environments RENAME COLUMN app_id TO project_id;
ALTER TABLE app_platform.environments RENAME CONSTRAINT environments_app_fk TO environments_project_fk;
ALTER TABLE app_platform.environments RENAME CONSTRAINT environments_tenant_id_app_id_name_key TO environments_tenant_id_project_id_name_key;
ALTER TABLE app_platform.app_data_models RENAME TO project_data_models;
ALTER TABLE app_platform.project_data_models RENAME COLUMN app_id TO project_id;
ALTER TABLE app_platform.project_data_models RENAME CONSTRAINT app_data_models_pkey TO project_data_models_pkey;
ALTER TABLE app_platform.ontology_models RENAME COLUMN app_id TO project_id;
ALTER TABLE app_platform.infrastructure_node_names RENAME COLUMN app_id TO project_id;
ALTER TABLE app_platform.design_system_revisions RENAME COLUMN app_id TO project_id;

CREATE TABLE app_platform.ontology_merge_sources (
    tenant_id uuid NOT NULL,
    project_id uuid NOT NULL,
    model_id uuid NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    name text NOT NULL,
    document jsonb NOT NULL,
    merged_model_id uuid NOT NULL,
    PRIMARY KEY (tenant_id, project_id, model_id, revision),
    FOREIGN KEY (tenant_id, project_id) REFERENCES app_platform.projects (tenant_id, id)
);
ALTER TABLE app_platform.ontology_merge_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_platform.ontology_merge_sources FROM PUBLIC, anon, authenticated, authenticator,
    service_role, app_platform_fixture_reader, app_platform_fixture_draft_writer;

DO $$
DECLARE
    reviews jsonb := coalesce(nullif(current_setting('app_platform.reviewed_ontology_merges', true), ''), '[]')::jsonb;
    review jsonb;
    target_id uuid;
    target_tenant uuid;
    target_project uuid;
    next_revision integer;
BEGIN
    FOR review IN SELECT value FROM jsonb_array_elements(reviews)
    LOOP
        target_id := (review #>> '{result,id}')::uuid;
        target_tenant := (review ->> 'tenantId')::uuid;
        target_project := (review ->> 'projectId')::uuid;
        SELECT max(revision) + 1 INTO next_revision FROM app_platform.ontology_models
            WHERE tenant_id = target_tenant AND project_id = target_project;
        INSERT INTO app_platform.ontology_merge_sources (tenant_id, project_id, model_id, revision, name, document, merged_model_id)
        SELECT tenant_id, project_id, id, revision, name, document, target_id
        FROM app_platform.ontology_models WHERE tenant_id = target_tenant AND project_id = target_project;
        DELETE FROM app_platform.ontology_models
            WHERE tenant_id = target_tenant AND project_id = target_project AND id <> target_id;
        UPDATE app_platform.ontology_models
            SET name = review #>> '{result,name}', document = review #> '{result,document}', revision = next_revision
            WHERE tenant_id = target_tenant AND project_id = target_project AND id = target_id;
    END LOOP;
END $$;

DROP INDEX app_platform.ontology_models_app_name_idx;
ALTER TABLE app_platform.ontology_models ADD CONSTRAINT ontology_models_one_per_project UNIQUE (tenant_id, project_id);
REVOKE INSERT (tenant_id, project_id, id, name, document)
    ON app_platform.ontology_models FROM app_platform_fixture_draft_writer;

-- Refresh the published demo reference vocabulary while preserving its field and relationship IDs.
WITH reference AS (
    SELECT o.tenant_id, o.project_id, o.id, jsonb_build_object(
        'description', replace(o.document ->> 'description', 'an app Design System', 'a project Design System'),
        'entities', (SELECT jsonb_agg(
            entity || jsonb_build_object(
                'name', CASE entity ->> 'name'
                    WHEN 'App' THEN 'Project'
                    WHEN 'App ERD' THEN 'Project ERD'
                    WHEN 'Authored Ontology Model' THEN 'Project Ontology'
                    ELSE entity ->> 'name' END,
                'attributes', coalesce((SELECT jsonb_agg(
                    CASE WHEN attribute ->> 'name' = 'app_id'
                        THEN attribute || '{"name":"project_id"}'::jsonb ELSE attribute END ORDER BY attribute_position
                    ) FROM jsonb_array_elements(entity -> 'attributes') WITH ORDINALITY AS a(attribute, attribute_position)), '[]'::jsonb)
            ) ORDER BY entity_position
        ) FROM jsonb_array_elements(o.document -> 'entities') WITH ORDINALITY AS e(entity, entity_position)),
        'relationships', (SELECT jsonb_agg(
            relationship || jsonb_build_object('name', CASE relationship ->> 'name'
                WHEN 'References App' THEN 'References Project'
                WHEN 'References App ERD' THEN 'References Project ERD'
                WHEN 'Pins an app Design System revision' THEN 'Pins a project Design System revision'
                ELSE relationship ->> 'name' END) ORDER BY relationship_position
        ) FROM jsonb_array_elements(o.document -> 'relationships') WITH ORDINALITY AS r(relationship, relationship_position))
    ) AS document
    FROM app_platform.ontology_models o
    JOIN app_platform.projects p ON (p.tenant_id, p.id) = (o.tenant_id, o.project_id)
    JOIN app_platform.tenants t ON t.id = o.tenant_id
    WHERE t.is_fixture AND (t.slug, p.slug) IN (('atlas-demo', 'docs-web'), ('juniper-demo', 'studio-web'))
      AND o.id = '76d0bbcf-e372-54d1-ad6d-ca27dcd3634f' AND o.name = 'App Platform' AND o.revision = 1
)
UPDATE app_platform.ontology_models o SET document = r.document, revision = o.revision + 1
FROM reference r
WHERE (o.tenant_id, o.project_id, o.id) = (r.tenant_id, r.project_id, r.id)
  AND o.document IS DISTINCT FROM r.document;

CREATE FUNCTION app_platform.initialize_project_assets(owner_tenant uuid, owner_project uuid)
RETURNS void LANGUAGE sql SET search_path = pg_catalog AS $$
    INSERT INTO app_platform.ontology_models (tenant_id, project_id, id, name, document)
    VALUES (owner_tenant, owner_project, gen_random_uuid(), 'Starter Ontology', '{
      "description":"A general-purpose example of categorizing items.",
      "entities":[
        {"id":"30000000-0000-4000-8000-000000000001","name":"Category","attributes":[
          {"id":"30000000-0000-4000-8000-000000000002","name":"id","type":"identifier","key":"identity","required":true},
          {"id":"30000000-0000-4000-8000-000000000003","name":"name","type":"string","key":"none","required":true}]},
        {"id":"30000000-0000-4000-8000-000000000004","name":"Item","attributes":[
          {"id":"30000000-0000-4000-8000-000000000005","name":"id","type":"identifier","key":"identity","required":true},
          {"id":"30000000-0000-4000-8000-000000000006","name":"name","type":"string","key":"none","required":true},
          {"id":"30000000-0000-4000-8000-000000000007","name":"category_id","type":"identifier","key":"none","required":false}]}],
      "relationships":[{"id":"30000000-0000-4000-8000-000000000008","name":"Belongs to a category",
        "source":"30000000-0000-4000-8000-000000000007","target":"30000000-0000-4000-8000-000000000002"}]
    }'::jsonb)
    ON CONFLICT (tenant_id, project_id) DO NOTHING;

    INSERT INTO app_platform.design_system_revisions (tenant_id, project_id, revision, document)
    SELECT owner_tenant, owner_project, 1, '{
      "version":1,
      "tokens":[
        {"id":"background","name":"Background","kind":"color","value":"#ffffff"},
        {"id":"foreground","name":"Foreground","kind":"color","value":"#0f172a"},
        {"id":"primary","name":"Primary action","kind":"color","value":"#2563eb"},
        {"id":"control-spacing","name":"Control spacing","kind":"spacing","value":"12"},
        {"id":"interface-font","name":"Interface font","kind":"font","value":"system"}],
      "components":[
        {"id":"list-heading","name":"List heading","kind":"Heading","props":{"text":"Items"},"styles":{"font":"interface-font","color":"foreground"}},
        {"id":"list-filter","name":"Filter input","kind":"Input","props":{"label":"Filter items","placeholder":"Find an item"},"styles":{"spacing":"control-spacing"}},
        {"id":"apply-filter","name":"Filter action","kind":"Button","props":{"label":"Apply filter"},"styles":{"color":"primary","spacing":"control-spacing"}},
        {"id":"list-results","name":"Results table","kind":"Table","props":{"label":"Items"},"styles":{"color":"foreground"}}],
      "layouts":[{"id":"list-and-filter","name":"List and filter","direction":"stack",
        "slots":[{"id":"heading","componentId":"list-heading"},{"id":"filter","componentId":"list-filter"},
          {"id":"submit","componentId":"apply-filter"},{"id":"results","componentId":"list-results"}],
        "ports":[{"id":"filter-input","name":"Filter text","slotId":"filter","kind":"action","port":"input","required":false},
          {"id":"submit-filter","name":"Apply filter","slotId":"submit","kind":"action","port":"click","required":false},
          {"id":"result-rows","name":"Item rows","slotId":"results","kind":"input","port":"rows","required":false}]}]
    }'::jsonb
    WHERE NOT EXISTS (
        SELECT 1 FROM app_platform.design_system_revisions WHERE tenant_id = owner_tenant AND project_id = owner_project
    )
    ON CONFLICT (tenant_id, project_id, revision) DO NOTHING;
$$;

CREATE FUNCTION app_platform.initialize_new_project_assets()
RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    PERFORM app_platform.initialize_project_assets(NEW.tenant_id, NEW.id);
    RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION app_platform.initialize_project_assets(uuid, uuid), app_platform.initialize_new_project_assets()
    FROM PUBLIC, anon, authenticated, authenticator, service_role, app_platform_fixture_reader, app_platform_fixture_draft_writer;

CREATE TRIGGER projects_initialize_assets AFTER INSERT ON app_platform.projects
    FOR EACH ROW EXECUTE FUNCTION app_platform.initialize_new_project_assets();

DO $$
DECLARE project_row record;
BEGIN
    FOR project_row IN SELECT tenant_id, id FROM app_platform.projects LOOP
        PERFORM app_platform.initialize_project_assets(project_row.tenant_id, project_row.id);
    END LOOP;
END $$;
