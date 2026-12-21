import { expect, test, type Page } from "@playwright/test";

// ?part=explorer: the Explorer parts in the workbench shell on the sample (demo/explorer.tsx). window.__gu.ws is the
// working set, __gu.expands each onExpand's ids and __gu.queries each Query's selection; Expand answers after 300 ms
// (&slow=1: when window.__gu.answer() is called) with three people around each node, nothing new the second time.

type Point = { x: number; y: number };

const open = (page: Page, params = "", theme = "dark") => page.goto(`/?part=explorer&theme=${theme}${params}`);

/** Wait until the 2D view is drawn, its layout has stopped and the camera is still. */
async function settled(page: Page) {
  await page.waitForFunction(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const view = (window as any).__gu?.ws?.apis().view;
    return !!view && document.querySelector(".gu-graph")?.getAttribute("data-layout") === "done";
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.evaluate(() => (window as any).__gu.ws.apis().view.settled());
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Selects nodes and the relationships between them as a box select does. */
function select(page: Page, nodes: string[], edges: string[] = []) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return page.evaluate(([n, e]) => (window as any).__gu.ws.view.onSelectMany(n, "box", e), [nodes, edges] as const);
}

/** Where each shown node is in the 2D view's graph, in the view's own units. */
function positions(page: Page): Promise<Record<string, Point>> {
  return page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const graph = (window as any).__gu.ws.apis().view.graph;
    const at: Record<string, Point> = {};
    graph.forEachNode((id: string, a: { x: number; y: number }) => {
      at[id] = { x: a.x, y: a.y };
    });
    return at;
  });
}

/** The pixel distance on screen, at the current camera, between where two graph points are drawn. */
function pixelsApart(page: Page, a: Point, b: Point): Promise<number> {
  return page.evaluate(
    ([p, q]) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sigma = (window as any).__gu.ws.apis().view.sigma;
      const s = sigma.graphToViewport(p);
      const t = sigma.graphToViewport(q);
      return Math.hypot(s.x - t.x, s.y - t.y);
    },
    [a, b] as const,
  );
}

/** Where a node is drawn on the page. */
function nodeAt(page: Page, id: string): Promise<Point> {
  return page.evaluate((node) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { graph, sigma } = (window as any).__gu.ws.apis().view;
    const p = sigma.graphToViewport({ x: graph.getNodeAttribute(node, "x"), y: graph.getNodeAttribute(node, "y") });
    const box = sigma.getContainer().getBoundingClientRect();
    return { x: box.left + p.x, y: box.top + p.y };
  }, id);
}

/** Every shown node in `before` drawn where it was, at the current camera, within a pixel. */
async function unmoved(page: Page, before: Record<string, Point>) {
  const now = await positions(page);
  const moved: string[] = [];
  for (const [id, at] of Object.entries(before)) {
    if (now[id] && (await pixelsApart(page, at, now[id])) > 1) moved.push(id);
  }
  return moved;
}

const shownIds = (page: Page): Promise<string[]> =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  page.evaluate(() => (window as any).__gu.ws.result.nodes.map((n: { id: string }) => n.id));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const expands = (page: Page): Promise<string[][]> => page.evaluate(() => (window as any).__gu.expands);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const hasSelection = (page: Page): Promise<boolean> => page.evaluate(() => (window as any).__gu.ws.hasSelection);

const status = (page: Page) => page.locator(".gu-selection-status");
const strip = (page: Page) => page.getByRole("group", { name: "Selection", exact: true });
const inspector = (page: Page) => page.getByRole("complementary", { name: "Inspector" });

async function showTable(page: Page) {
  await inspector(page).getByRole("tab", { name: "Selection" }).click();
  return inspector(page).locator(".gu-selection-table");
}

