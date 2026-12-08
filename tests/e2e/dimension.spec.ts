import { expect, test, type Page } from "@playwright/test";
import { sampleResult } from "../../src/sample/index.js";

// ?dimension= puts the app's graph on GraphStage, with the 2D | 2.5D | 3D switch in its tools
const stage = (params: string, theme = "dark") => `/?part=graph&theme=${theme}&${params}`;

/** Wait until the 2D view is up, its layout has stopped and the camera is still. */
async function settled2d(page: Page) {
  await page.waitForFunction(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return !!(window as any).__gu?.sigma && document.querySelector(".gu-graph")?.getAttribute("data-layout") === "done";
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.evaluate(() => (window as any).__gu.settled());
  await page.evaluate(() => document.fonts.ready);
}

const settled3d = (page: Page) => expect(page.locator(".gu-graph3d")).toHaveAttribute("data-layout", "done", { timeout: 15_000 });

test("a node type hidden in 3D goes behind the rest, and auto says what it hid", async ({ page }) => {
  const cities = sampleResult().nodes.filter((n) => n.labels[0] === "City").map((n) => n.id);
  expect(cities.length).toBeGreaterThan(0);
  await page.goto(stage("dimension=3d&layout=classic"));
  await settled3d(page);
  await page.getByRole("button", { name: "Hide: off" }).click();
  await page.getByRole("menuitem", { name: "City" }).click();
  await expect(page.getByRole("button", { name: "Hide: City" })).toBeVisible();
  await settled3d(page);
  // The camera looks along -z: every City node lies further along it than every other node
  await expect
    .poll(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const positions: [string, number[]][] = await page.evaluate(() => [...(window as any).__gu.three.positions()]);
      const z = (inside: boolean) => positions.filter(([id]) => cities.includes(id) === inside).map(([, p]) => p[2]);
      return Math.max(...z(true)) < Math.min(...z(false));
    })
    .toBe(true);
  await page.getByRole("button", { name: "Hide: City" }).click();
  await page.getByRole("menuitem", { name: /^auto/ }).click();
  await expect(page.getByRole("button", { name: /^Hide: auto, / })).toBeVisible();
});

test("2.5D starts from auto, which hides a type on the sample", async ({ page }) => {
  await page.goto(stage("dimension=2.5d&layout=classic"));
  await settled2d(page);
  await expect(page.getByRole("button", { name: /^Hide: auto, / })).toBeVisible();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const lowered = await page.evaluate(() => (window as any).__gu.graph.filterEdges((_: string, a: { background?: boolean }) => a.background === true).length);
  expect(lowered).toBeGreaterThan(0);
});

for (const theme of ["dark", "light"]) {
  test(`the switch and the hide control, ${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme as "dark" | "light", reducedMotion: "reduce" });
    await page.goto(stage("dimension=2.5d&layout=classic", theme));
    await settled2d(page);
    await expect(page.getByRole("button", { name: /^Hide: auto, / })).toBeVisible();
    await expect(page.locator(".gu-graph-tools")).toHaveScreenshot(`dimension-switch-${theme}-${info.project.name}.png`);
  });
}
