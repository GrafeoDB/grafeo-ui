// Keyboard, focus and ARIA of the parts built on UI SDK: the inspector and results tabs, the warnings disclosure, the
// query tabs and the label style popover
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AppShell, CategoryProvider, Dialog, Inspector, LabelStylePopover, LabelSwatch, QueryTabs, ResultsPanel, ThemeProvider, TopBar,
  type QueryResult, type QueryTab,
} from "../../src/index.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

const RESULT: QueryResult = {
  columns: ["n", "age"],
  rows: [[{ id: "a", labels: ["Person"], properties: { name: "Richard" } }, 30]],
  nodes: [
    { id: "a", labels: ["Person"], properties: { name: "Richard" } },
    { id: "b", labels: ["Company"], properties: { name: "Pied Piper" } },
  ],
  edges: [{ id: "e1", type: "WORKS_AT", source: "a", target: "b", properties: {} }],
  timeMs: 4,
};

function wrap(ui: React.ReactNode) {
  return render(
    <ThemeProvider>
      <CategoryProvider>{ui}</CategoryProvider>
    </ThemeProvider>,
  );
}

/** The tabpanel a tab controls, by its aria-controls. */
const panelOf = (tab: HTMLElement) => document.getElementById(tab.getAttribute("aria-controls") ?? "");

describe("Inspector tabs", () => {
  const extra = [
    { id: "history", name: "History", content: <p>No history yet</p> },
    { id: "notes", name: "Notes", content: <p>No notes yet</p> },
  ];

  it("is a tablist whose selected tab labels the one panel; only that tab is a tab stop", () => {
    wrap(<Inspector result={RESULT} selectedId="a" onSelect={() => {}} tabs={extra} />);
    const tabs = within(screen.getByRole("tablist")).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Inspector", "History", "Notes"]);
    expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    const panel = screen.getByRole("tabpanel");
    expect(panel).toBe(panelOf(tabs[0]));
    expect(panel).toHaveAccessibleName("Inspector");
    expect(panel).toHaveClass("gu-inspector-body");
  });

  it("Tab enters on the selected tab; arrows (wrapping), Home and End select; Shift+Tab from the panel comes back", async () => {
    const user = userEvent.setup();
    wrap(<Inspector result={RESULT} selectedId="a" onSelect={() => {}} tabs={extra} />);
    await user.tab();
    expect(screen.getByRole("tab", { name: "Inspector" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    const history = screen.getByRole("tab", { name: "History" });
    expect(history).toHaveFocus();
    expect(history).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("No history yet");
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Inspector" })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Notes" })).toHaveFocus();
    await user.keyboard("{Home}");
    const inspector = screen.getByRole("tab", { name: "Inspector" });
    expect(inspector).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Richard" })).toBeInTheDocument();
    // Into the panel (its first control), then back to the selected tab
    await user.tab();
    expect(screen.getByRole("button", { name: "Change style of Person" })).toHaveFocus();
    await user.tab({ shift: true });
    expect(inspector).toHaveFocus();
  });
});

describe("ResultsPanel tabs", () => {
  it("arrows, Home and End select a view and show it; focus stays on the tab", async () => {
    const user = userEvent.setup();
    wrap(<ResultsPanel result={RESULT} />);
    const list = screen.getByRole("tablist", { name: "Result views" });
    expect(within(list).getAllByRole("tab").map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    await user.click(screen.getByRole("tab", { name: "Table" }));
    expect(screen.getByRole("table", { name: "Results" })).toBeInTheDocument();
    await user.keyboard("{ArrowRight}");
    const json = screen.getByRole("tab", { name: "JSON" });
    expect(json).toHaveFocus();
    expect(json).toHaveAttribute("aria-selected", "true");
    expect(panelOf(json)).toHaveAttribute("role", "tabpanel");
    expect(screen.queryByRole("table")).toBeNull();
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Plan" })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Table" })).toHaveFocus();
    expect(screen.getByRole("table", { name: "Results" })).toBeInTheDocument();
    await user.keyboard("{ArrowLeft}{Home}");
    expect(screen.getByRole("tab", { name: "Table" })).toHaveAttribute("aria-selected", "true");
  });

  it("collapsed, the tabs still move but no panel is in the page", async () => {
    const user = userEvent.setup();
    wrap(<ResultsPanel result={RESULT} collapsed />);
    expect(screen.queryByRole("tabpanel")).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Table" }));
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "JSON" })).toHaveAttribute("aria-selected", "true");
    for (const tab of screen.getAllByRole("tab")) expect(tab).not.toHaveAttribute("aria-controls");
  });
});

