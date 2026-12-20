import { expect, test } from "@playwright/test";

// A static page on the /page facade and page.css alone (demo/page.html): the parts a docs page shows, styled without
// the shell's sheet, in both themes
for (const theme of ["dark", "light"] as const) {
  test(`page facade ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(`/page.html?theme=${theme}`);
    await expect(page.getByRole("heading", { name: "Results on a page" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`page-facade-${theme}-${info.project.name}.png`, { fullPage: true });
  });

  test(`page facade dialog ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(`/page.html?theme=${theme}&dialog=1`);
    await expect(page.getByRole("dialog", { name: "A dialog on a page" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`page-facade-dialog-${theme}-${info.project.name}.png`);
  });
}

test("the page's parts work without the shell's sheet: the fold folds, the dialog opens and closes", async ({ page }) => {
  await page.goto("/page.html");
  // No rule of the shell reached the page
  const shellRules = await page.evaluate(() =>
    [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule) => rule.cssText.includes(".gu-shell {") || rule.cssText.includes(".gu-sidebar-item {")).length,
  );
  expect(shellRules).toBe(0);
  const fold = page.getByRole("button", { name: "More" });
  await expect(page.getByText("Every import from the root keeps working.")).toBeVisible();
  await fold.click();
  await expect(fold).toHaveAttribute("aria-expanded", "false");
  // Opened from the keyboard: WebKit, as Safari, gives a clicked button no focus, so only a focused opener gets it back
  const opener = page.getByRole("button", { name: "Open dialog" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "A dialog on a page" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});
