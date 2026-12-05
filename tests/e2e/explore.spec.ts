import { expect, test } from "@playwright/test";
import { LAYOUT_CAP_MS } from "../../src/graph/layout.js";

// A layout ends by the time limit at the latest, and a slow machine may use all of it
const LAYOUT_WAIT = LAYOUT_CAP_MS + 10_000;
// A test waits for four layouts at most
test.describe.configure({ timeout: 4 * LAYOUT_WAIT });

// ?part=explore: a dataset and a layout picked from the toolbar lay the graph out, with kosmeo, without falling back

test("a picked dataset and layout lay out with kosmeo, and the URL keeps them", async ({ page }) => {
  await page.goto("/?part=explore&theme=dark");
  const numbers = page.locator(".demo-explore-numbers");
  await expect(numbers).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });

  await page.getByRole("button", { name: /^Graph:/ }).click();
  await page.getByRole("menuitem", { name: "Folders: grafeo crates" }).click();
  await expect(numbers).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });

  // The probe of kosmeo's presets has ended: an item a build lacks is marked by now
  await expect(page.getByRole("toolbar", { name: "Explore" })).toHaveAttribute("data-probed", "");
  await page.getByRole("button", { name: /^Layout:/ }).click();
  await expect(page.getByRole("menuitem", { name: "radial" })).not.toHaveAttribute("aria-disabled");
  await page.getByRole("menuitem", { name: "radial" }).click();

  await expect(numbers).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });
  await expect(numbers).not.toHaveAttribute("data-fell-back");
  await expect(numbers).toContainText("kosmeo radial");
  await expect(numbers).toContainText(/Backend\s*wasm/);
  await expect(page.locator(".gu-graph")).toHaveAttribute("data-layout", "done");
  const search = new URL(page.url()).searchParams;
  expect(search.get("graph")).toBe("folders-grafeo-crates");
  expect(search.get("layout")).toBe("radial");

  // The bookmarked view opens as it was
  await page.reload();
  await expect(page.getByRole("button", { name: "Layout: radial" })).toBeVisible();
  await expect(numbers).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });
  await expect(numbers).toContainText("kosmeo radial");
});

test("the kosmeo preset, kosmeo's own default, lays the graph out without a fallback", async ({ page }) => {
  await page.goto("/?part=explore&theme=dark&graph=sample&layout=kosmeo");
  const numbers = page.locator(".demo-explore-numbers");
  await expect(numbers).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });
  await expect(numbers).not.toHaveAttribute("data-fell-back");
  await expect(numbers).toContainText("kosmeo kosmeo");
  await expect(page.locator(".gu-graph")).toHaveAttribute("data-layout", "done");
});

test("an option kosmeo refuses still draws the graph, and the numbers say why", async ({ page }) => {
  // hide and focus are refused until kosmeo builds them; once built, they lay out with kosmeo and nothing falls back
  await page.goto("/?part=explore&theme=dark&graph=sample&layout=focus&hide=auto");
  const numbers = page.locator(".demo-explore-numbers");
  await expect(numbers).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });
  await expect(page.locator(".gu-graph")).toHaveAttribute("data-layout", "done");
  if ((await numbers.getAttribute("data-fell-back")) !== null) {
    await expect(numbers).toContainText(/Fell back\s*\S+/);
    await expect(numbers).toContainText(/Engine\s*the fallback/);
  } else {
    await expect(numbers).toContainText("kosmeo focus");
  }
});

test("hide auto on classic draws kosmeo's lower layer, with fewer crossings on top", async ({ page }) => {
  await page.goto("/?part=explore&theme=dark&graph=sample&layout=classic&hide=auto");
  const numbers = page.locator(".demo-explore-numbers");
  await expect(numbers).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });
  await expect(numbers).not.toHaveAttribute("data-fell-back");
  await expect(numbers).toContainText(/Lower layer\s*\S+: \d+ nodes, \d+ edges/);
  const text = await numbers.innerText();
  const all = Number(/Crossings\s+(\d+)/.exec(text)![1]);
  const visible = Number(/Visible crossings\s+(\d+)/.exec(text)![1]);
  expect(visible).toBeLessThan(all);
  // kosmeo's cold relayout of the visible part wins on the sample: about 3 crossings on top in a desktop's frame, a
  // few more in a phone's, against some 45 in all
  expect(visible).toBeLessThanOrEqual(all / 5);
  // kosmeo says which won: the relayout (the desktop's frame) or the full layout kept still (the phone's)
  await expect(numbers).toContainText(/Chosen\s*.*hide: (relaid out|kept still)/);
});