describe("warnings disclosure", () => {
  const warned: QueryResult = {
    ...RESULT,
    warnings: [
      { code: "01N50", kind: "label", message: "Unknown label Persn" },
      { code: "01N51", kind: "plan", message: "Cartesian product" },
    ],
  };

  it("while the panel is collapsed, the summary is a button that opens and closes the list from the keyboard", async () => {
    const user = userEvent.setup();
    wrap(<ResultsPanel result={warned} collapsed />);
    const head = screen.getByRole("button", { name: /Warnings/ });
    expect(head).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Unknown label Persn")).toBeNull();
    act(() => head.focus());
    await user.keyboard("{Enter}");
    expect(head).toHaveAttribute("aria-expanded", "true");
    const list = document.getElementById(head.getAttribute("aria-controls")!)!;
    expect(list.tagName).toBe("UL");
    expect(list).toHaveClass("gu-warnings-list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    // Focus stays on the summary
    expect(head).toHaveFocus();
    await user.keyboard(" ");
    expect(head).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Unknown label Persn")).toBeNull();
  });

  it("with the panel open, the list shows whole and the head is not a control", () => {
    wrap(<ResultsPanel result={warned} />);
    expect(screen.queryByRole("button", { name: /Warnings/ })).toBeNull();
    expect(screen.getByText("Unknown label Persn")).toBeInTheDocument();
  });
});

describe("QueryTabs keyboard", () => {
  const TABS: QueryTab[] = [
    { id: "t1", name: "friends", language: "gql" },
    { id: "t2", name: "skills", language: "cypher" },
    { id: "t3", name: "routes", language: "sparql" },
  ];

  it("Space selects the focused tab, and Tab back into the strip lands on the selected tab", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <>
        <QueryTabs tabs={TABS} activeId="t1" onSelect={onSelect} onClose={() => {}} onAdd={() => {}} />
        <button type="button">after</button>
      </>,
    );
    await user.tab();
    expect(screen.getByRole("tab", { name: /friends/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("tab", { name: /routes/ })).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();
    await user.keyboard(" ");
    expect(onSelect).toHaveBeenLastCalledWith("t3");
    // The app has not moved activeId yet: the tab stop stays on the selected tab
    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    expect(screen.getByRole("tab", { name: /friends/ })).toHaveFocus();
  });

  it("closing the active tab leaves the choice of the next one to the app", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    function Host() {
      const [tabs, setTabs] = useState(TABS);
      const [active, setActive] = useState("t2");
      return (
        <QueryTabs
          tabs={tabs}
          activeId={active}
          onSelect={(id) => {
            onSelect(id);
            setActive(id);
          }}
          onClose={(id) => {
            setTabs((all) => all.filter((t) => t.id !== id));
            // This app activates the first tab, not the neighbour
            setActive("t1");
          }}
          onAdd={() => {}}
        />
      );
    }
    render(<Host />);
    await user.tab();
    expect(screen.getByRole("tab", { name: /skills/ })).toHaveFocus();
    await user.keyboard("{Delete}");
    expect(screen.queryByRole("tab", { name: /skills/ })).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("tab", { name: /friends/ })).toHaveAttribute("aria-selected", "true");
    // Focus went to the neighbour, never to the page
    expect(screen.getByRole("tab", { name: /routes/ })).toHaveFocus();
  });

  it("with activeId null (a page shows), no tab is selected and Enter selects one", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<QueryTabs tabs={TABS} activeId={null} onSelect={onSelect} onClose={() => {}} onAdd={() => {}} />);
    expect(screen.getAllByRole("tab").map((t) => t.getAttribute("aria-selected"))).toEqual(["false", "false", "false"]);
    await user.tab();
    expect(screen.getByRole("tab", { name: /friends/ })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenLastCalledWith("t1");
  });
});

