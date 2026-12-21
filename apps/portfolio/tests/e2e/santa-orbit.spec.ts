import { expect, test } from "@playwright/test";

test("Santa Orbit is a standalone project with an animated dial and assembly views", async ({ page }) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => {
    if (request.url().startsWith("http")) requests.push(request.url());
  });

  await page.goto("/projects/santa-orbit/");
  await expect(page.getByRole("heading", { name: "Santa Orbit" })).toBeVisible();
  await expect(page.locator("#stage")).toBeVisible();
  await expect.poll(() => page.locator("video").evaluate(video => video.currentTime)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Recesses" }).click();
  await expect(page.locator("#hint")).toContainText("8 diamond seats");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.locator("#hint")).toContainText("10 stars");
  await page.getByRole("button", { name: "Wiring" }).click();
  await expect(page.locator("#routeText")).toContainText("Speaker → SPK");
  expect(errors).toEqual([]);
  expect(requests).toEqual([page.url()]);
});
