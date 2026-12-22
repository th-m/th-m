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
    const article = page.getByRole("article", { name: title });
    await expect(article).toBeInViewport();
    const frame = article.frameLocator("iframe");
    await expect(frame.locator(".site-preview " + target).first()).toBeVisible({ timeout: 20000 });
    await article.getByRole("link", { name: "All projects" }).click();
    await expect(index).toBeInViewport();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
