import { chromium, expect, test, type Page } from "@playwright/test";
import { DARK, LIGHT } from "../../src/views/palette.js";
import { NO_WEBGL_NOTE } from "../../src/states.js";
import { PORT } from "../../playwright.config.js";

// The demo sets window.__gu = { three, firstPositions, selected, workers, remount } on the 3D page
type Point3 = [number, number, number];
type Cam = { position: Point3; target: Point3; lowered: number };

const url = (params = "") => `/?part=graph3d&${params}`;

/** Wait until the density has measured: the 3D view's drawing() the same over two reads half a second apart. */
async function drawingStill(page: Page) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const read = () => page.evaluate(() => JSON.stringify((window as any).__gu.three.drawing()));
  await expect
    .poll(async () => {
      const before = await read();
      await page.waitForTimeout(500);
      return before === (await read());
    }, { timeout: 10_000 })
    .toBe(true);
}

/** Wait until the 3D view is up, its layout has stopped and the camera has come to rest. */
async function settled(page: Page) {
  await page.waitForFunction(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return !!(window as any).__gu?.three && document.querySelector(".gu-graph3d")?.getAttribute("data-layout") === "done";
  });
  await page.evaluate(() => document.fonts.ready);
  // The eased fit and the damping end within a few hundred milliseconds: wait until two reads a frame apart agree
  await expect
    .poll(async () => {
      const a = await camera(page);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const b = await camera(page);
      return Math.max(...[...a.position, ...a.target].map((v, i) => Math.abs(v - [...b.position, ...b.target][i])));
    })
    .toBeLessThan(1e-9);
}

function positions(page: Page): Promise<[string, Point3][]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return page.evaluate(() => [...(window as any).__gu.three.positions()]);
}

function camera(page: Page): Promise<Cam> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return page.evaluate(() => (window as any).__gu.three.camera());
}

/** The share of the stage's pixels that differ from the background colour. */
async function drawnShare(page: Page, background: string): Promise<number> {
  const png = (await page.locator(".gu-graph3d-stage").screenshot()).toString("base64");
  return page.evaluate(
    async ({ png, background }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      const { data } = ctx.getImageData(0, 0, image.width, image.height);
      const bg = [1, 3, 5].map((i) => parseInt(background.slice(i, i + 2), 16));
      let differ = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 12) differ++;
      }
      return differ / (data.length / 4);
    },
    { png, background },
  );
}

for (const theme of ["dark", "light"] as const) {
  test.describe(`3D view, ${theme}`, () => {
    test("draws the graph over the theme's background", async ({ page }) => {
      await page.goto(url(`theme=${theme}`));
      await settled(page);
      await expect(page.getByRole("region", { name: "3D graph" })).toBeVisible();
      await expect(page.locator("canvas")).toHaveCount(1);
      const share = await drawnShare(page, theme === "dark" ? DARK.background : LIGHT.background);
      expect(share).toBeGreaterThan(0.01);
      // The corner, away from the framed cloud, is the background itself
      expect(share).toBeLessThan(0.9);
    });

    test("switching the theme repaints in place: the positions and the camera stay", async ({ page }) => {
      await page.goto(url(`theme=${theme}`));
      await settled(page);
      const before = { positions: await positions(page), camera: await camera(page) };
      const other = theme === "dark" ? "light" : "dark";
      await page.getByRole("button", { name: `Switch to ${other} theme` }).click();
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      expect(await positions(page)).toEqual(before.positions);
      const after = await camera(page);
      [...after.position, ...after.target].forEach((v, i) => expect(v).toBeCloseTo([...before.camera.position, ...before.camera.target][i], 9));
      // The background is the other theme's now
      const share = await drawnShare(page, other === "dark" ? DARK.background : LIGHT.background);
      expect(share).toBeGreaterThan(0.01);
      expect(share).toBeLessThan(0.9);
    });

    test(`screenshot ${theme}`, async ({ page }, info) => {
      // Reduced motion: no eased camera, so the frame is the same on every run
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(url(`theme=${theme}`));
      await settled(page);
      await drawingStill(page);
      await expect(page).toHaveScreenshot(`graph3d-${theme}-${info.project.name}.png`);
    });
  });
}
test("without WebGL the view says so", async () => {
  // Its own browser: WebGL is a launch switch, not a context option
  const browser = await chromium.launch({ args: ["--disable-webgl", "--disable-webgl2"] });
  try {
    const page = await browser.newPage({ colorScheme: "dark" });
    await page.goto(`http://localhost:${PORT}${url("theme=dark")}`);
    await expect(page.getByText(NO_WEBGL_NOTE)).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "3D graph" })).toHaveCount(0);
  } finally {
    await browser.close();
  }
});

// &located=1: the cities and companies at their points on the globe (positionOf={locationOf})
for (const theme of ["dark", "light"] as const) {
  test(`located ${theme} screenshot`, async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(url(`located=1&theme=${theme}`));
    await settled(page);
    await drawingStill(page);
    await expect(page).toHaveScreenshot(`graph3d-located-${theme}-${info.project.name}.png`);
  });
}
