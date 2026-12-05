import { expect, test } from "@playwright/test";
import { LAYOUT_CAP_MS } from "../../src/graph/layout.js";

// ?part=explore on a 9,001-node graph. It runs in the serial set: drawing 36,004 edges is slow on a shared machine

// A layout ends by the time limit at the latest, and a slow machine may use all of it
const LAYOUT_WAIT = LAYOUT_CAP_MS + 10_000;
test.describe.configure({ timeout: 2 * LAYOUT_WAIT });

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
