-- Owner-only local demo assets. Load after the old asset tables exist, before project cutover.
-- Replays preserve existing content. Atlas and Juniper have separate project records and histories.
SELECT
    CASE WHEN to_regclass('app_platform.projects') IS NOT NULL THEN 'projects' ELSE 'apps' END AS fixture_project_table,
    CASE WHEN to_regclass('app_platform.projects') IS NOT NULL THEN 'project_id' ELSE 'app_id' END AS fixture_project_column
\gset

WITH scope AS (
    SELECT t.id AS tenant_id, p.id AS project_id
    FROM app_platform.tenants t JOIN app_platform.:"fixture_project_table" p ON p.tenant_id = t.id
    WHERE t.is_fixture AND (t.slug, p.id) IN (
        ('atlas-demo', '10000000-0000-4000-8000-000000000005'::uuid),
        ('juniper-demo', '20000000-0000-4000-8000-000000000005'::uuid)
    )
)
INSERT INTO app_platform.ontology_models (tenant_id, :"fixture_project_column", id, name, document)
SELECT s.tenant_id, s.project_id, '76d0bbcf-e372-54d1-ad6d-ca27dcd3634f', 'App Platform', $ontology$
{"description":"App Platform control plane and editor model. Environments separate saved drafts, promoted graph snapshots, and serving deployments. UI drafts can pin an app Design System revision and approved API operations. This model uses single-field links for the Ontology editor. The repository reference at apps/app-platform/platform-ontology.md defines actual composite keys, scoping, cardinality, and enforcement.",
"entities":[
{"id":"c697a66d-a1ff-5a7b-a037-4c0bb927a0f2","name":"Tenant","attributes":[{"id":"dd7867b7-b3a7-5628-ae46-d9e25619838d","key":"identity","name":"id","type":"identifier","required":true},{"id":"b844368f-dbfa-589c-b3ed-e15944140e59","key":"none","name":"slug","type":"string","required":true},{"id":"9e5301cf-29d1-5c74-afd7-ed45bf7afc0a","key":"none","name":"is_fixture","type":"boolean","required":true}]},
{"id":"6b610b29-4e9e-5d15-9695-5d69d51480c1","name":"Principal","attributes":[{"id":"a149cbd6-a626-5dea-913f-d37f9a4f98c6","key":"identity","name":"id","type":"identifier","required":true},{"id":"bc5e9db0-cb19-50b7-8bdc-59eb0dc527af","key":"none","name":"kind","type":"string","required":true},{"id":"f3f38f90-1c56-50b6-b5e7-ca99f2dad836","key":"none","name":"auth_user_id","type":"identifier","required":false}]},
{"id":"d36cbf7c-6cf3-5e78-bea6-c05782b83fed","name":"Membership","attributes":[{"id":"d03e99aa-8e67-5785-a939-e73618e23d65","key":"identity","name":"id","type":"identifier","required":true},{"id":"4c512952-46f7-5392-876f-30327499dc02","key":"none","name":"tenant_id","type":"identifier","required":true},{"id":"f11cc4af-5020-5e80-a9a9-cb581ad2b3bf","key":"none","name":"principal_id","type":"identifier","required":true},{"id":"d9af85c9-4481-5776-a3eb-b109df46c6ca","key":"none","name":"role","type":"string","required":true},{"id":"d0214773-0cd4-5986-b55b-500fa9f3b677","key":"none","name":"revoked_at","type":"date and time","required":false}]},
{"id":"f143aec6-9144-5a9f-b850-3fe73be2f313","name":"Repository","attributes":[{"id":"968d6965-de7c-512e-b041-615e14fef2fc","key":"identity","name":"id","type":"identifier","required":true},{"id":"7cf2c4b1-cbad-5e6d-9963-967ad20fbb23","key":"none","name":"tenant_id","type":"identifier","required":true},{"id":"19eeb88c-01b9-5aae-bb26-81c47eef0700","key":"none","name":"github_repository_id","type":"large integer","required":false}]},
{"id":"10b15609-9716-5901-af18-4ca0bbc181c2","name":"AWS Target","attributes":[{"id":"6c5881b3-0224-5f5e-8c03-4ac3d42e20bb","key":"identity","name":"id","type":"identifier","required":true},{"id":"1f59cb6d-cbde-51b2-b855-03a912416431","key":"none","name":"tenant_id","type":"identifier","required":true},{"id":"bb8dd4d5-6619-5107-ac9d-c625cb577928","key":"none","name":"ownership","type":"string","required":true},{"id":"0a152538-140d-57bb-8baa-f1706c88ddb9","key":"none","name":"region","type":"string","required":true}]},
{"id":"23ea6b86-614f-565c-9fe9-e41d65edccde","name":"App","attributes":[{"id":"00c88775-18f6-561c-8582-5cb8e6d70b5d","key":"identity","name":"id","type":"identifier","required":true},{"id":"7e3fd3ba-a791-58b0-81f6-f2ef42a72b34","key":"none","name":"tenant_id","type":"identifier","required":true},{"id":"0b41901e-7d2c-5c1b-9be5-2e6aee7ff5c3","key":"none","name":"repository_id","type":"identifier","required":true},{"id":"c0dbde4d-c699-5632-b447-5d51f37ab2a9","key":"none","name":"slug","type":"string","required":true},{"id":"527d3640-a7be-5ead-b0bc-f5621063c1f3","key":"none","name":"nx_project","type":"string","required":true},{"id":"cfd90381-17d5-5293-a833-730f22a6cd81","key":"none","name":"repo_path","type":"string","required":true}]},
{"id":"c4d4c4ac-4ec7-5008-8eb9-b8b7a64f549c","name":"Environment","attributes":[{"id":"5e2bf94b-7def-509f-a4f6-85c5f0a7ddea","key":"identity","name":"id","type":"identifier","required":true},{"id":"68ba5437-07d3-5c36-af43-e81751fa4c23","key":"none","name":"app_id","type":"identifier","required":true},{"id":"ca477259-188a-59e5-962f-043c7029e8b6","key":"none","name":"aws_target_id","type":"identifier","required":true},{"id":"65f52b8b-dc7a-591c-8ffb-2a2fff4b7831","key":"none","name":"name","type":"string","required":true},{"id":"4422d09a-3951-541c-acb2-3b368147682f","key":"none","name":"active_deployment_id","type":"identifier","required":false}]},
{"id":"a625f115-7c8d-59dc-abe8-6d1e81c0b034","name":"Template Version","attributes":[{"id":"80d0cda2-eb8d-5630-9927-6a42759e28e1","key":"identity","name":"id","type":"identifier","required":true},{"id":"d76ffd33-2a6a-581a-8e6e-e432d851479a","key":"none","name":"template_key","type":"string","required":true},{"id":"9053e6bf-8ce0-5726-8129-58fdafbbda58","key":"none","name":"version","type":"string","required":true},{"id":"5c0c949f-9444-5ee0-9886-264ceb949d8b","key":"none","name":"manifest_digest","type":"string","required":true}]},
{"id":"0b5c4f13-c671-5c35-87b0-24319bca70d7","name":"Deployment","attributes":[{"id":"4e6590bf-2d3d-53a4-bb84-fdb60bfdb624","key":"identity","name":"id","type":"identifier","required":true},{"id":"ed582a72-3697-5147-84ac-09736e078cae","key":"none","name":"environment_id","type":"identifier","required":true},{"id":"78e48a24-7db2-5ab3-847f-3e55a5f995e5","key":"none","name":"template_version_id","type":"identifier","required":true},{"id":"f44e10d8-230c-5170-afef-6edcaefb0047","key":"none","name":"commit_sha","type":"string","required":true},{"id":"37abbd88-40ce-56a4-b8b3-421f31709c2c","key":"none","name":"build_status","type":"string","required":true},{"id":"32642724-0054-5282-80c0-f93050138979","key":"none","name":"created_at","type":"date and time","required":true}]},
{"id":"bcb61e88-b771-5bd0-ad1b-d197e16491ac","name":"Operation","attributes":[{"id":"aee05cc8-b7ae-5bf6-8dde-4928c5041b38","key":"identity","name":"id","type":"identifier","required":true},{"id":"5a94601e-a13f-5ddd-8c48-50bfb07610dc","key":"none","name":"environment_id","type":"identifier","required":true},{"id":"acc7244a-aebf-5e74-a193-c049da81fbd6","key":"none","name":"deployment_id","type":"identifier","required":false},{"id":"58b4d6dc-2262-5fa4-884b-3159cc7ed9bf","key":"none","name":"requested_by","type":"identifier","required":true},{"id":"fadab675-d863-55c5-8599-8017cfa27379","key":"none","name":"kind","type":"string","required":true},{"id":"9553aa9f-0df6-5343-807e-e87a844dcd84","key":"none","name":"status","type":"string","required":true},{"id":"e7c0783a-5db3-5a97-b3b9-b47d076c82f6","key":"none","name":"idempotency_key","type":"string","required":true}]},
{"id":"2758eb2d-c86c-5f56-96fd-9ad7a5e06cf8","name":"Audit Event","attributes":[{"id":"fbccb6d1-f805-5c6e-bc94-46ae49164aa3","key":"identity","name":"id","type":"identifier","required":true},{"id":"0bf30520-9a83-55f1-9257-790623e6f08e","key":"none","name":"tenant_id","type":"identifier","required":true},{"id":"b46200f8-459b-5abe-af90-fe2a400eb46f","key":"none","name":"operation_id","type":"identifier","required":false},{"id":"a9c4d41a-e8e2-5246-a402-9b02b9c2bffb","key":"none","name":"actor_id","type":"identifier","required":false},{"id":"e9fe6472-a008-5a35-9da8-d0272d87d3da","key":"none","name":"action","type":"string","required":true},{"id":"fb0d21af-a332-506e-840b-0810fdc726a6","key":"none","name":"occurred_at","type":"date and time","required":true}]},
{"id":"9699cac0-9bbe-590b-a9a6-35525889525d","name":"Dispatch Request","attributes":[{"id":"f4492a76-6dc2-5942-881b-fb6b2fdd117e","key":"identity","name":"id","type":"identifier","required":true},{"id":"2d6d360f-baae-5205-b828-4ac5c992e238","key":"none","name":"operation_id","type":"identifier","required":true},{"id":"425b65c5-aa14-50e2-a61a-a09f7c6d7262","key":"none","name":"available_at","type":"date and time","required":true}]},
{"id":"7e612cf5-82a7-5301-ade0-09f76d35f8f4","name":"Resource Binding","attributes":[{"id":"10903027-7a6c-5bf3-a912-c263d2462268","key":"identity","name":"id","type":"identifier","required":true},{"id":"ebf477c6-0105-55fe-9444-0c454ab46efe","key":"none","name":"environment_id","type":"identifier","required":true},{"id":"9ff9716d-9d70-5a92-a472-96cbdca7236b","key":"none","name":"kind","type":"string","required":true},{"id":"e216fd0a-7bbf-5b65-8af6-cb23c8da9640","key":"none","name":"logical_key","type":"string","required":true},{"id":"e688b607-3eab-5bc1-a88b-6947b945f599","key":"none","name":"status","type":"string","required":true},{"id":"4c5bfdfc-c54c-5538-8c0c-0d0f7d9951a9","key":"none","name":"status_changed_at","type":"date and time","required":false}]},
{"id":"fff91162-de1c-5a22-ab23-43a07ddc01fd","name":"Infrastructure Draft","attributes":[{"id":"f653424f-3b67-5992-8da9-f26aec4f847d","key":"identity","name":"id","type":"identifier","required":true},{"id":"60f7d7eb-62a5-5d7b-b302-d215d4cc381a","key":"none","name":"environment_id","type":"identifier","required":true},{"id":"674f9b81-66ca-5bf7-9c57-709143fd559f","key":"none","name":"revision","type":"integer","required":true}]},
{"id":"ada021b8-ce0f-5fb0-a856-03e496571b4d","name":"Draft Node","attributes":[{"id":"8726a76a-9776-5f2a-bea5-34efd9fdecd3","key":"identity","name":"id","type":"identifier","required":true},{"id":"1b75215f-a055-572d-95e7-5c1d5fad2169","key":"none","name":"draft_id","type":"identifier","required":true},{"id":"9ba23c39-8632-521f-bc90-bfbc80755ced","key":"none","name":"resource_binding_id","type":"identifier","required":false},{"id":"275c08ab-6ece-591c-b64a-ed273bf8be4e","key":"none","name":"type","type":"string","required":true},{"id":"7a65f94a-cc80-533d-ad97-f39af38a3f98","key":"none","name":"label","type":"string","required":true}]},
{"id":"8862078b-b1ab-5169-a37f-c7d6ffaa8fc4","name":"Draft Link","attributes":[{"id":"a2814993-45f5-5e2b-a996-5c9d8cd8596f","key":"identity","name":"id","type":"identifier","required":true},{"id":"438676f4-ad05-5954-a974-d6a683168171","key":"none","name":"draft_id","type":"identifier","required":true},{"id":"a9a7c6e4-9f36-5c69-86ee-22be8f50e264","key":"none","name":"source_node_id","type":"identifier","required":true},{"id":"5bb1d465-e02b-5091-b55c-625778787b3c","key":"none","name":"target_node_id","type":"identifier","required":true}]},
{"id":"8dc3828a-fce4-5ed3-abb5-2ff59a6b8fa1","name":"Promoted Graph","attributes":[{"id":"5b929cde-fc44-5645-9ddb-d3a6e2959a3d","key":"identity","name":"id","type":"identifier","required":true},{"id":"c307d064-7d5c-5c0e-8f4a-029c9225084d","key":"none","name":"environment_id","type":"identifier","required":true},{"id":"7720c97e-8496-5374-97ca-9ced551656a6","key":"none","name":"source_revision","type":"integer","required":true},{"id":"d446b64f-6341-588b-877d-d679242ae6ce","key":"none","name":"promoted_at","type":"date and time","required":true},{"id":"568ab0fa-8a6e-5218-9be1-787c7a90ace1","key":"none","name":"graph_snapshot","type":"structured data","required":true}]},
{"id":"7d4248c6-d81a-5ed0-ad1d-decea29adf88","name":"Node Settings","attributes":[{"id":"93c07520-352e-5fc5-bd99-08a7ac219097","key":"identity","name":"id","type":"identifier","required":true},{"id":"9822d387-a10a-5764-ab99-4cb9bd5f4429","key":"none","name":"environment_id","type":"identifier","required":true},{"id":"a3d135c6-33bb-5f7a-afe4-08002e8e3087","key":"none","name":"node_key","type":"string","required":true},{"id":"4c69319b-7c4b-5b62-869d-46d0d37dde3d","key":"none","name":"revision","type":"integer","required":true},{"id":"7e3f4ad1-8d40-506d-a60c-a8e6262b7fa0","key":"none","name":"settings","type":"structured data","required":true}]},
{"id":"f067f856-4472-51ca-a2b2-824f18db8eaa","name":"Stack Template Revision","attributes":[{"id":"b9240274-4aa8-5bd1-8670-cc0d5139d486","key":"identity","name":"id","type":"identifier","required":true},{"id":"bce4f39d-434b-5eb4-ba9a-ce54ef37b644","key":"none","name":"environment_id","type":"identifier","required":true},{"id":"1b71ebb8-0a05-5a83-9e67-a292616a8662","key":"none","name":"stack_key","type":"string","required":true},{"id":"ce11bd77-5a3e-5720-9196-d8fa0a432e58","key":"none","name":"revision","type":"integer","required":true},{"id":"e455591b-0989-5306-a4eb-9db1707c7481","key":"none","name":"template_body","type":"string","required":true}]},
{"id":"c67af000-d8f1-5a39-abd0-dbaeab8cc420","name":"Design System Revision","attributes":[{"id":"31f3d57e-5fe4-5092-ad78-c108f827d2ff","key":"identity","name":"id","type":"identifier","required":true},{"id":"99e456a0-1e1f-55b7-8d9a-962c4ec2b10f","key":"none","name":"app_id","type":"identifier","required":true},{"id":"2d7108b8-4154-5cda-a47a-89d9c52ad5e1","key":"none","name":"revision","type":"integer","required":true},{"id":"6833c925-2af1-5c6e-a8d4-0c1cc9cd664d","key":"none","name":"tokens","type":"structured data","required":true},{"id":"4803314d-978f-5fc7-bed8-cd4e4fae9f73","key":"none","name":"components","type":"structured data","required":true},{"id":"cccf10c7-42b3-5417-b1fa-c40bf9adf4ab","key":"none","name":"layouts","type":"structured data","required":true}]},
{"id":"933a5333-4938-5998-8797-d01e27b2fee6","name":"Approved API Artifact","attributes":[{"id":"58457bde-e032-5a64-a938-0b7afdb03395","key":"identity","name":"id","type":"identifier","required":true},{"id":"88567294-34e9-593b-aeed-4b0cafe4ab6d","key":"none","name":"environment_id","type":"identifier","required":true},{"id":"3b934056-1186-58e7-8560-64300543864e","key":"none","name":"repository","type":"string","required":true},{"id":"d6c1c08f-effb-58db-9a02-460333e0639e","key":"none","name":"source_revision","type":"string","required":true},{"id":"4eb93def-b449-5834-a71a-d24e07ad36dc","key":"none","name":"path","type":"string","required":true},{"id":"ae10a5f8-dadf-5b3a-82b1-9e2badbf93ee","key":"none","name":"sha256","type":"string","required":true}]},
{"id":"120c93fa-d761-5a00-af40-bc3bf3deaa5e","name":"API Operation","attributes":[{"id":"49ba1597-6e6d-5e16-81fc-506bacbb41e6","key":"identity","name":"id","type":"identifier","required":true},{"id":"861d19a7-6dde-503a-800c-c06d96edefe7","key":"none","name":"artifact_id","type":"identifier","required":true},{"id":"501a3dbb-5aa2-57b0-bf89-4658f25460ce","key":"none","name":"operation_id","type":"string","required":true},{"id":"8162ea1c-aefb-5d5d-9c36-94a8e672675b","key":"none","name":"method","type":"string","required":true},{"id":"3ac12acf-40a9-572d-8f1a-fd61334fca87","key":"none","name":"path","type":"string","required":true}]},
{"id":"ce3ec254-5113-56a5-a825-34962c67f0c7","name":"UI Draft","attributes":[{"id":"b74cc6e9-1f76-5e6b-81e2-9eb6b6fb8805","key":"identity","name":"id","type":"identifier","required":true},{"id":"9fcf1369-b737-5a90-bc82-8f3043cebc41","key":"none","name":"node_settings_id","type":"identifier","required":true},{"id":"8cbbf66b-9717-5656-aa4b-29cb772c6dbd","key":"none","name":"design_system_revision_id","type":"identifier","required":false},{"id":"a0735f4b-592f-5a63-bcb1-2e3526aa280f","key":"none","name":"placements","type":"structured data","required":true},{"id":"d2b78060-c235-5c82-8df1-f8fc87c70a89","key":"none","name":"bindings","type":"structured data","required":true}]},
{"id":"e97c8c30-b0c0-57e3-bccb-8157fa716f1e","name":"UI Module","attributes":[{"id":"9be686f9-fa81-51bd-b792-b33763f6fb03","key":"identity","name":"id","type":"identifier","required":true},{"id":"9a4ff978-c2f7-5aba-87e5-0a77614b4762","key":"none","name":"ui_draft_id","type":"identifier","required":true},{"id":"8a2e4bd3-734b-59eb-a152-bef9c09e95cd","key":"none","name":"approved_operation_id","type":"identifier","required":false},{"id":"320c5126-b74a-52f7-85ea-f34bc820254d","key":"none","name":"kind","type":"string","required":true}]},
{"id":"f8331715-d667-5649-8b4a-a9277259c5df","name":"Authored Ontology Model","attributes":[{"id":"5426459b-1c38-50b0-bec4-e1a4d49467ca","key":"identity","name":"id","type":"identifier","required":true},{"id":"c780afa7-689c-5abb-9571-4647bff3b371","key":"none","name":"app_id","type":"identifier","required":true},{"id":"4ffeff01-8c5a-5ce3-8f10-24c63e65c0cf","key":"none","name":"name","type":"string","required":true},{"id":"f5341cb1-daab-5497-b157-5b1a658da4ab","key":"none","name":"revision","type":"integer","required":true}]},
{"id":"403810ca-ce94-5b5a-adf9-62a8e8d2442e","name":"App ERD","attributes":[{"id":"9ec46763-1bf1-5baa-ae10-ac6d52d0403f","key":"identity","name":"id","type":"identifier","required":true},{"id":"8fd875b0-c270-5531-acae-9062cc536178","key":"none","name":"app_id","type":"identifier","required":true},{"id":"95e7520e-e220-53ea-aa1e-fc196e505ad5","key":"none","name":"revision","type":"integer","required":true}]},
{"id":"41b9f5f8-63cd-5f36-97ce-d006d7d4fd81","name":"Database Block Link","attributes":[{"id":"eb5adc00-c892-57c9-bee7-31fc2cc418fc","key":"identity","name":"id","type":"identifier","required":true},{"id":"b324181d-0dd1-5248-a1a5-8b2daab5cb77","key":"none","name":"environment_id","type":"identifier","required":true},{"id":"b1605736-ad4e-55cd-b8f8-febc4eddf81d","key":"none","name":"draft_node_id","type":"identifier","required":true},{"id":"80e9a818-a596-5b29-bce7-efd55a71a981","key":"none","name":"erd_id","type":"identifier","required":true}]}
],
"relationships":[
{"id":"263557cf-e26e-5696-bdf5-662b7e5777a9","name":"References Tenant","source":"4c512952-46f7-5392-876f-30327499dc02","target":"dd7867b7-b3a7-5628-ae46-d9e25619838d"},
{"id":"74a11f71-818e-56d0-a80f-4a048eb42946","name":"References Principal","source":"f11cc4af-5020-5e80-a9a9-cb581ad2b3bf","target":"a149cbd6-a626-5dea-913f-d37f9a4f98c6"},
{"id":"4cbebf4c-5c40-5ede-8305-118b88bba019","name":"References Tenant","source":"7cf2c4b1-cbad-5e6d-9963-967ad20fbb23","target":"dd7867b7-b3a7-5628-ae46-d9e25619838d"},
{"id":"b0892196-b30c-5368-ab34-064efd44e709","name":"References Tenant","source":"1f59cb6d-cbde-51b2-b855-03a912416431","target":"dd7867b7-b3a7-5628-ae46-d9e25619838d"},
{"id":"eaa59bb6-f483-5800-bfe1-6aab86ebf782","name":"References Tenant","source":"7e3fd3ba-a791-58b0-81f6-f2ef42a72b34","target":"dd7867b7-b3a7-5628-ae46-d9e25619838d"},
{"id":"13232154-0bff-5baf-ba3c-ac9670cf2eac","name":"References Repository","source":"0b41901e-7d2c-5c1b-9be5-2e6aee7ff5c3","target":"968d6965-de7c-512e-b041-615e14fef2fc"},
{"id":"f387e984-4c8d-5484-b5ec-3a7d7d8bb633","name":"References App","source":"68ba5437-07d3-5c36-af43-e81751fa4c23","target":"00c88775-18f6-561c-8582-5cb8e6d70b5d"},
{"id":"e0a6cb24-b501-5d72-872f-fe800969a7dd","name":"References AWS Target","source":"ca477259-188a-59e5-962f-043c7029e8b6","target":"6c5881b3-0224-5f5e-8c03-4ac3d42e20bb"},
{"id":"fcc1e129-80bd-5b5d-8f8c-947170d3d9f6","name":"Selects the serving deployment","source":"4422d09a-3951-541c-acb2-3b368147682f","target":"4e6590bf-2d3d-53a4-bb84-fdb60bfdb624"},
{"id":"bf836c6b-4edb-5c3d-a6a0-7bb7ae8c2a59","name":"References Environment","source":"ed582a72-3697-5147-84ac-09736e078cae","target":"5e2bf94b-7def-509f-a4f6-85c5f0a7ddea"},
{"id":"2358a1d0-a11d-5713-a12b-d4485146dc09","name":"Builds from a template version","source":"78e48a24-7db2-5ab3-847f-3e55a5f995e5","target":"80d0cda2-eb8d-5630-9927-6a42759e28e1"},
{"id":"0b7ed2f8-2a3d-5c3b-87ce-376a8a1e1c51","name":"References Environment","source":"5a94601e-a13f-5ddd-8c48-50bfb07610dc","target":"5e2bf94b-7def-509f-a4f6-85c5f0a7ddea"},
{"id":"852727e8-ba79-5df6-ab64-0e9790903195","name":"References Deployment","source":"acc7244a-aebf-5e74-a193-c049da81fbd6","target":"4e6590bf-2d3d-53a4-bb84-fdb60bfdb624"},
{"id":"72bc8612-219b-5987-bf7d-b99202fdc8ac","name":"References the requester membership","source":"58b4d6dc-2262-5fa4-884b-3159cc7ed9bf","target":"d03e99aa-8e67-5785-a939-e73618e23d65"},
{"id":"ba543d90-69d8-5c46-a1a3-23b82f197d3d","name":"References Tenant","source":"0bf30520-9a83-55f1-9257-790623e6f08e","target":"dd7867b7-b3a7-5628-ae46-d9e25619838d"},
{"id":"24691c45-5bbe-5691-878f-59b92cbbf055","name":"References Operation","source":"b46200f8-459b-5abe-af90-fe2a400eb46f","target":"aee05cc8-b7ae-5bf6-8dde-4928c5041b38"},
{"id":"8b09395c-47eb-5c75-81b0-e0d2f6e78ef9","name":"References Membership","source":"a9c4d41a-e8e2-5246-a402-9b02b9c2bffb","target":"d03e99aa-8e67-5785-a939-e73618e23d65"},
{"id":"8fb0d51d-0d6b-5570-a160-dbf1e278a0a6","name":"References Operation","source":"2d6d360f-baae-5205-b828-4ac5c992e238","target":"aee05cc8-b7ae-5bf6-8dde-4928c5041b38"},
{"id":"12d8f6e7-cf98-5121-8794-8ab69383c852","name":"References Environment","source":"ebf477c6-0105-55fe-9444-0c454ab46efe","target":"5e2bf94b-7def-509f-a4f6-85c5f0a7ddea"},
{"id":"c16017d6-8521-52ce-8a4b-7c9a2ced135d","name":"References Environment","source":"60f7d7eb-62a5-5d7b-b302-d215d4cc381a","target":"5e2bf94b-7def-509f-a4f6-85c5f0a7ddea"},
{"id":"669e09ce-710f-5df0-8a65-01394a56715d","name":"References Infrastructure Draft","source":"1b75215f-a055-572d-95e7-5c1d5fad2169","target":"f653424f-3b67-5992-8da9-f26aec4f847d"},
{"id":"c3db891f-ac35-5172-ade1-0f2d1dec66d9","name":"References Resource Binding","source":"9ba23c39-8632-521f-bc90-bfbc80755ced","target":"10903027-7a6c-5bf3-a912-c263d2462268"},
{"id":"21661e90-d289-515b-8c99-5e1e667bf8d9","name":"References Infrastructure Draft","source":"438676f4-ad05-5954-a974-d6a683168171","target":"f653424f-3b67-5992-8da9-f26aec4f847d"},
{"id":"671bb0d3-9985-508f-a050-d41a1afd148c","name":"Starts at a draft node","source":"a9a7c6e4-9f36-5c69-86ee-22be8f50e264","target":"8726a76a-9776-5f2a-bea5-34efd9fdecd3"},
{"id":"77e81de6-6609-5c94-bb41-a556ad8de1d9","name":"Ends at a draft node","source":"5bb1d465-e02b-5091-b55c-625778787b3c","target":"8726a76a-9776-5f2a-bea5-34efd9fdecd3"},
{"id":"7c1a85d8-2c8d-5c1e-9a86-049bea5fe663","name":"References Environment","source":"c307d064-7d5c-5c0e-8f4a-029c9225084d","target":"5e2bf94b-7def-509f-a4f6-85c5f0a7ddea"},
{"id":"b4436916-18a8-51ff-89b4-e1ac6dca7792","name":"References Environment","source":"9822d387-a10a-5764-ab99-4cb9bd5f4429","target":"5e2bf94b-7def-509f-a4f6-85c5f0a7ddea"},
{"id":"dcd4c842-1d9c-5082-9c91-e0baa1d281e1","name":"References Environment","source":"bce4f39d-434b-5eb4-ba9a-ce54ef37b644","target":"5e2bf94b-7def-509f-a4f6-85c5f0a7ddea"},
{"id":"349c0edf-339e-5e0e-a342-b10b55fe8c5b","name":"References App","source":"99e456a0-1e1f-55b7-8d9a-962c4ec2b10f","target":"00c88775-18f6-561c-8582-5cb8e6d70b5d"},
{"id":"608002d2-326c-59f2-8164-81ce7cfd9408","name":"References Environment","source":"88567294-34e9-593b-aeed-4b0cafe4ab6d","target":"5e2bf94b-7def-509f-a4f6-85c5f0a7ddea"},
{"id":"11afeff8-e33f-53f5-bae0-d76cd88b2672","name":"References Approved API Artifact","source":"861d19a7-6dde-503a-800c-c06d96edefe7","target":"58457bde-e032-5a64-a938-0b7afdb03395"},
{"id":"47909d8c-e972-5fcf-9fac-6e83ff67b45d","name":"References Node Settings","source":"9fcf1369-b737-5a90-bc82-8f3043cebc41","target":"93c07520-352e-5fc5-bd99-08a7ac219097"},
{"id":"d671e5fe-43a2-560b-9f6f-b4fe20a29d31","name":"Pins an app Design System revision","source":"8cbbf66b-9717-5656-aa4b-29cb772c6dbd","target":"31f3d57e-5fe4-5092-ad78-c108f827d2ff"},
{"id":"cef8c7a2-5d76-5aa9-a854-8c9288c412bd","name":"References UI Draft","source":"9a4ff978-c2f7-5aba-87e5-0a77614b4762","target":"b74cc6e9-1f76-5e6b-81e2-9eb6b6fb8805"},
{"id":"06fca36c-3bcb-540c-a808-47ed11e17861","name":"Pins an approved API operation","source":"8a2e4bd3-734b-59eb-a152-bef9c09e95cd","target":"49ba1597-6e6d-5e16-81fc-506bacbb41e6"},
{"id":"b58eba0f-9f7a-5800-b5d9-37f16ddd7130","name":"References App","source":"c780afa7-689c-5abb-9571-4647bff3b371","target":"00c88775-18f6-561c-8582-5cb8e6d70b5d"},
{"id":"77e9324f-b929-554a-b8c3-1806f54ad6fb","name":"References App","source":"8fd875b0-c270-5531-acae-9062cc536178","target":"00c88775-18f6-561c-8582-5cb8e6d70b5d"},
{"id":"3446f7ef-8109-5bf8-a9f4-1a0acd718fcc","name":"References Environment","source":"b324181d-0dd1-5248-a1a5-8b2daab5cb77","target":"5e2bf94b-7def-509f-a4f6-85c5f0a7ddea"},
{"id":"f8ede1b2-13e6-5984-a885-1924b4e70255","name":"References Draft Node","source":"b1605736-ad4e-55cd-b8f8-febc4eddf81d","target":"8726a76a-9776-5f2a-bea5-34efd9fdecd3"},
{"id":"fcd4e99c-6718-59ad-8b50-7b661fc23c69","name":"References App ERD","source":"80e9a818-a596-5b29-bce7-efd55a71a981","target":"9ec46763-1bf1-5baa-ae10-ac6d52d0403f"}
]}
$ontology$::jsonb
FROM scope s
WHERE NOT EXISTS (
    SELECT 1 FROM app_platform.ontology_models o
    WHERE o.tenant_id = s.tenant_id AND o.:"fixture_project_column" = s.project_id
)
ON CONFLICT DO NOTHING;

