import { expect, test, type Page } from "@playwright/test";

// The demo editor reports each edit as window.__gu.query and each run as window.__gu.runs
const readQuery = (page: Page) =>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  page.evaluate(() => (window as any).__gu.query as string | undefined);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const readRuns = (page: Page) => page.evaluate(() => ((window as any).__gu.runs ?? 0) as number);

async function openEditor(page: Page) {
  await page.goto("/?part=editor&theme=dark");
  await page.getByRole("textbox", { name: "Query editor" }).click();
}

for (const chord of ["Control+Enter", "Meta+Enter"]) {
  test(`${chord} runs the query and leaves its text unchanged`, async ({ page }) => {
    await openEditor(page);
    await page.keyboard.press("Control+A");
    await page.keyboard.type("MATCH (n) RETURN n");
    await page.keyboard.press(chord);
    await expect.poll(() => readRuns(page)).toBe(1);
    await expect.poll(() => readQuery(page)).toBe("MATCH (n) RETURN n");
  });
}

test("typing over a select-all replaces the text without a stray line break", async ({ page }) => {
  await openEditor(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.type("x");
  await expect.poll(() => readQuery(page)).toBe("x");
});

test("inserted text of several characters over a select-all keeps no stray line break", async ({ page }) => {
  await openEditor(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText("日本😀");
  await expect.poll(() => readQuery(page)).toBe("日本😀");
});

test("text with a real line break inserted at the end of the document keeps it", async ({ page }) => {
  await openEditor(page);
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText("x\n");
  await expect.poll(() => readQuery(page)).toMatch(/x\n$/);
});

test("an IME composition over a select-all commits its text without a stray line break", async ({ page }) => {
  await openEditor(page);
  await page.keyboard.press("Control+A");
  // Chrome's IME path: composition updates, then the commit, as a Japanese keyboard sends them
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: "に", selectionStart: 1, selectionEnd: 1 });
  await cdp.send("Input.imeSetComposition", { text: "にほ", selectionStart: 2, selectionEnd: 2 });
  await cdp.send("Input.insertText", { text: "日本" });
  await expect.poll(() => readQuery(page)).toBe("日本");
  // The editor is out of the composition: the next key types plainly
  await page.keyboard.type("x");
  await expect.poll(() => readQuery(page)).toBe("日本x");
});
