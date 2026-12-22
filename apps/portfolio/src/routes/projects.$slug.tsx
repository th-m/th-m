import { createFileRoute, notFound, useHydrated } from "@tanstack/react-router";
import { Suspense } from "react";
import { toolRegistry } from "../tools/registry";
import "../projects.css";

export const Route = createFileRoute("/projects/$slug")({
  loader: ({ params }) => {
    const index = toolRegistry.findIndex((tool) => tool.slug === params.slug);
    if (index === -1) throw notFound();
    return index;
  },
  head: ({ loaderData: index }) => {
    if (index === undefined) return {};
    const { slug, title, description } = toolRegistry[index];
    const url = `https://th-m.dev/projects/${slug}`;
    return {
      meta: [
        { title: `${title} — Thomas Valadez` },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: ToolPage,
});

function ToolPage() {
  const { slug, title, description, content: Explorer, fullPageHref, fullPageLabel } = toolRegistry[Route.useLoaderData()];
  const hydrated = useHydrated();
  const loading = <p role="status">Opening {title}…</p>;

  return (
    <div className="tool-project" data-project={slug}>
      <header>
        <a href={`/projects/#${slug}`}>← All projects</a>
        <h1>{title}</h1>
        <p>{description}</p>
        {fullPageHref && <a href={fullPageHref}>{fullPageLabel} ↗</a>}
      </header>
      <Suspense fallback={loading}>
        {hydrated ? <Explorer key={slug} /> : loading}
      </Suspense>
    </div>
  );
}
