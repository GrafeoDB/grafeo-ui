import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AppShell, CategoryProvider, EMPTY_NOTE, Fold, FORBIDDEN_NOTE, NodePopover, QueryEditor, QueryTabs, ResultsPanel, Sidebar, SidebarItem, SidebarList, SidebarSection, StatusBar, StatusItem,
  ThemeProvider, TopBar, UNAUTHENTICATED_NOTE, type AppShellProps, type QueryTab,
} from "../../src/index.js";

afterEach(cleanup);

const WORKBENCH_AREAS = '"top top top" "side editor editor" "side canvas insp" "side results results" "status status status"';

function shell(props: Partial<AppShellProps> = {}) {
  const all: AppShellProps = {
    variant: "workbench",
    top: <TopBar appName="Grafeo Studio" version="0.6.2" />,
    sidebar: (
      <Sidebar>
        <SidebarSection title="Databases">
          <SidebarItem label="social" meta="34 n · 67 e" active />
        </SidebarSection>
      </Sidebar>
    ),
    editor: <p>editor area</p>,
    main: <p>main area</p>,
    inspector: <p>inspector area</p>,
    results: <p>results area</p>,
    status: <StatusBar start={<StatusItem tone="ok">Ready</StatusItem>} end={<StatusItem>34 nodes</StatusItem>} />,
    ...props,
  };
  return render(
    <ThemeProvider>
      <AppShell {...all} />
    </ThemeProvider>,
  );
}

/** The grid the shell hands its stylesheet at desktop width. */
function grid(container: HTMLElement) {
  const root = container.querySelector<HTMLElement>(".gu-shell")!;
  return {
    columns: root.style.getPropertyValue("--gu-shell-columns"),
    rows: root.style.getPropertyValue("--gu-shell-rows"),
    areas: root.style.getPropertyValue("--gu-shell-areas"),
  };
}

