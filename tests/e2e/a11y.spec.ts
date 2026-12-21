import axe, { type AxeResults } from "axe-core";
import { expect, test, type Locator, type Page } from "@playwright/test";

// axe-core over the demo pages the 0.6.0 parts are shown on, as kosmeo-view scans its own: WCAG 2.2 A and AA, each
// state in dark and light. It can't see inside a canvas

/** What axe finds on the page: each rule that fails, with the legend if it fails in it, or else the element. */
async function scan(page: Page): Promise<string[]> {
  await page.evaluate(axe.source);
  return page.evaluate(async () => {
    const { axe } = window as unknown as { axe: { run(options: object): Promise<AxeResults> } };
    const { violations } = await axe.run({ runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] });
    const found = violations.flatMap(({ id, nodes }) =>
      nodes.map(({ target }) => {
        const at = String(target[0]);
        return `${id}: ${document.querySelector(at)?.closest(".gu-legend") ? ".gu-legend" : at}`;
      }),
    );
    return [...new Set(found)].sort();
  });
}

/** Selects five nodes in the explorer's 2D view, as a box select does, once its working set has the view. */
async function selectFive(page: Page) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.waitForFunction(() => !!(window as any).__gu?.ws?.apis().view);
  await page.evaluate(() =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).__gu.ws.view.onSelectMany(["richard", "jared", "gilfoyle", "dinesh", "pied-piper"], "box", []),
  );
}

const inspector = (page: Page) => page.getByRole("complementary", { name: "Inspector" });

/**
 * A known gap, as "rule: where": a sidebar item's name is its label, and the counts it shows after it are its
 * description, so the name holds only part of its text. The sidebar is a closed drawer on a phone.
 */
const SIDEBAR_COUNTS = ["airline-routes", "papers", "silicon-valley"].map((name) => `label-content-name-mismatch: button[aria-label="${name}"]`);

/** A state to scan: its page, what shows once it is there, the gaps known in it ("rule: where"), and how to open it. */
const STATES: { name: string; url: string; open: (page: Page) => Locator; known?: string[] | ((phone: boolean) => string[]); act?: (page: Page) => Promise<void> }[] = [
  { name: "the form parts", url: "/?part=forms", open: (page) => page.getByRole("form", { name: "New database" }) },
  {
    name: "the form's select, its list open",
    url: "/?part=forms",
    open: (page) => page.getByRole("listbox"),
    act: (page) => page.getByRole("combobox", { name: "Type" }).click(),
  },
  { name: "a dialog with a field and the kit's Select", url: "/?part=forms&dialog=1", open: (page) => page.getByRole("dialog", { name: "Vector index" }) },
  ...[
    { opener: "New database", dialog: "New database" },
    { opener: "New token", dialog: "New token" },
    { opener: "Back up", dialog: "Back up movies" },
    { opener: "Restore", dialog: "Restore from pre-import" },
  ].map(({ opener, dialog }) => ({
    name: `the Studio's ${opener} dialog`,
    url: "/?part=forms",
    open: (page: Page) => page.getByRole("dialog", { name: dialog }),
    act: async (page: Page) => {
      await page.getByRole("button", { name: opener, exact: true }).click();
      if (opener === "New database") await page.getByRole("button", { name: "More options" }).click();
    },
  })),
  ...["Transaction", "Memory", "Import", "Vector"].map((tab) => ({
    name: `the ${tab} panel`,
    url: "/?part=panels&open=1",
    open: (page: Page) => page.getByRole("tab", { name: tab, selected: true }),
    act: (page: Page) => page.getByRole("tab", { name: tab }).click(),
  })),
  {
    name: "the explorer: the selection bar and the Inspector's summary",
    url: "/?part=explorer",
    open: (page) => inspector(page).getByRole("heading", { name: "5 selected" }),
    act: selectFive,
  },
  {
    name: "the explorer's selection table",
    url: "/?part=explorer",
    open: (page) => inspector(page).getByRole("tab", { name: "Nodes (5)" }),
    act: async (page) => {
      await selectFive(page);
      await inspector(page).getByRole("tab", { name: "Selection" }).click();
    },
  },
  {
    name: "the explorer's shortcut help",
    url: "/?part=explorer",
    open: (page) => page.getByRole("dialog", { name: "Keyboard shortcuts" }),
    act: async (page) => {
      await expect(page.locator(".gu-graph[data-layout=done]")).toBeVisible();
      await page.keyboard.press("?");
    },
  },
  {
    name: "the Inspector's edit form with a point in each system",
    url: "/?part=inspector&edit=1&points=1",
    open: (page) => page.getByRole("textbox", { name: "Latitude of office" }),
    act: (page) => page.getByRole("button", { name: "Edit" }).click(),
  },
  {
    name: "the model card filling a point",
    url: "/?part=model&edit=1&points=1",
    open: (page) => page.getByRole("combobox", { name: "System for office" }),
    act: (page) => page.getByRole("button", { name: "Fill property office" }).click(),
  },
  { name: "the graph with located nodes", url: "/?part=graph&located=1", open: (page) => page.locator(".gu-graph[data-layout=done]") },
  {
    name: "the workbench: query tabs, sidebar, graph, results table and status bar",
    url: "/?part=workbench&run=1",
    open: (page) => page.getByRole("table", { name: "Results" }),
    known: (phone) => (phone ? [] : SIDEBAR_COUNTS),
  },
  { name: "the 3D view with located nodes", url: "/?part=graph3d&located=1", open: (page) => page.locator(".gu-graph3d[data-layout=done]") },
];

for (const { name, url, open, known = [], act } of STATES) {
  for (const theme of ["dark", "light"] as const) {
    test(`axe finds nothing new: ${name}, ${theme}`, async ({ page }, info) => {
      // Faded in or out half way, a text has less contrast than it ends with
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`${url}&theme=${theme}`);
      await act?.(page);
      await expect(open(page).first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // Every animation that ends has ended (a spinner's never does)
      await page.evaluate(() =>
        Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => undefined))),
      );
      // A gap that is fixed fails here too: take it off the list
      expect(await scan(page)).toEqual(typeof known === "function" ? known(info.project.name.startsWith("phone")) : known);
      // The browser draws its own parts (scrollbars, form controls) in the theme's scheme
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme)).toBe(theme);
    });
  }
}
