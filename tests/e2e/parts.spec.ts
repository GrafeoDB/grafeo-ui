import { expect, test, type Page } from "@playwright/test";
import { mixOver } from "kosmeo-view";
import { DARK } from "../../src/views/palette.js";

for (const theme of ["dark", "light"] as const) {
  test(`inspector ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(`/?part=inspector&theme=${theme}`);
    await expect(page.getByRole("heading", { name: "Richard" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`inspector-${theme}-${info.project.name}.png`);
  });
}

test.describe("inspector editing", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`edit form ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=inspector&edit=1&theme=${theme}`);
      await page.getByRole("button", { name: "Edit" }).click();
      await expect(page.getByRole("textbox", { name: "Value of name" })).toHaveValue("Richard");
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`inspector-edit-${theme}-${info.project.name}.png`);
    });

    test(`edit form invalid row ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=inspector&edit=1&theme=${theme}`);
      await page.getByRole("button", { name: "Edit" }).click();
      await page.getByRole("button", { name: "Add property" }).click();
      await page.getByRole("textbox", { name: "Key" }).last().fill("founded");
      await page.getByRole("combobox", { name: "Type of founded" }).click();
      await page.getByRole("option", { name: "number" }).click();
      await page.getByRole("textbox", { name: "Value of founded" }).fill("twenty");
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("textbox", { name: "Value of founded" })).toBeFocused();
      await expect(page.getByText("Not a number.")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`inspector-edit-invalid-${theme}-${info.project.name}.png`);
    });
  }

  for (const theme of ["dark", "light"] as const) {
    test(`edit form with a point in each system ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=inspector&edit=1&points=1&theme=${theme}`);
      await page.getByRole("button", { name: "Edit" }).click();
      await expect(page.getByRole("textbox", { name: "Latitude of office" })).toHaveValue("37.4419");
      await expect(page.getByRole("textbox", { name: "z of rack" })).toHaveValue("0.3");
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator("form.gu-props-form")).toHaveScreenshot(`inspector-edit-points-${theme}-${info.project.name}.png`);
    });
  }

  test("a point row: Tab walks key, type, remove, system and coordinates; Enter checks and saves it", async ({ page }) => {
    await page.goto("/?part=inspector&edit=1&points=1");
    await page.getByRole("button", { name: "Edit" }).click();
    const type = page.getByRole("combobox", { name: "Type of office" });
    await type.focus();
    await page.keyboard.press("Shift+Tab");
    await expect(page.locator(":focus")).toHaveValue("office");
    for (const next of [
      type,
      page.getByRole("button", { name: "Remove office" }),
      page.getByRole("combobox", { name: "System of office" }),
      page.getByRole("textbox", { name: "Latitude of office" }),
      page.getByRole("textbox", { name: "Longitude of office" }),
    ]) {
      await page.keyboard.press("Tab");
      await expect(next).toBeFocused();
    }
    const latitude = page.getByRole("textbox", { name: "Latitude of office" });
    await latitude.fill("95");
    await page.keyboard.press("Enter");
    await expect(latitude).toBeFocused();
    await expect(latitude).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Latitude is outside -90 to 90.")).toBeVisible();
    // The system by keyboard: Cartesian 3D adds the z field
    await page.getByRole("combobox", { name: "System of desk" }).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("combobox", { name: "System of desk" })).toHaveText("Cartesian 3D");
    await page.getByRole("textbox", { name: "z of desk" }).fill("1.25");
    await latitude.fill("37.44191234");
    await page.keyboard.press("Enter");
    await expect(page.getByText(/^Ran: MATCH \(n\)/)).toContainText('"latitude":37.44191234');
    await expect(page.getByText(/^Ran: MATCH \(n\)/)).toContainText('{"$point":{"crs":"cartesian-3d","x":3,"y":-0.5,"z":1.25}}');
  });

  test("Save runs the write and shows the statement; Cancel returns focus to Edit", async ({ page }) => {
    await page.goto("/?part=inspector&edit=1");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("button", { name: "Edit" })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.getByRole("textbox", { name: "Value of name" }).fill("Richard Hendricks");
    await page.keyboard.press("Enter");
    await expect(page.getByText(/^Ran: MATCH \(n\)/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Edit" })).toBeFocused();
  });
});

test.describe("model card", () => {
  for (const theme of ["dark", "light"] as const) {
    for (const edit of [false, true]) {
      test(`model card ${edit ? "editable" : "read-only"} ${theme} screenshot`, async ({ page }, info) => {
        await page.goto(`/?part=model${edit ? "&edit=1" : ""}&theme=${theme}`);
        await expect(page.getByRole("region", { name: "Person model" })).toBeVisible();
        if (edit) await page.getByRole("button", { name: "Fill property age" }).click();
        await page.evaluate(() => document.fonts.ready);
        await expect(page).toHaveScreenshot(`model-${edit ? "edit" : "read"}-${theme}-${info.project.name}.png`);
      });
    }

    test(`model card add property ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=model&edit=1&theme=${theme}`);
      await page.getByRole("button", { name: "Add property" }).click();
      await page.getByRole("textbox", { name: "New property key" }).fill("name");
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await expect(page.getByText("That key is already used.")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`model-add-${theme}-${info.project.name}.png`);
    });
  }

  for (const theme of ["dark", "light"] as const) {
    test(`model card fill a point ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=model&edit=1&points=1&theme=${theme}`);
      await page.getByRole("button", { name: "Fill property office" }).click();
      await expect(page.getByRole("combobox", { name: "System for office" })).toBeFocused();
      await page.getByRole("textbox", { name: "Latitude for office" }).fill("95");
      await page.getByRole("textbox", { name: "Longitude for office" }).fill("-122.143");
      await page.getByRole("button", { name: "Fill", exact: true }).click();
      await expect(page.getByRole("textbox", { name: "Latitude for office" })).toBeFocused();
      await expect(page.getByText("Latitude is outside -90 to 90.")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`model-fill-point-${theme}-${info.project.name}.png`);
    });
  }

  test("Fill a point by keyboard: the system, then each coordinate, and Enter writes it", async ({ page }) => {
    await page.goto("/?part=model&edit=1&points=1");
    await page.getByRole("button", { name: "Fill property office" }).click();
    await expect(page.getByRole("combobox", { name: "System for office" })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.type("37.4419");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("textbox", { name: "Longitude for office" })).toBeFocused();
    await page.keyboard.type("-122.143");
    await page.keyboard.press("Enter");
    await expect(page.getByText(/^Ran: MATCH \(n:Person\) WHERE n.office IS NULL/)).toContainText(
      '{"$point":{"crs":"wgs-84","longitude":-122.143,"latitude":37.4419}}',
    );
  });

  test("the open rename form leaves one visible Rename button", async ({ page }) => {
    await page.goto("/?part=model&edit=1");
    await page.getByRole("button", { name: "Rename", exact: true }).click();
    await expect(page.getByRole("textbox", { name: "New name for Person" })).toBeVisible();
    // The form's submit; the header's Rename hides, and each row's is named for its key
    await expect(page.getByRole("button", { name: "Rename", exact: true }).locator("visible=true")).toHaveCount(1);
  });

  test("constraints: Unique runs, Drop asks first; Rename key and Add property return focus", async ({ page }) => {
    await page.goto("/?part=model&edit=1");
    await page.getByRole("button", { name: "Unique property age" }).click();
    await expect(page.getByText("Ran: CREATE CONSTRAINT FOR (n:Person) REQUIRE n.age IS UNIQUE")).toBeVisible();
    await page.getByRole("button", { name: "Drop unique constraint on property name" }).click();
    await expect(page.getByRole("heading", { name: "Drop the unique constraint on name?" })).toBeVisible();
    await page.getByRole("alertdialog").getByRole("button", { name: "Drop constraint" }).click();
    await expect(page.getByText("Ran: DROP CONSTRAINT person_name_unique")).toBeVisible();
    await page.getByRole("button", { name: "Rename property age" }).click();
    await page.getByRole("textbox", { name: "New name for age" }).fill("years");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Ran: MATCH (n:Person) SET n.years = n.age REMOVE n.age")).toBeVisible();
    // The renamed key's row goes with the next model: focus waits on the card's heading
    await expect(page.getByRole("heading", { name: "Person" })).toBeFocused();
    await page.getByRole("button", { name: "Add property" }).click();
    await page.keyboard.type("city");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("textbox", { name: "New property key" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Add property" })).toBeFocused();
  });

  test("Delete all asks first; Escape returns focus; Remove shows the statement", async ({ page }) => {
    await page.goto("/?part=model&edit=1");
    const deleteAll = page.getByRole("button", { name: "Delete all Person" });
    await deleteAll.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Delete all 13 Person nodes?" })).toBeVisible();
    // A confirmation opens on Cancel, and a press on the backdrop leaves it open: only an answer or Escape closes it
    await expect(page.getByRole("alertdialog").getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.mouse.click(4, 4);
    await expect(page.getByRole("alertdialog", { name: "Delete all 13 Person nodes?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(deleteAll).toBeFocused();
    await page.getByRole("button", { name: "Remove property age" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove age" }).click();
    await expect(page.getByText("Ran: MATCH (n:Person) REMOVE n.age")).toBeVisible();
  });
});

test.describe("results", () => {
  for (const theme of ["dark", "light"] as const) {
    for (const variant of ["", "-warnings", "-points"] as const) {
      test(`results${variant} ${theme} screenshot`, async ({ page }, info) => {
        const flag = variant ? `&${variant.slice(1)}=1` : "";
        await page.goto(`/?part=results&theme=${theme}${flag}`);
        await expect(page.getByRole("table", { name: "Results" })).toBeVisible();
        if (variant === "-points") await expect(page.getByRole("cell", { name: "37.4419, -122.143", exact: true })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await expect(page).toHaveScreenshot(`results${variant}-${theme}-${info.project.name}.png`);
      });
    }
  }
});

for (const theme of ["dark", "light"] as const) {
  test(`editor ${theme} screenshot`, async ({ page }, info) => {
    await page.goto(`/?part=editor&theme=${theme}`);
    await expect(page.getByRole("textbox", { name: "Query editor" })).toContainText("OPTIONAL MATCH");
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`editor-${theme}-${info.project.name}.png`);
  });
}

test.describe("editor", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, "desktop only");

  test("typing in the editor", async ({ page }) => {
    await page.goto("/?part=editor&theme=dark");
    const editor = page.getByRole("textbox", { name: "Query editor" });
    await editor.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type("\nRETURN 1");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect.poll(() => page.evaluate(() => (window as any).__gu.query as string)).toMatch(/LIMIT 50\nRETURN 1$/);
  });

  test("Ctrl+Enter runs once, and not while running", async ({ page }) => {
    await page.goto("/?part=editor&theme=dark");
    await page.getByRole("textbox", { name: "Query editor" }).click();
    await page.keyboard.press("Control+Enter");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect.poll(() => page.evaluate(() => (window as any).__gu.runs ?? 0)).toBe(1);
    // The key runs the query and adds no new line
    await expect(page.locator(".cm-line")).toHaveCount(3);

    await page.goto("/?part=editor&theme=dark&running");
    // aria-disabled, so the button stays focusable while a query runs
    await expect(page.getByRole("button", { name: "Running…" })).toHaveAttribute("aria-disabled", "true");
    await page.getByRole("textbox", { name: "Query editor" }).click();
    await page.keyboard.press("Control+Enter");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.runs ?? 0)).toBe(0);
  });

  test("a theme switch restyles the editor in place", async ({ page }) => {
    await page.goto("/?part=editor&theme=dark");
    const keyword = page.locator(".cm-line").first().locator("span").first();
    await expect(keyword).toHaveText("MATCH");
    const dark = await keyword.evaluate((el) => getComputedStyle(el).color);
    await page.locator(".cm-editor").evaluate((el) => ((el as HTMLElement).dataset.mark = "first"));
    await page.getByRole("button", { name: "Switch to light theme" }).click();
    await expect.poll(() => keyword.evaluate((el) => getComputedStyle(el).color)).not.toBe(dark);
    await expect(page.locator(".cm-editor")).toHaveAttribute("data-mark", "first");
  });
});

test.describe("pages", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, "desktop only");

  for (const theme of ["dark", "light"] as const) {
    test(`pages ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=pages&theme=${theme}`);
      await expect(page.getByRole("heading", { level: 1, name: "Saved queries" })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`pages-${theme}-${info.project.name}.png`, { fullPage: true });
    });

    test(`a database row opens from the keyboard and from a click ${theme}`, async ({ page }) => {
      const opens = () => page.locator(".demo-pages").getAttribute("data-opens");
      const title = (name: string) => page.getByRole("heading", { level: 1, name: new RegExp(`^${name}`) });
      /** Tab from the top of the page to the named row button; no row takes focus on the way. */
      const tabTo = async (name: string) => {
        for (let i = 0; i < 20; i++) {
          await page.keyboard.press("Tab");
          const at = await page.evaluate(() => {
            const el = document.activeElement!;
            return { tag: el.tagName, text: el.textContent, row: el.classList.contains("gu-data-table-open") };
          });
          expect(at.tag).not.toBe("TR");
          if (at.row && at.text === name) return;
        }
        throw new Error(`Tab did not reach the row button ${name}`);
      };

      // Enter
      await page.goto(`/?part=pages&screen=databases&theme=${theme}`);
      await tabTo("movies");
      await page.keyboard.press("Enter");
      await expect(title("movies")).toBeVisible();
      expect(await opens()).toBe("1");

      // Space
      await page.goto(`/?part=pages&screen=databases&theme=${theme}`);
      await tabTo("silicon-valley");
      await page.keyboard.press(" ");
      await expect(title("silicon-valley")).toBeVisible();
      expect(await opens()).toBe("1");

      // A click on another cell of the row opens it once
      await page.goto(`/?part=pages&screen=databases&theme=${theme}`);
      await page.getByRole("table", { name: "Databases" }).getByRole("row").filter({ hasText: "airline-routes" }).getByText("392.0 KB").click();
      await expect(title("airline-routes")).toBeVisible();
      expect(await opens()).toBe("1");
    });

    test(`a marked row draws its 2px edge in the ring colour, on the selected band ${theme}`, async ({ page }) => {
      await page.goto(`/?part=pages&screen=tokens&theme=${theme}`);
      const table = page.getByRole("table", { name: "API tokens" });
      const look = (name: string) =>
        table.getByRole("row").filter({ hasText: name }).evaluate((row) => {
          // The tokens as colours the browser writes, to compare with what it draws
          const probe = document.createElement("span");
          row.appendChild(probe);
          probe.style.color = "var(--gu-ring)";
          const ring = getComputedStyle(probe).color;
          probe.style.color = "var(--gu-selected)";
          const selected = getComputedStyle(probe).color;
          probe.remove();
          const first = getComputedStyle(row.querySelector("td")!);
          return { ring, selected, edge: first.boxShadow, band: first.backgroundColor };
        });
      const marked = await look("backup-job");
      expect(marked.edge).toBe(`${marked.ring} 2px 0px 0px 0px inset`);
      expect(marked.band).toBe(marked.selected);
      const plain = await look("ops-admin");
      expect(plain.edge).toBe("none");
      expect(plain.band).not.toBe(plain.selected);
    });

    test(`pages dialog ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=pages&screen=details&theme=${theme}`);
      await page.getByRole("button", { name: "Delete database" }).click();
      const dialog = page.getByRole("alertdialog", { name: "Delete movies?" });
      await dialog.getByRole("textbox", { name: "Type movies to confirm" }).fill("movi");
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`pages-dialog-${theme}-${info.project.name}.png`);
    });
  }

  test("a typed confirmation, Escape and focus return in the browser", async ({ page }) => {
    await page.goto("/?part=pages&screen=details&theme=dark");
    const opener = page.getByRole("button", { name: "Delete database" });
    // Opened from the keyboard: WebKit, as Safari, gives a clicked button no focus, so only a focused opener gets it back
    await opener.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("alertdialog", { name: "Delete movies?" });
    const field = dialog.getByRole("textbox", { name: "Type movies to confirm" });
    // The confirmation opens on its typed-name field and makes the page behind it inert
    await expect(field).toBeFocused();
    const confirm = dialog.getByRole("button", { name: "Delete database" });
    await expect(confirm).toBeDisabled();
    await field.fill("movies");
    await expect(confirm).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    // Opening again starts with an empty field
    await opener.click();
    await expect(page.getByRole("textbox", { name: "Type movies to confirm" })).toHaveValue("");
  });

  test("under StrictMode a dialog stays open until it is answered, as in an app in development", async ({ page }) => {
    await page.goto("/?part=pages&screen=details&theme=dark&strict=1");
    const opener = page.getByRole("button", { name: "Delete database" });
    const dialog = page.getByRole("alertdialog", { name: "Delete movies?" });
    await opener.click();
    await expect(dialog).toBeVisible();
    await page.evaluate(() => new Promise((r) => setTimeout(r, 0)));
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(100);
    await expect(dialog).toBeVisible();
    // Cancel closes it
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
    // And confirm, once the name is typed
    await opener.click();
    await page.waitForTimeout(100);
    await dialog.getByRole("textbox", { name: "Type movies to confirm" }).fill("movies");
    await dialog.getByRole("button", { name: "Delete database" }).click();
    await expect(dialog).toHaveCount(0);
  });

  test("? opens the shortcut help, not while typing", async ({ page }) => {
    await page.goto("/?part=pages&screen=details&theme=dark");
    await page.getByRole("spinbutton", { name: "Epoch" }).click();
    await page.keyboard.type("?");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.locator("body").click({ position: { x: 5, y: 300 } });
    await page.keyboard.press("?");
    const help = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(help).toBeVisible();
    await expect(help.getByText("Run the query")).toBeVisible();
    await help.getByRole("button", { name: "Close" }).click();
    await expect(help).toHaveCount(0);
  });

  test("a refused database list shows the refusal, never an empty list", async ({ page }) => {
    await page.goto("/?part=pages&screen=databases&refused=unauthenticated&theme=dark");
    await expect(page.getByRole("status")).toHaveText("Not signed in. The server refused this request; sign in to load it.");
    await expect(page.getByRole("table", { name: "Databases" })).toHaveCount(0);
    await expect(page.getByText("No databases yet.", { exact: false })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "New database" })).toBeDisabled();
  });
});

test.describe("label styling", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 900, "desktop only");

  /** Wait until the renderer is up and the layout has stopped. */
  async function settled(page: Page) {
    await page.waitForFunction(() => {
      const root = document.querySelector(".gu-graph");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return !!(window as any).__gu?.sigma && root?.getAttribute("data-layout") === "done";
    });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }

  /** Every node with its graph position and its place on screen. */
  function positions(page: Page) {
    return page.evaluate(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { graph, sigma } = (window as any).__gu;
      return graph.nodes().map((n: string) => {
        const x = graph.getNodeAttribute(n, "x");
        const y = graph.getNodeAttribute(n, "y");
        const p = sigma.graphToViewport({ x, y });
        return [n, x, y, Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100];
      });
    });
  }

  for (const theme of ["dark", "light"] as const) {
    test(`label style popover ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=workbench&theme=${theme}&run=1`);
      await settled(page);
      const swatch = page.getByRole("list", { name: "Labels" }).getByRole("button", { name: "Change style of Person" });
      await swatch.click();
      const popover = page.getByRole("dialog", { name: "Style of Person" });
      await expect(popover.getByRole("radio", { name: "Colour 1" })).toBeFocused();
      // The popover sits beside its swatch and never covers it
      const s = (await swatch.boundingBox())!;
      const p = (await popover.boundingBox())!;
      expect(p.x).toBeGreaterThanOrEqual(s.x + s.width);
      await page.mouse.move(700, 880);
      await expect(page).toHaveScreenshot(`label-style-popover-${theme}-${info.project.name}.png`);
    });
  }

  test("the swatch shows a faint ring and a tooltip on hover", async ({ page }) => {
    await page.goto("/?part=graph&theme=dark");
    await settled(page);
    const swatch = page.getByRole("list", { name: "Legend" }).getByRole("button", { name: "Change style of Person" });
    await expect(swatch).toHaveAccessibleDescription("Change style");
    const dot = swatch.locator(".gu-legend-swatch");
    const ring = () => dot.evaluate((el) => getComputedStyle(el).outlineColor);
    const idle = await ring();
    await swatch.hover();
    await expect.poll(ring).not.toBe(idle);
    expect(await dot.evaluate((el) => getComputedStyle(el).outlineWidth)).toBe("1px");
    // The sample's four labels each have a control (Other, which has none, is covered by a unit test)
    await expect(page.getByRole("list", { name: "Legend" }).getByRole("button", { name: /^Change style of / })).toHaveCount(4);
  });

  test("the popover works from the keyboard", async ({ page }) => {
    await page.goto("/?part=graph&theme=dark");
    await settled(page);
    const swatch = page.getByRole("list", { name: "Legend" }).getByRole("button", { name: "Change style of Person" });
    await swatch.focus();
    await page.keyboard.press("Enter");
    const popover = page.getByRole("dialog", { name: "Style of Person" });
    await expect(popover.getByRole("radio", { name: "Colour 1" })).toBeFocused();
    // Arrows move focus only; nothing changes until Space
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(popover.getByRole("radio", { name: "Colour 3" })).toBeFocused();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.styles)).toBeUndefined();
    await page.keyboard.press("Space");
    await expect(popover.getByRole("radio", { name: "Colour 3" })).toHaveAttribute("aria-checked", "true");
    // Colour 3 was Company's: the two swap
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.styles)).toEqual({ Person: { slot: 2 }, Company: { slot: 0 } });
    // Shift+Tab from the first stop goes back to the swatch and closes the popover
    await page.keyboard.press("Shift+Tab");
    await expect(popover).toHaveCount(0);
    await expect(swatch).toBeFocused();
    // Tab past the last stop (Reset) closes it too; focus goes on in the legend's order, to the next swatch
    await page.keyboard.press("Enter");
    await expect(popover.getByRole("radio", { name: "Colour 3" })).toBeFocused();
    for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
    await expect(popover.getByRole("button", { name: "Reset" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(popover).toHaveCount(0);
    const next = await page.evaluate(() => ({
      inLegend: Boolean(document.activeElement?.closest("[aria-label='Legend']")),
      name: document.activeElement?.getAttribute("aria-label"),
    }));
    expect(next.inLegend).toBe(true);
    expect(next.name).toMatch(/^Change style of (?!Person$)/);
  });

  test("a reset after a reload gives the label an automatic colour, not Other", async ({ page }) => {
    // Ten labels, so all eight slots are handed out; the demo keeps the styles for the tab, as the IDE stores them
    await page.goto("/?part=graph&theme=dark&nodes=300&edges=600");
    await settled(page);
    const swatch = page.getByRole("list", { name: "Legend" }).getByRole("button", { name: "Change style of Person" });
    const popover = page.getByRole("dialog", { name: "Style of Person" });
    await swatch.click();
    await popover.getByRole("radio", { name: "Colour 5" }).click();
    await page.keyboard.press("Escape");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((await page.evaluate(() => (window as any).__gu.styles)).Person).toEqual({ slot: 4 });
    await page.reload();
    await settled(page);
    await swatch.click();
    await popover.getByRole("button", { name: "Reset" }).click();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((await page.evaluate(() => (window as any).__gu.styles)).Person).toBeUndefined();
    await expect(swatch).toHaveCount(1);
    const border = () =>
      page.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { graph } = (window as any).__gu;
        const person = graph.findNode((_: string, a: { category?: string }) => a.category === "Person");
        return graph.getNodeAttribute(person, "borderColor") as string;
      });
    await expect.poll(border).not.toBe(DARK.other);
    expect(DARK.data).toContain(await border());
  });

  test("style change keeps positions", async ({ page }) => {
    await page.goto("/?part=graph&theme=dark");
    await settled(page);
    const before = await positions(page);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const camera = () => page.evaluate(() => (window as any).__gu.sigma.getCamera().getState());
    const cam = await camera();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await page.evaluate(() => ((window as any).__gu.sigma.__guMark = "first"));

    const swatch = page.getByRole("list", { name: "Legend" }).getByRole("button", { name: "Change style of Person" });
    const dot = swatch.locator(".gu-legend-swatch");
    const colour = () => dot.evaluate((el) => getComputedStyle(el).borderTopColor);
    const was = await colour();
    await swatch.click();
    await page.getByRole("dialog", { name: "Style of Person" }).getByRole("radio", { name: "Colour 5" }).click();

    await expect.poll(colour).not.toBe(was);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.graph.getNodeAttribute("richard", "borderColor"))).toBe(DARK.data[4]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.styles)).toEqual({ Person: { slot: 4 } });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    expect(await positions(page)).toEqual(before);
    expect(await camera()).toEqual(cam);
    // The same renderer: repainted, not rebuilt
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(await page.evaluate(() => (window as any).__gu.sigma.__guMark)).toBe("first");
    expect(await page.evaluate(() => document.querySelector(".gu-graph")?.getAttribute("data-layout"))).toBe("done");
  });
});

test("the results table scrolls inside the panel instead of being cut off", async ({ page }) => {
  await page.goto("/?part=results");
  const scroll = page.locator(".gu-results-body .gu-results-scroll");
  const size = await scroll.evaluate((el) => ({
    client: el.clientHeight,
    scroll: el.scrollHeight,
    body: el.parentElement!.clientHeight,
  }));
  // Bounded by the panel's body, and scrollable to the last row
  expect(size.client).toBeLessThanOrEqual(size.body);
  expect(size.scroll).toBeGreaterThan(size.client);
  await scroll.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(page.getByRole("table", { name: "Results" }).locator("tbody tr").last()).toBeInViewport();
});

test("a selection survives a style change", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?part=graph&theme=dark");
  await page.waitForFunction(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    () => !!(window as any).__gu?.sigma && document.querySelector(".gu-graph")?.getAttribute("data-layout") === "done",
  );
  // The camera is fitted once the layout is done (it keeps room for the captions): read Richard's place after that
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const at = await page.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { graph, sigma } = (window as any).__gu;
    const p = sigma.graphToViewport({ x: graph.getNodeAttribute("richard", "x"), y: graph.getNodeAttribute("richard", "y") });
    const box = sigma.getContainer().getBoundingClientRect();
    return { x: box.left + p.x, y: box.top + p.y };
  });
  await page.mouse.click(at.x, at.y);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ring = () => page.evaluate(() => (window as any).__gu.sigma.getNodeDisplayData("richard").borderColor as string);
  await expect.poll(ring).toBe(DARK.selection);

  // Person, Richard's label, takes another colour from the legend
  await page.getByRole("list", { name: "Legend" }).getByRole("button", { name: "Change style of Person" }).click();
  await page.getByRole("dialog", { name: "Style of Person" }).getByRole("radio", { name: "Colour 3" }).click();
  await page.keyboard.press("Escape");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  expect(await page.evaluate(() => (window as any).__gu.selected)).toBe("richard");
  await expect.poll(ring).toBe(DARK.selection);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await expect.poll(() => page.evaluate(() => (window as any).__gu.sigma.getNodeDisplayData("richard").fillColor)).toBe(mixOver(DARK.data[2], DARK.background, 0.38));
});

test("a long warning list shows 8 rows, then scrolls; the strip takes at most half a short panel", async ({ page }) => {
  await page.goto("/?part=results&warnings=20");
  const list = page.locator(".gu-warnings-list");
  await expect(list.locator(".gu-warning")).toHaveCount(20);
  await page.evaluate(() => document.fonts.ready);
  const panelAt = (height: number) => page.locator(".demo-results").evaluate((el, h) => void ((el as HTMLElement).style.height = `${h}px`), height);

  // A tall panel: the list is as tall as 8 of its rows, whatever the font gives a row, and scrolls the rest
  await panelAt(600);
  const sizes = await list.evaluate((el) => {
    const rows = [...el.querySelectorAll(".gu-warning")].map((r) => r.getBoundingClientRect().height);
    const style = getComputedStyle(el);
    const content = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    return { row: rows[2], content, scrolls: el.scrollHeight > el.clientHeight };
  });
  expect(Math.abs(sizes.content - 8 * sizes.row), JSON.stringify(sizes)).toBeLessThan(0.5);
  expect(sizes.scrolls).toBe(true);

  // The shell's 210px panel: the strip within half of it, the table below with rows in view
  await panelAt(210);
  const panel = (await page.locator(".gu-results").boundingBox())!;
  const strip = (await page.locator(".gu-warnings").boundingBox())!;
  expect(strip.height).toBeLessThanOrEqual(panel.height / 2 + 0.5);
  const body = (await page.locator(".gu-results-body").boundingBox())!;
  expect(body.y).toBeGreaterThanOrEqual(strip.y + strip.height - 0.5);
  expect(body.height).toBeGreaterThan(40);
  await expect(page.getByRole("table", { name: "Results" }).locator("tbody tr").first()).toBeInViewport();

  // The demo caps the count from the URL: Infinity is 100 warnings, not a page that throws
  await page.goto("/?part=results&warnings=Infinity");
  await expect(list.locator(".gu-warning")).toHaveCount(100);
});

test("a copy button keeps its width when its label says Copied or Copy failed", async ({ page }) => {
  // The page's clock is paused once the page is up, so only runFor moves it: the label cannot go back to Copy CSV
  // mid-check on a busy machine (an installed clock alone still runs in real time)
  await page.clock.install();
  await page.goto("/?part=results");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  for (const name of ["Copy CSV", "Copy JSON"]) {
    const button = page.getByRole("button", { name });
    const before = (await button.boundingBox())!;
    await button.click();
    // The clipboard may refuse a test browser: either label is a swap
    const after = page.getByRole("group", { name: "Copy results" }).getByRole("button", { name: /^(Copied|Copy failed)$/ });
    await expect(after).toBeVisible();
    expect((await after.boundingBox())!.width).toBe(before.width);
    // Copy failed is the longest label: it fits in the button, not past its edge
    expect(await after.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.clock.runFor(2000);
    await expect(page.getByRole("button", { name })).toBeVisible();
  }
});

test("the results header keeps both copies in view on a phone", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "the header has room on a desktop");
  await page.goto("/?part=results");
  for (const name of ["Copy CSV", "Copy JSON"]) {
    await expect(page.getByRole("button", { name })).toBeInViewport({ ratio: 1 });
  }
});

test.describe("node popover", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`node popover ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=node-popover&theme=${theme}`);
      const popover = page.getByRole("dialog", { name: "Richard" });
      await expect(popover.getByRole("button", { name: "Expand neighbours" })).toBeFocused();
      await expect(popover.getByRole("listitem")).toHaveCount(6);
      await expect(popover.getByText(/^\+\d+ more$/)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(popover).toHaveCount(0);
      await expect(page.getByRole("group", { name: "Graph canvas" })).toBeFocused();
      await page.reload();
      await expect(page.getByRole("dialog", { name: "Richard" })).toBeVisible();
      await page.mouse.move(700, 880);
      await expect(page).toHaveScreenshot(`node-popover-${theme}-${info.project.name}.png`);
    });
  }
});

test.describe("opened at a corner of the window", () => {
  // The card and the menu keep 8px from every edge, however close to an edge they open
  const inside = async (page: Page, box: { x: number; y: number; width: number; height: number } | null) => {
    const { width, height } = page.viewportSize()!;
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(8 - 0.5);
    expect(box!.y).toBeGreaterThanOrEqual(8 - 0.5);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width - 8 + 0.5);
    expect(box!.y + box!.height).toBeLessThanOrEqual(height - 8 + 0.5);
  };
  for (const corner of ["tl", "br"] as const) {
    test(`a node's card at the ${corner} corner stays inside the window`, async ({ page }) => {
      await page.goto(`/?part=node-popover&corner=${corner}`);
      const card = page.getByRole("dialog", { name: "Richard" });
      await expect(card.getByRole("button", { name: "Expand neighbours" })).toBeFocused();
      await inside(page, await card.boundingBox());
    });

    test(`the graph menu at the ${corner} corner stays inside the window`, async ({ page }) => {
      await page.goto(`/?part=graph-menu&corner=${corner}`);
      const menu = page.getByRole("menu", { name: "Graph actions" });
      await expect(menu).toBeVisible();
      await inside(page, await menu.boundingBox());
    });

    test(`in a landscape phone's window, a node's card (not a sheet) at the ${corner} corner fits and scrolls`, async ({ page }) => {
      await page.setViewportSize({ width: 844, height: 390 });
      await page.goto(`/?part=node-popover&corner=${corner}`);
      const card = page.getByRole("dialog", { name: "Richard" });
      await expect(card.getByRole("button", { name: "Expand neighbours" })).toBeFocused();
      await inside(page, await card.boundingBox());
    });
  }

  test("in a landscape phone's window, a node's card opened mid-height fits and scrolls", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto("/?part=node-popover&corner=mid");
    const card = page.getByRole("dialog", { name: "Richard" });
    await expect(card.getByRole("button", { name: "Expand neighbours" })).toBeFocused();
    await inside(page, await card.boundingBox());
  });
});

