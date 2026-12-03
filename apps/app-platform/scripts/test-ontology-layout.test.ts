import { expect, test } from "bun:test";
import Elk from "elkjs/lib/elk.bundled.js";
import { layoutOntology, measureOntologyLayout } from "../src/ontology-layout";
import { automaticEntityIcon, entityIconFallback } from "../src/ontology-icons";
import { prepareTablerIndex } from "../src/table-icon-search";

test("routes parallel, reverse, and self relationships separately and clears other pills", async () => {
  const engine = new Elk();
  const pills = [
    { id: "document", width: 96, height: 38 },
    { id: "revision", width: 80, height: 38 },
    { id: "long-name", width: 258, height: 56 },
    { id: "standalone", width: 105, height: 38 },
  ];
  const links = [
    { id: "first", source: "document", target: "revision" },
    { id: "parallel", source: "document", target: "revision" },
    { id: "reverse", source: "revision", target: "document" },
    { id: "self", source: "revision", target: "revision" },
    { id: "long", source: "revision", target: "long-name" },
  ];

  const layout = await layoutOntology(engine, pills, links);
  expect(layout.pills.size).toBe(pills.length);
  expect(layout.routes.size).toBe(links.length);
  expect(measureOntologyLayout(layout).pillHits).toBe(0);
  expect(layout.routes.get("first")?.sections).not.toEqual(layout.routes.get("parallel")?.sections);
  expect(layout.routes.get("first")?.sections).not.toEqual(layout.routes.get("reverse")?.sections);
  const revision = layout.pills.get("revision")!;
  expect(layout.routes.get("self")?.sections.flat().some(({ x, y }) =>
    x < revision.x || x > revision.x + revision.width || y < revision.y || y > revision.y + revision.height,
  )).toBe(true);
});

test("matches shared Tabler icons by entity term and uses an entity fallback", () => {
  const index = prepareTablerIndex([
    ["folder", ["directory"]], ["rocket", ["space"]], ["git-branch", ["git"]],
    ["user", ["person"]], ["box-multiple", ["container"]],
  ]);
  expect(automaticEntityIcon(index, "Project")).toBe("folder");
  expect(automaticEntityIcon(index, "Environment")).toBe("git-branch");
  expect(automaticEntityIcon(index, "Deployment")).toBe("rocket");
  expect(automaticEntityIcon(index, "User")).toBe("user");
  expect(automaticEntityIcon(index, "Unknown Model Vocabulary")).toBe(entityIconFallback);
});
