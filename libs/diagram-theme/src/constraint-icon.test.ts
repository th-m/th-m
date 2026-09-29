import { describe, expect, it } from "vitest";
import { aiFactoryIconCatalog, aiFactoryIconKinds } from "./icon-catalog";
import { diagramIconFragments } from "./export-icons";

describe("Constraint icon", () => {
  it("registers bounded space in the shared inventory", () => {
    expect(aiFactoryIconKinds.filter(kind => kind === "constraint")).toHaveLength(1);
    expect(aiFactoryIconCatalog.constraint.semanticRole).toBe("constraint");
    expect(aiFactoryIconCatalog.constraint.iconId).toBe("constraint");
    expect(aiFactoryIconCatalog.constraint.definition).toContain("room to act");
  });

  it("exports the same opposing brackets and gold agency dot as the live glyph", () => {
    const glyph = diagramIconFragments().constraint;
    expect(glyph).toContain('class="ai-factory-icon__constraint-boundary"');
    expect(glyph).toContain('d="M56 40H36V120H56M104 40H124V120H104"');
    expect(glyph).toContain('class="ai-factory-icon__self-dot" cx="80" cy="80" r="8"');
  });
});
