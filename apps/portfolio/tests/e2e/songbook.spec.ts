import { expect, test } from "@playwright/test";

test("the songbook opens all five views and preserves one visible player", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  // The third-party player's availability is checked separately on the published site.
  await page.route("https://www.youtube-nocookie.com/embed/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>Reference recording</p>" }));
  await page.goto("/songs");
  const catalog = page.locator(".sb-catalog li a");
  await expect(catalog).toHaveCount(12);
  const paths = await catalog.evaluateAll((links) => links.map((link) => link.getAttribute("href")!));
  for (const path of paths) {
    await test.step(path, async () => {
      await page.goto(path);
      const tab = (name: string) => page.getByRole("tab", { name, exact: true });
      const panel = page.getByRole("tabpanel");
      await expect(tab("Chords")).toHaveAttribute("aria-selected", "true");
      await expect(panel.locator(".sb-line b").first()).toBeVisible();
      await expect(panel.locator("iframe")).toHaveCount(0);
      const gaps = await panel.locator(".sb-columns > div > section + section").evaluateAll((sections) =>
        sections.map((section) => section.getBoundingClientRect().top - section.previousElementSibling!.getBoundingClientRect().bottom));
      expect(Math.max(...gaps)).toBeLessThan(32);
      expect(Math.min(...gaps)).toBeGreaterThan(0);
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1);
      await tab("Listen").click();
      const player = panel.locator("iframe");
      await expect(player).toBeVisible();
      const original = await player.elementHandle();

      for (const name of ["Chords", "Rhythm", "Guitar Tab", "Sheet Music"]) {
        await tab(name).click();
        await expect(panel).toHaveAccessibleName(name);
        await expect(panel.locator(".sb-paper")).toHaveCSS("color-scheme", "dark");
        await expect(player).toHaveCount(1);
        expect(await player.evaluate((node, initial) => node === initial, original)).toBe(true);
        await expect(player).toBeInViewport();
        await expect(page.getByRole("button", { name: "Print " + name })).toBeEnabled();
        if (name === "Sheet Music") await expect(panel.locator(".sb-staff svg").first()).toBeVisible();
        if (name === "Guitar Tab") await expect(panel.locator("pre").first()).toBeVisible();
        if (name === "Rhythm") await expect(panel.locator(".sb-patterns svg").first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        if (testInfo.project.name === "desktop" && (name === "Chords" || name === "Rhythm")) {
          await page.emulateMedia({ media: "print" });
          await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
          await expect(panel.locator(".sb-paper")).toHaveCSS("background-color", "rgb(255, 255, 255)");
          await expect(player).toBeHidden();
          await expect(page.locator(".sb-controls")).toBeHidden();
          await expect(page.locator(".sb-paper footer")).toBeHidden();
          const pdf = await page.pdf({ preferCSSPageSize: true });
          expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g), path + " " + name).toHaveLength(1);
          await page.emulateMedia({ media: "screen" });
        }
      }
      await page.getByRole("button", { name: "Close player and stop playback" }).click();
      await expect(player).toHaveCount(0);
    });
  }
});

test("tab keys and changing songs reset the player correctly", async ({ page }) => {
  await page.route("https://www.youtube-nocookie.com/embed/**", (route) => route.fulfill({ body: "" }));
  await page.goto("/songs/hallelujah");
  await page.getByRole("tab", { name: "Chords" }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Listen" })).toBeFocused();
  await expect(page.locator(".sb-player iframe")).toBeVisible();
  await page.getByRole("tab", { name: "Listen" }).press("End");
  await expect(page.getByRole("tab", { name: "Sheet Music" })).toBeFocused();
  await page.getByRole("link", { name: /^Next song/ }).click();
  await expect(page).toHaveURL(/\/songs\/i-stand-all-amazed\/?$/);
  await expect(page.getByRole("tab", { name: "Chords" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".sb-player iframe")).toHaveCount(0);
});