describe("AppShell", () => {
  it("workbench renders every area", () => {
    const { container } = shell();
    expect(screen.getByRole("banner")).toHaveTextContent("Grafeo Studio");
    expect(screen.getByRole("complementary", { name: "Sidebar" })).toHaveTextContent("social");
    for (const text of ["editor area", "main area", "inspector area", "results area"]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Ready");
    expect(screen.getByRole("main")).toHaveTextContent("main area");
    expect(screen.getByRole("complementary", { name: "Inspector" })).toHaveTextContent("inspector area");
    // The workbench grid, from the approved mockup
    expect(grid(container)).toEqual({
      columns: "248px 1fr 288px",
      rows: "44px auto 1fr 210px 26px",
      areas: WORKBENCH_AREAS,
    });
    expect(screen.getAllByRole("separator")).toHaveLength(2);
  });

  it("a page shows in place of the work areas, which stay mounted and hidden", () => {
    const mounts = vi.fn();
    function Counter() {
      const [n, setN] = useState(0);
      useEffect(() => mounts(), []);
      return <button type="button" onClick={() => setN(n + 1)}>clicked {n}</button>;
    }
    const ui = (page?: React.ReactNode) => (
      <ThemeProvider>
        <AppShell variant="workbench" top={<TopBar appName="Studio" />} editor={<p>editor area</p>} main={<Counter />} inspector={<p>inspector area</p>} results={<p>results area</p>} page={page} />
      </ThemeProvider>
    );
    const { rerender } = render(ui());
    fireEvent.click(screen.getByRole("button", { name: "clicked 0" }));
    rerender(ui(<p>databases page</p>));
    expect(screen.getByRole("main")).toHaveTextContent("databases page");
    // Hidden and inert: out of sight, out of the tab order and out of reach of a find or a screen reader
    const areas = [".gu-shell-editor", ".gu-shell-main", ".gu-shell-inspector", ".gu-shell-results"].map((sel) => document.querySelector(sel)!);
    for (const text of ["editor area", "inspector area", "results area", "clicked 1"]) {
      expect(screen.getByText(text)).not.toBeVisible();
    }
    for (const area of areas) expect(area, area.className).toHaveAttribute("inert");
    // Back from the page: the same instance, with its state
    rerender(ui());
    expect(screen.getByRole("button", { name: "clicked 1" })).toBeVisible();
    for (const area of areas) expect(area, area.className).not.toHaveAttribute("inert");
    expect(mounts).toHaveBeenCalledTimes(1);
  });

  it("page keeps top, sidebar and status", () => {
    const { container } = shell({ page: <p>databases page</p> });
    expect(screen.getByRole("main")).toHaveTextContent("databases page");
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Sidebar" })).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
    expect(screen.queryAllByRole("separator")).toHaveLength(0);
    expect(grid(container)).toEqual({
      columns: "248px 1fr",
      rows: "44px 1fr 26px",
      areas: '"top top" "side page" "status status"',
    });
  });

  it("simple hides results until resultsOpen", () => {
    const { container, rerender } = shell({ variant: "simple" });
    expect(screen.queryByText("results area")).toBeNull();
    // Simple has no inspector column
    expect(screen.queryByText("inspector area")).toBeNull();
    expect(grid(container).columns).toBe("248px 1fr");
    expect(grid(container).areas).toBe('"top top" "side editor" "side canvas" "status status"');

    rerender(
      <ThemeProvider>
        <AppShell variant="simple" top={<TopBar appName="Playground" />} main={<p>main area</p>} results={<p>results area</p>} resultsOpen />
      </ThemeProvider>,
    );
    expect(screen.getByText("results area")).toBeInTheDocument();
    // The drawer can be resized like the workbench's results
    expect(screen.getByRole("separator", { name: "Resize results" })).toHaveAttribute("aria-valuenow", "210");
  });

  it("lesson puts the header above and the panel beside the editor and main", () => {
    const { container } = shell({
      variant: "lesson",
      sidebar: undefined,
      inspector: undefined,
      results: undefined,
      lessonHeader: <p>lesson header</p>,
      lessonPanel: <p>lesson panel</p>,
    });
    expect(screen.getByText("lesson header")).toBeInTheDocument();
    expect(screen.getByText("lesson panel")).toBeInTheDocument();
    expect(grid(container).areas).toBe('"top top" "lhead lhead" "lpanel editor" "lpanel canvas" "status status"');
  });

  it("separator moves 16px per arrow key", () => {
    const { container } = shell();
    const results = screen.getByRole("separator", { name: "Resize results" });
    expect(results).toHaveAttribute("aria-orientation", "horizontal");
    expect(results).toHaveAttribute("aria-valuenow", "210");
    fireEvent.keyDown(results, { key: "ArrowUp" });
    expect(results).toHaveAttribute("aria-valuenow", "226");
    expect(grid(container).rows).toBe("44px auto 1fr 226px 26px");
    fireEvent.keyDown(results, { key: "ArrowDown" });
    fireEvent.keyDown(results, { key: "ArrowDown" });
    expect(results).toHaveAttribute("aria-valuenow", "194");

    const inspector = screen.getByRole("separator", { name: "Resize inspector" });
    expect(inspector).toHaveAttribute("aria-orientation", "vertical");
    expect(inspector).toHaveAttribute("aria-valuenow", "288");
    fireEvent.keyDown(inspector, { key: "ArrowLeft" });
    expect(inspector).toHaveAttribute("aria-valuenow", "304");
    expect(grid(container).columns).toBe("248px 1fr 304px");
    fireEvent.keyDown(inspector, { key: "ArrowRight" });
    expect(inspector).toHaveAttribute("aria-valuenow", "288");

    // Sizes stay inside their bounds
    fireEvent.keyDown(inspector, { key: "Home" });
    expect(inspector).toHaveAttribute("aria-valuenow", inspector.getAttribute("aria-valuemin"));
    fireEvent.keyDown(inspector, { key: "End" });
    expect(inspector).toHaveAttribute("aria-valuenow", inspector.getAttribute("aria-valuemax"));
  });

  it("a collapsed results panel shrinks its row to the header and has no resize handle", async () => {
    const user = userEvent.setup();
    const result = { columns: ["n"], rows: [[1]], nodes: [], edges: [] };
    const { container } = render(
      <ThemeProvider>
        <CategoryProvider>
          <AppShell variant="workbench" top={<TopBar appName="Studio" />} main={<p>main area</p>} results={<ResultsPanel result={result} />} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(grid(container).rows).toBe("44px 1fr 210px 26px");
    await user.click(screen.getByRole("button", { name: "Results" }));
    expect(grid(container).rows).toBe("44px 1fr auto 26px");
    expect(screen.queryByRole("separator", { name: "Resize results" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Results" }));
    expect(grid(container).rows).toBe("44px 1fr 210px 26px");
    expect(screen.getByRole("separator", { name: "Resize results" })).toBeInTheDocument();
  });

  it("the results grow only until the canvas keeps 200px, however tall the editor is", () => {
    // A measured shell of 800px whose main area is 300px tall (a tall editor took the rest)
    class FakeObserver {
      readonly report: ResizeObserverCallback;
      constructor(report: ResizeObserverCallback) {
        this.report = report;
      }
      observe(el: Element) {
        const height = el.classList.contains("gu-shell") ? 800 : el.classList.contains("gu-shell-main") ? 300 : el.classList.contains("gu-shell-results") ? 210 : 0;
        this.report([{ contentRect: { width: 1200, height } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      disconnect() {}
      unobserve() {}
    }
    vi.stubGlobal("ResizeObserver", FakeObserver);
    try {
      shell();
      const results = screen.getByRole("separator", { name: "Resize results" });
      // 210px of results plus the 100px the canvas can give up
      expect(results).toHaveAttribute("aria-valuemax", "310");
      fireEvent.keyDown(results, { key: "End" });
      expect(results).toHaveAttribute("aria-valuenow", "310");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("a false area counts as absent, so page={open && <Page />} keeps the work areas", () => {
    shell({ page: false, lessonHeader: false });
    expect(screen.getByText("main area")).toBeInTheDocument();
    expect(screen.getByText("results area")).toBeInTheDocument();
  });

  it("a hidden results panel shrinks the results row to its warnings line", () => {
    const result = { columns: ["n"], rows: [[1]], nodes: [], edges: [], warnings: [{ code: "01X01", kind: "deprecation", message: "Old syntax." }] };
    const { container } = render(
      <ThemeProvider>
        <CategoryProvider>
          <AppShell variant="workbench" top={<TopBar appName="Studio" />} main={<p>main area</p>} results={<ResultsPanel result={result} hidden />} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(grid(container).rows).toBe("44px 1fr auto 26px");
    expect(screen.getByRole("button", { name: /1 warning/ })).toBeInTheDocument();
    expect(screen.queryByRole("separator", { name: "Resize results" })).toBeNull();
  });

  it("a pointer drag moves a separator", () => {
    shell();
    const results = screen.getByRole("separator", { name: "Resize results" });
    fireEvent.pointerDown(results, { clientY: 600, pointerId: 1, button: 0 });
    fireEvent.pointerMove(results, { clientY: 560, pointerId: 1 });
    fireEvent.pointerUp(results, { clientY: 560, pointerId: 1 });
    expect(results).toHaveAttribute("aria-valuenow", "250");
  });

  it("page without a sidebar spans the full width", () => {
    const { container } = shell({ sidebar: undefined, page: <p>sign in</p> });
    expect(screen.queryByRole("complementary", { name: "Sidebar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Open sidebar" })).toBeNull();
    expect(grid(container)).toEqual({ columns: "1fr", rows: "44px 1fr 26px", areas: '"top" "page" "status"' });
  });

  it("the sidebar drawer opens from the top bar and closes on Escape and on an item", async () => {
    const onClick = vi.fn();
    shell({
      sidebar: (
        <Sidebar>
          <SidebarSection title="Databases">
            <SidebarItem label="social" onClick={onClick} />
          </SidebarSection>
        </Sidebar>
      ),
    });
    const open = screen.getByRole("button", { name: "Open sidebar" });
    const sidebar = screen.getByRole("complementary", { name: "Sidebar" });
    expect(open).toHaveAttribute("aria-expanded", "false");
    expect(open).toHaveAttribute("aria-controls", sidebar.id);
    await userEvent.click(open);
    expect(open).toHaveAttribute("aria-expanded", "true");
    expect(sidebar).toHaveAttribute("data-open", "true");
    expect(screen.getByRole("button", { name: "Close sidebar" })).toHaveFocus();
    fireEvent.keyDown(sidebar, { key: "Escape" });
    expect(sidebar).toHaveAttribute("data-open", "false");
    expect(open).toHaveFocus();

    await userEvent.click(open);
    await userEvent.click(screen.getByRole("button", { name: "social" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(sidebar).toHaveAttribute("data-open", "false");
  });

  it("the inspector drawer follows inspectorOpen and offers a close button", async () => {
    const onClose = vi.fn();
    const { container } = shell({ inspectorOpen: true, onInspectorClose: onClose });
    expect(container.querySelector(".gu-shell")).toHaveAttribute("data-inspector-open", "true");
    await userEvent.click(screen.getByRole("button", { name: "Close inspector" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("AppShell as the views' root", () => {
  it("a sheet rendered outside the shell's tree mounts into the shell, which marks itself a view root", async () => {
    const { container } = render(<AppShell variant="workbench" top={<header>top</header>} main={<div>graph</div>} />);
    const root = container.querySelector(".gu-shell")!;
    expect(root).toHaveAttribute("data-view-root");
    // A second React root, as an app's portal or island would be: no ShellRootContext reaches it
    render(<NodePopover node={{ id: "n1", labels: ["Person"], properties: { name: "Richard" } }} sheet pinned={false} onClose={() => {}} />);
    expect((await screen.findByRole("dialog", { name: "Richard" })).parentElement).toBe(root);
  });
});

describe("inspector drawer (below 900px)", () => {
  /** jsdom has no matchMedia: pretend the window is narrow, or wide. */
  function viewport(narrow: boolean) {
    window.matchMedia = ((query: string) => ({
      matches: narrow && query.includes("max-width"),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
  }
  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  function drawer(open: boolean, onClose: () => void) {
    return (
      <ThemeProvider>
        <AppShell
          variant="workbench"
          top={<TopBar appName="Grafeo Studio" />}
          main={<button type="button">graph</button>}
          inspector={<button type="button">inside</button>}
          inspectorOpen={open}
          onInspectorClose={onClose}
        />
      </ThemeProvider>
    );
  }

  it("Escape closes it and focus returns to what had focus before it opened", () => {
    viewport(true);
    const onClose = vi.fn();
    const { rerender } = render(drawer(false, onClose));
    const before = screen.getByRole("button", { name: "graph" });
    act(() => before.focus());
    rerender(drawer(true, onClose));
    act(() => screen.getByRole("button", { name: "inside" }).focus());
    fireEvent.keyDown(screen.getByRole("button", { name: "inside" }), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(before).toHaveFocus();
  });

  it("an inspector that focuses a control of its own on open still hands focus back to the opener", () => {
    viewport(true);
    const onClose = vi.fn();
    const ui = (open: boolean) => (
      <ThemeProvider>
        <AppShell
          variant="workbench"
          top={<TopBar appName="Grafeo Studio" />}
          main={<button type="button">graph</button>}
          inspector={open ? <input aria-label="Filter properties" autoFocus /> : <p>nothing</p>}
          inspectorOpen={open}
          onInspectorClose={onClose}
        />
      </ThemeProvider>
    );
    const { rerender } = render(ui(false));
    const before = screen.getByRole("button", { name: "graph" });
    act(() => before.focus());
    rerender(ui(true));
    expect(screen.getByRole("textbox", { name: "Filter properties" })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Filter properties" }), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(before).toHaveFocus();
  });

  it("Close inspector returns focus to the graph area when nothing had focus", async () => {
    viewport(true);
    const onClose = vi.fn();
    const { rerender } = render(drawer(false, onClose));
    rerender(drawer(true, onClose));
    await userEvent.click(screen.getByRole("button", { name: "Close inspector" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("on a wide screen Escape leaves the inspector column alone", () => {
    viewport(false);
    const onClose = vi.fn();
    render(drawer(true, onClose));
    fireEvent.keyDown(screen.getByRole("button", { name: "inside" }), { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("TopBar", () => {
  it("shows the mark for the theme, the name and the version chip", async () => {
    render(
      <ThemeProvider>
        <TopBar appName="Grafeo Studio" version="0.6.2" tabs={<span>tabs</span>} help={<button type="button">Help</button>} />
      </ThemeProvider>,
    );
    const banner = screen.getByRole("banner");
    expect(within(banner).getByText("Grafeo Studio")).toBeInTheDocument();
    expect(within(banner).getByText("0.6.2")).toHaveClass("gu-topbar-version");
    expect(within(banner).getByText("tabs")).toBeInTheDocument();
    expect(within(banner).getByRole("button", { name: "Help" })).toBeInTheDocument();
    const mark = banner.querySelector("img")!;
    expect(mark).toHaveAttribute("alt", "");
    expect(mark.getAttribute("src")).toMatch(/grafeo-mark-32-dark/);
    await userEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(mark.getAttribute("src")).toMatch(/grafeo-mark-32-light/);
    // Outside a shell with a sidebar there is no sidebar button
    expect(screen.queryByRole("button", { name: "Open sidebar" })).toBeNull();
  });
});

const TABS: QueryTab[] = [
  { id: "t1", name: "friends of Richard", language: "gql" },
  { id: "t2", name: "skills by company", language: "cypher" },
  { id: "t3", name: "routes", language: "sparql" },
];

describe("QueryTabs", () => {
  it("query tabs: arrow keys move focus, Enter selects, close calls onClose", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const onAdd = vi.fn();
    render(<QueryTabs tabs={TABS} activeId="t1" onSelect={onSelect} onClose={onClose} onAdd={onAdd} />);
    screen.getByRole("tablist");
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    // The language name comes first, in its own span
    expect(tabs[1]).toHaveTextContent("Cypherskills by company");
    expect(tabs[2].querySelector(".gu-query-tab-lang")).toHaveTextContent("SPARQL");

    act(() => tabs[0].focus());
    await user.keyboard("{ArrowRight}");
    expect(tabs[1]).toHaveFocus();
    // Manual activation keeps the tab stop on the selected tab, so Tab back into the strip lands there
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    expect(onSelect).not.toHaveBeenCalled();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(tabs[2]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(tabs[0]).toHaveFocus();
    await user.keyboard("{End}");
    expect(tabs[2]).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("t3");
    expect(tabs[2]).toHaveAttribute("aria-keyshortcuts", "Delete");
    await user.keyboard("{Delete}");
    expect(onClose).toHaveBeenLastCalledWith("t3");
    // The last tab closes: focus moves to the previous one, never to the page
    expect(tabs[1]).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Close tab skills by company" }));
    expect(onClose).toHaveBeenLastCalledWith("t2");
    expect(onSelect).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "New query tab" }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("Delete closes the focused tab and focus lands on its neighbour after the parent removes it", async () => {
    const user = userEvent.setup();
    function Host() {
      const [tabs, setTabs] = useState(TABS);
      return (
        <QueryTabs
          tabs={tabs}
          activeId="t1"
          onSelect={() => {}}
          onClose={(id) => setTabs((all) => all.filter((t) => t.id !== id))}
          onAdd={() => {}}
        />
      );
    }
    render(<Host />);
    act(() => screen.getByRole("tab", { name: /friends of Richard/ }).focus());
    await user.keyboard("{Delete}");
    // The next tab takes focus and the tab stop
    const next = screen.getByRole("tab", { name: /skills by company/ });
    expect(next).toHaveFocus();
    expect(next.tabIndex).toBe(0);
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    await user.keyboard("{End}{Delete}");
    expect(screen.getByRole("tab", { name: /skills by company/ })).toHaveFocus();
    expect(document.activeElement).not.toBe(document.body);
  });

  it("closing the only tab moves focus to New query tab, and a close click keeps focus on a tab", async () => {
    const user = userEvent.setup();
    function Host() {
      const [tabs, setTabs] = useState(TABS.slice(0, 2));
      return (
        <QueryTabs
          tabs={tabs}
          activeId="t1"
          onSelect={() => {}}
          onClose={(id) => setTabs((all) => all.filter((t) => t.id !== id))}
          onAdd={() => {}}
        />
      );
    }
    render(<Host />);
    await user.click(screen.getByRole("button", { name: "Close tab friends of Richard" }));
    expect(screen.getByRole("tab", { name: /skills by company/ })).toHaveFocus();
    await user.keyboard("{Delete}");
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "New query tab" })).toHaveFocus();
  });

  it("with onRename, double-click or F2 renames a tab in place; Enter keeps, Escape drops, empty is ignored", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();
    function Host() {
      const [tabs, setTabs] = useState(TABS);
      return (
        <QueryTabs
          tabs={tabs}
          activeId="t1"
          onSelect={() => {}}
          onClose={() => {}}
          onAdd={() => {}}
          onRename={(id, name) => {
            onRename(id, name);
            setTabs((all) => all.map((t) => (t.id === id ? { ...t, name } : t)));
          }}
        />
      );
    }
    render(<Host />);
    const first = screen.getByRole("tab", { name: /friends of Richard/ });
    expect(first).toHaveAttribute("aria-keyshortcuts", "Delete F2");
    await user.dblClick(first);
    const field = screen.getByRole("textbox", { name: "Rename friends of Richard" });
    expect(field).toHaveFocus();
    expect(field).toHaveValue("friends of Richard");
    await user.clear(field);
    await user.type(field, "Richard's friends{Enter}");
    expect(onRename).toHaveBeenCalledWith("t1", "Richard's friends");
    const renamed = screen.getByRole("tab", { name: /Richard's friends/ });
    expect(renamed).toHaveFocus();

    // F2 from the keyboard, then Escape keeps the old name
    await user.keyboard("{F2}");
    await user.keyboard("{Control>}a{/Control}other{Escape}");
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("tab", { name: /Richard's friends/ })).toHaveFocus();

    // An empty or unchanged name is not a rename
    await user.keyboard("{F2}");
    await user.keyboard("{Control>}a{/Control}{Backspace}{Enter}");
    await user.keyboard("{F2}{Enter}");
    expect(onRename).toHaveBeenCalledTimes(1);
  });

  describe("the rename field's place", () => {
    // jsdom lays nothing out: boxes come from the test, and a ResizeObserver the test fires
    const boxes = new Map<Element, DOMRect>();
    const observers: { fire: () => void; watched: Element[] }[] = [];
    const at = (el: Element, x: number, y: number, width: number, height: number) => boxes.set(el, DOMRect.fromRect({ x, y, width, height }));
    beforeEach(() => {
      boxes.clear();
      observers.length = 0;
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        return boxes.get(this) ?? DOMRect.fromRect({ x: 0, y: 0, width: 0, height: 0 });
      });
      vi.stubGlobal(
        "ResizeObserver",
        class {
          watched: Element[] = [];
          constructor(fn: () => void) {
            observers.push({ fire: () => fn(), watched: this.watched });
          }
          observe(el: Element) {
            this.watched.push(el);
          }
          disconnect() {}
        },
      );
    });
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    function Host({ tabs }: { tabs: QueryTab[] }) {
      return <QueryTabs tabs={tabs} activeId="t1" onSelect={() => {}} onClose={() => {}} onAdd={() => {}} onRename={() => {}} />;
    }
    /** The strip at (100, 10) with its scrolling part 500 wide, and the routes tab 92 by 40 at (260, 10). */
    function layout() {
      const tab = screen.getByRole("tab", { name: /routes/ });
      // The part of the strip that scrolls: the tablist and the close buttons beside it
      const list = screen.getByRole("tablist").parentElement!;
      at(list.closest(".gu-query-tabs")!, 100, 10, 600, 40);
      at(list, 100, 10, 500, 40);
      at(tab, 260, 10, 92, 40);
      return { tab, list };
    }
    const clip = (field: HTMLElement) => field.parentElement!;

    it("sits outside the tablist, over its tab's box, clipped to the scrolling strip; the tab stays in the strip", async () => {
      const user = userEvent.setup();
      render(<Host tabs={TABS} />);
      const { tab, list } = layout();
      await user.dblClick(tab);
      const field = screen.getByRole("textbox", { name: "Rename routes" });
      expect(list.contains(field)).toBe(false);
      // Only tabs in the tablist, all three still there
      expect(screen.getAllByRole("tab")).toHaveLength(3);
      // The clip covers the scrolling strip, so a tab scrolled half out of it shows half a field
      expect(clip(field)).toHaveClass("gu-query-tab-rename");
      expect(clip(field)).toHaveStyle({ left: "0px", top: "0px", width: "500px", height: "40px" });
      expect(field).toHaveStyle({ left: "160px", top: "0px", width: "92px", height: "40px" });
    });

    it("follows its tab when the strip or tablist changes size, and when tabs come or go before it", async () => {
      const user = userEvent.setup();
      const { rerender } = render(<Host tabs={TABS} />);
      const { tab, list } = layout();
      await user.dblClick(tab);
      const field = screen.getByRole("textbox", { name: "Rename routes" });

      // The window narrows: the tablist and the tab move, and the observers say so
      at(list, 100, 10, 300, 40);
      at(tab, 240, 10, 92, 40);
      const watching = observers.filter((o) => o.watched.includes(list) || o.watched.includes(list.closest(".gu-query-tabs")!));
      expect(watching.length).toBeGreaterThan(0);
      act(() => watching.forEach((o) => o.fire()));
      expect(clip(field)).toHaveStyle({ width: "300px" });
      expect(field).toHaveStyle({ left: "140px" });

      // A tab added in front of it (by the app, mid-edit) pushes it right
      at(tab, 330, 10, 92, 40);
      rerender(<Host tabs={[{ id: "t0", name: "new", language: "gql" }, ...TABS]} />);
      expect(screen.getByRole("textbox", { name: "Rename routes" })).toHaveStyle({ left: "230px" });
    });

    it("goes when its tab is closed, and does not come back with a tab of the same id", async () => {
      const user = userEvent.setup();
      const { rerender } = render(<Host tabs={TABS} />);
      const { tab } = layout();
      await user.dblClick(tab);
      expect(screen.getByRole("textbox", { name: "Rename routes" })).toBeInTheDocument();
      rerender(<Host tabs={TABS.slice(0, 2)} />);
      expect(screen.queryByRole("textbox")).toBeNull();
      rerender(<Host tabs={TABS} />);
      expect(screen.queryByRole("textbox")).toBeNull();
    });
  });

  it("leaving the rename field with Tab keeps the name and lets focus go on", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();
    render(<QueryTabs tabs={TABS} activeId="t1" onSelect={() => {}} onClose={() => {}} onAdd={() => {}} onRename={onRename} />);
    await user.dblClick(screen.getByRole("tab", { name: /routes/ }));
    await user.keyboard("{Control>}a{/Control}flights");
    await user.tab();
    expect(onRename).toHaveBeenCalledWith("t3", "flights");
    expect(screen.getByRole("button", { name: "New query tab" })).toHaveFocus();
  });

  it("without onRename a tab is not renamed", async () => {
    const user = userEvent.setup();
    render(<QueryTabs tabs={TABS} activeId="t1" onSelect={() => {}} onClose={() => {}} onAdd={() => {}} />);
    const first = screen.getByRole("tab", { name: /friends of Richard/ });
    expect(first).toHaveAttribute("aria-keyshortcuts", "Delete");
    await user.dblClick(first);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("each tab has a named close button, outside the tablist and the tab order (Delete closes from the keyboard)", async () => {
    const onClose = vi.fn();
    render(<QueryTabs tabs={TABS} activeId="t1" onSelect={() => {}} onClose={onClose} onAdd={() => {}} />);
    const close = screen.getByRole("button", { name: "Close tab routes" });
    expect(close).not.toHaveAttribute("aria-hidden");
    expect(close.tabIndex).toBe(-1);
    // A tablist holds tabs only (ARIA's required children): no button, no wrapper around a tab
    const list = screen.getByRole("tablist");
    expect(list.contains(close)).toBe(false);
    expect([...list.children].map((el) => el.getAttribute("role"))).toEqual(["tab", "tab", "tab"]);
    await userEvent.click(close);
    expect(onClose).toHaveBeenCalledWith("t3");
  });

  it("with no active tab the first one takes the tab stop", () => {
    render(<QueryTabs tabs={TABS} activeId={null} onSelect={() => {}} onClose={() => {}} onAdd={() => {}} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("aria-selected"))).toEqual(["false", "false", "false"]);
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1]);
  });
});

describe("the workbench's tabs and editor", () => {
  /** The tabs in the top bar and one editor for the active tab, as the Studio places them, with a sidebar to focus. */
  function Workbench({ onRun, page }: { onRun(): void; page?: boolean }) {
    const [tabs, setTabs] = useState(TABS);
    const [active, setActive] = useState("t1");
    const [text, setText] = useState("MATCH (n) RETURN n");
    const add = () => {
      const id = `t${tabs.length + 1}`;
      setTabs([...tabs, { id, name: "new", language: "gql" }]);
      setActive(id);
      setText("");
    };
    return (
      <ThemeProvider>
        <AppShell
          variant="workbench"
          top={<TopBar appName="Studio" tabs={<QueryTabs tabs={tabs} activeId={active} onSelect={setActive} onClose={() => {}} onAdd={add} />} />}
          sidebar={<Sidebar><SidebarSection title="Server"><SidebarItem label="Databases" /></SidebarSection></Sidebar>}
          editor={<QueryEditor value={text} onChange={setText} language="gql" onRun={onRun} />}
          main={<p>graph</p>}
          page={page ? <p>databases page</p> : undefined}
        />
      </ThemeProvider>
    );
  }

  it("a new tab from + sends focus to the editor, so typing writes its query", async () => {
    const user = userEvent.setup();
    render(<Workbench onRun={() => {}} />);
    await user.click(screen.getByRole("button", { name: "New query tab" }));
    expect(screen.getAllByRole("tab")).toHaveLength(4);
    expect(screen.getByRole("textbox", { name: "Query editor" })).toHaveFocus();
    // A Space typed now is the query's, not another tab
    await user.keyboard(" ");
    expect(screen.getAllByRole("tab")).toHaveLength(4);
  });

  it("Ctrl+Enter or Cmd+Enter runs the query from anywhere in the shell, once, and not under a page", async () => {
    const user = userEvent.setup();
    const onRun = vi.fn();
    const { rerender } = render(<Workbench onRun={onRun} />);
    screen.getByRole("button", { name: "Databases" }).focus();
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(onRun).toHaveBeenCalledTimes(1);
    screen.getAllByRole("tab")[1].focus();
    await user.keyboard("{Meta>}{Enter}{/Meta}");
    expect(onRun).toHaveBeenCalledTimes(2);
    // In the editor its own key runs it, once
    screen.getByRole("textbox", { name: "Query editor" }).focus();
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(onRun).toHaveBeenCalledTimes(3);
    // A page over the work areas: the editor is away, and the key is the page's
    rerender(<Workbench onRun={onRun} page />);
    screen.getByRole("button", { name: "Databases" }).focus();
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(onRun).toHaveBeenCalledTimes(3);
  });
});

describe("Sidebar", () => {
  it("a section is a named group, not a landmark of its own", () => {
    render(<SidebarSection title="Databases"><SidebarItem label="movies" /></SidebarSection>);
    expect(screen.getByRole("group", { name: "Databases" })).toBeInTheDocument();
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("a refused sidebar section shows the refusal, not an empty list", () => {
    const { rerender } = render(<SidebarSection title="Databases" refused="forbidden" />);
    expect(screen.getByRole("status")).toHaveTextContent(FORBIDDEN_NOTE);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByText(EMPTY_NOTE)).toBeNull();
    expect(screen.getByRole("heading", { name: "Databases" })).toBeInTheDocument();

    // Items passed alongside a refusal are not shown either
    rerender(
      <SidebarSection title="Databases" refused="unauthenticated">
        <SidebarItem label="social" />
      </SidebarSection>,
    );
    expect(screen.getByRole("status")).toHaveTextContent(UNAUTHENTICATED_NOTE);
    expect(screen.queryByRole("button", { name: "social" })).toBeNull();
  });

  it("test contract names", () => {
    render(
      <Sidebar>
        <SidebarSection title="Databases">
          <SidebarItem label="movies" meta="171 n · 253 e" active />
          <SidebarItem label="social" meta="34 n · 67 e" />
        </SidebarSection>
        <SidebarSection title="Server" plain>
          <p>Connected</p>
        </SidebarSection>
      </Sidebar>,
    );
    const list = screen.getByRole("list", { name: "Databases" });
    const movies = within(list).getByRole("button", { name: "movies" });
    expect(movies).toHaveAccessibleName("movies");
    expect(movies).toHaveAccessibleDescription("171 n · 253 e");
    expect(movies).toHaveAttribute("aria-current", "true");
    expect(within(list).getByRole("button", { name: "social" })).not.toHaveAttribute("aria-current");
    // A plain section shows its content without a list
    expect(screen.queryByRole("list", { name: "Server" })).toBeNull();
    expect(screen.getByText("Connected")).toBeInTheDocument();
  });

  it("an item calls onClick and keeps a long label in its title", async () => {
    const onClick = vi.fn();
    const long = "a-database-name-that-is-much-longer-than-the-sidebar";
    render(
      <SidebarSection title="Databases">
        <SidebarItem label={long} onClick={onClick} />
      </SidebarSection>,
    );
    const item = screen.getByRole("button", { name: long });
    expect(item).toHaveAttribute("title", long);
    await userEvent.click(item);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("a disabled item stays focusable, says why, and ignores clicks, Enter and Space", async () => {
    const onClick = vi.fn();
    render(
      <SidebarSection title="Downloads">
        <SidebarItem label="LDBC SF1" meta="1.2 GB" onClick={onClick} disabled disabledReason="Load a database first." />
        <SidebarItem label="Movies" onClick={onClick} disabled />
      </SidebarSection>,
    );
    const item = screen.getByRole("button", { name: "LDBC SF1" });
    expect(item).toHaveAttribute("aria-disabled", "true");
    expect(item).not.toBeDisabled();
    expect(item).toHaveAccessibleDescription("1.2 GB Load a database first.");
    await userEvent.click(item);
    item.focus();
    expect(item).toHaveFocus();
    await userEvent.keyboard("{Enter} ");
    const plain = screen.getByRole("button", { name: "Movies" });
    expect(plain).toHaveAttribute("aria-disabled", "true");
    expect(plain).not.toHaveAttribute("aria-describedby");
    await userEvent.click(plain);
    expect(onClick).not.toHaveBeenCalled();
    // Both stay in the tab order
    item.focus();
    await userEvent.tab();
    expect(plain).toHaveFocus();
  });

  it("SidebarList is the section's item list, for lists of items under a plain section", () => {
    render(
      <SidebarSection title="Datasets" plain>
        <h3 id="examples">Examples</h3>
        <SidebarList aria-labelledby="examples" className="app-list">
          <SidebarItem label="Pied Piper" />
        </SidebarList>
      </SidebarSection>,
    );
    const list = screen.getByRole("list", { name: "Examples" });
    expect(list.tagName).toBe("UL");
    expect(list).toHaveClass("gu-sidebar-list", "app-list");
    expect(within(list).getByRole("button", { name: "Pied Piper" })).toHaveClass("gu-sidebar-item");
    cleanup();
    // The section's own list is the same part
    render(<SidebarSection title="Databases"><SidebarItem label="movies" /></SidebarSection>);
    expect(screen.getByRole("list", { name: "Databases" })).toHaveClass("gu-sidebar-list");
  });
});

describe("StatusBar", () => {
  it("a tone shows a dot plus its text, never the dot alone", () => {
    render(
      <StatusBar
        start={
          <>
            <StatusItem tone="ok">Ready</StatusItem>
            <StatusItem>GQL</StatusItem>
          </>
        }
        end={<StatusItem tone="error">Disconnected</StatusItem>}
      />,
    );
    const ready = screen.getByText("Ready").closest(".gu-status-item")!;
    expect(ready).toHaveAttribute("data-tone", "ok");
    const dot = ready.querySelector(".gu-status-dot")!;
    expect(dot).toHaveAttribute("aria-hidden", "true");
    expect(ready).toHaveTextContent("Ready");
    expect(screen.getByText("GQL").closest(".gu-status-item")!.querySelector(".gu-status-dot")).toBeNull();
    expect(screen.getByRole("contentinfo")).toHaveTextContent("ReadyGQLDisconnected");
  });

  it("a start item carries its full text as its title, so a cut one can still be read; end items, never cut, get none; a given title wins", () => {
    render(
      <StatusBar
        start={
          <>
            <StatusItem tone="ok">Ready</StatusItem>
            <StatusItem title="Loading the Pied Piper dataset">Loading…</StatusItem>
            <StatusItem>{42}</StatusItem>
            <StatusItem>
              <b>bold</b>
            </StatusItem>
          </>
        }
        end={
          <>
            <StatusItem>{1234}</StatusItem>
            <StatusItem title="Grafeo 0.6.2 on localhost">Grafeo v0.6.2</StatusItem>
          </>
        }
      />,
    );
    expect(screen.getByText("Ready").closest(".gu-status-item")).toHaveAttribute("title", "Ready");
    expect(screen.getByText("Loading…").closest(".gu-status-item")).toHaveAttribute("title", "Loading the Pied Piper dataset");
    expect(screen.getByText("bold").closest(".gu-status-item")).not.toHaveAttribute("title");
    expect(screen.getByText("42").closest(".gu-status-item")).toHaveAttribute("title", "42");
    expect(screen.getByText("1234").closest(".gu-status-item")).not.toHaveAttribute("title");
    expect(screen.getByText("Grafeo v0.6.2").closest(".gu-status-item")).toHaveAttribute("title", "Grafeo 0.6.2 on localhost");
  });
});

describe("Fold", () => {
  it("is a folded group by default: a button named by its title, the panel shown on a click", async () => {
    const { container } = render(
      <SidebarSection title="Schema" plain>
        <Fold title="Procedures">
          <SidebarList aria-label="Algorithms">
            <SidebarItem label="pagerank" />
          </SidebarList>
        </Fold>
      </SidebarSection>,
    );
    const trigger = screen.getByRole("button", { name: "Procedures" });
    expect(container.querySelector(".gu-fold")).toContainElement(trigger);
    expect(trigger).toHaveClass("gu-fold-trigger");
    expect(within(trigger).getByText("Procedures")).toHaveClass("gu-eyebrow");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "pagerank" })).toBeNull();
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("list", { name: "Algorithms" })).toBeVisible();
    expect(screen.getByRole("button", { name: "pagerank" })).toBeVisible();
    // Enter and Space fold it again, as a button does
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await userEvent.keyboard(" ");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  it("defaultOpen starts open; open and onOpenChange hold it in the app", async () => {
    render(<Fold title="Procedures" defaultOpen>content</Fold>);
    expect(screen.getByRole("button", { name: "Procedures" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("content")).toBeVisible();
    cleanup();

    const onOpenChange = vi.fn();
    render(<Fold title="Procedures" open={false} onOpenChange={onOpenChange}>content</Fold>);
    await userEvent.click(screen.getByRole("button", { name: "Procedures" }));
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything());
    expect(screen.getByRole("button", { name: "Procedures" })).toHaveAttribute("aria-expanded", "false");
  });
});
