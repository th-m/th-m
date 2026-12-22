import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mdx from "@mdx-js/rollup";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import type { PreviewServer, ViteDevServer } from "vite";
import { toolProjects } from "./src/tools/catalog.ts";

// Discover only published entry points. Keep the HTML (including embedded
// media) out of the gallery's JavaScript bundle.
const projectsRoot = fileURLToPath(new URL("./public/projects/", import.meta.url));
const projectPages = readdirSync(projectsRoot, { withFileTypes: true }).flatMap(entry => {
  if (entry.isDirectory() && existsSync(resolve(projectsRoot, entry.name, "index.html"))) {
    return [`/projects/${encodeURIComponent(entry.name)}/`];
  }
  return entry.isFile() && entry.name.endsWith(".html") && entry.name !== "index.html"
    ? [`/projects/${encodeURIComponent(entry.name)}`] : [];
}).sort();

// Serve the static directory index before TanStack's local SSR fallback.
function projectIndex(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((request, _response, next) => {
    const url = request.url ?? "";
    const path = url.split("?")[0];
    if (path.startsWith("/projects/")) {
      const directory = path.endsWith("/") ? path : `${path}/`;
      if (projectPages.includes(directory)) request.url = directory + "index.html" + url.slice(path.length);
    }
    next();
  });
}

function publishedPages() {
  const manifestPath = resolve(dirname(fileURLToPath(import.meta.url)), "public/_content/manifest.json");
  let slugs: string[] = [];
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      schemaVersion?: number;
      posts?: Array<{ slug?: string }>;
    };
    if (manifest.schemaVersion !== 3 || !Array.isArray(manifest.posts)) {
      throw new Error("Expected blog manifest schema version 3.");
    }
    slugs = manifest.posts.map((post) => {
      if (typeof post.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug)) {
        throw new Error(`Invalid published article slug: ${String(post.slug)}`);
      }
      return post.slug;
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  const music = resolve(dirname(fileURLToPath(import.meta.url)), "src/songs/music");
  const songs = readdirSync(music).filter((file) => file.endsWith(".ts")).map((file) => file.slice(0, -3));
  return [
    { path: "/", prerender: { enabled: true, outputPath: "/index.html" } },
    { path: "/ai-factory-motif", prerender: { enabled: true, outputPath: "/ai-factory-motif/index.html" } },
    { path: "/brand", prerender: { enabled: true, outputPath: "/brand/index.html" } },
    { path: "/design-system", prerender: { enabled: true, outputPath: "/design-system/index.html" } },
    { path: "/embedding-space", prerender: { enabled: true, outputPath: "/embedding-space/index.html" } },
    { path: "/llm-visualization", prerender: { enabled: true, outputPath: "/llm-visualization/index.html" } },
    { path: "/laws", prerender: { enabled: true, outputPath: "/laws/index.html" } },
    { path: "/login", prerender: { enabled: true, outputPath: "/login/index.html" } },
    { path: "/projects", prerender: { enabled: true, outputPath: "/projects/index.html" } },
    ...toolProjects.map(({ slug }) => ({
      path: `/projects/${slug}`,
      prerender: { enabled: true, outputPath: `/projects/${slug}/index.html` },
    })),
    { path: "/relationship-graph", prerender: { enabled: true, outputPath: "/relationship-graph/index.html" } },
    { path: "/resume", prerender: { enabled: true, outputPath: "/resume/index.html" } },
    { path: "/songs", prerender: { enabled: true, outputPath: "/songs/index.html" } },
    ...songs.map((slug) => ({
      path: `/songs/${slug}`,
      prerender: { enabled: true, outputPath: `/songs/${slug}/index.html` },
    })),
    { path: "/writing", prerender: { enabled: true, outputPath: "/writing/index.html" } },
    ...slugs.map((slug) => ({
      path: `/writing/${slug}`,
      prerender: { enabled: true, outputPath: `/writing/${slug}/index.html` },
    })),
  ];
}

export default defineConfig(({ mode }) => {
  const mdxPlugin = { enforce: "pre" as const, ...mdx({ remarkPlugins: [remarkGfm], rehypePlugins: [rehypeSlug] }) };
  const reactPlugin = react({ include: /\.(?:js|jsx|mdx|ts|tsx)$/ });
  return {
    define: { __PROJECT_PAGES__: JSON.stringify(projectPages) },
    resolve: {
      tsconfigPaths: true,
      dedupe: ["react", "react-dom", "three"],
    },
    plugins: mode === "test" ? [tailwindcss(), mdxPlugin, reactPlugin] : [
      { name: "static-project-index", configureServer: projectIndex, configurePreviewServer: projectIndex },
      tailwindcss(),
      mdxPlugin,
      tanstackStart({
        spa: {
          enabled: true,
          maskPath: "/spa-shell",
          prerender: {
            outputPath: "/_shell.html",
            crawlLinks: false,
            retryCount: 2,
          },
        },
        prerender: {
          enabled: true,
          autoSubfolderIndex: true,
          autoStaticPathsDiscovery: false,
          crawlLinks: false,
          retryCount: 2,
          retryDelay: 250,
          // Low concurrency keeps the local preview-server fetches from racing
          // (transient failures would silently drop a page, since this
          // tanstack-start version's prerender retry is a no-op).
          concurrency: 1,
          failOnError: true,
        },
        pages: publishedPages(),
      }),
      reactPlugin,
    ],
    build: {
      target: "es2022",
      sourcemap: true,
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: "@th-m/testing/vitest-setup",
      css: true,
      include: ["tests/**/*.test.{ts,tsx}"],
    },
  };
});
