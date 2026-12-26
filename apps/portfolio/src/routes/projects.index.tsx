import { createFileRoute } from "@tanstack/react-router";
import { toolProjects } from "../tools/catalog";
import "../projects.css";

type Project = { href: string; id: string; title: string; description?: string; tool?: boolean };

// Vite discovers the standalone projects without bundling their HTML.
declare const __PROJECT_PAGES__: string[];
function standalone(href: string): Project {
  const id = decodeURIComponent(href.split("/")[2]).replace(/\.html$/, "");
  if (href === "/projects/santa-orbit/") {
    return {
      href, id, title: "Santa Orbit",
      description: "Santa circles the globe once a minute, just ahead of sunrise. Turn this Christmas ornament over or pull the layers apart to see how it works.",
    };
  }
  if (href === "/projects/sugar-plum/") {
    return {
      href, id, title: "Sugar Plum",
      description: "Watch a two-minute animated Christmas Eve music video, then see how it was made and which renders never reached the screen.",
    };
  }
  return { href, id, title: id.replace(/[-_]+/g, " ").replace(/\b\w/g, letter => letter.toUpperCase()) };
}

const projects: Project[] = [
  ...__PROJECT_PAGES__.map(standalone),
  {
    href: "/songs", id: "songbook", title: "Songbook",
    description: "Pick a song, listen to the melody and play along on guitar. Slow down a tricky passage or repeat it until your fingers know the way.",
  },
  {
    href: "/embedding-space", id: "embedding-space", title: "Embedding Space",
    description: "Which words sit closest to “king”? Search the map and follow the connections to see how a language model groups words by meaning.",
  },
  {
    href: "/llm-visualization", id: "language-model", title: "Language Model",
    description: "Follow a token through a language model, from its first numerical representation to the prediction of the next token.",
  },
  {
    href: "/relationship-graph", id: "relationship-graph", title: "Relationship Graph",
    description: "Map an argument in three dimensions. Add a claim, connect it to another and turn the graph to inspect the relationships.",
  },
  ...toolProjects.map(({ slug, title, description }) => ({
    href: `/projects/${slug}`, id: slug, title, description, tool: true,
  })),
];

export const Route = createFileRoute("/projects/")({
  head: () => ({
    meta: [
      { title: "Projects — Thomas Valadez" },
      { name: "description", content: "Try Thomas Valadez’s interactive projects, from a Christmas ornament and a guitar songbook to visualizations of language and ideas." },
      { property: "og:title", content: "Projects — Thomas Valadez" },
      { property: "og:url", content: "https://th-m.dev/projects" },
    ],
    links: [{ rel: "canonical", href: "https://th-m.dev/projects" }],
  }),
  component: ProjectsPage,
});

function ProjectsPage() {
  return (
    <div className="projects-page">
      <header className="projects-index" id="project-index">
        <h1 className="eyebrow">Projects</h1>
        <nav aria-label="Jump to a project">
          {projects.map(({ id, title }, index) => (
            <a key={id} href={`#${id}`}>
              <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>{title}
            </a>
          ))}
        </nav>
      </header>
      {projects.map(({ href, id, title, description, tool }, index) => (
        <article key={href} id={id} data-tool={tool} aria-labelledby={`title-${id}`}>
          <header>
            <h2 id={`title-${id}`}><a href={href}>{title}</a></h2>
            {description && <p>{description}</p>}
            <a className="project-open" href={href} aria-label={`Open project — ${title}`}>
              Open project
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M3 10h14m-6-6 6 6-6 6" />
              </svg>
            </a>
          </header>
          <iframe name={`project-preview-${id}`} title={`${title} preview`} src={href} loading="lazy" allowFullScreen />
          {index > 0 && <a className="projects-return" href="#project-index">All projects ↑</a>}
        </article>
      ))}
    </div>
  );
}
