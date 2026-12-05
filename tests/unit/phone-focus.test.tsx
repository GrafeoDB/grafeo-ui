import { act, cleanup, render, screen } from "@testing-library/react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CategoryProvider, LabelSwatch, PhoneTabs, ThemeProvider, useCategories, type QueryResult } from "../../src/index.js";

afterEach(cleanup);

let show: (id: string) => void = () => {};

function Phone({ withInitial = true, control = true, editor, initialFocus }: { withInitial?: boolean; control?: boolean; editor?: ReactNode; initialFocus?: () => HTMLElement | null }) {
  const [active, setActive] = useState("editor");
  useEffect(() => {
    show = setActive;
  }, []);
  return (
    <PhoneTabs
      active={active}
      onChange={setActive}
      tabs={[
        { id: "editor", name: "Editor", content: editor ?? <textarea aria-label="Query" /> },
        {
          id: "table",
          name: "Table",
          content: control ? (
            <>
              <button type="button">First row</button>
              <button type="button">Second row</button>
            </>
          ) : (
            <p>No rows.</p>
          ),
          // Not the panel's first control, which focus reaches without it
          initialFocus: initialFocus ?? (withInitial ? () => screen.getByRole("button", { name: "Second row", hidden: true }) : undefined),
        },
      ]}
    />
  );
}

describe("PhoneTabs focus", () => {
  it("a tab change with focus in the tab that hides moves focus to the new tab's initialFocus", () => {
    render(<Phone />);
    screen.getByRole("textbox", { name: "Query" }).focus();
    act(() => show("table"));
    expect(screen.getByRole("button", { name: "Second row" })).toHaveFocus();
  });

  it("without initialFocus, focus goes to the new tab's panel, or its first control when it has one", () => {
    const { unmount } = render(<Phone withInitial={false} control={false} />);
    screen.getByRole("textbox", { name: "Query" }).focus();
    act(() => show("table"));
    expect(document.activeElement).toBe(screen.getByRole("tabpanel"));
    unmount();
    render(<Phone withInitial={false} />);
    screen.getByRole("textbox", { name: "Query" }).focus();
    act(() => show("table"));
    expect(screen.getByRole("button", { name: "First row" })).toHaveFocus();
  });

  it("a panel focused while it had no control hands focus to its first control once one renders (a result arriving)", async () => {
    const view = render(<Phone withInitial={false} control={false} />);
    screen.getByRole("textbox", { name: "Query" }).focus();
    act(() => show("table"));
    expect(document.activeElement).toBe(screen.getByRole("tabpanel"));
    // The panel stops being a tab stop, and a browser drops its focus to the page: it goes to the new control
    view.rerender(<Phone withInitial={false} />);
    await vi.waitFor(() => expect(screen.getByRole("button", { name: "First row" })).toHaveFocus());
  });

  it("a control rendering in a panel focus has left takes no focus", async () => {
    const view = render(
      <>
        <button type="button">Elsewhere</button>
        <Phone withInitial={false} control={false} />
      </>,
    );
    screen.getByRole("textbox", { name: "Query" }).focus();
    act(() => show("table"));
    screen.getByRole("button", { name: "Elsewhere" }).focus();
    view.rerender(
      <>
        <button type="button">Elsewhere</button>
        <Phone withInitial={false} />
      </>,
    );
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Elsewhere" })).toHaveFocus();
  });

  it("with focus elsewhere (the tab list) or at page load, focus stays where it is", () => {
    render(<Phone />);
    expect(document.activeElement).toBe(document.body);
    const tab = screen.getByRole("tab", { name: "Editor" });
    tab.focus();
    act(() => show("table"));
    expect(tab).toHaveFocus();
  });

  it("focus in a popup opened from the tab that hides (a Compare menu, portaled) counts as in that tab", () => {
    render(
      <Phone
        editor={
          <>
            <button type="button" aria-haspopup="menu" aria-expanded="true" aria-controls="compare-menu">
              Compare
            </button>
            {createPortal(
              <div id="compare-menu" role="menu">
                <button type="button" role="menuitem">
                  Compare this query
                </button>
              </div>,
              document.body,
            )}
          </>
        }
      />,
    );
    screen.getByRole("menuitem", { name: "Compare this query" }).focus();
    act(() => show("table"));
    expect(screen.getByRole("button", { name: "Second row" })).toHaveFocus();
  });

  it("focus in a popup opened from the tab that hides with no opener left (a card at a point, a submenu) counts as in that tab", () => {
    render(
      <Phone
        editor={
          <>
            <textarea aria-label="Query" />
            {createPortal(
              <div role="dialog" aria-label="New node" popover="manual">
                <input aria-label="Label" />
              </div>,
              document.body,
            )}
          </>
        }
      />,
    );
    // From the tab into the card, as a click on the graph opens one
    screen.getByRole("textbox", { name: "Query" }).focus();
    screen.getByRole("textbox", { name: "Label", hidden: true }).focus();
    act(() => show("table"));
    expect(screen.getByRole("button", { name: "Second row" })).toHaveFocus();
  });

  it("a dialog from elsewhere, after focus fell from the tab to the page, keeps its focus on a tab change", () => {
    render(<Phone />);
    const query = screen.getByRole("textbox", { name: "Query" });
    query.focus();
    query.blur();
    expect(document.activeElement).toBe(document.body);
    const dialog = document.body.appendChild(document.createElement("div"));
    dialog.setAttribute("role", "dialog");
    const field = dialog.appendChild(document.createElement("input"));
    try {
      field.focus();
      act(() => show("table"));
      expect(field).toHaveFocus();
    } finally {
      dialog.remove();
    }
  });

  it("a popup of another part's (not opened from the tab that hides) keeps its focus", () => {
    render(<Phone />);
    const other = document.body.appendChild(Object.assign(document.createElement("button"), { textContent: "Elsewhere" }));
    try {
      other.focus();
      act(() => show("table"));
      expect(other).toHaveFocus();
    } finally {
      other.remove();
    }
  });

  it("an initialFocus that cannot take focus falls back to the new tab's first control", () => {
    render(<Phone initialFocus={() => document.createElement("button")} />);
    screen.getByRole("textbox", { name: "Query" }).focus();
    act(() => show("table"));
    expect(screen.getByRole("button", { name: "First row" })).toHaveFocus();
  });
});

const people: QueryResult = { columns: [], rows: [], nodes: [{ id: "a", labels: ["Person"], properties: {} }], edges: [] };

/** Gives Person its colour, as a part showing a result does. */
function Assign() {
  const { assignFrom } = useCategories();
  useEffect(() => assignFrom(people), [assignFrom]);
  return null;
}

describe("swatch data-colour", () => {
  it("a label's dot carries its resolved colour, for a test to compare", () => {
    render(
      <ThemeProvider>
        <CategoryProvider>
          <Assign />
          <LabelSwatch category="Person" interactive={false} />
          <LabelSwatch category={null} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    const [person, other] = [...document.querySelectorAll<HTMLElement>(".gu-swatch")];
    expect(person.dataset.colour).toMatch(/^#[0-9a-f]{6}$/i);
    expect(other.dataset.colour).toMatch(/^#[0-9a-f]{6}$/i);
    expect(person.dataset.colour).not.toBe(other.dataset.colour);
  });
});