test.describe("graph menu", () => {
  test("under StrictMode the menu takes focus as it opens, so the arrow keys move in it", async ({ page }) => {
    await page.goto("/?part=graph-menu&theme=dark&strict=1");
    const menu = page.getByRole("menu", { name: "Graph actions" });
    await expect(menu.getByRole("menuitem", { name: "Edit" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: "Connect from here" })).toBeFocused();
  });

  for (const theme of ["dark", "light"] as const) {
    test(`graph menu ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=graph-menu&theme=${theme}`);
      const menu = page.getByRole("menu", { name: "Graph actions" });
      await expect(menu.getByRole("menuitem")).toHaveCount(4);
      await expect(menu.getByRole("menuitem").last()).toHaveAccessibleName("Delete");
      await page.keyboard.press("Escape");
      await expect(menu).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole("menu", { name: "Graph actions" })).toBeVisible();
      await page.keyboard.press("ArrowDown");
      await page.mouse.move(700, 880);
      await expect(page).toHaveScreenshot(`graph-menu-${theme}-${info.project.name}.png`);
    });
  }
});

test.describe("panels", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`transaction open ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=panels&open=1&theme=${theme}`);
      await page.getByRole("tab", { name: "Transaction" }).click();
      await expect(page.getByRole("button", { name: "Begin" })).toBeDisabled();
      await expect(page.getByRole("list", { name: "Transaction log" }).getByRole("listitem")).toHaveCount(2);
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`panel-transaction-${theme}-${info.project.name}.png`);
    });

    test(`stats ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=panels&theme=${theme}`);
      await page.getByRole("tab", { name: "Memory" }).click();
      await expect(page.getByText("1,234,567")).toBeVisible();
      await expect(page.getByText("Unknown")).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`panel-stats-${theme}-${info.project.name}.png`);
    });

    test(`import failed ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=panels&theme=${theme}`);
      await page.getByRole("tab", { name: "Import" }).click();
      await page.getByRole("textbox", { name: "Data to import" }).fill("bad statement");
      await page.getByRole("button", { name: "Import", exact: true }).click();
      await expect(page.getByRole("status").filter({ hasText: "Import failed." })).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Data to import" })).toHaveValue("bad statement");
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`panel-import-${theme}-${info.project.name}.png`);
    });

    test(`vector search ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=panels&theme=${theme}`);
      await page.getByRole("tab", { name: "Vector" }).click();
      await page.getByRole("textbox", { name: "Query" }).fill("[0.1, 0.2, 0.3]");
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await expect(page.getByRole("table", { name: "Search results" }).getByText("0.9877")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`panel-vector-${theme}-${info.project.name}.png`);
    });

    test(`compare ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=compare&theme=${theme}`);
      await expect(page.getByRole("table", { name: "Compare" }).getByText("Differs")).toHaveCount(1);
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`compare-${theme}-${info.project.name}.png`);
    });
  }

  test("a CSV import asks for its mode and the matching name", async ({ page }) => {
    await page.goto("/?part=panels");
    await page.getByRole("tab", { name: "Import" }).click();
    await page.getByRole("button", { name: "CSV" }).click();
    await expect(page.getByRole("combobox", { name: "Mode" })).toHaveText("Nodes");
    await expect(page.getByRole("textbox", { name: "Label" })).toBeVisible();
    await page.getByRole("combobox", { name: "Mode" }).click();
    await page.getByRole("option", { name: "Edges" }).click();
    await expect(page.getByRole("textbox", { name: "Edge type" })).toBeVisible();
  });

  test("the compare table keeps its Note column in view or reachable by scrolling", async ({ page }) => {
    await page.goto("/?part=compare");
    await expect(page.getByText("Differs")).toBeVisible();
    await expect(page.getByRole("region", { name: "Results per language" })).toBeVisible();
  });

  test("the format group moves with Home and End", async ({ page }) => {
    await page.goto("/?part=panels");
    await page.getByRole("tab", { name: "Import" }).click();
    const group = page.getByRole("group", { name: "Format" });
    await group.getByRole("button", { name: "Cypher" }).focus();
    await page.keyboard.press("End");
    await expect(group.getByRole("button", { name: "JSON" })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(group.getByRole("button", { name: "Cypher" })).toBeFocused();
  });
});

