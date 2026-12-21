import { expect, test, type Page } from "@playwright/test";

// The demo's ?part=workbench puts every part in the workbench shell, with an in-memory adapter that answers any
// query with the sample after 300 ms. It sets window.__gu = { graph, sigma, selected, query } as the graph page does.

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
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** The page coordinates of a node, from the renderer. */
function nodeAt(page: Page, id: string) {
  return page.evaluate((node) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { graph, sigma } = (window as any).__gu;
    const p = sigma.graphToViewport({ x: graph.getNodeAttribute(node, "x"), y: graph.getNodeAttribute(node, "y") });
    const box = sigma.getContainer().getBoundingClientRect();
    return { x: box.left + p.x, y: box.top + p.y };
  }, id);
}

/**
 * Where Richard sits against the middle of the graph above the inspector drawer, and the drawer's share of the stage
 * (its covered height). The node, the stage and the drawer are all read in each call.
 */
async function centredAboveDrawer(page: Page) {
  const stage = (await page.locator(".gu-graph-stage").boundingBox())!;
  const top = (await page.getByRole("complementary", { name: "Inspector" }).boundingBox())!.y;
  const at = await nodeAt(page, "richard");
  const want = { x: stage.x + stage.width / 2, y: stage.y + (top - stage.y) / 2 };
  const dx = at.x - want.x;
  const dy = at.y - want.y;
  return { at, want, dx, dy, share: Math.round(stage.y + stage.height - top), centred: Math.abs(dx) < 2 && Math.abs(dy) < 2 };
}

function camera(page: Page) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return page.evaluate(() => (window as any).__gu.sigma.getCamera().getState());
}

/** The camera once it rests: on a phone the drawer opens and the graph pans the selection into view first. */
async function restingCamera(page: Page) {
  let last = await camera(page);
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => new Promise((r) => setTimeout(r, 100)));
    const next = await camera(page);
    if (JSON.stringify(next) === JSON.stringify(last)) return next;
    last = next;
  }
  throw new Error("the camera did not come to rest");
}