// kosmeo's warm start for a new hidden type: the visible nodes stay exactly where they were on the presets that take no
// previous positions (kosmeo below 1,000 nodes, tree), and move 1.5 edge lengths (55 px) at most on average on classic
for (const [layout, meanMax] of [["kosmeo", 0], ["tree", 0], ["classic", 1.5 * 55]] as const) {
  test(`hiding a type on an open ${layout} view keeps the visible nodes${meanMax ? " within 1.5 edge lengths" : " in place"}`, async ({ page }) => {
    await page.goto(`/?part=explore&theme=dark&graph=sample&layout=${layout}&dimension=2.5d&hide=off`);
    const numbers = page.locator(".demo-explore-numbers");
    await expect(numbers).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });
    type Gu = { graph: { mapNodes<T>(fn: (id: string, a: { x: number; y: number; background?: boolean }) => T): T[] } };
    const at = () => page.evaluate(() => (window as unknown as { __gu: Gu }).__gu.graph.mapNodes((id, a) => [id, a.x, a.y, a.background === true] as const));
    const before = new Map((await at()).map(([id, x, y]) => [id, [x, y]]));

    await page.getByRole("button", { name: /^Hide:/ }).click();
    await page.getByRole("menuitem", { name: "City", exact: true }).click();
    await expect(numbers).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });
    await expect(numbers).not.toHaveAttribute("data-fell-back");
    await expect(numbers).toContainText(`kosmeo ${layout}`);
    await expect(numbers).toContainText(/Lower layer\s*City: 6 nodes/);

    const after = await at();
    const moves = after.filter(([, , , low]) => !low).map(([id, x, y]) => Math.hypot(x - before.get(id)![0], y - before.get(id)![1]));
    const mean = moves.reduce((a, b) => a + b, 0) / moves.length;
    if (meanMax === 0) expect(Math.max(...moves)).toBeLessThan(0.01);
    else expect(mean).toBeLessThanOrEqual(meanMax);
  });
}

// Above 20,000 edges the density hides the edges on move, a Sigma setting whose change clears Sigma's indices until it
// draws again: the density's own writes come before it, where they threw "node can't be repaint" on every 9,001-node view
test("the density draws a 9,001-node graph without an error: faint edges, small nodes, edges hidden on move", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?part=explore&theme=dark&graph=communities-9001-36004&layout=classic&dimension=2d");
  await expect(page.locator(".demo-explore-numbers")).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });
  // The measure runs once the drawing has been still for a moment
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await expect.poll(() => page.evaluate(() => (window as any).__gu.drawing().edgesOnMove), { timeout: 10_000 }).toBe("hidden");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const drawing = await page.evaluate(() => (window as any).__gu.drawing());
  expect(drawing.edgeAlpha).toBeLessThan(0.2);
  expect(drawing.nodeScale).toBeLessThan(1);
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

// springs, focus and grouped are layout names like the other nine: from 1,000 nodes too, where focus lays out in one
// step (no progress frames), in every dimension, without a fallback
for (const layout of ["springs", "focus", "grouped"]) {
  for (const dimension of ["2d", "2.5d", "3d"]) {
    test(`${layout} lays out 1,000 nodes in ${dimension} with kosmeo, without a fallback`, async ({ page }) => {
      await page.goto(`/?part=explore&theme=dark&graph=tree-1000&layout=${layout}&dimension=${dimension}`);
      const numbers = page.locator(".demo-explore-numbers");
      await expect(numbers).toHaveAttribute("data-state", "done", { timeout: LAYOUT_WAIT });
      await expect(numbers).not.toHaveAttribute("data-fell-back");
      await expect(numbers).toContainText("kosmeo");
    });
  }
}
