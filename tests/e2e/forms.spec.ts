import { expect, test, type Page } from "@playwright/test";

// The form parts in one native form, and a dialog holding a field and the kit's Select (?part=forms)

const settle = (page: Page) => page.evaluate(() => document.fonts.ready);

for (const theme of ["dark", "light"] as const) {
  test(`forms ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(`/?part=forms&theme=${theme}`);
    await expect(page.getByRole("form", { name: "New database" })).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot(`forms-${theme}-${info.project.name}.png`, { fullPage: true });
  });

  test(`forms dialog ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(`/?part=forms&theme=${theme}&dialog=1`);
    await expect(page.getByRole("dialog", { name: "Vector index" })).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot(`forms-dialog-${theme}-${info.project.name}.png`);
  });

  test(`forms select open ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(`/?part=forms&theme=${theme}`);
    await page.getByRole("combobox", { name: "Type" }).click();
    await expect(page.getByRole("listbox")).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot(`forms-select-${theme}-${info.project.name}.png`);
  });
}

test("Tab walks the form in order, Space toggles a box, and the arrows move in the select's list", async ({ page }) => {
  await page.goto("/?part=forms");
  await page.getByRole("textbox", { name: "Name" }).focus();
  const order = [
    page.getByRole("combobox", { name: "Type" }),
    page.getByRole("button", { name: /^Schema file/ }),
    page.getByRole("spinbutton", { name: "Memory limit (MB)" }),
    page.getByRole("checkbox", { name: "Write-ahead log" }),
    page.getByRole("checkbox", { name: "Backward edges" }),
    page.getByRole("checkbox", { name: "movies" }),
    page.getByRole("checkbox", { name: "papers" }),
    page.getByRole("checkbox", { name: "silicon-valley" }),
    page.getByRole("button", { name: "Create" }),
    page.getByRole("button", { name: "Open dialog" }),
  ];
  for (const next of order) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
  }
  const backward = page.getByRole("checkbox", { name: "Backward edges" });
  await backward.focus();
  await page.keyboard.press("Space");
  await expect(backward).toBeChecked();
  const type = page.getByRole("combobox", { name: "Type" });
  await type.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(type).toHaveText(/RDF/);
});

test("every named part submits under its name, the file too", async ({ page }) => {
  await page.goto("/?part=forms");
  await page.getByRole("textbox", { name: "Name" }).fill("movies");
  await page.locator('input[type="file"]').setInputFiles({ name: "schema.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(page.getByText("schema.json")).toBeVisible();
  await page.getByRole("form", { name: "New database" }).getByRole("spinbutton", { name: "Memory limit (MB)" }).focus();
  await page.keyboard.press("ArrowUp");
  await page.getByText("Backward edges").click();
  await page.getByRole("checkbox", { name: "papers" }).click();
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("status", { name: "Sent" })).toHaveText(
    "name=movies&schema=schema.json&memory=576&wal=on&backward=on&databases=movies&databases=papers",
  );
});

test("the number field keeps what was typed and steps to the grid", async ({ page }) => {
  await page.goto("/?part=forms");
  const memory = page.getByRole("spinbutton", { name: "Memory limit (MB)" });
  await memory.fill("52.3676");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(memory).toHaveValue("52.3676");
  await expect(memory).toHaveAttribute("aria-invalid", "true");
  await memory.fill("300");
  await expect(memory).not.toHaveAttribute("aria-invalid", "true");
  await memory.focus();
  await page.keyboard.press("ArrowUp");
  await expect(memory).toHaveValue("320");
});

test("the file's remove button hands focus back to the button that chooses one", async ({ page }) => {
  await page.goto("/?part=forms");
  await page.locator('input[type="file"]').setInputFiles({ name: "schema.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await page.getByRole("button", { name: "Remove schema.json" }).click();
  await expect(page.getByText("No file chosen")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Schema file/ })).toBeFocused();
});

test("an Escape in the dialog's select closes the list only; the next closes the dialog", async ({ page }) => {
  await page.goto("/?part=forms");
  // Opened from the keyboard: WebKit, as Safari, gives a clicked button no focus, so only a focused opener gets it back
  const opener = page.getByRole("button", { name: "Open dialog" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Vector index" });
  await expect(dialog).toBeVisible();
  // Focus starts on the first field
  await expect(dialog.getByRole("textbox", { name: "Index name" })).toBeFocused();
  const metric = dialog.getByRole("combobox", { name: "Metric" });
  await metric.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(metric).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("a click on the backdrop closes the dialog; a press that starts in a field and ends on the backdrop leaves it open", async ({ page }) => {
  await page.goto("/?part=forms&dialog=1");
  const dialog = page.getByRole("dialog", { name: "Vector index" });
  await expect(dialog).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Open dialog" }).click();
  const field = dialog.getByRole("textbox", { name: "Index name" });
  const box = (await field.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(4, 4, { steps: 4 });
  await page.mouse.up();
  await expect(dialog).toBeVisible();
});

test("? typed in a text field is text; elsewhere it opens the shortcut help, also with Shift", async ({ page }) => {
  await page.goto("/?part=forms");
  const name = page.getByRole("textbox", { name: "Name" });
  await name.click();
  await page.keyboard.type("why?");
  await expect(name).toHaveValue("why?");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator("body").click({ position: { x: 5, y: 600 } });
  await page.keyboard.press("Shift+?");
  const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(help).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(help).toHaveCount(0);
});

test("? typed in the query editor is text", async ({ page }) => {
  await page.goto("/?part=workbench");
  const editor = page.locator(".cm-content").first();
  await editor.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" ?");
  await expect(editor).toContainText("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toHaveCount(0);
});

// The Studio's dialogs, rebuilt from the package's parts under the form
const STUDIO = [
  { opener: "New database", dialog: "New database" },
  { opener: "New token", dialog: "New token" },
  { opener: "Back up", dialog: "Back up movies" },
  { opener: "Restore", dialog: "Restore from pre-import" },
] as const;

for (const theme of ["dark", "light"] as const) {
  for (const { opener, dialog } of STUDIO) {
    test(`studio ${opener.toLowerCase()} ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=forms&theme=${theme}`);
      await page.getByRole("button", { name: opener, exact: true }).click();
      if (opener === "New database") await page.getByRole("button", { name: "More options" }).click();
      await expect(page.getByRole("dialog", { name: dialog })).toBeVisible();
      await settle(page);
      await expect(page).toHaveScreenshot(`forms-studio-${opener.toLowerCase().replace(" ", "-")}-${theme}-${info.project.name}.png`);
    });
  }
}

test("Enter in a text field submits its Studio dialog", async ({ page }) => {
  await page.goto("/?part=forms");
  const submitted = page.getByRole("status", { name: "Submitted" });
  for (const [opener, field, text, sent] of [
    ["New database", "Name", "movies", "New database: movies"],
    ["New token", "Name", "ci", "New token: ci, read-only"],
    ["Back up", "Label (optional)", "nightly", "Back up: nightly"],
  ] as const) {
    await page.getByRole("button", { name: opener, exact: true }).click();
    await page.getByRole("dialog").getByRole("textbox", { name: field }).fill(text);
    await page.keyboard.press("Enter");
    await expect(submitted).toHaveText(sent);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  // The memory field is a text field too
  await page.getByRole("button", { name: "New database" }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "Name" }).fill("papers");
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("dialog").getByRole("spinbutton", { name: "Memory limit (MB)" }).focus();
  await page.keyboard.press("Enter");
  await expect(submitted).toHaveText("New database: papers");
});

test("every control of the New database dialog is reached by Tab, named, and works from the keyboard", async ({ page }) => {
  await page.goto("/?part=forms");
  const opener = page.getByRole("button", { name: "New database" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "New database" });
  const name = dialog.getByRole("textbox", { name: "Name" });
  await expect(name).toBeFocused();
  await page.keyboard.type("movies");
  await page.keyboard.press("Tab");
  const more = dialog.getByRole("button", { name: "More options" });
  await expect(more).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(more).toHaveAttribute("aria-expanded", "true");
  const order = [
    dialog.getByRole("combobox", { name: "Type" }),
    dialog.getByRole("combobox", { name: "Mode" }),
    dialog.getByRole("spinbutton", { name: "Memory limit (MB)" }),
    dialog.getByRole("combobox", { name: "LpgStore" }),
    dialog.getByRole("combobox", { name: "VectorStore" }),
    dialog.getByRole("combobox", { name: "TextIndex" }),
    dialog.getByRole("combobox", { name: "Catalog" }),
    dialog.getByRole("checkbox", { name: "Write-ahead log" }),
    dialog.getByRole("combobox", { name: "Commit durability" }),
    dialog.getByRole("checkbox", { name: "Backward edges" }),
    dialog.getByRole("button", { name: "Cancel" }),
    dialog.getByRole("button", { name: "Create database" }),
  ];
  for (const next of order) {
    await page.keyboard.press("Tab");
    await expect(next).toBeFocused();
  }
  // A type that needs its schema adds the file field, after the type
  const type = dialog.getByRole("combobox", { name: "Type" });
  await type.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(type).toHaveText(/JSON Schema/);
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: /^Schema file/ })).toBeFocused();
  // Space toggles a box; the tiers' list leaves "Keep on disk" out for a section that cannot spill
  const wal = dialog.getByRole("checkbox", { name: "Write-ahead log" });
  await wal.focus();
  await page.keyboard.press("Space");
  await expect(wal).not.toBeChecked();
  await expect(dialog.getByRole("combobox", { name: "Commit durability" })).toHaveCount(0);
  await dialog.getByRole("combobox", { name: "Catalog" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option")).toHaveText(["Automatic", "Keep in RAM"]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
});

test("the token, backup and restore dialogs' controls are reached by Tab and named", async ({ page }) => {
  await page.goto("/?part=forms");
  for (const [opener, controls] of [
    ["New token", [["combobox", "Role"], ["checkbox", "movies"], ["checkbox", "papers"], ["checkbox", "silicon-valley"], ["button", "Cancel"]]],
    ["Back up", [["button", "Cancel"], ["button", "Back up now"]]],
    ["Restore", [["button", "Cancel"], ["button", "Restore"]]],
  ] as const) {
    await page.getByRole("button", { name: opener, exact: true }).click();
    const dialog = page.getByRole("dialog");
    for (const [role, name] of controls) {
      await page.keyboard.press("Tab");
      await expect(dialog.getByRole(role, { name, exact: true })).toBeFocused();
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  }
  // Role picks by keyboard; its gloss is the option's second line
  await page.getByRole("button", { name: "New token" }).click();
  const role = page.getByRole("combobox", { name: "Role" });
  await role.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(role).toHaveText("read-write");
});

test("the restore-to-epoch row: a backup's pick sets the epoch, and an epoch no backup has picks none", async ({ page }) => {
  await page.goto("/?part=forms");
  const epoch = page.getByRole("spinbutton", { name: "Epoch" });
  const picks = page.getByRole("group", { name: "Backups" });
  await expect(picks.getByRole("button", { name: /^pre-import/ })).toHaveAttribute("aria-pressed", "true");
  await picks.getByRole("button", { name: /^#3/ }).click();
  await expect(epoch).toHaveValue("1198");
  await expect(page.getByRole("button", { name: "Restore to epoch 1,198" })).toBeVisible();
  await epoch.fill("1200");
  await expect(picks.getByRole("button", { pressed: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Restore to epoch 1,200" }).click();
  await expect(page.getByRole("status", { name: "Submitted" })).toHaveText("Restore to epoch 1,200");
});