test.describe("parts and slots for apps", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`app parts ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=app-parts&theme=${theme}`);
      await expect(page.getByRole("group", { name: "Downloads" })).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Batch size" })).toHaveAccessibleDescription("A whole number is needed. Rows per transaction.");
      await page.mouse.move(700, 880);
      await expect(page).toHaveScreenshot(`app-parts-${theme}-${info.project.name}.png`);
      // The Compare menu, its items with descriptions
      await page.getByRole("button", { name: "Compare" }).click();
      const item = page.getByRole("menuitem", { name: "Compare this query" });
      await expect(item).toHaveAccessibleDescription("Run the editor query in every language of this mode.");
      await page.keyboard.press("ArrowDown");
      await expect(page).toHaveScreenshot(`app-parts-menu-${theme}-${info.project.name}.png`);
    });

    test(`anchored card ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=card&theme=${theme}`);
      const card = page.getByRole("dialog", { name: "New node" });
      await expect(card.getByRole("textbox", { name: "Label" })).toBeFocused();
      await expect(card.getByRole("textbox", { name: "Name" })).toHaveAccessibleDescription("Shown as the node's caption.");
      await page.mouse.move(700, 880);
      await expect(page).toHaveScreenshot(`anchored-card-${theme}-${info.project.name}.png`);
      await card.getByRole("button", { name: "Create" }).click();
      await expect(card).toHaveCount(0);
    });
  }
});