test.describe("the working set in 2D", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, "the layout checks read the desktop stage");

  test("remove and keep only move no node still shown, and undo puts them back within a pixel", async ({ page }) => {
    await open(page);
    await settled(page);
    const before = await positions(page);
    await select(page, ["richard", "jared", "gilfoyle"]);
    await (await showTable(page)).getByRole("button", { name: "Remove 3" }).click();
    await expect(page.getByRole("button", { name: "Undo remove" })).toBeFocused();
    await expect(status(page)).toHaveText("3 removed");
    expect(await shownIds(page)).not.toContain("richard");
    expect(await unmoved(page, before)).toEqual([]);
    await page.getByRole("button", { name: "Undo remove" }).press("Enter");
    await expect(status(page)).toHaveText("Remove undone");
    await expect(strip(page).getByText("3 selected")).toBeFocused();
    await expect.poll(() => shownIds(page)).toContain("richard");
    expect(await unmoved(page, before)).toEqual([]);
    for (const id of ["richard", "jared", "gilfoyle"]) expect(await pixelsApart(page, before[id], (await positions(page))[id])).toBeLessThanOrEqual(1);

    await (await showTable(page)).getByRole("button", { name: "Keep only 3" }).click();
    await expect(page.getByRole("button", { name: "Undo keep only" })).toBeFocused();
    expect((await shownIds(page)).sort()).toEqual(["gilfoyle", "jared", "richard"]);
    expect(await unmoved(page, before)).toEqual([]);
    await page.getByRole("button", { name: "Undo keep only" }).click();
    await expect.poll(async () => (await shownIds(page)).length).toBe(Object.keys(before).length);
    expect(await unmoved(page, before)).toEqual([]);
  });

  test("a multi-node expand moves no shown node, and undo takes it back", async ({ page }) => {
    await open(page);
    await settled(page);
    const before = await positions(page);
    await select(page, ["richard", "jared"]);
    await strip(page).getByRole("button", { name: "Expand", exact: true }).click();
    await expect(status(page)).toHaveText("6 added");
    expect(await expands(page)).toEqual([["richard", "jared"]]);
    await settled(page);
    expect(await unmoved(page, before)).toEqual([]);
    await page.getByRole("button", { name: "Undo expand" }).click();
    await expect.poll(async () => (await shownIds(page)).length).toBe(Object.keys(before).length);
  });

  test("one node's new nodes ring it", async ({ page }) => {
    await open(page);
    await settled(page);
    await select(page, ["ron"]);
    await inspector(page).getByRole("button", { name: "Expand neighbours" }).click();
    await expect(status(page)).toHaveText("3 added");
    await settled(page);
    const at = await positions(page);
    const spread = await Promise.all(["ron~1", "ron~2", "ron~3"].map((id) => pixelsApart(page, at.ron, at[id])));
    // Around the node: each new one nearer to it than the stage's half height, and all about as far from it
    const stage = (await page.locator(".gu-graph-stage").boundingBox())!;
    for (const d of spread) expect(d).toBeLessThan(stage.height / 2);
    expect(Math.max(...spread) / Math.min(...spread)).toBeLessThan(2);
  });
});

