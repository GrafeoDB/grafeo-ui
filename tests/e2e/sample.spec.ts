import { expect, test, type Page } from "@playwright/test";

// ?part=sample: the home page's sample in the home look (given positions in the view box, shapes, sans captions, a
// surface stage, per-type edge tones, no arrowheads); &match=knows lights "Who Richard knows" in the spark tone

async function settled(page: Page) {
  await page.waitForFunction(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return !!(window as any).__gu?.sigma && document.querySelector(".gu-graph")?.getAttribute("data-layout") === "done";
  });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

const desktopOnly = (width: number | undefined) => (width ?? 0) < 900;

test.describe("the sample framed as the home page's SVG", () => {
  test.skip(({ viewport }) => desktopOnly(viewport?.width), "each test sets its own stage size");

  // The home widget's stage (about 657 by 424), wide, landscape narrower than the box, portrait and phone
  for (const [width, height] of [[657, 468], [1440, 900], [1000, 760], [700, 1000], [390, 844]] as const) {
    test(`at ${width} by ${height}, every node sits where an SVG with the view box puts it, clear of the legend and the tools, within 1 px, at its radius in box units`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/?part=sample&theme=dark");
      await settled(page);
      const { stage, floats, nodes } = await page.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { graph, sigma } = (window as any).__gu;
        const rect = document.querySelector(".gu-graph-stage")!.getBoundingClientRect();
        return {
          stage: { width: rect.width, height: rect.height },
          floats: [...document.querySelectorAll(".gu-graph .gu-legend, .gu-graph .gu-graph-tools")]
            .map((e) => e.getBoundingClientRect())
            .filter((r) => r.width > 0)
            .map((r) => ({ left: r.left - rect.left, top: r.top - rect.top, right: r.right - rect.left, bottom: r.bottom - rect.top })),
          nodes: (graph.nodes() as string[]).map((id) => {
            const { x, y } = graph.getNodeAttributes(id);
            return { id, box: { x, y: -y }, at: sigma.graphToViewport({ x, y }), r: sigma.scaleSize(sigma.getNodeDisplayData(id).size) };
          }),
        };
      });
      type Rect = { left: number; top: number; right: number; bottom: number };
      const clear = (b: Rect) => floats.every((f) => b.right <= f.left + 1 || b.left >= f.right - 1 || b.bottom <= f.top + 1 || b.top >= f.bottom - 1);
      // An SVG's "meet": one scale, the box centred in the stage
      const meet = Math.min(stage.width / 620, stage.height / 400);
      const centred = { left: (stage.width - 620 * meet) / 2, top: (stage.height - 400 * meet) / 2 };
      // The drawn box, from the nodes furthest apart on each axis: one scale, so nothing is stretched
      const along = (axis: "x" | "y") => {
        const sorted = [...nodes].sort((a, b) => a.box[axis] - b.box[axis]);
        const [lo, hi] = [sorted[0], sorted.at(-1)!];
        return (hi.at[axis] - lo.at[axis]) / (hi.box[axis] - lo.box[axis]);
      };
      const s = along("x");
      expect(along("y") / s).toBeCloseTo(1, 2);
      const ox = nodes[0].at.x - nodes[0].box.x * s;
      const oy = nodes[0].at.y - nodes[0].box.y * s;
      const drawn = { left: ox, top: oy, right: ox + 620 * s, bottom: oy + 400 * s };
      // The whole box shows, inside the stage and clear of the floats, no larger than "meet"; a box "meet" already
      // leaves clear is framed as the SVG frames it
      expect(drawn.left).toBeGreaterThanOrEqual(-1);
      expect(drawn.top).toBeGreaterThanOrEqual(-1);
      expect(drawn.right).toBeLessThanOrEqual(stage.width + 1);
      expect(drawn.bottom).toBeLessThanOrEqual(stage.height + 1);
      expect(clear(drawn), JSON.stringify({ drawn, floats })).toBe(true);
      expect(s).toBeLessThanOrEqual(meet + 1e-6);
      if (clear({ ...centred, right: centred.left + 620 * meet, bottom: centred.top + 400 * meet })) {
        expect(s).toBeCloseTo(meet, 3);
        expect(Math.abs(ox - centred.left)).toBeLessThanOrEqual(1);
        expect(Math.abs(oy - centred.top)).toBeLessThanOrEqual(1);
      }
      for (const n of nodes) {
        expect(Math.abs(n.at.x - (ox + n.box.x * s)), n.id).toBeLessThanOrEqual(1);
        expect(Math.abs(n.at.y - (oy + n.box.y * s)), n.id).toBeLessThanOrEqual(1);
      }
      // Radii in box units to the ring's outer edge: Richard is 6, a city 8, each with half its 1.5-unit ring outside, as
      // the home page's stroke centred on r
      expect(nodes.find((n) => n.id === "richard")!.r).toBeCloseTo(6.75 * s, 1);
      expect(nodes.find((n) => n.id === "palo-alto")!.r).toBeCloseTo(8.75 * s, 1);
    });
  }


  // The Playground's arrival: the view mounts with layout "given", the box and no result, and the positioned nodes come
  // in a later render. Its fit must wait for Sigma to frame them, or the box is measured through the last graph's scale
  for (const [width, height] of [[1440, 900], [1192, 732], [390, 844]] as const) {
    test(`at ${width} by ${height}, the sample given after mount draws every node apart, inside the stage and clear of the legend`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/?part=sample&arrive&theme=dark");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await page.waitForFunction(() => !!(window as any).__gu?.arrive);
      await page.evaluate(() => {
        // A page busy enough to draw late, as the Playground's start-up is: every frame comes 100 ms after it is asked
        // for, so the view's fit runs before Sigma has framed the nodes, whatever the machine's speed
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (draw) => window.setTimeout(() => raf(draw), 100);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).__gu.arrive();
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await page.waitForFunction(() => (window as any).__gu?.graph?.order === 34);
      await settled(page);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await page.evaluate(() => (window as any).__gu.settled());
      const { stage, legend, camera, at } = await page.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { graph, sigma } = (window as any).__gu;
        const rect = document.querySelector(".gu-graph-stage")!.getBoundingClientRect();
        const l = document.querySelector(".gu-graph .gu-legend")!.getBoundingClientRect();
        return {
          stage: { width: rect.width, height: rect.height },
          legend: { left: l.left - rect.left, top: l.top - rect.top, right: l.right - rect.left, bottom: l.bottom - rect.top },
          camera: sigma.getCamera().getState(),
          at: (graph.nodes() as string[]).map((id) => ({ id, ...sigma.graphToViewport(graph.getNodeAttributes(id)) })),
        };
      });
      expect(new Set(at.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`)).size, JSON.stringify(camera)).toBe(34);
      for (const p of at) {
        expect(p.x, p.id).toBeGreaterThanOrEqual(0);
        expect(p.x, p.id).toBeLessThanOrEqual(stage.width);
        expect(p.y, p.id).toBeGreaterThanOrEqual(0);
        expect(p.y, p.id).toBeLessThanOrEqual(stage.height);
        const under = p.x >= legend.left && p.x <= legend.right && p.y >= legend.top && p.y <= legend.bottom;
        expect(under, `${p.id} under the legend`).toBe(false);
      }
    });
  }

  test("panned, then a result with a new node: the swap completes and draws it", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.goto("/?part=sample&theme=dark");
    await settled(page);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.graph.order)).toBe(34);
    // A pan as a drag does it, through the camera's own update
    const stage = page.locator(".gu-graph canvas").last();
    const box = (await stage.boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(box.x + 140, box.y + 90, { steps: 5 });
    await page.mouse.up();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.sigma.getCamera().getState().x)).not.toBe(0.5);
    // An id the sample does not have
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await page.evaluate(() => (window as any).__gu.insert("new-hire"));
    await page.waitForFunction(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { graph, sigma } = (window as any).__gu;
      return graph?.hasNode("new-hire") && document.querySelector(".gu-graph")?.getAttribute("data-layout") === "done" && !!sigma.getNodeDisplayData("new-hire");
    });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const drawn = await page.evaluate(() => ({ order: (window as any).__gu.graph.order, data: (window as any).__gu.sigma.getNodeDisplayData("new-hire") }));
    expect(drawn.order).toBe(35);
    expect(drawn.data.ringWidth).toBeGreaterThanOrEqual(1.25);
    expect(errors).toEqual([]);
  });

  test("framed, relationships and rings are the home page's strokes in box units: twice as wide at a box scale of 2", async ({ page }) => {
    // 1240 px wide against the box's 620: 2 px a unit, the stage tall enough that the box clears the legend and the tools
    await page.setViewportSize({ width: 1240, height: 1300 });
    const widths = async (query: string) => {
      await page.goto(`/?part=sample&theme=dark${query}`);
      await settled(page);
      return page.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { sigma } = (window as any).__gu;
        const { width, height } = sigma.getDimensions();
        return {
          scale: Math.min(width / 620, height / 400),
          edge: sigma.getEdgeDisplayData("richard>big-head").size,
          ring: sigma.getNodeDisplayData("richard").ringWidth,
        };
      });
    };
    const lit = await widths("&match=knows");
    expect(lit.scale).toBe(2);
    // A lit relationship is 2 units, a lit ring 2.2
    expect(lit.edge).toBeCloseTo(4, 6);
    expect(lit.ring).toBeCloseTo(4.4, 6);
    // A plain relationship is 1 unit, a ring 1.5
    const plain = await widths("");
    expect(plain.edge).toBeCloseTo(2, 6);
    expect(plain.ring).toBeCloseTo(3, 6);
  });

  test("framed, a ring is centred on the node's edge as the home page's stroke is: outer edge r + 0.75 units at a box scale of 2", async ({ page }) => {
    await page.setViewportSize({ width: 1240, height: 1300 });
    await page.goto("/?part=sample&theme=dark");
    await settled(page);
    const monica = await page.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { sigma } = (window as any).__gu;
      const data = sigma.getNodeDisplayData("monica");
      return { outer: sigma.scaleSize(data.size), ring: data.ringWidth };
    });
    // Monica is a Person, r 6: outer edge 6.75 units (13.5 px), a 1.5-unit ring (3 px), the fill to 5.25 units
    expect(monica.outer).toBeCloseTo(13.5, 4);
    expect(monica.ring).toBeCloseTo(3, 6);
  });

  test("without a box, relationships keep their pixel widths at any stage size", async ({ page }) => {
    await page.setViewportSize({ width: 1240, height: 1000 });
    await page.goto("/?part=graph&theme=dark");
    await page.waitForFunction(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return !!(window as any).__gu?.sigma && document.querySelector(".gu-graph")?.getAttribute("data-layout") === "done";
    });
    const sizes = await page.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { graph, sigma } = (window as any).__gu;
      return [...new Set(graph.mapEdges((id: string) => sigma.getEdgeDisplayData(id).size))];
    });
    expect(sizes).toEqual([1]);
  });

  test("framed, node sizes follow the zoom as the positions do: the same share of a node's spacing at 1, 2 and 4 times", async ({ page }) => {
    await page.goto("/?part=sample&theme=dark");
    await settled(page);
    const share = (ratio: number) =>
      page.evaluate(async (r) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { graph, sigma } = (window as any).__gu;
        sigma.getCamera().setState({ ratio: r });
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const at = (id: string) => sigma.graphToViewport({ x: graph.getNodeAttribute(id, "x"), y: graph.getNodeAttribute(id, "y") });
        const [a, b] = [at("richard"), at("big-head")];
        return sigma.scaleSize(sigma.getNodeDisplayData("richard").size) / Math.hypot(a.x - b.x, a.y - b.y);
      }, ratio);
    const one = await share(1);
    expect(await share(0.5)).toBeCloseTo(one, 3);
    expect(await share(0.25)).toBeCloseTo(one, 3);
  });
});

test.describe("the sample in the home look", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`sample home look ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=sample&theme=${theme}`);
      await settled(page);
      await expect(page).toHaveScreenshot(`sample-${theme}-${info.project.name}.png`);
    });

    test(`sample spark match ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=sample&theme=${theme}&match=knows`);
      await settled(page);
      await expect(page).toHaveScreenshot(`sample-match-${theme}-${info.project.name}.png`);
    });

    test(`shaped legend swatches ${theme} screenshot`, async ({ page }, info) => {
      test.skip(desktopOnly(page.viewportSize()?.width), "the swatches are the same at any width");
      await page.goto(`/?part=sample&theme=${theme}`);
      await settled(page);
      const legend = page.getByRole("list", { name: "Legend" });
      await expect(legend.locator('[data-shape="square"]')).toHaveCount(1);
      await expect(legend.locator('[data-shape="diamond"]')).toHaveCount(1);
      await expect(legend).toHaveScreenshot(`legend-shapes-${theme}-${info.project.name}.png`);
    });

    test(`style popover with shapes ${theme} screenshot`, async ({ page }, info) => {
      test.skip(desktopOnly(page.viewportSize()?.width), "the popover is the same at any width");
      await page.goto(`/?part=sample&theme=${theme}`);
      await settled(page);
      await page.getByRole("list", { name: "Legend" }).getByRole("button", { name: "Change style of City" }).click();
      const popover = page.getByRole("dialog", { name: "Style of City" });
      const shapes = popover.getByRole("radiogroup", { name: "Shape" });
      await expect(shapes.getByRole("radio", { name: "Square" })).toHaveAttribute("aria-checked", "true");
      await expect(popover).toHaveScreenshot(`style-popover-shapes-${theme}-${info.project.name}.png`);
    });
  }
});
