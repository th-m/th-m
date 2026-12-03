import { atlasProjectId, juniperProjectId, projectWithoutEnvironmentId } from "./fixture-projects";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { parseErd } from "../src/erd-data";
import type { ErdDocument } from "../src/erd-data";
import { ontologyEndpoint, ontologyFromErd, ontologyToErd } from "../src/ontology-data";
import type { OntologyDocument, OntologySave, ProjectOntology } from "../src/ontology-data";
import { mergeOntology } from "../src/ontology-erd";

export async function verifyOntologyApi(origin: string) {
  const scope = { tenant: "atlas-demo", project: projectWithoutEnvironmentId };
  const endpoint = origin + ontologyEndpoint(scope);
  const erd = origin + "/api/data-model?" + new URLSearchParams({ ...scope, project: atlasProjectId });
  const before = await (await fetch(erd)).json();
  const starter = await (await fetch(endpoint)).json() as ProjectOntology;
  assert.equal(starter.name, "Starter Ontology");
  assert.equal(starter.revision, 1);
  assert.equal(starter.document.entities.length, 2);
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
  const citations = [
    { id: randomUUID(), title: "Schema.org Library", url: "https://schema.org/Library", note: "A general concept for the library." },
    { id: randomUUID(), title: "Catalog guide", url: "https://example.org/catalog#entries", note: "Defines entries used in this project." },
  ];
  const annotated: OntologyDocument = {
    ...document, entities: [{ ...document.entities[0], description: "Organizes related entries.", references: citations, iconId: "books", color: "#ff986d" }, document.entities[1]],
  };
  const original: OntologySave = {
    id: starter.id, name: "Library model", expectedRevision: starter.revision, document: annotated, projectName: "Library Project",
  };
  const put = (value: OntologySave, sameOrigin = true) => fetch(endpoint, {
    method: "PUT", headers: { "Content-Type": "application/json", ...(sameOrigin ? { Origin: origin } : {}) },
    body: JSON.stringify(value),
  });
  assert.equal((await put(original, false)).status, 403);
  const bad = { ...document, relationships: [{ ...document.relationships[0], target: randomUUID() }] };
  assert.equal((await put({ ...original, document: bad })).status, 422);
  assert.equal((await put({ ...original, expectedRevision: null })).status, 409);
  assert.equal((await put({ ...original, id: randomUUID(), name: "library MODEL" })).status, 409);
  const unsafe = {
    ...annotated,
    entities: [{ ...annotated.entities[0], references: [{ ...citations[0], url: "javascript:alert(1)" }] }, annotated.entities[1]],
  };
  assert.equal((await put({ ...original, document: unsafe })).status, 422);
  for (const appearance of [{ iconId: "unknown-tabler-outline" }, { color: "red" }]) {
    const invalid = { ...annotated, entities: [{ ...annotated.entities[0], ...appearance }, annotated.entities[1]] };
    assert.equal((await put({ ...original, document: invalid })).status, 422);
  }
  const wrongTenant = origin + ontologyEndpoint({ ...scope, tenant: "juniper-demo" });
  assert.equal((await fetch(wrongTenant, {
    method: "PUT", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(original),
  })).status, 404);
  const edits = await Promise.all([put(original), put({ ...original, projectName: "Libraries" })]);
  assert.deepEqual(edits.map(({ status }) => status).sort(), [200, 409]);
  const model = await (await fetch(endpoint)).json() as ProjectOntology;
  assert.equal(model.revision, 2);
  assert.deepEqual(model.document, annotated);
  assert.deepEqual(ontologyToErd(model.document), ontologyToErd(document));
  assert.equal(model.projectName, edits[0].ok ? "Library Project" : "Libraries");
  const catalog = await (await fetch(origin + "/api/graph?tenant=atlas-demo")).json();
  assert.equal(catalog.catalog[0].projects.find(({ id }: { id: string }) => id === scope.project).displayName, model.projectName);
  assert.equal((await fetch(origin + "/api/graph?tenant=atlas-demo&project=ogentic-platform")).status, 400);
  const juniper = origin + ontologyEndpoint({ tenant: "juniper-demo", project: juniperProjectId });
  assert.equal((await (await fetch(juniper)).json()).name, "App Platform");
  assert.equal((await put({ ...original, document: bad })).status, 422);
  assert.equal((await fetch(endpoint + "&environment=preview")).status, 400);
  assert.equal((await fetch(endpoint + "&model=" + starter.id)).status, 400);
  assert.equal((await fetch(origin + "/api/ontology?tenant=atlas-demo&app=ogentic-platform")).status, 400);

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