test.describe("expand from each place", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, "the menu and the card open on the desktop stage");

  test("the bar, the table, the Inspector, the menu and the card each call onExpand once with their ids", async ({ page }) => {
    // The n-th expansion asked for and answered (the same status text can follow two expansions)
    const answered = async (n: number) => {
      await expect.poll(async () => (await expands(page)).length).toBe(n);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await expect.poll(() => page.evaluate(() => (window as any).__gu.ws.pending)).toBe(false);
      await settled(page);
    };
    await open(page);
    await settled(page);
    await select(page, ["richard", "jared"]);
    await strip(page).getByRole("button", { name: "Expand", exact: true }).click();
    await answered(1);
    await expect(status(page)).toHaveText("6 added");
    await select(page, ["gilfoyle", "dinesh"]);
    await (await showTable(page)).getByRole("button", { name: "Expand 2" }).click();
    await answered(2);
    await select(page, ["monica"]);
    await inspector(page).getByRole("tab", { name: "Inspector" }).click();
    await inspector(page).getByRole("button", { name: "Expand neighbours" }).click();
    await answered(3);
    const russ = await nodeAt(page, "russ");
    await page.mouse.click(russ.x, russ.y, { button: "right" });
    await page.getByRole("menuitem", { name: "Expand" }).click();
    await answered(4);
    const ron = await nodeAt(page, "ron");
    await page.mouse.dblclick(ron.x, ron.y);
    const card = page.getByRole("dialog", { name: /Ron/ });
    await card.getByRole("button", { name: "Expand neighbours" }).press("Enter");
    await answered(5);
    expect(await expands(page)).toEqual([["richard", "jared"], ["gilfoyle", "dinesh"], ["monica"], ["russ"], ["ron"]]);
  });

  test("a press while an expansion is pending calls nothing, and Undo waits", async ({ page }) => {
    await open(page, "&slow=1");
    await settled(page);
    await select(page, ["richard", "jared"]);
    const expand = strip(page).getByRole("button", { name: "Expand", exact: true });
    await expand.click();
    await expect(expand).toHaveAttribute("aria-disabled", "true");
    // Pressed anyway (Playwright waits for an aria-disabled button to be enabled unless forced)
    await expand.click({ force: true });
    await (await showTable(page)).getByRole("button", { name: "Expand 2" }).click({ force: true });
    expect(await expands(page)).toEqual([["richard", "jared"]]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await page.evaluate(() => (window as any).__gu.answer());
    await expect(status(page)).toHaveText("6 added");
    await expect(expand).not.toHaveAttribute("aria-disabled", "true");
    // The same people again: Undo waits for the answer, which adds nothing, and the undo is still the expansion's
    await expand.click();
    const undo = page.getByRole("button", { name: "Undo expand" });
    await expect(undo).toHaveAttribute("aria-disabled", "true");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await page.evaluate(() => (window as any).__gu.answer());
    await expect(status(page)).toHaveText("Nothing new to add");
    await expect(undo).not.toHaveAttribute("aria-disabled", "true");
    expect(await expands(page)).toEqual([["richard", "jared"], ["richard", "jared"]]);
  });
});

test.describe("the node's actions", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, "the card opens on the desktop stage");

  test("from the Inspector by keyboard, Remove from view sending focus to Undo", async ({ page }) => {
    await open(page);
    await settled(page);
    await select(page, ["richard"]);
    const actions = inspector(page).getByRole("group", { name: "Node actions" });
    await actions.getByRole("button", { name: "Pin" }).focus();
    await page.keyboard.press("Enter");
    await expect(actions.getByRole("button", { name: "Unpin" })).toBeVisible();
    await actions.getByRole("button", { name: "Unpin" }).press("Enter");
    await actions.getByRole("button", { name: "Show neighbours only" }).press("Enter");
    await expect(page.getByRole("button", { name: "Undo show neighbours only" })).toBeFocused();
    await page.keyboard.press("Enter");
    await select(page, ["richard"]);
    await actions.getByRole("button", { name: "Remove from view" }).press("Enter");
    await expect(page.getByRole("button", { name: "Undo remove" })).toBeFocused();
    expect(await shownIds(page)).not.toContain("richard");
  });

  test("from the node's card by keyboard, Remove from view sending focus to Undo", async ({ page }) => {
    await open(page);
    await settled(page);
    const at = await nodeAt(page, "jared");
    await page.mouse.dblclick(at.x, at.y);
    const card = page.getByRole("dialog", { name: /Jared/ });
    await card.getByRole("button", { name: "Pin" }).press("Enter");
    await expect(card.getByRole("button", { name: "Unpin" })).toBeVisible();
    await card.getByRole("button", { name: "Show neighbours only" }).press("Enter");
    await expect.poll(async () => (await shownIds(page)).includes("monica")).toBe(false);
    // Focus went to Undo, which closed the card: open it again
    await expect(page.getByRole("button", { name: "Undo show neighbours only" })).toBeFocused();
    await settled(page);
    const again = await nodeAt(page, "jared");
    await page.mouse.dblclick(again.x, again.y);
    await card.getByRole("button", { name: "Remove from view" }).press("Enter");
    await expect(page.getByRole("button", { name: "Undo remove" })).toBeFocused();
    await expect(page.locator("body")).not.toBeFocused();
  });
});

