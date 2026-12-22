# Thomas Valadez

## Purpose

This TanStack Start app publishes the personal portfolio and integrated writing
routes: Thomas Valadez's profile, essays, public artifacts, design references,
and the THOM brand experience. Local operating commands live in
[AGENTS.md](AGENTS.md).

## Boundaries

Portfolio owns site routes, content staging, and local delivery artifacts.
Blog sources belong to `blogs`; shared brand geometry and UI belong to their
libraries. This app composes public exports and does not own tool runtimes.

## Ontology

The portfolio app owns the public route shell, generated public brand assets,
portfolio-specific documentation, and visual evidence. Reusable THOM geometry
and animation components are owned by `@th-m/thom-brand`. Published blog
content remains owned by `libs/blogs` and is staged as an immutable build input.
Brand source is implementation; generated files are reproducible artifacts;
audit captures are evidence rather than runtime authority.

## Key Terms

- **Portfolio:** the independently publishable personal profile site.
- **Prerendered route:** build-time HTML that hydrates into the shared React
  application.
- **SPA shell:** the client-rendered fallback for routes without generated HTML.
- **Writing route:** hydrated React compiled from an explicitly published
  canonical `article.mdx` artifact.
- **Brand source:** typed geometry, rendering, and calibration inputs.
- **Generated brand asset:** an SVG, PNG, or data file derived from brand source.
- **Brand audit:** an explicit visual verification workflow outside the unit
  test gate.

## Routing and Publication

- `/` renders the minimal THOM mark and writings index.
- `/projects` pairs interactive previews with links to the full projects.
- `/projects/:slug` gives each article explorer a standalone page. The gallery,
  article tool registry, and static build share [the explorer catalog](src/tools/catalog.ts).
- `/brand` renders the full THOM brand, portfolio, reference experience, and
  canonical color system.
- `/design-system` provides a direct route to the same shared color-system
  presentation.
- `/embedding-space` demonstrates the reusable embedding atlas and deterministic
  training lab from `@th-m/embedding-space`.
- `/llm-visualization` demonstrates the reusable decoder-only inference trace
  and deterministic transformer lab from `@th-m/llm-visualization`.
- `/relationship-graph` hosts the full proposition graph authoring editor
  (claims as circles, relationships as cards, themed reagraph WebGL canvas,
  PNG and JSON export) from `@th-m/graph-visualization`.
- `/laws` hosts the complete filterable principles catalog; the home page
  carries a curated introduction to it.
- `/writing` lists published articles.
- `/writing/:slug` renders the article's generated MDX module with the shared
  prose component vocabulary and its typed article-asset registry.
  Inline `ToolLink` buttons open explorers alongside the prose. The article
  route owns the tool drawer so it closes when the reader leaves that article.
- `/_shell.html` is a Netlify fallback artifact, not a navigable content page.

The shared header links to Writings, Projects, and Songs. The THOM mark
opens `/brand` from the home page and returns home elsewhere. A global **floating dock** (an
Aceternity-style icon dock composed from `@th-m/ui`) sits in the footer so it
never obscures page content: it exposes icon buttons for LinkedIn, GitHub, X,
and email (`thomvaladez@gmail.com`). The
contextual-component decision rules for article pages — tooltip vs. hover card
vs. card vs. modal vs. drawer — live in
[writing-component-conventions.md](docs/writing-component-conventions.md).

`portfolio:publish` generates brand assets, stages the public blog artifact,
typechecks the route tree, builds `dist/client`, and verifies every manifest
entry has corresponding static HTML, raw MDX, and serialized asset metadata.
Outlines, notes, and research are never staged into this app. Article MDX and
its root and article-local `components/` TS/TSX/CSS modules are compiled from the
generated
`src/generated/blog-pages/` tree that `prepare:content` rebuilds from
`libs/blogs/dist`, preserving module paths; compile modules (including the entire
local `components/` folder) are excluded from public `_content`, while
the frontmatter-free canonical MDX remains available beside the HTML.

I am interested in how software systems become understandable enough to change.

Most of the engineering questions I return to live between product intent and system design: What is the real shape of the domain? Which boundaries are durable, and which ones are just artifacts of the current implementation?

Where is complexity collecting? What would make the next change easier without over-designing for an imagined future?

## Workspace Tools

The layered topology and TypeScript set atlas are independently owned local
tools. See [`tools/topology`](../../tools/topology/README.md) and
[`tools/set-theory`](../../tools/set-theory/README.md) for their authoring,
generation, and verification commands. The proposition graph's interactive
editor and explorer are published through this app (the `/relationship-graph`
route and the TOOLS drawer) via `@th-m/graph-visualization`; the set atlas
explorer is published through the TOOLS drawer via
`@th-m/set-theory-visualization`. Blog figures render dynamically as React
components rather than checked-in assets.

## Concepts Worth Knowing

### Software Design