WITH assets(tenant_slug, project_id, revision, document) AS (
    VALUES
    ('atlas-demo', '10000000-0000-4000-8000-000000000005'::uuid, 1, $design$
{"version":1,
"tokens":[
{"id":"primary","kind":"color","name":"Accent","value":"#206ce1"},
{"id":"control-gap","kind":"spacing","name":"Control spacing","value":"10"},
{"id":"body-font","kind":"font","name":"Interface font","value":"system"}
],
"components":[
{"id":"directory-heading","kind":"Heading","name":"Directory heading","props":{"text":"Customer Directory"},"styles":{"font":"body-font"}},
{"id":"directory-query","kind":"Input","name":"Search input","props":{"label":"Search","placeholder":"Customer name"},"styles":{"spacing":"control-gap"}},
{"id":"directory-search","kind":"Button","name":"Search action","props":{"label":"Search"},"styles":{"color":"primary","spacing":"control-gap"}},
{"id":"directory-preference","kind":"Checkbox","name":"Remember search","props":{"label":"Remember search"},"styles":{}},
{"id":"directory-results","kind":"Table","name":"Directory results","props":{"label":"Customers"},"styles":{}}
],
"layouts":[
{"id":"customer-directory","name":"Customer Directory","ports":[{"id":"query-input","kind":"action","name":"Search text","port":"input","slotId":"query","required":false},{"id":"search-action","kind":"action","name":"Search","port":"click","slotId":"search","required":true},{"id":"result-rows","kind":"input","name":"Customer rows","port":"rows","slotId":"results","required":true},{"id":"remember-value","kind":"input","name":"Remember search value","port":"checked","slotId":"preference","required":false},{"id":"remember-action","kind":"action","name":"Remember search","port":"change","slotId":"preference","required":false}],"slots":[{"id":"heading","componentId":"directory-heading"},{"id":"query","componentId":"directory-query"},{"id":"search","componentId":"directory-search"},{"id":"preference","componentId":"directory-preference"},{"id":"results","componentId":"directory-results"}],"direction":"stack"}
]}
$design$::jsonb),
    ('atlas-demo', '10000000-0000-4000-8000-000000000005'::uuid, 2, $design$
{"version":1,
"tokens":[
{"id":"primary","kind":"color","name":"Accent","value":"#206ce1"},
{"id":"control-gap","kind":"spacing","name":"Control spacing","value":"10"},
{"id":"body-font","kind":"font","name":"Interface font","value":"system"},
{"id":"eccc2caf-f661-486c-93a0-0e102ec80bc8","kind":"color","name":"New token","value":"#206ce1"}
],
"components":[
{"id":"directory-heading","kind":"Heading","name":"Directory heading","props":{"text":"Customer Directory"},"styles":{"font":"body-font"}},
{"id":"directory-query","kind":"Input","name":"Search input","props":{"label":"Search","placeholder":"Customer name"},"styles":{"spacing":"control-gap"}},
{"id":"directory-search","kind":"Button","name":"Search action","props":{"label":"Search"},"styles":{"color":"primary","spacing":"control-gap"}},
{"id":"directory-preference","kind":"Checkbox","name":"Remember search","props":{"label":"Remember search"},"styles":{}},
{"id":"directory-results","kind":"Table","name":"Directory results","props":{"label":"Customers"},"styles":{}}
],
"layouts":[
{"id":"customer-directory","name":"Customer Directory","ports":[{"id":"query-input","kind":"action","name":"Search text","port":"input","slotId":"query","required":false},{"id":"search-action","kind":"action","name":"Search","port":"click","slotId":"search","required":true},{"id":"result-rows","kind":"input","name":"Customer rows","port":"rows","slotId":"results","required":true},{"id":"remember-value","kind":"input","name":"Remember search value","port":"checked","slotId":"preference","required":false},{"id":"remember-action","kind":"action","name":"Remember search","port":"change","slotId":"preference","required":false}],"slots":[{"id":"heading","componentId":"directory-heading"},{"id":"query","componentId":"directory-query"},{"id":"search","componentId":"directory-search"},{"id":"preference","componentId":"directory-preference"},{"id":"results","componentId":"directory-results"}],"direction":"stack"}
]}
$design$::jsonb),
    ('atlas-demo', '10000000-0000-4000-8000-000000000005'::uuid, 3, $design$
{"version":1,
"tokens":[
{"id":"primary","kind":"color","name":"Accent","value":"#206ce1"},
{"id":"control-gap","kind":"spacing","name":"Control spacing","value":"10"},
{"id":"body-font","kind":"font","name":"Interface font","value":"system"},
{"id":"eccc2caf-f661-486c-93a0-0e102ec80bc8","kind":"color","name":"New token","value":"#206ce1"},
{"id":"platform-background","kind":"color","name":"Platform · App background","value":"#101720"},
{"id":"platform-text","kind":"color","name":"Platform · Foreground text","value":"#edf3fc"},
{"id":"platform-muted","kind":"color","name":"Platform · Muted text","value":"#9badc2"},
{"id":"platform-border","kind":"color","name":"Platform · Border","value":"#2a3a4c"},
{"id":"platform-panel","kind":"color","name":"Platform · Panel","value":"#192433"},
{"id":"platform-accent","kind":"color","name":"Platform · Accent","value":"#9ec8ff"},
{"id":"platform-focus","kind":"color","name":"Platform · Focus outline","value":"#a9d2ff"},
{"id":"platform-auth","kind":"color","name":"Platform · Auth","value":"#f8bf7a"},
{"id":"platform-data","kind":"color","name":"Platform · Data","value":"#74d7ec"},
{"id":"platform-compute","kind":"color","name":"Platform · Realtime and async","value":"#76dfb5"},
{"id":"platform-ai","kind":"color","name":"Platform · AI","value":"#c2a1ff"},
{"id":"platform-communication","kind":"color","name":"Platform · Communication","value":"#a6bad7"},
{"id":"platform-configuration","kind":"color","name":"Platform · Configuration","value":"#f9a8c4"},
{"id":"platform-observability","kind":"color","name":"Platform · Observability","value":"#c8df83"},
{"id":"platform-hosting","kind":"color","name":"Platform · Hosting","value":"#76bdff"},
{"id":"platform-apps","kind":"color","name":"Platform · Apps","value":"#b3a8f5"},
{"id":"platform-control-gap","kind":"spacing","name":"Platform · Toolbar gap","value":"10"},
{"id":"platform-font","kind":"font","name":"Platform · System sans fallback","value":"system"}
],
"components":[
{"id":"directory-heading","kind":"Heading","name":"Directory heading","props":{"text":"Customer Directory"},"styles":{"font":"body-font"}},
{"id":"directory-query","kind":"Input","name":"Search input","props":{"label":"Search","placeholder":"Customer name"},"styles":{"spacing":"control-gap"}},
{"id":"directory-search","kind":"Button","name":"Search action","props":{"label":"Search"},"styles":{"color":"primary","spacing":"control-gap"}},
{"id":"directory-preference","kind":"Checkbox","name":"Remember search","props":{"label":"Remember search"},"styles":{}},
{"id":"directory-results","kind":"Table","name":"Directory results","props":{"label":"Customers"},"styles":{}},
{"id":"platform-brand","kind":"Heading","name":"Platform · Product heading","props":{"text":"App Platform"},"styles":{"font":"platform-font","color":"platform-text"}},
{"id":"platform-scope","kind":"Text","name":"Platform · Scope summary","props":{"text":"Tenant · App · Environment"},"styles":{"color":"platform-muted"}},
{"id":"platform-edit-draft","kind":"Button","name":"Platform · Edit draft action","props":{"label":"Edit draft"},"styles":{"color":"platform-accent","spacing":"platform-control-gap"}},
{"id":"platform-details","kind":"Heading","name":"Platform · Details heading","props":{"text":"Details"},"styles":{"font":"platform-font","color":"platform-text"}},
{"id":"platform-status","kind":"Text","name":"Platform · Recorded status","props":{"text":"Recorded status · Status changed"},"styles":{"color":"platform-muted"}},
{"id":"platform-deployments","kind":"Table","name":"Platform · Deployment history","props":{"label":"Deployment history"},"styles":{"color":"platform-text"}},
{"id":"platform-display-name","kind":"Input","name":"Platform · Display name","props":{"label":"Display name","placeholder":"Node name"},"styles":{"spacing":"platform-control-gap"}},
{"id":"platform-save","kind":"Button","name":"Platform · Save design action","props":{"label":"Save design"},"styles":{"color":"platform-accent","spacing":"platform-control-gap"}},
{"id":"platform-feedback","kind":"Text","name":"Platform · Revision feedback","props":{"text":"Unsaved edits · Saving · Settings revision"},"styles":{"color":"platform-muted"}}
],
"layouts":[
{"id":"customer-directory","name":"Customer Directory","ports":[{"id":"query-input","kind":"action","name":"Search text","port":"input","slotId":"query","required":false},{"id":"search-action","kind":"action","name":"Search","port":"click","slotId":"search","required":true},{"id":"result-rows","kind":"input","name":"Customer rows","port":"rows","slotId":"results","required":true},{"id":"remember-value","kind":"input","name":"Remember search value","port":"checked","slotId":"preference","required":false},{"id":"remember-action","kind":"action","name":"Remember search","port":"change","slotId":"preference","required":false}],"slots":[{"id":"heading","componentId":"directory-heading"},{"id":"query","componentId":"directory-query"},{"id":"search","componentId":"directory-search"},{"id":"preference","componentId":"directory-preference"},{"id":"results","componentId":"directory-results"}],"direction":"stack"},
{"id":"platform-workspace","name":"Platform · Workspace toolbar","ports":[{"id":"scope-text","kind":"input","name":"Scope summary","port":"text","slotId":"scope","required":false},{"id":"edit-action","kind":"action","name":"Edit draft","port":"click","slotId":"edit","required":false}],"slots":[{"id":"heading","componentId":"platform-brand"},{"id":"scope","componentId":"platform-scope"},{"id":"edit","componentId":"platform-edit-draft"}],"direction":"columns"},
{"id":"platform-inspector","name":"Platform · Resource inspector","ports":[{"id":"status-text","kind":"input","name":"Recorded status","port":"text","slotId":"status","required":false},{"id":"history-rows","kind":"input","name":"Deployment history rows","port":"rows","slotId":"history","required":false}],"slots":[{"id":"heading","componentId":"platform-details"},{"id":"status","componentId":"platform-status"},{"id":"history","componentId":"platform-deployments"}],"direction":"stack"},
{"id":"platform-save-review","name":"Platform · Save and revision feedback","ports":[{"id":"name-input","kind":"action","name":"Display name changes","port":"input","slotId":"name","required":false},{"id":"save-action","kind":"action","name":"Save design","port":"click","slotId":"save","required":false},{"id":"feedback-text","kind":"input","name":"Revision feedback","port":"text","slotId":"feedback","required":false}],"slots":[{"id":"name","componentId":"platform-display-name"},{"id":"save","componentId":"platform-save"},{"id":"feedback","componentId":"platform-feedback"}],"direction":"stack"}
]}
$design$::jsonb),
    ('juniper-demo', '20000000-0000-4000-8000-000000000005'::uuid, 1, $design$
{"version":1,
"tokens":[
{"id":"platform-background","kind":"color","name":"Platform · App background","value":"#101720"},
{"id":"platform-text","kind":"color","name":"Platform · Foreground text","value":"#edf3fc"},
{"id":"platform-muted","kind":"color","name":"Platform · Muted text","value":"#9badc2"},
{"id":"platform-border","kind":"color","name":"Platform · Border","value":"#2a3a4c"},
{"id":"platform-panel","kind":"color","name":"Platform · Panel","value":"#192433"},
{"id":"platform-accent","kind":"color","name":"Platform · Accent","value":"#9ec8ff"},
{"id":"platform-focus","kind":"color","name":"Platform · Focus outline","value":"#a9d2ff"},
{"id":"platform-auth","kind":"color","name":"Platform · Auth","value":"#f8bf7a"},
{"id":"platform-data","kind":"color","name":"Platform · Data","value":"#74d7ec"},
{"id":"platform-compute","kind":"color","name":"Platform · Realtime and async","value":"#76dfb5"},
{"id":"platform-ai","kind":"color","name":"Platform · AI","value":"#c2a1ff"},
{"id":"platform-communication","kind":"color","name":"Platform · Communication","value":"#a6bad7"},
{"id":"platform-configuration","kind":"color","name":"Platform · Configuration","value":"#f9a8c4"},
{"id":"platform-observability","kind":"color","name":"Platform · Observability","value":"#c8df83"},
{"id":"platform-hosting","kind":"color","name":"Platform · Hosting","value":"#76bdff"},
{"id":"platform-apps","kind":"color","name":"Platform · Apps","value":"#b3a8f5"},
{"id":"platform-control-gap","kind":"spacing","name":"Platform · Toolbar gap","value":"10"},
{"id":"platform-font","kind":"font","name":"Platform · System sans fallback","value":"system"}
],
"components":[
{"id":"platform-brand","kind":"Heading","name":"Platform · Product heading","props":{"text":"App Platform"},"styles":{"font":"platform-font","color":"platform-text"}},
{"id":"platform-scope","kind":"Text","name":"Platform · Scope summary","props":{"text":"Tenant · App · Environment"},"styles":{"color":"platform-muted"}},
{"id":"platform-edit-draft","kind":"Button","name":"Platform · Edit draft action","props":{"label":"Edit draft"},"styles":{"color":"platform-accent","spacing":"platform-control-gap"}},
{"id":"platform-details","kind":"Heading","name":"Platform · Details heading","props":{"text":"Details"},"styles":{"font":"platform-font","color":"platform-text"}},
{"id":"platform-status","kind":"Text","name":"Platform · Recorded status","props":{"text":"Recorded status · Status changed"},"styles":{"color":"platform-muted"}},
{"id":"platform-deployments","kind":"Table","name":"Platform · Deployment history","props":{"label":"Deployment history"},"styles":{"color":"platform-text"}},
{"id":"platform-display-name","kind":"Input","name":"Platform · Display name","props":{"label":"Display name","placeholder":"Node name"},"styles":{"spacing":"platform-control-gap"}},
{"id":"platform-save","kind":"Button","name":"Platform · Save design action","props":{"label":"Save design"},"styles":{"color":"platform-accent","spacing":"platform-control-gap"}},
{"id":"platform-feedback","kind":"Text","name":"Platform · Revision feedback","props":{"text":"Unsaved edits · Saving · Settings revision"},"styles":{"color":"platform-muted"}}
],
"layouts":[
{"id":"platform-workspace","name":"Platform · Workspace toolbar","ports":[{"id":"scope-text","kind":"input","name":"Scope summary","port":"text","slotId":"scope","required":false},{"id":"edit-action","kind":"action","name":"Edit draft","port":"click","slotId":"edit","required":false}],"slots":[{"id":"heading","componentId":"platform-brand"},{"id":"scope","componentId":"platform-scope"},{"id":"edit","componentId":"platform-edit-draft"}],"direction":"columns"},
{"id":"platform-inspector","name":"Platform · Resource inspector","ports":[{"id":"status-text","kind":"input","name":"Recorded status","port":"text","slotId":"status","required":false},{"id":"history-rows","kind":"input","name":"Deployment history rows","port":"rows","slotId":"history","required":false}],"slots":[{"id":"heading","componentId":"platform-details"},{"id":"status","componentId":"platform-status"},{"id":"history","componentId":"platform-deployments"}],"direction":"stack"},
{"id":"platform-save-review","name":"Platform · Save and revision feedback","ports":[{"id":"name-input","kind":"action","name":"Display name changes","port":"input","slotId":"name","required":false},{"id":"save-action","kind":"action","name":"Save design","port":"click","slotId":"save","required":false},{"id":"feedback-text","kind":"input","name":"Revision feedback","port":"text","slotId":"feedback","required":false}],"slots":[{"id":"name","componentId":"platform-display-name"},{"id":"save","componentId":"platform-save"},{"id":"feedback","componentId":"platform-feedback"}],"direction":"stack"}
]}
$design$::jsonb)
)
INSERT INTO app_platform.design_system_revisions (tenant_id, :"fixture_project_column", revision, document)
SELECT t.id, p.id, a.revision, a.document FROM assets a
JOIN app_platform.tenants t ON t.is_fixture AND t.slug = a.tenant_slug
JOIN app_platform.:"fixture_project_table" p ON p.tenant_id = t.id AND p.id = a.project_id
WHERE NOT EXISTS (
    SELECT 1 FROM app_platform.design_system_revisions d
    WHERE d.tenant_id = t.id AND d.:"fixture_project_column" = p.id
)
ON CONFLICT DO NOTHING;
