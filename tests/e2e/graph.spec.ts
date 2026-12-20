import { expect, test, type Page } from "@playwright/test";
import { mixOver } from "kosmeo-view";
import { DARK, LIGHT } from "../../src/views/palette.js";
import { LAYOUT_NOTE } from "../../src/states.js";

// The demo sets window.__gu = { graph, sigma, selected } on the graph page; these tests read it through evaluate
type Pos = [string, number, number];

const page_ = (params: string) => `/?part=graph&${params}`;

/** Wait until the renderer is up and the layout has stopped. */
async function settled(page: Page) {
  await page.waitForFunction(() => {
    const root = document.querySelector(".gu-graph");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return !!(window as any).__gu?.sigma && root?.getAttribute("data-layout") === "done";
  });
  // The camera fitted and still: a kosmeo layout is done before the fit after it has run
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.evaluate(() => (window as any).__gu.settled());
  await page.evaluate(() => document.fonts.ready);
  // Two frames, so the last positions are drawn
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

function positions(page: Page): Promise<Pos[]> {
  return page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { graph } = (window as any).__gu;
    return graph.nodes().map((n: string) => [n, graph.getNodeAttribute(n, "x"), graph.getNodeAttribute(n, "y")]);
  });
}

function camera(page: Page) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return page.evaluate(() => (window as any).__gu.sigma.getCamera().getState());
}

/** Mark the current Sigma, so a test can tell whether a later one is the same instance. */
function markSigma(page: Page) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return page.evaluate(() => ((window as any).__gu.sigma.__guMark = "first"));
}

function sigmaMark(page: Page) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return page.evaluate(() => (window as any).__gu.sigma.__guMark ?? null);
}

test("the phone view draws Aviato's caption, which an over-wide caption room crowded out", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "the phone's Pied Piper view");
  // The positions the fit bug showed on: 0.3.4's synchronous layout run, frozen (demo/layout-034-sample.json)
  await page.goto(page_("layout=given&before=1"));
  await settled(page);
  const hidden = await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { graph, sigma } = (window as any).__gu;
    return graph.filterNodes((id: string) => sigma.getNodeState(id).labelSide === "none").map((id: string) => graph.getNodeAttribute(id, "label"));
  });
  // Not Hoover: 16 px from Mountain View at this fit, whether it gets a caption depends on the font's metrics
  expect(hidden).not.toContain("Aviato");
});

for (const theme of ["dark", "light"] as const) {
  test(`graph ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(page_(`theme=${theme}`));
    await settled(page);
    await expect(page).toHaveScreenshot(`graph-${theme}-${info.project.name}.png`);
  });
}

// &located=1: the cities and companies at their points (positionOf={locationOf}), north up and west left
for (const theme of ["dark", "light"] as const) {
  test(`graph located ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(page_(`located=1&theme=${theme}`));
    await settled(page);
    const at = (id: string) => page.evaluate((node) => (window as any).__gu.screenOf(node), id); // eslint-disable-line @typescript-eslint/no-explicit-any
    const [sf, cupertino] = [await at("san-francisco"), await at("cupertino")];
    expect(sf.y).toBeLessThan(cupertino.y);
    expect(sf.x).toBeLessThan(cupertino.x);
    await expect(page).toHaveScreenshot(`graph-located-${theme}-${info.project.name}.png`);
  });
}