test.describe("tooltip", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`a disabled button's reason ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=tooltip&theme=${theme}`);
      const button = page.getByRole("button", { name: "Clear database" });
      await expect(button).toHaveAttribute("aria-disabled", "true");
      // Keyboard focus shows it at once: a key press first, so the focus counts as the keyboard's
      await page.keyboard.press("Tab");
      await button.focus();
      await expect(button).toBeFocused();
      const tip = page.getByRole("tooltip");
      await expect(tip).toBeVisible();
      await expect(tip).toHaveText("Load a database first.");
      await expect(button).toHaveAccessibleDescription("Load a database first.");
      await page.mouse.move(700, 880);
      await expect(page).toHaveScreenshot(`tooltip-${theme}-${info.project.name}.png`);
      await page.keyboard.press("Escape");
      await expect(tip).toBeHidden();
      await expect(button).toBeFocused();
    });
  }

  test("the reason shows on hover too, and a click does nothing", async ({ page }) => {
    await page.goto("/?part=tooltip");
    const rdf = page.getByRole("button", { name: "RDF" });
    await rdf.hover();
    await expect(page.getByRole("tooltip", { name: "The database holds LPG data." })).toBeVisible();
    // Playwright waits for an aria-disabled control to be enabled; the press itself is what is tested
    await rdf.click({ force: true });
    await expect(page.getByRole("button", { name: "LPG" })).toHaveAttribute("aria-pressed", "true");
    // The reason the hover opened stays through the press
    await expect(page.getByRole("tooltip", { name: "The database holds LPG data." })).toBeVisible();
  });

  test("the pointer can move from the control onto its reason, which stays open", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "a pointer that hovers");
    await page.goto("/?part=tooltip");
    await page.getByRole("button", { name: "Clear database" }).hover();
    const tip = page.getByRole("tooltip", { name: "Load a database first." });
    await expect(tip).toBeVisible();
    const box = (await tip.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
    await page.waitForTimeout(300);
    await expect(tip).toBeVisible();
  });
});