for (const theme of ["dark", "light"] as const) {
  test(`renaming a query tab ${theme}: the field covers the tab, the strip keeps still`, async ({ page }) => {
    await page.goto(`/?part=workbench&theme=${theme}`);
    const tabs = page.getByRole("tablist", { name: "Query tabs" });
    // The fonts load after goto returns: measured in the fallback font, the tabs widen by about 20 px when they land
    await expect(tabs).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    // The tabs' boxes in the strip's own coordinates: a tab cut by the strip's edge scrolls it when clicked, which is
    // not the rename moving anything
    const strip = () =>
      tabs.evaluate((list) => [...list.querySelectorAll('[role="tab"]')].map((t) => {
        const r = t.getBoundingClientRect();
        return { x: r.x + list.parentElement!.scrollLeft, y: r.y, width: r.width, height: r.height };
      }));
    const before = await strip();
    const tab = tabs.getByRole("tab", { name: /friends of Richard/ });

    // Double-click: the field over the tab's box, outside the tablist, the tabs where they were
    await tab.dblclick();
    const field = page.getByRole("textbox", { name: "Rename friends of Richard" });
    await expect(field).toBeFocused();
    expect(await field.evaluate((el) => el.closest('[role="tablist"]'))).toBeNull();
    const over = (await field.boundingBox())!;
    const box = (await tab.boundingBox())!;
    for (const side of ["x", "y", "width", "height"] as const) expect(Math.abs(over[side] - box[side]), side).toBeLessThan(0.5);
    expect(await strip()).toEqual(before);
    // The field is what shows: its text, not the tab's, is under the middle of the box
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className, [box.x + box.width / 2, box.y + box.height / 2])).toBe("gu-query-tab-input");
    // In the tab name's type: starting an edit adds only the border
    const type = (el: Element) => {
      const s = getComputedStyle(el);
      return [s.fontFamily, s.fontSize, s.fontWeight, s.fontVariantLigatures];
    };
    expect(await field.evaluate(type)).toEqual(await tab.locator(".gu-query-tab-name").evaluate(type));
    // Clipped to the strip that scrolls the tabs, so it shows only where its tab does
    const clip = (await field.locator("xpath=..").boundingBox())!;
    const list = (await page.locator(".gu-query-strip").boundingBox())!;
    for (const side of ["x", "y", "width", "height"] as const) expect(Math.abs(clip[side] - list[side]), side).toBeLessThan(0.5);
    // The window narrows: the field stays over its tab
    const viewport = page.viewportSize()!;
    await page.setViewportSize({ width: viewport.width - 120, height: viewport.height });
    await expect.poll(async () => {
      const [f, t] = [(await field.boundingBox())!, (await tab.boundingBox())!];
      return Math.max(Math.abs(f.x - t.x), Math.abs(f.width - t.width));
    }).toBeLessThan(0.5);
    await page.setViewportSize(viewport);
    await expect(field).toBeFocused();

    // Enter keeps the new name and puts focus back on the tab
    await page.keyboard.press("Control+A");
    await page.keyboard.type("Richard's friends");
    await page.keyboard.press("Enter");
    const renamed = tabs.getByRole("tab", { name: /Richard's friends/ });
    await expect(renamed).toBeFocused();

    // F2 and Escape: the old name stays, focus back on the tab
    await page.keyboard.press("F2");
    await expect(page.getByRole("textbox", { name: "Rename Richard's friends" })).toBeFocused();
    await page.keyboard.type("dropped");
    await page.keyboard.press("Escape");
    await expect(renamed).toBeFocused();
    await expect(tabs.getByRole("tab", { name: /dropped/ })).toHaveCount(0);

    // F2, then a click elsewhere: the name is kept, focus stays where the click put it
    await page.keyboard.press("F2");
    await page.keyboard.press("Control+A");
    await page.keyboard.type("kept on blur");
    const editor = page.getByRole("textbox", { name: "Query editor" });
    await editor.click();
    await expect(tabs.getByRole("tab", { name: /kept on blur/ })).toBeVisible();
    await expect(editor).toBeFocused();
    await expect(page.getByRole("textbox", { name: /^Rename/ })).toHaveCount(0);
  });

  test(`core loop ${theme}`, async ({ page }) => {
    await page.goto(`/?part=workbench&theme=${theme}`);
    const other = theme === "dark" ? "light" : "dark";

    // 1. Type a query and press Ctrl+Enter
    const editor = page.getByRole("textbox", { name: "Query editor" });
    await editor.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("MATCH (p:Person)-[:KNOWS]->(f) RETURN p, f");
    await page.keyboard.press("Control+Enter");
    await expect(page.getByRole("button", { name: "Running…" })).toBeVisible();

    // 2. The graph with nodes, the table with 8 rows and the status bar counts
    await settled(page);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.query)).toBe("MATCH (p:Person)-[:KNOWS]->(f) RETURN p, f");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.graph.order)).toBe(34);
    const table = page.getByRole("table", { name: "Results" });
    await expect(table.locator("tbody").getByRole("row")).toHaveCount(8);
    const status = page.getByRole("contentinfo");
    await expect(status).toContainText("34 nodes · 67 edges");
    await expect(status).toContainText("Ready");

    // 3. Click a node: the inspector shows its name
    const at = await nodeAt(page, "richard");
    await page.mouse.click(at.x, at.y);
    const inspector = page.getByRole("complementary", { name: "Inspector" });
    await expect(inspector.getByRole("heading", { name: "Richard" })).toBeVisible();

    // 4. Switch the theme: the selection, the zoom and the table stay
    const cam = await restingCamera(page);
    await page.getByRole("button", { name: `Switch to ${other} theme` }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe(other);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.selected)).toBe("richard");
    await expect(inspector.getByRole("heading", { name: "Richard" })).toBeVisible();
    expect(await camera(page)).toEqual(cam);
    await expect(table.locator("tbody").getByRole("row")).toHaveCount(8);
    await expect(page.locator(".gu-topbar img")).toHaveAttribute("src", new RegExp(`grafeo-mark-32-${other}`));

    // 5. The keyboard selects a node without pointing at the graph (which stays mounted): from the results panel's
    // Table tab, Tab to the table's one node stop, the arrows to a node other than Richard, Enter
    await page.getByRole("tab", { name: "Table" }).focus();
    const focusedNode = () =>
      page.evaluate(() => {
        const el = document.activeElement;
        return el?.classList.contains("gu-cell-node-button") ? el.querySelector(".gu-cell-text")!.textContent! : "";
      });
    let name = "";
    for (let i = 0; i < 12 && !name; i++) {
      await page.keyboard.press("Tab");
      name = await focusedNode();
    }
    for (let i = 0; i < 12 && name === "Richard"; i++) {
      await page.keyboard.press("ArrowRight");
      name = await focusedNode();
    }
    expect(name).not.toBe("Richard");
    expect(name).not.toBe("");
    await page.keyboard.press("Enter");
    await expect(inspector.getByRole("heading", { name })).toBeVisible();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.selected)).not.toBe("richard");
  });

  test(`a page visit keeps the workbench as it was ${theme}`, async ({ page }, info) => {
    test.skip(info.project.name === "phone", "the sidebar is a drawer on a phone; the shell behaves the same");
    // Reduced motion makes the zoom a jump, so the camera read before the visit is final
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/?part=workbench&theme=${theme}&run=1&select=richard`);
    await settled(page);
    // Move the camera and mark the graph object, so a re-created graph would show
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(() => camera(page).then((c) => c.ratio)).toBeLessThan(1);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await page.evaluate(() => ((window as any).__gu.graph.__visit = true));
    const before = {
      camera: await camera(page),
      richard: await nodeAt(page, "richard"),
      query: await page.getByRole("textbox", { name: "Query editor" }).textContent(),
    };

    await page.getByRole("button", { name: "Manage databases" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Databases" })).toBeVisible();
    await expect(page.locator(".gu-graph")).toBeHidden();
    await page.getByRole("button", { name: "Back to the query" }).click();

    await expect(page.locator(".gu-graph")).toBeVisible();
    // The same graph object, positions, camera, selection and editor text: nothing was re-created or laid out again
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.graph.__visit)).toBe(true);
    expect(await camera(page)).toEqual(before.camera);
    await expect.poll(() => nodeAt(page, "richard"), { timeout: 3000 }).toEqual(before.richard);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.selected)).toBe("richard");
    await expect(page.getByRole("complementary", { name: "Inspector" }).getByRole("heading", { name: "Richard" })).toBeVisible();
    expect(await page.getByRole("textbox", { name: "Query editor" }).textContent()).toBe(before.query);
  });

  test(`on a phone the selected node sits above the inspector drawer ${theme}`, async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "the inspector is a drawer below 900px only");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/?part=workbench&theme=${theme}&run=1&select=richard`);
    await settled(page);
    await expect(page.getByRole("complementary", { name: "Inspector" }).getByRole("heading", { name: "Richard" })).toBeVisible();
    await expect.poll(() => centredAboveDrawer(page)).toMatchObject({ centred: true });
  });

  test(`on a phone a drawer that changes height keeps the selected node centred above it ${theme}`, async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "the inspector is a drawer below 900px only");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/?part=workbench&theme=${theme}&run=1&select=richard`);
    await settled(page);
    await expect(page.getByRole("complementary", { name: "Inspector" }).getByRole("heading", { name: "Richard" })).toBeVisible();
    await expect.poll(() => centredAboveDrawer(page)).toMatchObject({ centred: true });
    // A shorter screen, still a phone: the drawer goes from its 320px cap to 58% of the shorter graph
    const before = await centredAboveDrawer(page);
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 620 });
    await expect.poll(async () => (await centredAboveDrawer(page)).share).not.toBe(before.share);
    await expect.poll(() => centredAboveDrawer(page)).toMatchObject({ centred: true });
  });

  test(`workbench ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(`/?part=workbench&theme=${theme}&run=1&select=richard`);
    await settled(page);
    await expect(page.getByRole("complementary", { name: "Inspector" }).getByRole("heading", { name: "Richard" })).toBeVisible();
    if (info.project.name === "phone") {
      // Phone: the sidebar is closed and the inspector drawer is open on the selection
      await expect(page.getByRole("button", { name: "Open sidebar" })).toBeVisible();
      await expect(page.getByRole("complementary", { name: "Sidebar" })).toBeHidden();
    }
    await expect(page).toHaveScreenshot(`workbench-${theme}-${info.project.name}.png`);
  });

  test(`simple ${theme} screenshot`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "desktop only");
    await page.goto(`/?part=simple&theme=${theme}&run=1&drawer=1`);
    await settled(page);
    await expect(page.getByRole("table", { name: "Results" })).toBeVisible();
    await expect(page).toHaveScreenshot(`simple-${theme}-desktop.png`);
  });

  test(`simple ${theme}: with the results drawer open, Tab never lands on a control under it`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "desktop only");
    await page.goto(`/?part=simple&theme=${theme}&run=1&drawer=1`);
    await settled(page);
    await expect(page.getByRole("table", { name: "Results" })).toBeVisible();
    const covered: string[] = [];
    let graphStops = 0;
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const seen = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || !el.closest(".gu-graph")) return null;
        // WCAG 2.4.11: hidden when the drawer covers all of it
        const r = el.getBoundingClientRect();
        const d = document.querySelector(".gu-shell-results")!.getBoundingClientRect();
        const hidden = r.top >= d.top && r.bottom <= d.bottom && r.left >= d.left && r.right <= d.right;
        return { name: el.getAttribute("aria-label") ?? el.textContent ?? el.className, hidden };
      });
      if (!seen) continue;
      graphStops++;
      if (seen.hidden) covered.push(seen.name);
    }
    // The legend's swatches and the zoom controls are reached, above the drawer
    expect(graphStops).toBeGreaterThan(3);
    expect(covered).toEqual([]);
  });

  test(`lesson ${theme} screenshot`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "desktop only");
    await page.goto(`/?part=lesson&theme=${theme}&run=1`);
    await settled(page);
    await expect(page).toHaveScreenshot(`lesson-${theme}-desktop.png`);
  });
}

