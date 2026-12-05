import { expect, test } from "@playwright/test";
import path from "node:path";

// Writes the README's two workbench images into docs/. Only on request (DOCS_IMAGES=1), so a test run never changes
// them: `DOCS_IMAGES=1 npx playwright test docs-images --project=desktop`

test.skip(!process.env.DOCS_IMAGES, "writes docs/ only when asked");

for (const theme of ["dark", "light"] as const) {
  test(`the README's ${theme} workbench image`, async ({ page }, info) => {
    test.skip(!info.project.name.startsWith("desktop"), "one image per theme, at 1440 by 900");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/?part=workbench&theme=${theme}&run=1&select=richard`);
    await page.waitForFunction(() => document.querySelector(".gu-graph")?.getAttribute("data-layout") === "done");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await page.evaluate(() => (window as any).__gu.settled());
    await expect(page.getByRole("heading", { name: "Richard" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.mouse.move(0, 0);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: path.join(import.meta.dirname, "../../docs", `workbench-${theme}.png`) });
  });
}