test.describe("the selection table", () => {
  test("downloads the shown tab's rows as a CSV file", async ({ page }) => {
    await open(page);
    await settled(page);
    await select(page, ["richard", "jared", "gilfoyle"]);
    const table = await showTable(page);
    const [file] = await Promise.all([page.waitForEvent("download"), table.getByRole("button", { name: "Download CSV" }).click()]);
    expect(file.suggestedFilename()).toBe("selection-nodes.csv");
  });

  test("opens a row's item, and Back returns focus to the row", async ({ page }, info) => {
    await open(page);
    await settled(page);
    await select(page, ["richard", "jared", "gilfoyle"]);
    const table = await showTable(page);
    const row = table.getByRole("button", { name: "Jared" });
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(inspector(page).getByRole("heading", { name: "Jared" })).toBeFocused();
    await inspector(page).getByRole("button", { name: "Back to 3 selected" }).press("Enter");
    await expect(table.getByRole("button", { name: "Jared" })).toBeFocused();
    // The rows are one Tab stop: Down moves along them
    await page.keyboard.press("ArrowDown");
    await expect(table.getByRole("button", { name: "Gilfoyle" })).toBeFocused();
    await page.keyboard.press("Escape");
    expect(await hasSelection(page)).toBe(false);
    // On a phone the app closes the Inspector's drawer with the selection, and the shell hands focus back
    if (info.project.name === "phone") await expect(page.locator("body")).not.toBeFocused();
    else await expect(inspector(page).getByText("Select nodes on the graph to list them here.")).toBeFocused();
  });
});