- **[SOLID and dependency direction](https://www.digitalocean.com/community/conceptual-articles/s-o-l-i-d-the-first-five-principles-of-object-oriented-design):** vocabulary for responsibility boundaries, extension, substitutability, interface size, and dependency inversion.
- **[Tracer bullets, DRY, and orthogonality](https://pragprog.com/titles/tpp20/the-pragmatic-programmer-20th-anniversary-edition/):** ideas from *The Pragmatic Programmer* for learning through running systems, avoiding duplicated knowledge, and keeping decisions independently changeable.
- **[Deep modules and information hiding](https://web.stanford.edu/~ouster/cgi-bin/book.php):** Ousterhout's frame for reducing cognitive load: simple interfaces that hide meaningful complexity.
- **[Bounded contexts](https://martinfowler.com/bliki/BoundedContext.html):** service boundaries should follow domain language, ownership, and model boundaries rather than architecture fashion.
- **[Martin Fowler's Bliki](https://martinfowler.com/bliki/):** field notes on architecture, refactoring, delivery, and the language engineers use to reason about change.
- **[Refactoring.Guru](https://refactoring.guru/):** a practical catalog of refactoring techniques, code smells, and design patterns.
- **[Famous laws of software development](https://www.timsommer.be/famous-laws-of-software-development/):** a compact index of named heuristics like Brooks's Law, Hofstadter's Law, Conway's Law, Postel's Law, and Knuth's optimization principle.
- **[AI-ready codebases](https://wearehypercube.com/ready-for-ai-preparing-your-codebase-for-assistants/):** strong names, local context, types, tests, and explicit boundaries make code easier for people and tools to navigate.

### Delivery, Operations, and Security

- **[DORA delivery metrics](https://dora.dev/guides/dora-metrics/):** a way to inspect delivery as a system of throughput and instability, not just output.
- **[Chaos engineering and resilience](https://cloud.google.com/blog/products/devops-sre/getting-started-with-chaos-engineering):** controlled failure experiments test whether systems behave the way teams believe they do.
- **[The Twelve-Factor App](https://12factor.net/):** deployment and configuration principles for portable, service-oriented applications.
- **[OWASP Cheat Sheet Series](https://owasp.org/www-project-cheat-sheets/):** practical security reference material for common application design and implementation decisions.

### Product, UX, and Semantics

- **[Laws of UX](https://lawsofux.com/):** a compact map of psychology, perception, cognitive load, and interaction patterns that shape how interfaces feel.
- **[Atomic Design](https://atomicdesign.bradfrost.com/table-of-contents/):** a way to think about interfaces as nested systems, from small reusable parts to full product screens.
- **[Good Services](https://good.services/15-principles-of-good-service-design):** service-design principles for making products work across discovery, expectations, handoffs, decisions, support, and real user outcomes. ([🔗 scale](https://good.services/the-good-services-scale))
- **[Schema.org](https://schema.org/):** a shared vocabulary for structured data that makes entities, relationships, and actions easier for systems to understand.

## Books and Operating Models

- **[The 4 Disciplines of Execution](https://www.franklincovey.com/books/the-4-disciplines-of-execution/):** focus, lead measures, scoreboards, and accountability rhythms for making important work survive daily urgency.
- **[Shape Up](https://basecamp.com/shapeup):** project shaping as a discipline: use time constraints as planning inputs, make bets, write pitches, and explore solutions through breadboards and rough wireframes.
- **[Atomic Habits](https://jamesclear.com/atomic-habits):** small systems, environment design, and identity-based habits as a way to make change compound.
- **[Multipliers](https://thewisemangroup.com/books/multipliers/):** leadership as the practice of increasing the intelligence, ownership, and capacity of the people around you.
- **[The Infinite Game](https://simonsinek.com/books/the-infinite-game/):** long-horizon thinking, durable purpose, and playing to keep improving rather than simply to win the current round.

## Current Focus

Most current side-project energy is going into [soundsculpt.app](https://soundsculpt.app): exploring AI-assisted audio generation, creative tooling, and product workflows around prompt-driven media.

## Public Artifacts

Some are old, some are unfinished 😅. Most moonlight work goes to [soundsculpt.app](https://soundsculpt.app), and my day job gets my daylight work.

- **[firebase-typed](https://github.com/th-m/firebase-typed):** TypeScript utility layer that adds type inference and safer ergonomics to Firebase realtime database access.
- **[fullstack-code-gen](https://github.com/th-m/fullstack-code-gen):** Proto-driven generation pipeline for Go, GraphQL, OpenAPI, TypeScript, Dockerized generators, migrations, and typed database access.
- **[gambit](https://github.com/th-m/gambit):** Realtime multiplayer game architecture with React Router, TypeScript, Supabase, Netlify, database migrations, and test coverage.
- **[platonic-values](https://github.com/th-m/platonic-values):** An exploration of which values or "commodities" are fundamental: how virtues, principles, and character qualities might compose into an ontological map.