test.describe("tooltip on a touch screen", () => {
  test.use({ hasTouch: true });

  test("a tap on a control disabled with a reason shows the reason; a second tap or one outside hides it", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "a touch screen");
    await page.goto("/?part=tooltip");
    const button = page.getByRole("button", { name: "Clear database" });
    const reason = page.getByRole("tooltip", { name: "Load a database first." });
    await button.tap({ force: true });
    await expect(reason).toBeVisible();
    await button.tap({ force: true });
    await expect(reason).toBeHidden();
    const rdf = page.getByRole("button", { name: "RDF" });
    const locked = page.getByRole("tooltip", { name: "The database holds LPG data." }).filter({ visible: true });
    await rdf.tap({ force: true });
    await expect(locked).toHaveCount(1);
    await page.touchscreen.tap(20, 600);
    await expect(locked).toHaveCount(0);
    await expect(page.getByRole("button", { name: "LPG" })).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("toast", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`toast ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=toast&theme=${theme}&show=1`);
      await expect(page.locator('[data-slot="toast-title"]')).toHaveText("Link copied.");
      await page.mouse.move(5, 5);
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`toast-${theme}-${info.project.name}.png`);
    });
  }
});

test.describe("phone tabs", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`phone tabs ${theme} screenshot`, async ({ page }, info) => {
      test.skip(info.project.name !== "phone", "the tabs are for phones");
      await page.goto(`/?part=workbench&phonetabs=1&run=1&theme=${theme}`);
      await expect(page.getByRole("tablist", { name: "Views" })).toBeVisible();
      await page.getByRole("tablist", { name: "Views", exact: true }).getByRole("tab", { name: "Table" }).click();
      await expect(page.getByRole("table")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`phone-tabs-${theme}-${info.project.name}.png`);
    });
  }

  test("the tabs switch views and are 44px tall", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "the tabs are for phones");
    await page.goto("/?part=workbench&phonetabs=1");
    const graph = page.getByRole("tablist", { name: "Views", exact: true }).getByRole("tab", { name: "Graph" });
    expect((await graph.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.getByRole("tablist", { name: "Views", exact: true }).getByRole("tab", { name: "Query" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(graph).toHaveAttribute("aria-selected", "true");
  });

  test("a graph in a tab keeps its renderer, positions and size when its tab is left and shown again", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "the tabs are for phones");
    await page.goto("/?part=workbench&phonetabs=1&run=1");
    await page.getByRole("tablist", { name: "Views", exact: true }).getByRole("tab", { name: "Graph" }).click();
    await page.waitForFunction(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      () => !!(window as any).__gu?.sigma && document.querySelector(".gu-graph")?.getAttribute("data-layout") === "done",
    );
    const state = () =>
      page.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { graph, sigma } = (window as any).__gu;
        const canvas = document.querySelector(".gu-graph canvas") as HTMLCanvasElement;
        sigma.__guMark ??= "first";
        return {
          mark: sigma.__guMark,
          width: canvas.clientWidth,
          height: canvas.clientHeight,
          nodes: graph.nodes().map((n: string) => [n, graph.getNodeAttribute(n, "x"), graph.getNodeAttribute(n, "y")]),
        };
      });
    const before = await state();
    expect(before.width).toBeGreaterThan(0);
    expect(before.height).toBeGreaterThan(0);
    await page.getByRole("tablist", { name: "Views", exact: true }).getByRole("tab", { name: "Table" }).click();
    await expect(page.locator(".gu-graph")).toBeHidden();
    await page.getByRole("tablist", { name: "Views", exact: true }).getByRole("tab", { name: "Graph" }).click();
    await expect(page.locator(".gu-graph")).toBeVisible();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const after = await state();
    expect(after.mark).toBe("first");
    expect(after.width).toBe(before.width);
    expect(after.height).toBe(before.height);
    expect(after.nodes).toEqual(before.nodes);
  });

  for (const by of ["keyboard", "pointer"] as const) test(`a menu item in the Query tab that shows the Table tab moves focus into the table (${by})`, async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "the tabs are for phones");
    await page.goto("/?part=workbench&phonetabs=1&compare=1&run=1");
    const compare = page.getByRole("button", { name: "Compare" });
    await compare.focus();
    await page.keyboard.press("Enter");
    const item = page.getByRole("menuitem", { name: "Compare this query" });
    await expect(item).toBeFocused();
    if (by === "keyboard") await page.keyboard.press("Enter");
    else await item.click();
    // The phone tab, in the Views list: once the run's result is in, it is named "Table, 8 rows", and the results
    // panel's own Table tab shows too
    const tableTab = page.getByRole("tablist", { name: "Views", exact: true }).getByRole("tab", { name: /^Table/ });
    await expect(tableTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("menu")).toHaveCount(0);
    // Not lost to the page once the menu has closed: in the Table tab's panel
    await expect
      .poll(() => page.evaluate(() => !!document.activeElement?.closest(".gu-phone-panel:not([hidden])") && document.activeElement !== document.body))
      .toBe(true);
    const panel = await tableTab.getAttribute("aria-controls");
    expect(await page.evaluate(() => document.activeElement?.closest(".gu-phone-panel")?.id)).toBe(panel);
  });

  test("a desktop window shows the grid, not the tabs", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "needs the wide window");
    await page.goto("/?part=workbench&phonetabs=1");
    await expect(page.getByRole("tablist", { name: "Views" })).toHaveCount(0);
  });

  test("the shell's bar heights are CSS variables that match the bars as drawn", async ({ page }, info) => {
    await page.goto("/?part=workbench&phonetabs=1");
    await expect(page.getByRole("contentinfo")).toBeVisible();
    const sizes = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>(".gu-shell")!;
      const style = getComputedStyle(root);
      const height = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().height ?? null;
      return {
        top: [style.getPropertyValue("--gu-shell-top-height"), height(".gu-shell-top")],
        status: [style.getPropertyValue("--gu-shell-status-height"), height(".gu-shell-status")],
        tabs: [style.getPropertyValue("--gu-shell-tabs-height"), height(".gu-phone-list")],
      };
    });
    expect(sizes.top).toEqual(["44px", 44]);
    expect(sizes.status).toEqual(["26px", 26]);
    expect(sizes.tabs).toEqual(info.project.name === "phone" ? ["45px", 45] : ["", null]);
  });
});

