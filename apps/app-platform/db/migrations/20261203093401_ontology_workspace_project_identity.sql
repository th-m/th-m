-- Apply after the Project ownership cutover, in one transaction as the schema owner.
ALTER TABLE app_platform.projects ADD COLUMN display_name text;

UPDATE app_platform.projects AS project
SET display_name = CASE project.slug
    WHEN 'ogentic-platform' THEN 'Ogentic Platform'
    WHEN 'studio-web' THEN 'Studio Web'
    ELSE left(initcap(replace(project.slug, '-', ' ')), 96)
END;

ALTER TABLE app_platform.projects ALTER COLUMN display_name SET DEFAULT 'Untitled project';
ALTER TABLE app_platform.projects ALTER COLUMN display_name SET NOT NULL;
ALTER TABLE app_platform.projects ADD CONSTRAINT projects_display_name_check CHECK (
    char_length(display_name) BETWEEN 1 AND 96 AND display_name = btrim(display_name)
    AND display_name !~ '[[:cntrl:]]'
);

REVOKE SELECT (slug) ON app_platform.projects FROM app_platform_fixture_reader;
GRANT SELECT (display_name) ON app_platform.projects TO app_platform_fixture_reader;
GRANT SELECT (id, tenant_id, display_name), UPDATE (display_name)
    ON app_platform.projects TO app_platform_fixture_draft_writer;

CREATE POLICY fixture_project_name_read ON app_platform.projects
    FOR SELECT TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants));

CREATE POLICY fixture_project_name_update ON app_platform.projects
    FOR UPDATE TO app_platform_fixture_draft_writer
    USING (tenant_id IN (SELECT id FROM app_platform.tenants))
    WITH CHECK (tenant_id IN (SELECT id FROM app_platform.tenants));