test.describe("interaction", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, "desktop only");

  test("theme switch repaints in place", async ({ page }) => {
    await page.goto(page_("theme=dark"));
    await settled(page);
    await markSigma(page);
    const pos = await positions(page);
    const cam = await camera(page);
    // What Sigma draws (its display data after the refresh), not only what the graphology model holds
    const fill = () =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      page.evaluate(() => (window as any).__gu.sigma.getNodeDisplayData("richard").fillColor as string);
    const darkFill = await fill();
    expect(darkFill).toBe(mixOver(DARK.data[0], DARK.background, 0.38));

    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await expect.poll(fill).toBe(mixOver(LIGHT.data[0], LIGHT.background, 0.38));
    expect(await positions(page)).toEqual(pos);
    expect(await camera(page)).toEqual(cam);
    expect(await sigmaMark(page)).toBe("first");
    expect(await page.locator(".gu-graph").getAttribute("data-layout")).toBe("done");
  });

  test("selection lights the path", async ({ page }) => {
    await page.goto(page_("theme=dark"));
    await settled(page);
    const at = await page.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { graph, sigma } = (window as any).__gu;
      const p = sigma.graphToViewport({ x: graph.getNodeAttribute("richard", "x"), y: graph.getNodeAttribute("richard", "y") });
      const box = sigma.getContainer().getBoundingClientRect();
      return { x: box.left + p.x, y: box.top + p.y };
    });
    await page.mouse.click(at.x, at.y);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect.poll(() => page.evaluate(() => (window as any).__gu.selected)).toBe("richard");
    // The view applies the selection after React commits and Sigma draws it on the next frame: wait for the drawn state
    await expect
      .poll(() =>
        page.evaluate(() => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const { graph, sigma } = (window as any).__gu;
          return graph.edges("richard").map((e: string) => sigma.getEdgeDisplayData(e).color);
        }),
      )
      .toEqual(Array(9).fill(DARK.highlight));

    const seen = await page.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { graph, sigma } = (window as any).__gu;
      const incident = graph.edges("richard").map((e: string) => sigma.getEdgeDisplayData(e).color);
      // Not richard's, and between two categories: an edge inside one category carries its tint (the density's edgeTint)
      const category = (n: string) => graph.getNodeAttribute(n, "category");
      const other = graph.edges().find((e: string) => graph.source(e) !== "richard" && graph.target(e) !== "richard" && category(graph.source(e)) !== category(graph.target(e)));
      const display = (n: string) => sigma.getNodeDisplayData(n);
      return {
        incident,
        otherEdge: sigma.getEdgeDisplayData(other).color,
        hooliRing: graph.getNodeAttribute("hooli", "borderColor"),
        hooli: display("hooli").borderColor,
        bigHeadRing: graph.getNodeAttribute("big-head", "borderColor"),
        bigHead: display("big-head").borderColor,
        richard: display("richard").borderColor,
      };
    });
    expect(seen.incident.length).toBe(9);
    for (const c of seen.incident) expect(c).toBe(DARK.highlight);
    expect(seen.otherEdge).toBe(mixOver(DARK.edge, DARK.background, 0.28));
    // hooli is not a neighbour of richard; big-head is
    expect(seen.hooli).toBe(mixOver(seen.hooliRing, DARK.background, 0.28));
    expect(seen.bigHead).toBe(seen.bigHeadRing);
    expect(seen.richard).toBe(DARK.selection);

    // A click on the empty stage clears the selection (after the double-click window, so it is a click)
    await page.waitForTimeout(400);
    const box = await page.locator(".gu-graph").boundingBox();
    await page.mouse.click(box!.x + box!.width - 60, box!.y + 60);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect.poll(() => page.evaluate(() => (window as any).__gu.selected)).toBe(null);
  });
});

