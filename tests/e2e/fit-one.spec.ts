import { expect, test, type Page } from "@playwright/test";

// A result of one node, as the Playground's `MATCH (c:Company {key: 'hooli'}) RETURN c`: in the simple shell it shows in
// the middle of the stage above the results drawer, folded or open, also after the drawer changes, and Fit brings it
// back there after the user moved away

async function settled(page: Page) {
  await page.waitForFunction(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    () => !!(window as any).__gu?.sigma && document.querySelector(".gu-graph")?.getAttribute("data-layout") === "done",
  );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Where the one node shows against the middle of what shows of the stage above the drawer, in pixels. */
const offset = (page: Page) =>
  page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { graph, sigma } = (window as any).__gu;
    const root = document.querySelector<HTMLElement>(".gu-graph")!;
    const stage = document.querySelector<HTMLElement>(".gu-graph-stage")!.getBoundingClientRect();
    const cover = parseFloat(root.style.getPropertyValue("--gu-graph-cover")) || 0;
    const id = graph.nodes()[0];
    const p = sigma.graphToViewport({ x: graph.getNodeAttribute(id, "x"), y: graph.getNodeAttribute(id, "y") });
    const visible = stage.height - cover;
    return { dx: Math.round(p.x - stage.width / 2), dy: Math.round(p.y - visible / 2), inside: p.y >= 0 && p.y <= visible, cover };
  });

/** Waits for the camera to stop, then checks the node is inside what shows and in its middle, within 3px. */
async function centred(page: Page, what: string) {
  await expect
    .poll(async () => {
      const o = await offset(page);
      return o.inside && Math.abs(o.dx) <= 3 && Math.abs(o.dy) <= 3;
    }, { message: what })
    .toBe(true);
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("one node shows in the middle above the drawer, folded and open, and Fit brings it back", async ({ page }) => {
  await page.goto("/?part=simple&run=1&one=1");
  await settled(page);
  await centred(page, "folded drawer");
  // The demo's own Results switch, in the top bar
  const results = page.getByRole("banner").getByRole("button", { name: "Results", exact: true });
  await results.click();
  await expect.poll(async () => (await offset(page)).cover).toBeGreaterThan(100);
  await centred(page, "open drawer");
  await results.click();
  await expect.poll(async () => (await offset(page)).cover).toBeLessThan(100);
  await centred(page, "folded again");
  // The user moves away; Fit brings the node back to the middle
  await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__gu.sigma.getCamera().setState({ x: 0.5, y: 4, ratio: 1, angle: 0 });
  });
  expect((await offset(page)).inside).toBe(false);
  await page.getByRole("button", { name: "Fit to view" }).click();
  await centred(page, "after Fit");
});

test("a run with the drawer open that then folds leaves the node in the middle", async ({ page }) => {
  // The drawer open at the start, as a previous result without a graph leaves it in the Playground
  await page.goto("/?part=simple&run=1&one=1&drawer=1");
  await settled(page);
  await centred(page, "open drawer");
  await page.getByRole("banner").getByRole("button", { name: "Results", exact: true }).click();
  await expect.poll(async () => (await offset(page)).cover).toBeLessThan(100);
  await centred(page, "folded after the run");
});

test("a phone tab's count is read as its name, a comma and the count with its unit", async ({ page }, info) => {
  test.skip(!info.project.name.startsWith("phone"), "the phone tabs");
  await page.goto("/?part=workbench&phonetabs=1&run=1");
  const table = page.getByRole("tablist", { name: "Views", exact: true }).getByRole("tab", { name: /^Table/ });
  await expect(table).toHaveAccessibleName("Table, 8 rows");
  await expect(table).toHaveText("Table 8");
});