test.describe("the stage's keys", () => {
  test("each key, its outcome in the status", async ({ page }) => {
    await open(page);
    await settled(page);
    const box = page.getByRole("button", { name: "Box select" });
    const lasso = page.getByRole("button", { name: "Lasso select" });
    await page.keyboard.press("b");
    await expect(status(page)).toHaveText("Box select on");
    await expect(box).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("s");
    await expect(status(page)).toHaveText("Lasso select on");
    await expect(lasso).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("s");
    await expect(status(page)).toHaveText("Lasso select off");
    await expect(lasso).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("l");
    await expect(status(page)).toHaveText("Labels off");
    await expect(page.getByRole("button", { name: "Labels" })).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("l");
    await page.keyboard.press("f");
    await expect(status(page)).toHaveText("Graph fitted");
    await select(page, ["richard", "jared"]);
    await page.keyboard.press("Escape");
    expect(await hasSelection(page)).toBe(false);
    await page.getByRole("radio", { name: "3D" }).click();
    await expect(page.locator(".gu-graph3d")).toHaveAttribute("data-layout", "done", { timeout: 15_000 });
    await page.locator("body").press("b");
    await expect(status(page)).toHaveText("B and S work in 2D");
  });

  test("b, s, l and f typed in the editor, a field or the style popover are letters", async ({ page }) => {
    await open(page);
    await settled(page);
    const editor = page.getByRole("textbox", { name: "Query editor" });
    await editor.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" bslf");
    await expect(editor).toContainText("bslf");
    await select(page, ["richard", "jared"]);
    const filter = (await showTable(page)).getByRole("searchbox", { name: "Filter rows" });
    await filter.pressSequentially("bslf");
    await expect(filter).toHaveValue("bslf");
    await page.getByRole("list", { name: "Legend" }).getByRole("button", { name: "Change style of Person" }).click();
    const caption = page.getByRole("dialog", { name: "Style of Person" }).getByRole("combobox", { name: "Caption" });
    await caption.focus();
    for (const key of ["b", "s", "l", "f"]) await page.keyboard.press(key);
    await page.keyboard.press("Escape");
    await expect(status(page)).toHaveText("2 selected");
    await expect(page.getByRole("button", { name: "Box select" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: "Labels" })).toHaveAttribute("aria-pressed", "true");
  });

  test("no key acts under a dialog, with a page over the graph, or with another view shown", async ({ page }) => {
    await open(page);
    await settled(page);
    const box = page.getByRole("button", { name: "Box select" });
    await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
    await page.keyboard.press("b");
    await page.keyboard.press("Escape");
    await expect(box).toHaveAttribute("aria-pressed", "false");
    // A page over the workbench: the work area stays mounted, inert (on a phone the sidebar is a drawer first)
    const narrow = await page.getByRole("button", { name: "Open sidebar" }).isVisible();
    if (narrow) await page.getByRole("button", { name: "Open sidebar" }).click();
    await page.getByRole("button", { name: "Databases" }).click();
    if (narrow) await page.getByRole("button", { name: "Close sidebar" }).click();
    await expect(page.getByRole("heading", { name: "Databases" })).toBeVisible();
    await page.keyboard.press("b");
    await page.getByRole("button", { name: "Back to the graph" }).click();
    await expect(box).toHaveAttribute("aria-pressed", "false");
    // The table over the graph: enabled is false
    await page.getByRole("radio", { name: "Table" }).click();
    await page.locator("body").press("b");
    await page.getByRole("radio", { name: "Graph" }).click();
    await expect(box).toHaveAttribute("aria-pressed", "false");
    await page.locator("body").press("b");
    await expect(box).toHaveAttribute("aria-pressed", "true");
  });

  test("no key acts with the narrow sidebar drawer open", async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await open(page);
    await settled(page);
    await page.getByRole("button", { name: "Open sidebar" }).click();
    await expect(page.getByRole("complementary", { name: "Sidebar" })).toBeVisible();
    await page.keyboard.press("b");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("complementary", { name: "Sidebar" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Box select" })).toHaveAttribute("aria-pressed", "false");
  });

  test("with the canvas cursor set, the first Escape clears the cursor and the second the selection", async ({ page }) => {
    await open(page);
    await settled(page);
    await page.getByRole("group", { name: "Graph canvas" }).focus();
    await page.keyboard.press("ArrowRight");
    await select(page, ["richard", "jared"]);
    await page.getByRole("group", { name: "Graph canvas" }).press("Escape");
    expect(await hasSelection(page)).toBe(true);
    await page.getByRole("group", { name: "Graph canvas" }).press("Escape");
    expect(await hasSelection(page)).toBe(false);
  });

  test("the help lists every key with its action", async ({ page }) => {
    await open(page);
    await settled(page);
    await page.keyboard.press("?");
    const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    for (const action of ["Box select on or off (2D)", "Lasso select on or off (2D)", "Labels on or off", "Fit the graph to the view", "Clear the selection"]) {
      await expect(dialog.getByText(action)).toBeVisible();
    }
  });

  test("after a query and Ctrl+Enter, a drag on the graph and S turns lasso select on and types nothing", async ({ page }) => {
    await open(page);
    await settled(page);
    const editor = page.getByRole("textbox", { name: "Query editor" });
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("MATCH (n) RETURN n");
    await page.keyboard.press("ControlOrMeta+Enter");
    await settled(page);
    const stage = (await page.locator(".gu-graph-stage").boundingBox())!;
    // A drag on an empty part of the stage, near its top left corner
    await page.mouse.move(stage.x + 30, stage.y + stage.height - 30);
    await page.mouse.down();
    await page.mouse.move(stage.x + 60, stage.y + stage.height - 60, { steps: 4 });
    await page.mouse.up();
    await page.keyboard.press("s");
    await expect(status(page)).toHaveText("Lasso select on");
    await expect(editor).toHaveText("MATCH (n) RETURN n");
  });

  test("the switch turns B, S, L, F and ? off, and they stay off after a reload", async ({ page }) => {
    await open(page);
    await settled(page);
    await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
    await page.getByRole("checkbox", { name: "Single-key shortcuts" }).click();
    await page.getByRole("button", { name: "Close" }).click();
    await page.reload();
    await settled(page);
    for (const key of ["b", "s", "l", "f"]) await page.locator("body").press(key);
    await page.keyboard.press("Shift+?");
    await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Box select" })).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: "Labels" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
    await expect(page.getByRole("checkbox", { name: "Single-key shortcuts" })).not.toBeChecked();
  });
});