test.describe("reduced motion", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, "desktop only");
  test.use({ reducedMotion: "reduce" });

  test("reduced motion shows positions at once", async ({ page }) => {
    // The positions the stage first shows, taken in the frame it shows
    await page.addInitScript(() => {
      new MutationObserver((_records, observer) => {
        const stage = document.querySelector<HTMLElement>(".gu-graph-stage");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const graph = (window as any).__gu?.graph;
        if (!stage || !graph || stage.style.visibility === "hidden") return;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).__firstShown = graph.mapNodes((id: string, a: { x: number; y: number }) => [id, a.x, a.y]);
        observer.disconnect();
      }).observe(document, { subtree: true, attributes: true, childList: true, attributeFilter: ["style"] });
    });
    await page.goto(page_("theme=dark"));
    await settled(page);
    // The sample is laid out before it shows: it never moves in view, and a graph this small needs no layout note
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__firstShown)).toEqual(await positions(page));
    await expect(page.locator(".gu-graph-stage")).toHaveCSS("visibility", "visible");
    await expect(page.getByText(LAYOUT_NOTE)).toHaveCount(0);
    const graph = page.locator(".gu-graph");
    const first = await graph.screenshot();
    await page.waitForTimeout(150);
    const second = await graph.screenshot();
    expect(second.equals(first)).toBe(true);
  });

  test("a large graph lays out behind the layout note", async ({ page }) => {
    // What shows while the layout runs, recorded as it happens: kosmeo lays 1,500 nodes out in a few frames
    await page.addInitScript((note) => {
      const seen = { note: false, renders: 0 };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).__hold = seen;
      let counting = false;
      new MutationObserver(() => {
        const root = document.querySelector(".gu-graph");
        if (!root || root.getAttribute("data-layout") === "done") return;
        if ([...document.querySelectorAll('[role="status"]')].some((el) => el.textContent?.includes(note))) seen.note = true;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sigma = (window as any).__gu?.sigma;
        if (sigma && !counting) {
          counting = true;
          sigma.on("afterRender", () => void (root.getAttribute("data-layout") !== "done" && seen.renders++));
        }
      }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    }, LAYOUT_NOTE);
    // Above 1,000 nodes the hold shows the layout note
    await page.goto(page_("theme=dark&nodes=1500&edges=3000"));
    // Once the layout is done, the graph shows at once and the note goes; the wait is about the hold, not how fast
    // the machine (software WebGL on CI) draws 1,500 nodes
    await expect(page.locator(".gu-graph-stage")).toHaveCSS("visibility", "visible", { timeout: 15_000 });
    await expect(page.locator(".gu-graph")).toHaveAttribute("data-layout", "done");
    await expect(page.getByText(LAYOUT_NOTE)).toHaveCount(0);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hold = await page.evaluate(() => (window as any).__hold);
    expect(hold.note, "the note showed").toBe(true);
    // The stage, hidden behind the note, is not drawn on any step of the layout; the final draw shows it
    expect(hold.renders).toBeLessThanOrEqual(2);
  });
});

/** The nodes whose drawn disc overlaps the legend, in stage pixels. */
function underLegend(page: Page) {
  return page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { graph, sigma } = (window as any).__gu;
    const stage = sigma.getContainer().getBoundingClientRect();
    const legend = document.querySelector(".gu-legend")!.getBoundingClientRect();
    const ratio = sigma.getCamera().getState().ratio;
    return graph.nodes().filter((node: string) => {
      const d = sigma.getNodeDisplayData(node);
      const p = sigma.framedGraphToViewport({ x: d.x, y: d.y });
      const r = d.size / Math.sqrt(ratio);
      // The label on the side it was placed (80px is wider than any label here); sigma's own grid puts it right
      const label = 80;
      const side = sigma.getNodeState(node).labelSide;
      const x = stage.left + p.x;
      const y = stage.top + p.y;
      const left = side === "left" ? x - r - label : x - r;
      const right = side === "left" || side === "none" ? x + r : x + r + label;
      return right > legend.left && left < legend.right && y + r > legend.top && y - r < legend.bottom;
    });
  });
}

for (const theme of ["dark", "light"] as const) {
  test(`fit to view keeps every node clear of the legend, at first and from the fit button ${theme}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    // The workbench's graph on a phone put six nodes under the legend before the fit took it into account
    await page.goto(`/?part=workbench&theme=${theme}&run=1`);
    await settled(page);
    expect(await underLegend(page)).toEqual([]);
    await page.getByRole("button", { name: "Zoom out" }).click();
    await page.getByRole("button", { name: "Fit to view" }).click();
    expect(await underLegend(page)).toEqual([]);
  });
}

test("a graph that arrives behind a page is fitted clear of the legend when it shows", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // The workbench opens on its Databases page: the result arrives while the graph is hidden, and its layout waits
  // for a stage with a size
  await page.goto("/?part=workbench&run=1&page=databases");
  await expect(page.getByRole("heading", { level: 1, name: "Databases" })).toBeVisible();
  await page.getByRole("button", { name: "Back to the query" }).click();
  await expect(page.locator(".gu-graph")).toBeVisible();
  await settled(page);
  await expect.poll(() => underLegend(page)).toEqual([]);
});
