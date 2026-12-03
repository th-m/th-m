# dev-team message — Model Catalog review

Draft for review. Target: #dev-team. Short version at the bottom if the full one runs long for Slack.

---

## Draft

**Model Catalog needs a review — 145 mango-api models, mapped to owning teams**

New **Model Catalog** tab in [Mango API - Dependency Migration](https://docs.google.com/spreadsheets/d/1iQp0nsOtlPr7jnV42377qUhUWSfn3eq-9JrBJx13RM8/edit?gid=10737162#gid=10737162).

Every Django model in `mango-api` with the team that owns it and the evidence behind that call — Linear project, code path, or reference-sheet row. Linear projects are clickable in the Evidence column.

**Please check your team's rows:** Customer 51 · Voice 28 · Integrations 15 · Reporting 7 · Messaging 7 · Mobile 6 · MAP 1 · Margo 1 · DevOps 1 · legacy/vendor 24

**Where to focus.** 71 rows are backed by a direct artifact, 46 are inferred from circumstantial evidence, and 4 need a human:

| Model                 | Currently            | Why it's listed                                               |
| --------------------- | -------------------- | ------------------------------------------------------------- |
| `ApiAuth`             | Needs triage         | no artifact found anywhere                                    |
| `CompanyUiTheme`      | Needs triage         | same                                                          |
| `Media`               | Needs triage         | same                                                          |
| `ExtensionCredential` | Customer (Sapodilla) | name match only — no endpoint, no RBAC key, no Linear project |

Sort by Confidence to see the weak ones together. If a row is wrong, say so here and I'll correct the source.

**Why this exists.** Ownership is the prerequisite for sequencing the decomposition — you can't cut over a model you can't attribute. It also surfaces 66 cross-team PROTECT/CASCADE foreign keys, which are the edges that make cutovers coordinated rather than independent.

**Related reading:** [Insights on Dual Writes](https://linear.app/mangovoice/document/migrating-and-decomposing-984298b74039#heading-insights-on-dual-writes-705920d8) — what we learned pulling models out of mango-api. The short version: we landed on a CDC-style Django model trigger, which gives one trigger maintaining continuity across every route and task instead of dual-write calls scattered through the code. Worth reading before you plan your service's migration.

---

## Short version (Slack-friendly)

**Model Catalog needs review** — new tab in [Mango API - Dependency Migration](https://docs.google.com/spreadsheets/d/1iQp0nsOtlPr7jnV42377qUhUWSfn3eq-9JrBJx13RM8/edit?gid=10737162#gid=10737162).

All 145 `mango-api` models mapped to an owning team, each with the evidence behind it (Linear project, code path, or reference-sheet row).

Please check your team's rows — Customer 51, Voice 28, Integrations 15, Reporting 7, Messaging 7, Mobile 6.

4 rows need a human call: `ApiAuth`, `CompanyUiTheme`, `Media` (no evidence found) and `ExtensionCredential` (name match only). Sort by Confidence to see the soft ones.

Planning a migration? Read [Insights on Dual Writes](https://linear.app/mangovoice/document/migrating-and-decomposing-984298b74039#heading-insights-on-dual-writes-705920d8) first — the CDC-style Django model trigger is the approach that worked, and Hotels shows when it doesn't.




**Model Catalog needs a review — 145 mango-api models, mapped to owning teams**

New **Model Catalog** tab in [Mango API - Dependency Migration](https://docs.google.com/spreadsheets/d/1iQp0nsOtlPr7jnV42377qUhUWSfn3eq-9JrBJx13RM8/edit?gid=10737162#gid=10737162).

Every Django model in `mango-api` with the team that owns it and the evidence behind that call.

Sort by Confidence to see the weak ones together. If a row is wrong, please correct it :pray:

**Why this exists.** Ownership is the prerequisite for sequencing the decomposition — you can't cut over a model you can't attribute. It also surfaces 66 cross-team PROTECT/CASCADE foreign keys, which are the edges that make cutovers coordinated rather than independent.

**Related reading:** [Insights on Dual Writes](https://linear.app/mangovoice/document/migrating-and-decomposing-984298b74039#heading-insights-on-dual-writes-705920d8) — what we learned pulling models out of mango-api. The short version: we landed on a CDC-style Django model trigger, which gives one trigger maintaining continuity across every route and task instead of dual-write calls scattered through the code. Worth reading before you plan your service's migration.

 **Also new: [Mango API - Route Usage Tracker](https://docs.google.com/spreadsheets/d/17Gc98rc7LaCFDFcD1l_q-4lKAfVuXeHltlGu0yx46fc/edit?gid=79228312#gid=79228312)**

 Which mango-api routes are actually being hit. Useful for deciding what's worth migrating versus what's already dead.

 An automation runs weekly and drops the last 7 days of usage into a new tab, so the history builds up over time. Tabs stay plain CSV-style data — I'm experimenting with **Canvas** for the dashboard view on top of it, so expect that part to change shape while I work it out.