test.describe("keyboard walk", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, "the walk follows the desktop layout");

  test("the bar's buttons by Tab, Clear by Enter, focus never lost", async ({ page }) => {
    await open(page);
    await settled(page);
    await select(page, ["richard", "jared", "gilfoyle"]);
    await page.getByRole("button", { name: "Labels" }).focus();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      seen.push(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ""));
    }
    expect(seen).toEqual(expect.arrayContaining(["Expand", "Query", "Clear"]));
    await strip(page).getByRole("button", { name: "Query" }).press("Enter");
    await expect(page.getByRole("textbox", { name: "Query editor" })).toContainText('"richard", "jared", "gilfoyle"');
    await strip(page).getByRole("button", { name: "Clear" }).press("Enter");
    expect(await hasSelection(page)).toBe(false);
    await expect(page.getByRole("group", { name: "Graph canvas" })).toBeFocused();
  });
});

for (const theme of ["dark", "light"] as const) {
  test(`explorer ${theme} screenshot`, async ({ page }, info) => {
    await open(page, "", theme);
    await settled(page);
    await select(page, ["richard", "jared", "gilfoyle", "dinesh", "pied-piper"], ["e1", "e3", "e4", "e6", "e21", "e22", "e23", "e24"]);
    await page.mouse.move(1, 1);
    await expect(page).toHaveScreenshot(`explorer-${theme}-${info.project.name}.png`);
  });

  test(`explorer summary ${theme} screenshot`, async ({ page }, info) => {
    await open(page, "", theme);
    await settled(page);
    await select(page, ["richard", "jared", "gilfoyle", "dinesh", "pied-piper"]);
    await expect(inspector(page).getByRole("heading", { name: "5 selected" })).toBeVisible();
    await expect(inspector(page)).toHaveScreenshot(`explorer-summary-${theme}-${info.project.name}.png`);
  });

  test(`explorer table ${theme} screenshot`, async ({ page }, info) => {
    await open(page, "", theme);
    await settled(page);
    await select(page, ["richard", "jared", "gilfoyle", "dinesh", "pied-piper"]);
    const table = await showTable(page);
    await expect(table.getByRole("tab", { name: "Nodes (5)" })).toBeVisible();
    await expect(inspector(page)).toHaveScreenshot(`explorer-table-${theme}-${info.project.name}.png`);
  });
}

test("a long path's note keeps to three lines under the tools, clear of the graph's controls", async ({ page }) => {
  await open(page);
  await settled(page);
  // Every person picked one by one: a path of 17 legs
  const people = ["richard", "gilfoyle", "dinesh", "jared", "carla", "erlich", "jian-yang", "big-head", "gavin", "hoover", "denpok", "jack", "monica", "laurie", "peter", "ed", "russ", "ron"];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.evaluate((ids) => (window as any).__gu.ws.view.onSelectMany(ids, "click", []), people);
  const note = page.locator(".gu-graph-path-note").first();
  await expect(note).toContainText("Richard to Gilfoyle");
  const fit = await note.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const lines = (box.height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) / parseFloat(style.lineHeight);
    const controls = [".gu-legend", ".gu-zoom", ".gu-box-toggle"].map((s) => document.querySelector(s)!.getBoundingClientRect().top);
    return { lines: Math.round(lines), cut: el.scrollHeight > el.clientHeight, clear: box.bottom < Math.min(...controls) };
  });
  // The whole note is still the live region's text
  expect(fit).toEqual({ lines: 3, cut: true, clear: true });
  await expect(note).toContainText("Russ to Ron");
});