-- Describe the shipped reference model by entity ID. Preserve project-authored metadata.
WITH definitions(entity_id, description, refs) AS (
    VALUES
        ('c697a66d-a1ff-5a7b-a037-4c0bb927a0f2', 'Groups the people, projects, repositories, and infrastructure targets that share an access boundary.', NULL::jsonb),
        ('6b610b29-4e9e-5d15-9695-5d69d51480c1', 'Identifies a signed-in person or a synthetic fixture identity that can act in the platform.', NULL::jsonb),
        ('d36cbf7c-6cf3-5e78-bea6-c05782b83fed', 'Gives a principal a role within a tenant and records when that access ends.', NULL::jsonb),
        ('f143aec6-9144-5a9f-b850-3fe73be2f313', 'Identifies the source repository and installation used by a project in the tenant.', NULL::jsonb),
        ('10b15609-9716-5901-af18-4ca0bbc181c2', 'Identifies the account and region where an environment’s AWS resources belong.', NULL::jsonb),
        ('23ea6b86-614f-565c-9fe9-e41d65edccde', 'Collects a repository workspace, environments, and shared design assets under one tenant.', '[{"id":"30000000-0000-4000-8000-000000000025","title":"Schema.org Project","url":"https://schema.org/Project","note":"Related definition for a planned endeavor. App Platform also tracks environment and design asset ownership."}]'::jsonb),
        ('c4d4c4ac-4ec7-5008-8eb9-b8b7a64f549c', 'Defines a deployment context with an infrastructure target, deployment history, and a serving build.', NULL::jsonb),
        ('a625f115-7c8d-59dc-abe8-6d1e81c0b034', 'Pins a reusable infrastructure template and its manifest digest.', NULL::jsonb),
        ('0b5c4f13-c671-5c35-87b0-24319bca70d7', 'Records the build of a source revision for one environment and its current status.', NULL::jsonb),
        ('bcb61e88-b771-5bd0-ad1b-d197e16491ac', 'Tracks requested work such as a deployment, its requester, and its outcome.', '[{"id":"30000000-0000-4000-8000-000000000029","title":"W3C PROV-O Activity","url":"https://www.w3.org/TR/prov-o/#Activity","note":"Describes work that took place. It applies to executed operations."}]'::jsonb),
        ('2758eb2d-c86c-5f56-96fd-9ad7a5e06cf8', 'Records an action, its actor, and when it happened for review.', NULL::jsonb),
        ('9699cac0-9bbe-590b-a9a6-35525889525d', 'Queues an operation for processing and records when it is eligible to start.', NULL::jsonb),
        ('7e612cf5-82a7-5301-ade0-09f76d35f8f4', 'Links a logical infrastructure resource to its environment and records its lifecycle state.', NULL::jsonb),
        ('fff91162-de1c-5a22-ab23-43a07ddc01fd', 'Stores the editable set of infrastructure nodes and connections for an environment.', NULL::jsonb),
        ('ada021b8-ce0f-5fb0-a856-03e496571b4d', 'Represents a component in the saved infrastructure design.', NULL::jsonb),
        ('8862078b-b1ab-5169-a37f-c7d6ffaa8fc4', 'Directs a connection from one infrastructure draft node to another.', NULL::jsonb),
        ('8dc3828a-fce4-5ed3-abb5-2ff59a6b8fa1', 'Captures the saved infrastructure draft revision selected as the environment’s intended design.', NULL::jsonb),
        ('7d4248c6-d81a-5ed0-ad1d-decea29adf88', 'Stores an editable configuration revision for a particular infrastructure node and environment.', NULL::jsonb),
        ('f067f856-4472-51ca-a2b2-824f18db8eaa', 'Stores one version of a CloudFormation template for an environment’s stack.', NULL::jsonb),
        ('c67af000-d8f1-5a39-abd0-dbaeab8cc420', 'Captures a version of the shared design tokens, components, and layouts a UI draft can pin.', NULL::jsonb),
        ('933a5333-4938-5998-8797-d01e27b2fee6', 'Pins the source revision, path, and digest of an OpenAPI document approved for an environment.', '[{"id":"30000000-0000-4000-8000-000000000040","title":"W3C PROV-O Entity","url":"https://www.w3.org/TR/prov-o/#Entity","note":"Provides provenance terminology for fixed artifacts such as a versioned contract document."}]'::jsonb),
        ('120c93fa-d761-5a00-af40-bc3bf3deaa5e', 'Identifies an HTTP method and path in an approved API contract.', '[{"id":"30000000-0000-4000-8000-000000000041","title":"OpenAPI Operation Object","url":"https://spec.openapis.org/oas/v3.0.3#operation-object","note":"Defines a single operation on an API path."}]'::jsonb),
        ('ce3ec254-5113-56a5-a825-34962c67f0c7', 'Stores an environment’s UI composition, module bindings, and selected Design System revision.', NULL::jsonb),
        ('e97c8c30-b0c0-57e3-bccb-8157fa716f1e', 'Defines a browser or API capability that supplies data or actions to a UI draft.', NULL::jsonb),
        ('f8331715-d667-5649-8b4a-a9277259c5df', 'Defines a project’s entities, attributes, and relationships for reuse across its infrastructure.', NULL::jsonb),
        ('403810ca-ce94-5b5a-adf9-62a8e8d2442e', 'Defines tables, fields, and foreign keys shared by a project’s Database editor.', NULL::jsonb),
        ('41b9f5f8-63cd-5f36-97ce-d006d7d4fd81', 'Connects an environment’s selected Database block to the project’s shared ERD.', NULL::jsonb)
), updated AS (
    SELECT model.tenant_id, model.project_id, model.id,
           jsonb_set(model.document, '{entities}', (
               SELECT jsonb_agg(entity
                   || CASE WHEN definition.description IS NOT NULL AND coalesce(entity ->> 'description', '') = ''
                       THEN jsonb_build_object('description', definition.description) ELSE '{}'::jsonb END
                   || CASE WHEN definition.refs IS NOT NULL AND NOT entity ? 'references'
                       THEN jsonb_build_object('references', definition.refs) ELSE '{}'::jsonb END
                   ORDER BY position)
               FROM jsonb_array_elements(model.document -> 'entities') WITH ORDINALITY AS e(entity, position)
               LEFT JOIN definitions AS definition ON definition.entity_id = entity ->> 'id'
           )) AS document
    FROM app_platform.ontology_models AS model
    JOIN app_platform.tenants AS tenant ON tenant.id = model.tenant_id
    WHERE tenant.is_fixture
      AND (tenant.slug, model.project_id) IN (
          ('atlas-demo', '10000000-0000-4000-8000-000000000005'::uuid),
          ('juniper-demo', '20000000-0000-4000-8000-000000000005'::uuid)
      )
      AND model.id = '76d0bbcf-e372-54d1-ad6d-ca27dcd3634f'
      AND jsonb_array_length(model.document -> 'entities') > 0
)
UPDATE app_platform.ontology_models AS model
SET document = updated.document, revision = revision + 1
FROM updated
WHERE (model.tenant_id, model.project_id, model.id) = (updated.tenant_id, updated.project_id, updated.id)
  AND model.document IS DISTINCT FROM updated.document;