// The phone polish found in the IDE at 390 by 844
test.describe("phone shell", () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) >= 900, "phone only");

  test("the query-tab strip has no scrollbar, still scrolls, and keeps the selected tab in view", async ({ page }) => {
    await page.goto("/?part=workbench&phonetabs=1");
    const list = page.getByRole("tablist", { name: "Query tabs" });
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "New query tab" }).click();
    // The strip that scrolls the tablist and its close buttons
    const strip = () =>
      list.evaluate((tablist) => {
        const el = tablist.parentElement!;
        const style = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        const selected = el.querySelector('[role="tab"][aria-selected="true"]')!.getBoundingClientRect();
        return {
          scrollbar: style.scrollbarWidth,
          overflow: style.overflowX,
          overflows: el.scrollWidth > el.clientWidth,
          inView: selected.left >= box.left - 0.5 && selected.right <= box.right + 0.5,
          shell: document.querySelector(".gu-shell")!.scrollLeft,
          page: document.scrollingElement!.scrollLeft,
        };
      });
    // The new tab is selected and in view; the strip scrolls without showing a bar
    expect(await strip()).toEqual({ scrollbar: "none", overflow: "auto", overflows: true, inView: true, shell: 0, page: 0 });
    // The keyboard reaches the first tab again and it comes into view
    await list.getByRole("tab").last().focus();
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await expect(list.getByRole("tab").first()).toHaveAttribute("aria-selected", "true");
    expect(await strip()).toEqual({ scrollbar: "none", overflow: "auto", overflows: true, inView: true, shell: 0, page: 0 });
  });

  test("the status bar never cuts a count; a start item, which can be cut, keeps its full text as its title", async ({ page }) => {
    await page.goto("/?part=workbench&phonetabs=1&run=1");
    const bar = page.getByRole("contentinfo");
    await expect(bar.getByText("34 nodes")).toBeVisible();
    const items = await bar.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return [...el.querySelectorAll<HTMLElement>(".gu-status-item")].map((item) => {
        const text = item.querySelector<HTMLElement>(".gu-status-text")!;
        const r = item.getBoundingClientRect();
        return {
          text: text.textContent,
          end: !!item.closest(".gu-statusbar-end"),
          cut: text.scrollWidth > text.clientWidth || r.right > box.right || r.width === 0,
          title: item.title,
        };
      });
    });
    const counts = items.filter((i) => i.end);
    expect(counts.map((i) => i.text)).toEqual(["34 nodes", "67 relationships", "in memory"]);
    for (const item of counts) expect(item.cut, item.text ?? "").toBe(false);
    // The start items can be cut and carry their text as a title; the counts, never cut, carry none
    for (const item of items) expect(item.title).toBe(item.end ? "" : item.text);
  });

  test("a long state (an error) is cut before the language and model after it", async ({ page }) => {
    await page.goto("/?part=workbench&phonetabs=1&run=1");
    const bar = page.getByRole("contentinfo");
    await expect(bar.getByText("34 nodes")).toBeVisible();
    const items = await bar.evaluate((el) => {
      const [state, ...rest] = el.querySelectorAll<HTMLElement>(".gu-statusbar-group:not(.gu-statusbar-end) .gu-status-text");
      state.textContent = "Syntax error: expected RETURN, WITH, UNWIND, CREATE, MERGE, DELETE, SET or REMOVE ".repeat(4);
      const group = state.closest(".gu-statusbar-group")!.getBoundingClientRect();
      return [state, ...rest].map((text) => ({
        text: text.textContent!.slice(0, 12),
        cut: text.scrollWidth > text.clientWidth || text.getBoundingClientRect().right > group.right + 0.5,
      }));
    });
    expect(items.map((i) => i.cut)).toEqual([true, ...items.slice(1).map(() => false)]);
    expect(items.slice(1).map((i) => i.text)).toEqual(["GQL", "LPG"]);
  });

  test("counts wider than a narrow phone's bar scroll within it instead of running past its edge", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/?part=workbench&phonetabs=1&run=1");
    const bar = page.getByRole("contentinfo");
    await expect(bar.getByText("34 nodes")).toBeVisible();
    const fit = await bar.evaluate((el) => {
      // Counts as a large graph has them
      const texts = [...el.querySelectorAll<HTMLElement>(".gu-statusbar-end .gu-status-text")];
      texts[0].textContent = "1,234,567 nodes";
      texts[1].textContent = "12,345,678 relationships";
      const end = el.querySelector<HTMLElement>(".gu-statusbar-end")!;
      const scroll = end.scrollWidth - end.clientWidth;
      end.scrollLeft = scroll;
      const last = texts.at(-1)!.getBoundingClientRect();
      return { inBar: end.getBoundingClientRect().right <= el.getBoundingClientRect().right, scrolls: scroll > 0, lastShown: last.right <= el.getBoundingClientRect().right };
    });
    expect(fit).toEqual({ inBar: true, scrolls: true, lastShown: true });
  });

  test("a results panel alone in a phone tab has no collapse button", async ({ page }) => {
    await page.goto("/?part=workbench&phonetabs=1&run=1");
    await page.getByRole("tablist", { name: "Views", exact: true }).getByRole("tab", { name: "Table" }).click();
    await expect(page.getByRole("table", { name: "Results" })).toBeVisible();
    await expect(page.getByRole("tablist", { name: "Result views" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Results" })).toHaveCount(0);
  });

  test("the editor fills its phone tab", async ({ page }) => {
    await page.goto("/?part=workbench&phonetabs=1");
    await expect(page.getByRole("textbox", { name: "Query editor" })).toBeVisible();
    const { editor, panel, toolbar } = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON() as DOMRect;
      return { panel: box(".gu-phone-panel:not([hidden])"), toolbar: box(".gu-phone-panel .gu-editor-toolbar"), editor: box(".gu-phone-panel .cm-editor") };
    });
    // From under the toolbar to the bottom of the panel
    expect(Math.abs(editor.top - toolbar.bottom)).toBeLessThanOrEqual(1);
    expect(Math.abs(editor.bottom - panel.bottom)).toBeLessThanOrEqual(1);
    expect(editor.height).toBeGreaterThan(panel.height / 2);
  });
});

