import { expect, test, type Locator, type Page } from "@playwright/test";

// The query parameters (?part=params): a saved query's rows, and the params object the part gives (window.__gu.params)

const settle = (page: Page) => page.evaluate(() => document.fonts.ready);
const params = (page: Page) => page.evaluate(() => window.__gu?.params);

/** Picks `option` in a focused Select by keys only: ArrowDown opens it on the chosen option, then steps, Enter picks. */
async function chooseByKeys(page: Page, select: Locator, option: string) {
  await expect(select).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const highlighted = page.locator('[role="option"][data-highlighted]');
  await expect(highlighted).toHaveCount(1);
  for (let step = 0; step < 10 && (await highlighted.textContent()) !== option; step++) await page.keyboard.press("ArrowDown");
  await expect(highlighted).toHaveText(option);
  await page.keyboard.press("Enter");
  await expect(select).toHaveText(option);
}

for (const theme of ["dark", "light"] as const) {
  test(`params ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(`/?part=params&theme=${theme}`);
    await expect(page.getByRole("textbox", { name: "Latitude of $office" })).toHaveValue("37.4419");
    await settle(page);
    await expect(page).toHaveScreenshot(`params-${theme}-${info.project.name}.png`, { fullPage: true });
  });
}

test("adds, types, steps, moves and removes parameters by keyboard alone", async ({ page }) => {
  await page.goto("/?part=params&empty=1");
  const add = page.getByRole("button", { name: "Add parameter" });
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Name of parameter 1" })).toBeFocused();
  await page.keyboard.type("office");
  await page.keyboard.press("Tab");
  await chooseByKeys(page, page.getByRole("combobox", { name: "Type of $office" }), "point");
  // The point's system, then a text field per coordinate, where a minus can be typed
  await page.keyboard.press("Tab");
  await expect(page.getByRole("combobox", { name: "System of $office" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.type("37.4419");
  await page.keyboard.press("Tab");
  await page.keyboard.type("-122.143");
  expect(await params(page)).toEqual({ office: { $point: { crs: "wgs-84", longitude: -122.143, latitude: 37.4419 } } });

  // Past the row's buttons to Add parameter: a whole number, stepped with the arrows
  for (const name of ["Move $office up", "Move $office down", "Remove $office", "Add parameter"]) {
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name })).toBeFocused();
  }
  await page.keyboard.press("Enter");
  await page.keyboard.type("limit");
  await page.keyboard.press("Tab");
  await chooseByKeys(page, page.getByRole("combobox", { name: "Type of $limit" }), "integer");
  await page.keyboard.press("Tab");
  await page.keyboard.type("25");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("spinbutton", { name: "Value of $limit" })).toHaveValue("26");
  expect(Object.entries((await params(page))!)).toEqual([
    ["office", { $point: { crs: "wgs-84", longitude: -122.143, latitude: 37.4419 } }],
    ["limit", 26],
  ]);

  // Move up keeps the focus on the button pressed, now at the top, and says where the row went
  await page.keyboard.press("Tab");
  const up = page.getByRole("button", { name: "Move $limit up" });
  await expect(up).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(up).toBeFocused();
  await expect(up).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("status")).toHaveText("Moved $limit to 1 of 2.");
  expect(Object.keys((await params(page))!)).toEqual(["limit", "office"]);

  // Remove gives the focus to Add parameter
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Remove $limit" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(add).toBeFocused();
  expect(Object.keys((await params(page))!)).toEqual(["office"]);
});

test("a taken name and a value grafeo would not read show on their field, and the part gives null", async ({ page }) => {
  await page.goto("/?part=params");
  const limit = page.getByRole("textbox", { name: "Name of parameter 2" });
  await limit.fill("name");
  await expect(limit).toHaveAttribute("aria-invalid", "true");
  await expect(limit).toHaveAccessibleDescription("Another parameter has this name.");
  expect(await params(page)).toBeNull();
  await limit.fill("limit");
  const since = page.getByRole("textbox", { name: "Value of $since" });
  await since.fill("2026-02-30T00:00Z");
  await expect(since).toHaveAccessibleDescription("No such date.");
  await since.fill("2026-12-20T12:46:43.123456+01:00");
  await expect(since).not.toHaveAttribute("aria-invalid");
  expect(await params(page)).toMatchObject({ limit: 25, id: 9007199254740993n, since: { $timestamp_us: 1797767203123456 } });
  await expect(page.getByLabel("Sent params")).toContainText('"id":9007199254740993,');
});