test.describe("desktop shell", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, "desktop only");

  test("the grid matches the workbench mockup", async ({ page }) => {
    await page.goto("/?part=workbench&theme=dark");
    const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
    expect((await box(".gu-topbar")).height).toBe(44);
    expect((await box(".gu-shell-sidebar")).width).toBe(248);
    expect((await box(".gu-shell-inspector")).width).toBe(288);
    expect((await box(".gu-shell-results")).height).toBe(210);
    expect((await box(".gu-statusbar")).height).toBe(26);
    await expect(page.getByRole("button", { name: "Open sidebar" })).toBeHidden();
  });

  test("dragging the results separator resizes the results", async ({ page }) => {
    await page.goto("/?part=workbench&theme=dark");
    const sep = page.getByRole("separator", { name: "Resize results" });
    const b = (await sep.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 64, { steps: 4 });
    await page.mouse.up();
    await expect(sep).toHaveAttribute("aria-valuenow", "274");
    expect((await page.locator(".gu-shell-results").boundingBox())!.height).toBe(274);
  });

  test("six inspector tabs scroll inside the 288px column; the chosen one comes into view", async ({ page }) => {
    await page.goto("/?part=workbench&theme=dark&run=1&select=richard&inspectortabs=6");
    const inspector = page.getByRole("complementary", { name: "Inspector" });
    const strip = inspector.getByRole("tablist");
    await expect(inspector.getByRole("tab", { name: "Properties" })).toHaveAttribute("aria-selected", "true");
    const noPageScroll = () =>
      page.evaluate(() => {
        const shell = document.querySelector(".gu-shell")!;
        return document.documentElement.scrollWidth === document.documentElement.clientWidth && shell.scrollLeft === 0;
      });
    const inside = async (name: string) => {
      const tab = (await inspector.getByRole("tab", { name }).boundingBox())!;
      const box = (await strip.boundingBox())!;
      return tab.x >= box.x - 0.5 && tab.x + tab.width <= box.x + box.width + 0.5;
    };
    expect(await noPageScroll()).toBe(true);
    expect((await strip.boundingBox())!.width).toBeLessThanOrEqual(288);
    expect(await inside("Schema")).toBe(false);
    // The keyboard reaches the last tab: it is chosen, scrolled into view, and the page stays put
    await inspector.getByRole("tab", { name: "Properties" }).focus();
    await page.keyboard.press("End");
    await expect(inspector.getByRole("tab", { name: "Schema" })).toHaveAttribute("aria-selected", "true");
    await expect(inspector.getByRole("tab", { name: "Schema" })).toBeFocused();
    await expect.poll(() => inside("Schema")).toBe(true);
    expect(await noPageScroll()).toBe(true);
    // Back with Home, and the first tab is in view again
    await page.keyboard.press("Home");
    await expect.poll(() => inside("Properties")).toBe(true);
    expect(await noPageScroll()).toBe(true);
    // The focus ring is drawn inside the tab, so the scrolling strip does not clip it
    const ring = await inspector.getByRole("tab", { name: "Properties" }).evaluate((tab) => {
      const style = getComputedStyle(tab);
      return { style: style.outlineStyle, offset: style.outlineOffset, width: style.outlineWidth };
    });
    expect(ring.style).toBe("solid");
    expect(ring.offset).toBe(`-${ring.width}`);
  });

  for (const theme of ["dark", "light"] as const) {
    test(`inspector with a cut tab strip ${theme} screenshot`, async ({ page }) => {
      await page.goto(`/?part=workbench&theme=${theme}&run=1&select=richard&inspectortabs=5`);
      const inspector = page.getByRole("complementary", { name: "Inspector" });
      await inspector.getByRole("tab", { name: "Import" }).click();
      await expect(inspector.getByRole("tablist")).toHaveAttribute("data-cut", "start end");
      await page.mouse.move(0, 0);
      await expect(inspector).toHaveScreenshot(`inspector-cut-strip-${theme}.png`);
    });
  }

  test("with the IDE's five tabs, a pointer can reach the last one", async ({ page }) => {
    await page.goto("/?part=workbench&theme=dark&run=1&select=richard&inspectortabs=5");
    const inspector = page.getByRole("complementary", { name: "Inspector" });
    const strip = inspector.getByRole("tablist");
    // The fade at the cut edge shows there are more tabs than fit; the strip scrolls inside its column, with no bar
    const bar = await strip.evaluate((el) => ({
      overflows: el.scrollWidth > el.clientWidth,
      width: getComputedStyle(el).scrollbarWidth,
      overflowX: getComputedStyle(el).overflowX,
      cut: el.dataset.cut,
    }));
    expect(bar).toEqual({ overflows: true, width: "none", overflowX: "auto", cut: "end" });
    // A wheel over the strip scrolls it sideways, not the page
    const scrollBefore = await strip.evaluate((el) => el.scrollLeft);
    await strip.hover();
    await page.mouse.wheel(0, 120);
    await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBeGreaterThan(scrollBefore);
    // Home shows the strip from its start, its padding included
    await inspector.getByRole("tab", { name: "Stats" }).click();
    await page.keyboard.press("Home");
    await expect(inspector.getByRole("tab", { name: "Properties" })).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBe(0);
    // Choosing the second to last tab leaves part of the last one in sight, to click
    await inspector.getByRole("tab", { name: "Import" }).click();
    const visible = async () => {
      const tab = (await inspector.getByRole("tab", { name: "Vector" }).boundingBox())!;
      const box = (await strip.boundingBox())!;
      // The width of the tab inside the strip: negative when it lies wholly to either side
      return Math.min(tab.x + tab.width, box.x + box.width) - Math.max(tab.x, box.x);
    };
    await expect.poll(visible).toBeGreaterThanOrEqual(20);
    await inspector.getByRole("tab", { name: "Vector" }).click();
    await expect(inspector.getByRole("tab", { name: "Vector" })).toHaveAttribute("aria-selected", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth)).toBe(true);
  });

  test("a page without a sidebar spans the full width", async ({ page }) => {
    await page.goto("/?part=page&theme=dark&sidebar=0");
    const main = (await page.getByRole("main").boundingBox())!;
    expect(main.x).toBe(0);
    expect(main.width).toBe(1440);
  });
});

