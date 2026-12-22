import { expect, test } from "@playwright/test";

test("navigate to Projects, interact with the ornament and open its standalone page", async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  const projects = page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Projects" });
  const tools = page.getByRole("button", { name: "Open tool drawer", includeHidden: true });
  await expect(tools).toHaveCount(0);
  await projects.click();
  await expect(projects).toHaveAttribute("aria-current", "page");
  await expect(tools).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  const orbit = page.getByRole("article", { name: "Santa Orbit" });
  const preview = orbit.frameLocator("iframe");
  const back = preview.getByRole("button", { name: "Back", exact: true });
  await back.click();
  await expect(back).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/\/projects\/?$/);
  await orbit.getByRole("link", { name: /Open project/ }).click();
  await expect(page).toHaveURL(/\/projects\/santa-orbit\/$/);
  await expect(page.locator("#stage")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the Projects index links to each live preview and its full-page view", async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/projects");
  const index = page.getByRole("navigation", { name: "Jump to a project" });
  const previews = await page.locator(".projects-page article").evaluateAll(articles =>
    articles.map(article => {
      const frame = article.querySelector("iframe")!;
      return {
        title: article.querySelector("h2")!.textContent,
        name: frame.title,
        src: frame.src,
        href: article.querySelector<HTMLAnchorElement>(".project-open")!.href,
        jump: document.querySelector(`.projects-index a[href="#${article.id}"]`) !== null,
      };
    }),
  );
  for (const project of previews) {
    expect(project.name).toBe(project.title + " preview");
    expect(project.src).toBe(project.href);
    expect(project.jump).toBe(true);
  }
  for (const [title, target] of [
    ["Relationship Graph", ".graph-canvas-surface canvas"],
    ["Language Model", ".nnv-workbench__nav"],
    ["Embedding Space", ".embedding-space__map"],
    ["Songbook", ".sb-catalog li a"],
  ]) {
    await index.getByRole("link", { name: title, exact: true }).click();
    const article = page.getByRole("article", { name: title, exact: true });
    await expect(article).toBeInViewport();
    const frame = article.frameLocator("iframe");
    await expect(frame.locator(".site-preview " + target).first()).toBeVisible({ timeout: 20000 });
    await article.getByRole("link", { name: "All projects" }).click();
    await expect(index).toBeInViewport();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("Projects exposes each article explorer as an interactive standalone tool", async ({ page }) => {
  test.slow();
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const tools = [
    ["Embedding Explorer", "embedding-explorer"],
    ["Semantic Composition", "semantic-composition"],
    ["LLM Explorer", "llm-explorer"],
    ["Relationship Graph Explorer", "relationship-graph-explorer"],
    ["Set Atlas", "set-atlas"],
  ] as const;
  await page.goto("/projects", { waitUntil: "domcontentloaded" });
  const index = page.getByRole("navigation", { name: "Jump to a project" });
  for (const [title, slug] of tools) {
    const article = page.getByRole("article", { name: title, exact: true });
    const jump = index.getByRole("link", { name: title, exact: true });
    const open = article.getByRole("link", { name: `Open project — ${title}`, exact: true });
    await expect(jump).toBeVisible();
    await expect(jump).toHaveAttribute("href", `#${slug}`);
    await expect(article).toHaveAttribute("id", slug);
    await expect(open).toHaveAttribute("href", `/projects/${slug}`);
    await expect(article.getByTitle(`${title} preview`, { exact: true })).toHaveAttribute("src", `/projects/${slug}`);
  }

  // Visit one tool at a time so the WebGL previews don't compete for resources.
  await page.goto("/projects/embedding-explorer");
  await page.getByRole("searchbox", { name: "Search embedding entries" }).fill("king");
  await page.getByRole("button", { name: /^king\b/i }).click();
  await expect(page.getByRole("list", { name: "Nearest neighbors to king" })).toBeVisible();

  await page.goto("/projects/semantic-composition");
  await page.getByRole("combobox", { name: "Composition term 3" }).selectOption("knowledge");
  await expect(page.getByLabel("Combined embedding result")).toContainText("philosopher-king");

  await page.goto("/projects/llm-explorer");
  const controls = page.locator(".gen-transport");
  await expect(controls).toBeVisible();
  expect(await controls.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole("navigation", { name: "LLM learning experience" }).getByRole("button", { name: "Decode" }).click();
  await expect(page.getByRole("group", { name: "Decoding strategy" })).toBeVisible();

  await page.goto("/projects/relationship-graph-explorer");
  await page.getByRole("button", { name: "Select Temperature is 85°F" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Temperature is 85°F" })).toBeVisible();

  await page.goto("/projects/set-atlas");
  await page.getByLabel("Choose a TypeScript snippet").selectOption({ label: "TypeScript is set theory" });
  await expect(page.getByRole("figure", { name: "TypeScript is set theory" })).toBeVisible();
  expect(errors).toEqual([]);
});
