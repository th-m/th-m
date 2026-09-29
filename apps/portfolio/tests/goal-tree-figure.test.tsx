import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GoalTreeFigure } from "../src/generated/blog-pages/vision-and-values/components/goal-tree-figure";

describe("Goal tree", () => {
  it("keeps the lesson and audience branches without the publishing-support subtree", () => {
    render(<GoalTreeFigure />);
    const diagram = screen.getByRole("img", {
      name: "A governing goal branches to two opportunities, three solutions, and two experiments",
    });
    expect(diagram.querySelectorAll(".goal-hierarchy__node")).toHaveLength(8);
    expect(diagram.querySelectorAll(".goal-hierarchy__node--opportunity")).toHaveLength(2);
    expect(diagram.querySelectorAll(".goal-hierarchy__node--solution")).toHaveLength(3);
    expect(diagram.querySelectorAll(".goal-hierarchy__node--experiment")).toHaveLength(2);
    expect(diagram).toHaveTextContent("Reusable lessons");
    expect(diagram).toHaveTextContent("Educator audience");
    for (const label of ["Publishing support", "Assisted publishing", "Measure net income"]) {
      expect(diagram).not.toHaveTextContent(label);
    }
    expect(diagram.querySelector(".goal-hierarchy__connections")).toHaveAttribute("viewBox", "0 0 720 600");
  });
});