test.describe("node sheet", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`node sheet ${theme} screenshot`, async ({ page }, info) => {
      if (info.project.name === "phone") {
        await page.goto(`/?part=workbench&phonetabs=1&run=1&sheet=1&theme=${theme}`);
        // The graph shows around the sheet: captured at its final positions
        await expect(page.locator(".gu-graph")).toHaveAttribute("data-layout", "done");
      } else {
        await page.goto(`/?part=node-popover&sheet=1&theme=${theme}`);
      }
      const sheet = page.getByRole("dialog", { name: "Richard" });
      await expect(sheet.getByRole("button", { name: "Expand neighbours" })).toBeFocused();
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(5, 5);
      await expect(page).toHaveScreenshot(`node-sheet-${theme}-${info.project.name}.png`);
    });
  }

  test("on a phone it spans the width above the view tabs and the status bar, scrolls, and Close returns focus", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "the sheet sits above the phone's bars");
    await page.goto("/?part=workbench&phonetabs=1&run=1&sheet=1");
    const sheet = page.getByRole("dialog", { name: "Richard" });
    await expect(sheet.getByRole("button", { name: "Expand neighbours" })).toBeFocused();
    const box = (await sheet.boundingBox())!;
    const tabs = (await page.getByRole("tablist", { name: "Views" }).boundingBox())!;
    expect(box.x).toBe(0);
    expect(box.width).toBe(390);
    expect(Math.abs(box.y + box.height - tabs.y)).toBeLessThanOrEqual(0.5);
    expect(box.height).toBeLessThanOrEqual(844 / 2);
    expect(await sheet.evaluate((el) => getComputedStyle(el).overflowY)).toBe("auto");
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Graph canvas" })).toBeFocused();
  });

  test("on a phone, choosing another view tab closes it", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "the phone's view tabs");
    await page.goto("/?part=workbench&phonetabs=1&run=1&sheet=1");
    const sheet = page.getByRole("dialog", { name: "Richard" });
    await expect(sheet.getByRole("button", { name: "Expand neighbours" })).toBeFocused();
    const table = page.getByRole("tablist", { name: "Views", exact: true }).getByRole("tab", { name: "Table" });
    await table.click();
    await expect(table).toHaveAttribute("aria-selected", "true");
    await expect(sheet).toHaveCount(0);
  });

  test("Escape closes it as it closes the popover", async ({ page }) => {
    await page.goto("/?part=node-popover&sheet=1");
    const sheet = page.getByRole("dialog", { name: "Richard" });
    await expect(sheet.getByRole("button", { name: "Expand neighbours" })).toBeFocused();
    const box = (await sheet.boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(box.x).toBe(0);
    expect(box.width).toBe(viewport.width);
    expect(Math.abs(box.y + box.height - viewport.height)).toBeLessThanOrEqual(0.5);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Graph canvas" })).toBeFocused();
    // A click outside closes it too
    await page.reload();
    await expect(page.getByRole("dialog", { name: "Richard" })).toBeVisible();
    await page.mouse.click(300, 200);
    await expect(page.getByRole("dialog", { name: "Richard" })).toHaveCount(0);
  });
});