describe("label style popover", () => {
  const swatch = () => screen.getByRole("button", { name: "Change style of Person" });
  const dialog = () => screen.queryByRole("dialog", { name: "Style of Person" });

  /** The inspector's chip swatch, inside an AppShell inspector drawer on a narrow screen. */
  function drawer(onInspectorClose: () => void) {
    window.matchMedia = ((query: string) => ({
      matches: query.includes("max-width"),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    return wrap(
      <AppShell
        variant="workbench"
        top={<TopBar appName="Grafeo Studio" />}
        main={<button type="button">graph</button>}
        inspector={<Inspector result={RESULT} selectedId="a" onSelect={() => {}} />}
        inspectorOpen
        onInspectorClose={onInspectorClose}
      />,
    );
  }

  it("the swatch says it opens a dialog and whether it is open; focus starts on the current colour", async () => {
    const user = userEvent.setup();
    wrap(<Inspector result={RESULT} selectedId="a" onSelect={() => {}} />);
    expect(swatch()).toHaveAttribute("aria-haspopup", "dialog");
    expect(swatch()).toHaveAttribute("aria-expanded", "false");
    await user.click(swatch());
    expect(swatch()).toHaveAttribute("aria-expanded", "true");
    const popover = dialog()!;
    expect(popover).toHaveClass("gu-style-popover");
    // The first checked radio is the current colour
    const current = within(popover).getAllByRole("radio", { checked: true })[0];
    expect(current).toHaveClass("gu-style-colour");
    await waitFor(() => expect(current).toHaveFocus());
    expect(within(popover).getAllByRole("radiogroup").map((g) => g.textContent)).toHaveLength(2);
  });

  it("a second click on the swatch closes it for good, with focus on the swatch", async () => {
    const user = userEvent.setup();
    wrap(<Inspector result={RESULT} selectedId="a" onSelect={() => {}} />);
    await user.click(swatch());
    await waitFor(() => expect(within(dialog()!).getAllByRole("radio", { checked: true })[0]).toHaveFocus());
    await user.click(swatch());
    await waitFor(() => expect(dialog()).toBeNull());
    expect(swatch()).toHaveAttribute("aria-expanded", "false");
    // Focus returns after the close, in an effect or a later task: wait for it
    await waitFor(() => expect(swatch()).toHaveFocus());
  });

  it("Escape closes it and returns focus to the swatch; Enter on the swatch opens it again, with four tab stops", async () => {
    const user = userEvent.setup();
    wrap(<Inspector result={RESULT} selectedId="a" onSelect={() => {}} />);
    await user.click(swatch());
    await waitFor(() => expect(within(dialog()!).getAllByRole("radio", { checked: true })[0]).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(dialog()).toBeNull());
    // Focus returns after the close, in an effect or a later task: wait for it
    await waitFor(() => expect(swatch()).toHaveFocus());

    await user.keyboard("{Enter}");
    const popover = await screen.findByRole("dialog", { name: "Style of Person" });
    await waitFor(() => expect(within(popover).getAllByRole("radio", { checked: true })[0]).toHaveFocus());
    // Colour, caption, size, Reset: one stop per group (Tab out of either end needs layout: the end-to-end tests)
    await user.tab();
    expect(within(popover).getByRole("combobox")).toHaveFocus();
    await user.tab();
    expect(within(popover).getByRole("radio", { name: "Automatic" })).toHaveFocus();
    await user.tab();
    expect(within(popover).getByRole("button", { name: "Reset" })).toHaveFocus();
  });

  it("Escape in the popover inside the inspector drawer closes the popover only", async () => {
    const user = userEvent.setup();
    const onInspectorClose = vi.fn();
    drawer(onInspectorClose);
    await user.click(swatch());
    await waitFor(() => expect(within(dialog()!).getAllByRole("radio", { checked: true })[0]).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(dialog()).toBeNull());
    expect(onInspectorClose).not.toHaveBeenCalled();
    // Focus returns after the close, in an effect or a later task: wait for it
    await waitFor(() => expect(swatch()).toHaveFocus());
    // A second Escape, from the swatch, closes the drawer
    await user.keyboard("{Escape}");
    expect(onInspectorClose).toHaveBeenCalledTimes(1);
  });

  it("Escape in the popover inside a dialog closes the popover only", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    // jsdom has no showModal
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    };
    wrap(
      <Dialog open onClose={onClose} title="Labels">
        <Inspector result={RESULT} selectedId="a" onSelect={() => {}} />
      </Dialog>,
    );
    await user.click(swatch());
    await waitFor(() => expect(within(dialog()!).getAllByRole("radio", { checked: true })[0]).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(dialog()).toBeNull());
    expect(onClose).not.toHaveBeenCalled();
  });

  it("on its own, it calls onClose on Escape and hands focus to its anchor", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    function Own() {
      const anchor = useRef<HTMLButtonElement>(null);
      const [open, setOpen] = useState(true);
      return (
        <>
          <button ref={anchor} type="button">
            my swatch
          </button>
          {open ? (
            <LabelStylePopover
              category="Person"
              anchor={anchor}
              onClose={() => {
                onClose();
                setOpen(false);
              }}
            />
          ) : null}
        </>
      );
    }
    wrap(<Own />);
    const popover = await screen.findByRole("dialog", { name: "Style of Person" });
    await waitFor(() => expect(within(popover).getByRole("radio", { name: "Other" })).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(dialog()).toBeNull();
    // Focus returns after the close, in an effect or a later task: wait for it
    await waitFor(() => expect(screen.getByRole("button", { name: "my swatch" })).toHaveFocus());
  });

  it("opens past the end of the swatch's row, level with the swatch, and on the start side when the end has no room", async () => {
    const user = userEvent.setup();
    // jsdom has no layout: a 1024 by 768 viewport, and the boxes below
    for (const [name, value] of [["clientWidth", 1024], ["clientHeight", 768]] as const) {
      vi.spyOn(document.documentElement, name, "get").mockReturnValue(value);
    }
    let row = new DOMRect(90, 195, 200, 30);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.classList.contains("gu-swatch-button")) return new DOMRect(row.left + 10, 200, 20, 20);
      if (this.tagName === "LI") return row;
      if (this.classList.contains("gu-style-popover")) return new DOMRect(0, 0, 248, 300);
      return new DOMRect(0, 0, 0, 0);
    });
    for (const [name, value] of [["offsetWidth", 248], ["offsetHeight", 300]] as const) {
      vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(function (this: HTMLElement) {
        return this.classList.contains("gu-style-popover") ? value : 0;
      });
    }
    wrap(
      <ul>
        <li>
          <LabelSwatch category="Person" />
          Person
        </li>
      </ul>,
    );
    await user.click(swatch());
    let popover = dialog()!;
    await waitFor(() => expect(popover.style.left).toBe(`${row.right + 8}px`));
    // Level: 18px above the swatch's middle
    expect(popover.style.top).toBe(`${210 - 18}px`);
    await user.click(swatch());
    await waitFor(() => expect(dialog()).toBeNull());

    row = new DOMRect(1024 - 210, 195, 200, 30);
    await user.click(swatch());
    popover = dialog()!;
    await waitFor(() => expect(popover.style.left).toBe(`${row.left - 8 - 248}px`));
  });
});
