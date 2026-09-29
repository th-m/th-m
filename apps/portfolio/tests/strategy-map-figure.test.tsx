import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StrategyMapFigure } from "../src/generated/blog-pages/vision-and-values/components/strategy-map-figure";

describe("Strategy map icon placement", () => {
  it("identifies the whole map with Strategy rather than decorating the central node", () => {
    const { container } = render(<StrategyMapFigure />);
    const diagram = screen.getByRole("img", { name: /^Two values drive a strategy/ });
    expect(diagram.querySelector(".strategy-map__identity .ai-factory-icon--strategy")).not.toBeNull();
    expect(diagram.querySelector(".strategy-map__identity")).toHaveTextContent("Strategy");
    const strategy = diagram.querySelector(".strategy-map__node--strategy");
    expect(strategy).toHaveTextContent("Publish teaching materials");
    expect(strategy?.querySelector(".ai-factory-icon")).toBeNull();
    expect(strategy).not.toHaveClass("strategy-map__node--with-icon");
    expect(container.querySelectorAll(".strategy-map__node")).toHaveLength(9);
    expect(diagram.querySelector(".strategy-map__connections")).toHaveAttribute("viewBox", "0 0 720 608");
    expect(diagram.querySelector(".strategy-map__field-label--stakeholders")).toHaveTextContent("Stakeholders");
    expect(diagram.querySelectorAll(".strategy-map__connection--relational > path")).toHaveLength(3);
    const boundary = diagram.querySelector(".strategy-map__boundary");
    expect(boundary).toHaveAttribute("y", "8");
    expect(boundary).toHaveAttribute("height", "424");
    const stakeholderEdges = diagram.querySelectorAll(".strategy-map__stakeholder-edge");
    expect(stakeholderEdges).toHaveLength(2);
    for (const edge of stakeholderEdges) {
      expect(edge.getAttribute("d")).toMatch(/^M (320|528) 432 /);
    }
  });

  it("distinguishes driving values, coordinated goals, and stakeholders with shared icons", () => {
    render(<StrategyMapFigure />);
    const diagram = screen.getByRole("img", { name: /^Two values drive a strategy/ });
    const values = diagram.querySelectorAll(".strategy-map__node--governing");
    expect(values).toHaveLength(2);
    for (const node of values) {
      expect(node.querySelector(".strategy-map__node-label")).toHaveTextContent("Value");
      expect(node.querySelector(".ai-factory-icon--value")).not.toBeNull();
    }
    expect(values[0]).toHaveTextContent("Financial well-being");
    expect(values[1]).toHaveTextContent("Time with family");
    for (const [id, label] of [["customer", "Customers"], ["partner", "Partners"]]) {
      const node = diagram.querySelector(`.strategy-map__node--${id}`);
      expect(node).toHaveTextContent(label);
      expect(node?.querySelector(".strategy-map__node-label")).toHaveTextContent("Stakeholder");
      expect(node?.querySelectorAll(".ai-factory-icon__others-dot")).toHaveLength(3);
    }
    expect(diagram.querySelectorAll(".strategy-map__node--subgoal .ai-factory-icon--goal")).toHaveLength(3);
    const authority = diagram.querySelector(".strategy-map__node--institution");
    expect(authority).toHaveTextContent("Institutional authority");
    expect(authority?.querySelector(".ai-factory-icon--constraint")).not.toBeNull();
  });
});