test.describe("narrow shell", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) >= 900, "phone only");

  test("the sidebar opens as a drawer and closes on Escape", async ({ page }) => {
    await page.goto("/?part=workbench&theme=dark");
    const sidebar = page.getByRole("complementary", { name: "Sidebar" });
    await expect(sidebar).toBeHidden();
    await page.getByRole("button", { name: "Open sidebar" }).click();
    await expect(page.getByRole("list", { name: "Databases" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sidebar).toBeHidden();
    await expect(page.getByRole("button", { name: "Open sidebar" })).toBeFocused();
  });

  test("the inspector is a drawer that opens on a selection", async ({ page }) => {
    await page.goto("/?part=workbench&theme=dark&run=1");
    await settled(page);
    const inspector = page.getByRole("complementary", { name: "Inspector" });
    await expect(inspector).toBeHidden();
    const at = await nodeAt(page, "richard");
    await page.mouse.click(at.x, at.y);
    await expect(inspector.getByRole("heading", { name: "Richard" })).toBeVisible();
    await page.getByRole("button", { name: "Close inspector" }).click();
    await expect(inspector).toBeHidden();
    await expect(page.getByRole("main")).toBeFocused();

    // Escape in the drawer closes it as well (the click waits out the renderer's double-click window). Opening the
    // drawer panned Richard into view above it, so he is looked up again
    await page.waitForTimeout(400);
    await restingCamera(page);
    const again = await nodeAt(page, "richard");
    await page.mouse.click(again.x, again.y);
    await expect(inspector.getByRole("heading", { name: "Richard" })).toBeVisible();
    await inspector.getByRole("tab", { name: "Inspector" }).focus();
    await page.keyboard.press("Escape");
    await expect(inspector).toBeHidden();
    await expect(page.getByRole("main")).toBeFocused();
  });
});

