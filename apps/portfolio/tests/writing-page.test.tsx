import { render, screen } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { PublishedArticle } from "../src/content/blog-content";
import { ArticleContent } from "../src/writing/ArticleContent";
import { ToolDrawerProvider } from "../src/tools/ToolDrawerProvider";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  const { forwardRef } = await import("react");
  const Link = forwardRef<
    HTMLAnchorElement,
    Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
      children: ReactNode;
      params?: Record<string, string>;
      to: string;
    }
  >(function TestLink({ children, params, to, ...props }, ref) {
    const href = params?.slug ? to.replace("$slug", params.slug) : to;
    return <a {...props} href={href} ref={ref}>{children}</a>;
  });
  return { ...actual, Link };
});

// The article renderer test verifies MDX selection, not ELK layout: mock the dynamic
// graph figure so jsdom never constructs a web worker (see the graph library's
// own figure tests for worker-level coverage). Other pages import seed data
// from the same package, so keep the real module and override only the figure.
vi.mock("@th-m/graph-visualization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@th-m/graph-visualization")>();
  return {
    ...actual,
    PropositionGraphFigure: () => <div data-testid="proposition-graph-figure" />,
  };
});

function article(slug: string): PublishedArticle {
  return {
    slug,
    title: "Public title",
    description: "A concise public description.",
    publishedAt: "2026-08-16",
    tags: ["Ontology"],
    articlePath: `posts/${slug}/article.mdx`,
    assetRegistryPath: `posts/${slug}/assets.json`,
    assetsPath: `posts/${slug}/assets`,
  };
}

const dedicatedPageSlugs = [
  "ai-consciousness-is-incoherent",
  "building-an-llm",
  "consciousness-is-incoherent",
  "vision-and-values",
  "the-cognitive-factory",
  "the-knowledge-factory",
  "the-ontology-factory",
  "truth-and-inference",
  "understanding-and-bottlenecks",
] as const;

describe("ArticleContent MDX rendering", () => {
  it("renders the Vision and Values figures in context", () => {
    render(
      <ToolDrawerProvider>
        <ArticleContent article={article("vision-and-values")} />
      </ToolDrawerProvider>,
    );

    const experienceGraph = screen.getByRole("img", {
      name: /personal validation effect/,
    });
    const relationalGraph = screen.getByRole("img", {
      name: /Jon Doe is connected to factual nodes/,
    });

    expect(experienceGraph).toBeInTheDocument();
    expect(relationalGraph).toBeInTheDocument();
    expect(experienceGraph.compareDocumentPosition(relationalGraph) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("renders the canonical MDX article selected by slug", () => {
    render(
      <ToolDrawerProvider>
        <ArticleContent article={article("vision-and-values")} />
      </ToolDrawerProvider>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Public title" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Cost of the Average" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Signal and Strategy" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Fluency Feels 'Right'" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "What Language Carries—and What It Leaves Out" })).toBeInTheDocument();
    expect(screen.getByText(/We do need to ask what “better” means/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Vision Gives Direction. Authority Makes It Governing." })).toBeInTheDocument();
    expect(screen.getByText(/Once the root goal is supplied/)).toBeInTheDocument();
    expect(screen.getByText(/The ladder answers increasingly powerful causal questions/)).toBeInTheDocument();
    expect(screen.getByRole("img", {
      name: "A governing goal branches to two opportunities, three solutions, and two experiments",
    })).toBeInTheDocument();
    expect(screen.getByRole("img", {
      name: "Two values drive a strategy, which coordinates three goals while institutional authority constrains it; the bounded internal hierarchy connects to customers and partners",
    })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "A System Can Be Coherent and Still Be Wrong" })).toBeInTheDocument();
    expect(screen.getByText(/false evaluative closure/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Shared Intent Lets Teams Think for Themselves" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Retain Authority Over the Ends/ })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "AI Factory" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sources" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /The Signal Layer: What to Build When Anything Can Be Built/ })).not.toHaveLength(0);
  });

  it("renders the Vision and Values editorial hierarchy with shared MDX components", () => {
    render(
      <ToolDrawerProvider>
        <ArticleContent article={article("vision-and-values")} />
      </ToolDrawerProvider>,
    );

    expect(screen.getByText("Optimize this plan and fill all gaps.").closest("blockquote"))
      .toBeInTheDocument();
    const openingQuote = screen.getByText("“So, the cost of the average just went to zero and so did its value.”");
    expect(openingQuote.tagName).toBe("STRONG");
    expect(openingQuote.closest("blockquote")).toBeInTheDocument();
    expect(screen.getAllByRole("blockquote")[0]).toContainElement(openingQuote);
    expect(screen.getByText("human value")).toHaveClass("thom-tooltip-trigger");
    expect(screen.getByText("Four requirements").closest(".article-claim")).toBeInTheDocument();
    expect(screen.getByText("False evaluative closure", { exact: true }).closest(".article-claim"))
      .toBeInTheDocument();
    expect(screen.getByText("Responsibility").closest(".article-claim"))
      .toHaveClass("article-claim--emphasis");
  });

  it.each(dedicatedPageSlugs)("renders Sources as the final section of %s", (slug) => {
    render(
      <ToolDrawerProvider>
        <ArticleContent article={article(slug)} />
      </ToolDrawerProvider>,
    );

    const sourcesHeading = screen.getByRole("heading", { level: 2, name: "Sources" });
    const sourcesSection = sourcesHeading.closest("section");
    if (sourcesSection) expect(sourcesSection.nextElementSibling).toBeNull();
    expect(screen.getAllByRole("heading", { level: 2 }).at(-1)).toBe(sourcesHeading);
  });
});
