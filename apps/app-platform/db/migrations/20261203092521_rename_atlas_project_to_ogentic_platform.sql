-- Update the fixture's scope slug in place so UUID-based ownership carries over.
UPDATE app_platform.projects AS project
SET slug = 'ogentic-platform'
FROM app_platform.tenants AS tenant
WHERE project.id = '10000000-0000-4000-8000-000000000005'
    AND tenant.id = project.tenant_id
    AND tenant.is_fixture
    AND tenant.slug = 'atlas-demo'
    AND project.slug = 'docs-web';