test("on a phone the table view's copies sit apart from the view switch", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "they share a row with room to spare on a desktop");
  await page.goto("/?part=workbench&run=1");
  await settled(page);
  await page.getByRole("radio", { name: "Table" }).click();
  const copies = (await page.getByRole("group", { name: "Copy results" }).first().boundingBox())!;
  const views = (await page.getByRole("radiogroup", { name: "View" }).boundingBox())!;
  const apart = copies.y >= views.y + views.height || copies.y + copies.height <= views.y || copies.x >= views.x + views.width;
  expect(apart).toBe(true);
});

test.describe("pressed state", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`a pressed button shows a shade of its own, ${theme} screenshot`, async ({ page }, info) => {
      test.skip(info.project.name !== "desktop", "one size is enough for a state");
      await page.goto(`/?part=model&edit=1&theme=${theme}`);
      await page.evaluate(() => document.fonts.ready);
      const shade = (name: string) =>
        page.getByRole("button", { name, exact: true }).evaluate((el) => getComputedStyle(el).backgroundImage);
      for (const name of ["Add property", "Delete all Person"]) {
        const button = page.getByRole("button", { name, exact: true });
        const box = (await button.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        expect(await shade(name)).toBe("none");
        await page.mouse.down();
        expect(await shade(name)).toMatch(/^linear-gradient/);
        if (name === "Add property") {
          await expect(page).toHaveScreenshot(`pressed-${theme}-desktop.png`, {
            clip: { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 },
          });
        }
        await page.mouse.move(5, 5);
        await page.mouse.up();
      }
    });
  }
});
