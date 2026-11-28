import { test, expect } from "@playwright/test";

test("published subpath loads the solver, source viewer, and CI-supplied repository link", async ({
  page,
}, testInfo) => {
  const base = process.env.DOCS_BASE;
  const repository = process.env.VITE_REPO_URL;
  if (!base || !repository)
    throw new Error("Set DOCS_BASE and VITE_REPO_URL to test a Pages build.");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400)
      errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(base);
  await expect(page.getByTestId("world-count")).toHaveText("18", {
    timeout: 15_000,
  });
  await expect(
    page.locator(".sidebar").getByRole("link", { name: "GitHub", exact: true }),
  ).toHaveAttribute("href", repository);
  await expect(
    page.locator(".sidebar").getByRole("link", { name: "GitHub", exact: true }),
  ).toHaveAttribute("target", "_blank");
  await page
    .locator(".sidebar")
    .screenshot({ path: testInfo.outputPath("sidebar-desktop.png") });
  await page.getByRole("tab", { name: "React + Dragology" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("dragologyOnDrag");
  await page.getByRole("link", { name: /Voice-leading workbench/ }).click();
  await expect(page.getByTestId("world-count")).toHaveText("114", {
    timeout: 15_000,
  });
  await page.getByRole("link", { name: /Studio schedule/ }).click();
  await expect(page.getByTestId("schedule-stage")).toHaveAttribute(
    "aria-busy",
    "false",
    { timeout: 25_000 },
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.locator(".sidebar").getByRole("link", { name: "GitHub", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page
    .locator(".sidebar")
    .screenshot({ path: testInfo.outputPath("sidebar-mobile.png") });
  expect(errors).toEqual([]);
});
