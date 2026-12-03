import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { parseErd } from "../src/erd-data";
import type { ErdDocument } from "../src/erd-data";
import { ontologyEndpoint, ontologyFromErd } from "../src/ontology-data";
import type { OntologyDocument, OntologySave, SavedOntology } from "../src/ontology-data";
import { mergeOntology } from "../src/ontology-erd";

export async function verifyOntologyApi(origin: string) {
  const scope = { tenant: "atlas-demo", app: "docs-web" };
  const list = origin + ontologyEndpoint(scope);
  const erd = origin + "/api/data-model?" + new URLSearchParams(scope);
  const before = await (await fetch(erd)).json();
  assert.deepEqual(await (await fetch(list)).json(), []);
  const owner = randomUUID();
  const reference = randomUUID();
  const document: OntologyDocument = {
    description: "Reusable documents model",
    entities: [
      { id: randomUUID(), name: "Library", attributes: [{ id: owner, name: "id", type: "identifier", key: "identity", required: true }] },
      { id: randomUUID(), name: "LibraryEntry", attributes: [{ id: reference, name: "libraryId", type: "identifier", key: "none", required: true }] },
    ],
    relationships: [{ id: randomUUID(), name: "Belongs to", source: reference, target: owner }],
  };
  const original: OntologySave = { id: randomUUID(), name: "Library model", expectedRevision: null, document };
  const put = (value: OntologySave, sameOrigin = true) => fetch(list, {
    method: "PUT", headers: { "Content-Type": "application/json", ...(sameOrigin ? { Origin: origin } : {}) },
    body: JSON.stringify(value),
  });
  assert.equal((await put(original, false)).status, 403);
  const bad = { ...document, relationships: [{ ...document.relationships[0], target: randomUUID() }] };
  assert.equal((await put({ ...original, document: bad })).status, 422);
  const created = await put(original);
  assert.equal(created.status, 200, await created.clone().text());
  assert.equal((await created.json()).revision, 1);
  assert.equal((await put({ ...original, id: randomUUID(), name: "library MODEL" })).status, 409);
  const update = { ...original, expectedRevision: 1 };
  const edits = await Promise.all([put(update), put({ ...update, name: "Libraries" })]);
  assert.deepEqual(edits.map(({ status }) => status).sort(), [200, 409]);
  const model = await (await fetch(origin + ontologyEndpoint(scope, original.id))).json() as SavedOntology;
  assert.equal(model.revision, 2);
  assert.deepEqual(model.document, document);
  assert.equal((await (await fetch(list)).json()).length, 1);
  assert.equal((await fetch(origin + ontologyEndpoint({ tenant: "juniper-demo", app: "studio-web" }, original.id))).status, 404);
  assert.equal((await fetch(origin + ontologyEndpoint({ ...scope, app: "zzz-data-no-environment" }, original.id))).status, 404);
  assert.equal((await fetch(list + "&environment=preview")).status, 400);

  const existing: ErdDocument = { tables: [], foreignKeys: [] };
  const imported = mergeOntology(existing, model.document, new Map());
  assert.ok("document" in imported, JSON.stringify(imported));
  assert.ok(parseErd(imported.document));
  assert.deepEqual(imported.added, document.entities.map(({ id }) => id));
  assert.equal(imported.document.foreignKeys[0].sourceField, reference);
  assert.equal(imported.document.foreignKeys[0].targetField, owner);
  assert.deepEqual(ontologyFromErd(imported.document).entities, document.entities);
  assert.deepEqual(mergeOntology(imported.document, model.document, new Map()), { document: imported.document, added: [] });
  const conflicting = { ...document, entities: document.entities.map((entity) => ({ ...entity, id: randomUUID() })) };
  assert.ok("error" in mergeOntology(imported.document, conflicting, new Map()));
  assert.deepEqual(await (await fetch(erd)).json(), before, "Ontology changed the saved ERD");
  console.log("Ontology model API verified scope, validation, persistence, concurrent revisions, and non-destructive ERD import.");
}
