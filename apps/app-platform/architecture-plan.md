# Tenant app platform architecture plan

Give tenants one console to import an Nx app, choose infrastructure, deploy a preview, and release or roll back production. The first pilot uses the supplied Supabase experiment project and one AWS workload sandbox.

## In scope

- An Nx project picker, infrastructure graph, preview and production environments, deployment history, logs, and resource health. The AWS Nx Graph Builder is the interaction reference for composing app capabilities and showing their dependencies. [Graph Builder](https://awslabs.github.io/nx-plugin-for-aws/en/get_started/graph-builder/)
- Amplify Gen 3 hosting, CDK Blocks for the API and approved infrastructure templates, and Lambda durable functions for provisioning and deployments.
- Amazon S3 for objects, S3 Vectors for embeddings, and Supabase Auth and Postgres for tenant identity, access, deployment state, and storage metadata.
- A private schema and two synthetic tenants in the experiment project. The [database design](database-design.md) defines the ERDs, seed data, and direct connection checks.

## Proposed architecture

```mermaid
flowchart TD
    Console["Tenant console"] -->|Sign in| Auth["Supabase Auth"]
    Console -->|Send authenticated requests| API["CDK Blocks API"]
    API -->|Authorize and record intent| DB["Supabase Postgres"]
    Dispatch["Outbox dispatcher"] -->|Claim queued operations| DB
    Dispatch -->|Start named execution| Workflow["Lambda durable functions"]
    Workflow -->|Record outcomes| DB
    Workflow -->|Deploy and route| Hosting["Amplify Gen 3 apps"]
    Workflow -->|Apply templates| Infra["CDK and CloudFormation"]
    Workflow -->|Store and index| Data["Amazon S3 and S3 Vectors"]
```

| Boundary | Responsibility |
| --- | --- |
| Tenant console | Host the console on Amplify Gen 3. Pick a repository and Nx project, choose a versioned template, inspect its resources, and request an operation. Separate build success, health, and live traffic in the UI. |
| Control API | Verify Supabase Auth tokens, check live tenant membership, validate template inputs, and reserve operations transactionally. Start with `owner`, `developer`, and `viewer` roles. Owners control production and account settings, developers deploy previews, and viewers read status. |
| Supabase Postgres | Own desired state, membership, project and environment catalog, operation history, audit, and pointers to AWS resources. AWS remains authoritative for observed resource status and live traffic. |
| AWS workload account | Host pilot apps, run their builds, and hold per-environment stacks and data resources. Keep the platform API and its credentials in a separate account from tenant builds. |
| CDK Blocks and CDK | Use CDK Blocks for the typed control API and reusable app capabilities. Use CDK constructs alongside them for durable workflows, S3 Vectors, and resources outside Block coverage. Stack outputs supply endpoints and resource references. [CDK Blocks documentation](https://docs.aws.amazon.com/cdk/blocks/devguide/what-is-blocks.html) |
| AWS storage | Put immutable build inputs, uploads, and retained artifacts in private S3. Put embeddings in S3 Vectors indexes scoped to an environment and model release. Supabase records access scope, object versions, model metadata, and indexing status. [S3 Vectors indexes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/s3-vectors-indexes.html) |

## Pilot deployment

1. An owner imports a GitHub repository through a GitHub App installation. The API records the repository ID, Nx project and path, and environment. The first template is `web-storage-search`, a web app with a health API, object storage, and text search.
2. A developer selects a commit and requests a preview. The API verifies membership and writes the deployment, operation, audit event, and outbox row in one transaction. It binds the request to an immutable commit, template version, and input hash. A duplicate request returns the original operation.
3. A scheduled dispatcher leases the outbox row and invokes a pinned durable Lambda version with the operation ID as the execution name. The workflow checkpoints external effects and waits between provider status checks. [Lambda durable execution idempotency](https://docs.aws.amazon.com/lambda/latest/dg/durable-execution-idempotency.html)
4. The workflow applies the approved CDK Blocks stack and captures its outputs. It packages the pinned source, uploads it via `CreateSourceUpload`, and starts an Amplify Gen 3 deployment with `CreateDeployment`. Save the Amplify deployment ID and poll `GetDeployment`. The workshop connected the API through a custom integration. The pilot can pass the API URL as environment configuration and send Supabase Auth tokens to the API. [Gen 3 API reference](https://docs.aws.amazon.com/cli/latest/reference/amplifygen3-api/) · [Custom integration](https://docs.aws.amazon.com/amplify/latest/userguide/integrations-custom.html)
5. An owner releases the approved revision by building a production candidate with production configuration and automatic promotion disabled. Health-check its deployment URL, move the production alias, confirm serving status, then update the active deployment in Postgres. Rollback moves that alias to a retained, compatible production deployment. Backend and database changes have their own recovery procedures. [Promote a deployment](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-promote.html) · [Determine which deployment is serving traffic](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-your-app-serving-traffic.html)

## Recovering interrupted operations

| Interruption | Recovery |
| --- | --- |
| Dispatcher stops after invoking Lambda | Reclaim the outbox lease. Invoke the same qualified function version with the same execution name. |
| Lambda stops during a deployment | Replay completed checkpoints. Resume from the interrupted step and use provider idempotency or read-back checks for external writes. |
| AWS may have accepted a request before the response was lost | Keep the environment locked in `reconciling`. Find the recorded deployment, stack change, or alias target before repeating a mutation. Send unmatched results to the operator for review. |
| Postgres is temporarily unreachable | Resume the status write when connectivity returns. Confirm provider state before advancing the operation or releasing the environment. |

Test each case by interrupting a sandbox deployment and confirming it converges on one release and one active deployment. [Durable step retries](https://docs.aws.amazon.com/durable-execution/patterns/best-practices/idempotency/)

## Storage and search

The API authorizes an upload and issues a short-lived S3 URL for a tenant and environment key. After checking the object's version, size, and checksum, it records the object and schedules an indexing operation. The worker extracts text, embeds each chunk, and writes stable vector keys. The query API resolves the authorized index, queries it, and joins returned keys to authorized Postgres records before displaying results. Index a new model release separately until it passes comparison checks. Use the recorded keys to remove stale entries after object replacement or deletion. [Query S3 Vectors](https://docs.aws.amazon.com/AmazonS3/latest/userguide/s3-vectors-query.html) · [S3 Vectors IAM actions](https://docs.aws.amazon.com/service-authorization/latest/reference/list_s3vectors.html)

The integration uses native AWS S3 with Supabase Auth and metadata. Supabase Storage has its own S3-compatible API and can be evaluated if tenant apps need that separate surface. [Supabase S3 compatibility](https://supabase.com/docs/guides/storage/s3/compatibility)

## Isolation and operating limits

- The browser receives a Supabase publishable key and short-lived user token. Keep Postgres credentials, GitHub installation tokens, IAM credentials, and durable callback IDs on the server. Use scoped database roles and Secrets Manager for runtime credentials.
- Apply only platform-owned, versioned templates from the deploy role. Give hosting builds and runtime their own least-privilege roles. For arbitrary tenant source, prove build isolation or build in a separate runner and hand Amplify a prebuilt artifact. Gen 3 uses the environment role during install and build, and the CLI-created default carries `PowerUserAccess`. [Amplify app permissions](https://docs.aws.amazon.com/amplify/latest/userguide/add-IAM-roles.html) · [Gen 3 deploy command](https://docs.aws.amazon.com/cli/latest/reference/amplifygen3/deploy.html)
- Enforce one release-changing operation per environment. Project provider progress into Postgres and reconcile stale runs and unexpected alias changes. Expose only tenant-scoped, redacted log summaries in the console.
- If the direct Supabase endpoint is IPv6-only, give the calling Lambdas dual-stack subnets and outbound IPv6. Cap their database connections to the pilot project's budget. [Lambda VPC networking](https://docs.aws.amazon.com/lambda/latest/dg/configuration-vpc.html)
- Start with trusted pilot code. Prove preview access, quotas, role boundaries, and failure recovery before onboarding external tenants. Track time from import to first healthy preview, build failure rate, outbox age, and per-tenant AWS spend.

## Implementation phases

| Phase | Deliverable | Exit check |
| --- | --- | --- |
| 0. Architecture and ERDs | Agree on tenancy, provider boundaries, data model, and pilot scope. | Review the account model and trace an import through preview, production, and rollback. |
| 1. Supabase schema and fixtures | Apply a migration and seed via direct Postgres into the private `app_platform` schema of the supplied experiment project. | Verify the target and TLS, insert two synthetic tenants, repeat the seed with identical counts, and check tenant foreign keys and Data API grants. |
| 2. Console and control API | Create the `app-platform` Nx owner. Ship Auth, tenant/project views, an environment graph, deployment history, and operation requests. | Two test identities see their own resources only. An unauthorized production action fails. A duplicate request produces one operation. |
| 3. AWS deployment slice | In the sandbox, deploy one approved Nx app through CloudFormation, Durable Lambda, and Amplify Gen 3 preview and production. | Capture provider IDs, force an ambiguous or interrupted step, reconcile it, and verify a production rollback. Pin a Gen 3 client and verify region, IAM and direct database reachability before the first deployment. |
| 4. Object and vector slice | Upload one artifact to S3, index its text in S3 Vectors, and render authorized search results in the console. | A second tenant cannot access the object or index. Replaying indexing converges on the same vector keys. Replacement and deletion remove stale results. |
| 5. Tenant rollout | Add account onboarding, custom domains, quotas, budgets, backup and restore drills, and operator alerts. | Walk through onboarding and offboarding in an isolated account. Measure deploy time, recoverability, and cost against pilot targets. |

Put migrations, fixtures, console, API, workflow code, and their Nx checks under `apps/app-platform/` when implementation starts. Extract libraries when another project has a concrete consumer. Keep AWS deployment in a dedicated target alongside the workspace's local publication convention.

## Open decisions

| Decision | Proposed pilot choice | Effect |
| --- | --- | --- |
| Who owns tenant AWS accounts? | One platform-owned workload sandbox in `us-east-1` for trusted pilot tenants. The data model carries a tenant-scoped AWS target so customer-owned accounts can be added. | Customer-owned accounts from launch put cross-account trust setup and per-account quotas on the critical path. |
| How should preview access work? | Use sample content until the Gen 3 preview access control is proven for pilot users. | Private preview requirements affect identity integration and hosting plan. |

## Evidence and current state

- Reviewed the public Nx Graph Builder and the local re:Invent Monday S3 Vectors and Tuesday Durable Lambda and RetailStore notes. AWS documents both service launches. [Amplify Gen 3 launch](https://aws.amazon.com/about-aws/whats-new/2026/11/reintroducing-aws-amplify-for-web-apps/) · [CDK Blocks launch](https://aws.amazon.com/about-aws/whats-new/2026/11/aws-cdk-blocks-ga/)
- Direct Postgres DNS resolution failed in this workspace before authentication. The schema and seed remain pending until the direct endpoint is reachable. AWS runtime integration also awaits its sandbox verification.
