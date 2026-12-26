import { readdir } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import type { BlogManifest } from "@th-m/blogs/publish";
import { toolProjects } from "../src/tools/catalog";

const projectRoot = resolve(import.meta.dir, "..");
const clientRoot = resolve(projectRoot, "dist/client");

function publicFile(relativePath: string): string {
  const candidate = resolve(clientRoot, relativePath);
  const resolved = relative(clientRoot, candidate);
  if (resolved === ".." || resolved.startsWith(`..${sep}`)) {
    throw new Error(`Static build path escapes dist/client: ${relativePath}`);
  }
  return candidate;
}

async function requireFile(relativePath: string): Promise<Bun.BunFile> {
  const file = Bun.file(publicFile(relativePath));
  if (!(await file.exists())) throw new Error(`Static build is missing ${relativePath}.`);
  return file;
}

async function requireHtml(relativePath: string, marker: string): Promise<void> {
  const html = await (await requireFile(relativePath)).text();
  if (!html.startsWith("<!DOCTYPE html>")) throw new Error(`${relativePath} is not an HTML document.`);
  if (!html.includes(marker)) throw new Error(`${relativePath} does not contain its expected route content.`);
}

await requireHtml("index.html", "Writings");
await requireHtml("brand/index.html", "Measured to stay itself at every scale.");
await requireHtml("embedding-space/index.html", "Meaning has neighborhoods, not addresses.");
await requireHtml("llm-visualization/index.html", "Inside a language model");
await requireHtml("laws/index.html", "Laws for making systems legible.");
await requireHtml("resume/index.html", "Architecture is useful when it changes what a team can do.");
const gallery = await (await requireFile("projects/index.html")).text();
const toolPaths = toolProjects.map(({ slug }) => `/projects/${slug}`);
for (const href of ["/projects/santa-orbit/", "/projects/sugar-plum/", "/songs", "/embedding-space", "/llm-visualization", "/relationship-graph", ...toolPaths]) {
  if (!gallery.includes(`src="${href}"`) || !gallery.includes(`href="${href}"`)) {
    throw new Error(`Missing preview or direct link for ${href}`);
  }
}
for (const { slug, title } of toolProjects) {
  await requireHtml(`projects/${slug}/index.html`, `<h1>${title}</h1>`);
}
await requireHtml("projects/santa-orbit/index.html", "<h1>Santa Orbit</h1>");
await requireHtml("projects/sugar-plum/index.html", "<h1>Sugar Plum</h1>");
const orbitFiles = await readdir(publicFile("projects/santa-orbit"));
if (orbitFiles.length !== 1 || orbitFiles[0] !== "index.html" || (await readdir(clientRoot)).includes("project-assets")) {
  throw new Error("Only the standalone Santa Orbit page belongs in the static site.");
}
await requireHtml("writing/index.html", "Ideas with enough structure to navigate.");
await requireHtml("_shell.html", "__TSR");
await requireHtml("songs/index.html", "Songbook");
for (const file of await readdir(resolve(projectRoot, "src/songs/music"))) {
  if (!file.endsWith(".ts")) continue;
  const slug = file.slice(0, -3);
  await requireHtml(`songs/${slug}/index.html`, `data-song="${slug}"`);
}

const manifest = await (await requireFile("_content/manifest.json")).json() as BlogManifest;
if (manifest.schemaVersion !== 3 || !Array.isArray(manifest.posts)) {
  throw new Error("Staged blog manifest must use schema version 3.");
}

for (const post of manifest.posts) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug)) {
    throw new Error(`Static build contains an invalid article slug: ${post.slug}`);
  }
  if (post.articlePath !== `posts/${post.slug}/article.mdx`) {
    throw new Error(`${post.slug} does not expose its canonical raw MDX path.`);
  }
  if (post.assetRegistryPath !== `posts/${post.slug}/assets.json`) {
    throw new Error(`${post.slug} does not expose its serialized asset registry.`);
  }
  await requireHtml(`writing/${post.slug}/index.html`, "article-page");
  const article = await (await requireFile(`_content/${post.articlePath}`)).text();
  if (article.startsWith("---")) throw new Error(`${post.articlePath} must omit private publication frontmatter.`);
  if (!article.startsWith(`# ${post.title}\n`)) throw new Error(`${post.articlePath} must begin with its canonical H1.`);
  const assets = await (await requireFile(`_content/${post.assetRegistryPath}`)).json() as unknown;
  if (!assets || typeof assets !== "object" || Array.isArray(assets)) {
    throw new Error(`${post.assetRegistryPath} must contain a serialized asset registry.`);
  }
  const publicEntries = await readdir(publicFile(`_content/posts/${post.slug}`));
  if (publicEntries.some((name) => name === "components" || /\.(ts|tsx|css)$/.test(name))) {
    throw new Error(`${post.slug} exposes article compile sources.`);
  }
}

console.log(`Verified static portfolio shell and ${manifest.posts.length} published article route${manifest.posts.length === 1 ? "" : "s"}.`);