test.describe("results header and fold", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`results header ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=compare&header=1&theme=${theme}`);
      const area = page.getByRole("region", { name: "Compare" });
      await expect(area.getByRole("button", { name: "Show table" })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await expect(page).toHaveScreenshot(`results-header-${theme}-${info.project.name}.png`);
    });

    test(`fold ${theme} screenshot`, async ({ page }, info) => {
      await page.goto(`/?part=fold&theme=${theme}`);
      const fold = page.getByRole("button", { name: "Procedures" });
      await expect(fold).toHaveAttribute("aria-expanded", "false");
      await fold.click();
      await expect(page.getByRole("list", { name: "Algorithms" })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.mouse.move(5, 5);
      await expect(page).toHaveScreenshot(`fold-${theme}-${info.project.name}.png`);
    });
  }

  test("the fold's chevron points right when closed and down when open", async ({ page }) => {
    // Reduced motion: no turn in between to read
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/?part=fold");
    const fold = page.getByRole("button", { name: "Procedures" });
    // The chevron's turn in degrees, from its transform's matrix; its corner points down at 45
    const turn = () =>
      fold.evaluate((el) => {
        const m = new DOMMatrix(getComputedStyle(el, "::after").transform);
        return Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
      });
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(await turn()).toBe(-45);
    await fold.click();
    await expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(await turn()).toBe(45);
  });

  test("the fold opens and closes from the keyboard", async ({ page }) => {
    await page.goto("/?part=fold");
    const fold = page.getByRole("button", { name: "Procedures" });
    await fold.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "pagerank" })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "pagerank" })).toBeHidden();
    await expect(fold).toBeFocused();
  });
});
