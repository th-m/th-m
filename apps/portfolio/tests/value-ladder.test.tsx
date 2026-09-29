import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ValueLadder } from "../src/generated/blog-pages/vision-and-values/components/value-ladder";

describe("Jon Doe's branching value ladder", () => {
  it("connects one statement to two possible intents and their respective goals", () => {
    render(<ValueLadder />);

    const figure = screen.getByRole("figure", {
      name: "Jon Doe: one statement, multiple possible intents and goals",
    });
    const layers = within(figure).getByRole("list", { name: "Hierarchy layers" });
    expect(within(layers).getAllByRole("listitem")).toHaveLength(3);
    expect(
      within(layers)
        .getByText("Abstract idea")
        .closest("li")
        ?.querySelector(".ai-factory-icon--morpheme-diffuse"),
    ).toBeInTheDocument();
    expect(
      within(layers)
        .getByText("Vision")
        .closest("li")
        ?.querySelector(".ai-factory-icon--vision"),
    ).toBeInTheDocument();
    expect(
      within(layers).getByText("Goal").closest("li")?.querySelector(".ai-factory-icon--goal"),
    ).toBeInTheDocument();
    expect(within(figure).getByText("“I want something better”")).toBeInTheDocument();
    const branches = within(figure).getByRole("list", { name: "Possible intents" });
    expect(branches.children).toHaveLength(2);

    const examples = [
      { intent: "Feel valued", goals: ["Increase income from my expertise", "Receive credit for my work"] },
      { intent: "Have more time", goals: ["Spend fewer hours commuting", "Protect evenings with my family"] },
    ];
    for (const { intent, goals } of examples) {
      const intentNode = within(branches).getByText(intent);
      const branch = intentNode.closest("li")!;
      const goalList = within(branch).getByRole("list", {
        name: `Possible goals for ${intent.toLowerCase()}`,
      });
      expect(within(goalList).getAllByRole("listitem")).toHaveLength(2);
      for (const goal of goals) expect(within(goalList).getByText(goal)).toBeInTheDocument();
    }
    expect(within(figure).getByText(/possible interpretations, not facts about Jon/)).toBeInTheDocument();
    expect(within(figure).queryByText("Preserve purpose")).not.toBeInTheDocument();
    expect(within(figure).queryByText("Keep teaching and helping people")).not.toBeInTheDocument();
    expect(within(figure).queryByText("Reach more people with my ideas")).not.toBeInTheDocument();
    expect(within(figure).queryByText("Privacy matters")).not.toBeInTheDocument();
  });
});
