import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CategoryProvider, FORBIDDEN_NOTE, Inspector, NO_SELECTION_NOTE, ThemeProvider, UNAUTHENTICATED_NOTE,
  type InspectorProps, type QueryResult,
} from "../../src/index.js";

afterEach(cleanup);

const result: QueryResult = {
  columns: [],
  rows: [],
  nodes: [
    { id: "a", labels: ["Person", "Founder"], properties: { name: "Richard", age: 30 } },
    { id: "b", labels: ["Company"], properties: { name: "Pied Piper" } },
    { id: "c", labels: ["Person"], properties: { name: "Gilfoyle" } },
  ],
  edges: [
    { id: "e1", type: "WORKS_AT", source: "a", target: "b", properties: {} },
    { id: "e2", type: "KNOWS", source: "c", target: "a", properties: {} },
  ],
};

function show(props: Partial<InspectorProps> = {}) {
  return render(
    <ThemeProvider>
      <CategoryProvider>
        <Inspector result={result} selectedId="a" onSelect={() => {}} {...props} />
      </CategoryProvider>
    </ThemeProvider>,
  );
}

describe("Inspector", () => {
  it("still shows the properties CategoryProvider's hideProperties keeps off the cards", () => {
    render(
      <ThemeProvider>
        <CategoryProvider hideProperties={["age"]}>
          <Inspector result={result} selectedId="a" onSelect={() => {}} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(screen.getByText("age")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
  });

  it("names its tab list", () => {
    show();
    expect(screen.getByRole("tablist", { name: "Inspector panels" })).toBeInTheDocument();
  });

  it("marks the edge a wide tab strip is cut at, so it reads as one that scrolls", () => {
    show({ tabs: ["Transaction", "Stats", "Import", "Vector"].map((name) => ({ id: name.toLowerCase(), name, content: name })) });
    const strip = screen.getByRole("tablist", { name: "Inspector panels" });
    const size = (scrollLeft: number, scrollWidth: number, clientWidth: number) => {
      Object.defineProperty(strip, "scrollWidth", { value: scrollWidth, configurable: true });
      Object.defineProperty(strip, "clientWidth", { value: clientWidth, configurable: true });
      strip.scrollLeft = scrollLeft;
      fireEvent.scroll(strip);
    };
    size(0, 400, 288);
    expect(strip).toHaveAttribute("data-cut", "end");
    size(50, 400, 288);
    expect(strip).toHaveAttribute("data-cut", "start end");
    size(112, 400, 288);
    expect(strip).toHaveAttribute("data-cut", "start");
    size(0, 288, 288);
    expect(strip).not.toHaveAttribute("data-cut");
  });

  it("a tab added later that cuts the strip marks the cut too", () => {
    const tab = (name: string) => ({ id: name.toLowerCase(), name, content: name });
    const { rerender } = show({ tabs: [tab("Stats")] });
    const strip = screen.getByRole("tablist", { name: "Inspector panels" });
    Object.defineProperty(strip, "scrollWidth", { value: 400, configurable: true });
    Object.defineProperty(strip, "clientWidth", { value: 288, configurable: true });
    strip.scrollLeft = 0;
    rerender(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={result} selectedId="a" onSelect={() => {}} tabs={[tab("Stats"), tab("Import"), tab("Vector")]} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(strip).toHaveAttribute("data-cut", "end");
  });

  it("shows properties of the selected node", () => {
    show();
    expect(screen.getByRole("tab", { name: "Inspector" })).toBeInTheDocument();
    expect(screen.getByText("Person")).toBeInTheDocument();
    expect(screen.getByText("Founder")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Richard" })).toBeInTheDocument();
    expect(screen.getByText("age")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("Properties")).toBeInTheDocument();
  });

  it("lists outgoing and incoming relationships", () => {
    show();
    const rels = screen.getByRole("list", { name: "Relationships" });
    const items = within(rels).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("→");
    expect(items[0]).toHaveTextContent("WORKS_AT");
    expect(within(items[0]).getByRole("button", { name: "Pied Piper" })).toBeInTheDocument();
    expect(items[1]).toHaveTextContent("←");
    expect(items[1]).toHaveTextContent("KNOWS");
    expect(within(items[1]).getByRole("button", { name: "Gilfoyle" })).toBeInTheDocument();
  });

  it("a self-loop is listed, not a control; an edge repeated across rows is listed once", () => {
    const looped: QueryResult = {
      ...result,
      edges: [
        ...result.edges,
        { id: "e3", type: "MENTORS", source: "a", target: "a", properties: {} },
        // The same edge again, as a backend repeats it in each row it appears in
        { id: "e1", type: "WORKS_AT", source: "a", target: "b", properties: {} },
      ],
    };
    show({ result: looped });
    const items = within(screen.getByRole("list", { name: "Relationships" })).getAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual(["→WORKS_ATPied Piper", "←KNOWSGilfoyle", "→MENTORSRichard"]);
    expect(within(items[2]).queryByRole("button")).toBeNull();
  });

  it("repeated labels each show once per occurrence without a key clash; an empty string shows as \"\"", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const odd: QueryResult = {
      ...result,
      nodes: [{ id: "a", labels: ["Person", "Person"], properties: { name: "Richard", motto: "" } }, ...result.nodes.slice(1)],
    };
    show({ result: odd });
    expect(screen.getAllByText("Person")).toHaveLength(2);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect(screen.getByText('""')).toBeInTheDocument();
  });

  it("headingLevel sets the name's level, with the sections one below", () => {
    show({ headingLevel: 3 });
    expect(screen.getByRole("heading", { level: 3, name: "Richard" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 4, name: "Properties" })).toBeInTheDocument();
  });

  it("clicking a relationship selects the other node", () => {
    const onSelect = vi.fn();
    show({ onSelect });
    fireEvent.click(screen.getByRole("button", { name: "Pied Piper" }));
    expect(onSelect).toHaveBeenCalledWith("b");
  });

  it("a refused request shows the refusal, not the selection note", () => {
    for (const [refused, note] of [["unauthenticated", UNAUTHENTICATED_NOTE], ["forbidden", FORBIDDEN_NOTE]] as const) {
      const { unmount } = show({ result: null, selectedId: null, refused });
      expect(screen.getByRole("status")).toHaveTextContent(note);
      expect(screen.queryByText(NO_SELECTION_NOTE)).toBeNull();
      unmount();
    }
  });

  it("empty note without selection", () => {
    show({ selectedId: null });
    expect(screen.getByRole("status")).toHaveTextContent(NO_SELECTION_NOTE);
    show({ result: null, selectedId: "a" });
    expect(screen.getAllByRole("status")).toHaveLength(2);
  });

  it("a 5,000-character value wraps inside the column", () => {
    const long = "x".repeat(5000);
    const r: QueryResult = { ...result, nodes: [{ id: "a", labels: [], properties: { blob: long } }], edges: [] };
    show({ result: r });
    const value = screen.getByText(long);
    expect(value).toHaveClass("gu-inspector-value");
    expect(value).toHaveAttribute("title", long);
    const css = readFileSync("src/inspector/inspector.css", "utf8");
    expect(css).toMatch(/\.gu-inspector-value\s*\{[^}]*overflow-wrap:\s*anywhere/);
  });

  it("extra tabs follow the Inspector tab", () => {
    show({ tabs: [{ id: "x", name: "Stats", content: <p>stats body</p> }] });
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Inspector", "Stats"]);
    fireEvent.click(tabs[1]);
    expect(screen.getByText("stats body")).toBeInTheDocument();
  });

  it("arrow keys, Home and End move focus and selection between tabs", () => {
    show({ tabs: [{ id: "x", name: "Stats", content: <p>stats body</p> }, { id: "y", name: "Log", content: <p>log</p> }] });
    const [a, b, c] = screen.getAllByRole("tab");
    a.focus();
    fireEvent.keyDown(a, { key: "ArrowRight" });
    expect(b).toHaveFocus();
    expect(b).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(b, { key: "End" });
    expect(c).toHaveFocus();
    expect(c).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(c, { key: "ArrowRight" });
    expect(a).toHaveFocus();
    fireEvent.keyDown(a, { key: "ArrowLeft" });
    expect(c).toHaveFocus();
    fireEvent.keyDown(c, { key: "Home" });
    expect(a).toHaveFocus();
    expect(a).toHaveAttribute("aria-selected", "true");
  });

  it("propertiesName names the built-in tab; its id stays inspector", () => {
    const onTabChange = vi.fn();
    show({ propertiesName: "Properties", tabs: [{ id: "x", name: "Stats", content: <p>stats body</p> }], onTabChange });
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Properties", "Stats"]);
    fireEvent.click(screen.getByRole("tab", { name: "Stats" }));
    fireEvent.click(screen.getByRole("tab", { name: "Properties" }));
    expect(onTabChange).toHaveBeenLastCalledWith("inspector");
  });

  it("a controlled tab shows the given tab and reports choices without switching itself", () => {
    const onTabChange = vi.fn();
    const tabs = [
      { id: "import", name: "Import", content: <p>import body</p> },
      { id: "stats", name: "Stats", content: <p>stats body</p> },
    ];
    const view = show({ tabs, tab: "import", onTabChange });
    expect(screen.getByRole("tab", { name: "Import" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("import body")).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "Stats" }));
    expect(onTabChange).toHaveBeenLastCalledWith("stats");
    expect(screen.getByRole("tab", { name: "Import" })).toHaveAttribute("aria-selected", "true");
    view.rerender(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={result} selectedId="a" onSelect={() => {}} tabs={tabs} tab="inspector" onTabChange={onTabChange} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(screen.getByRole("tab", { name: "Inspector" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "Richard" })).toBeVisible();
  });

  it("uncontrolled, a choice switches the tab and is reported", () => {
    const onTabChange = vi.fn();
    show({ tabs: [{ id: "stats", name: "Stats", content: <p>stats body</p> }], onTabChange });
    fireEvent.click(screen.getByRole("tab", { name: "Stats" }));
    expect(onTabChange).toHaveBeenCalledWith("stats");
    expect(screen.getByRole("tab", { name: "Stats" })).toHaveAttribute("aria-selected", "true");
  });

  describe("the tab strip's scrolling", () => {
    const tabs = ["Transaction", "Stats", "Import", "Vector", "Schema"].map((name) => ({ id: name.toLowerCase(), name, content: <p>{name} body</p> }));
    /** The strip 100px wide and 550 of tabs: each tab at 200 + 90 per tab before it, as if scrolled to 0. */
    function geometry() {
      return vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
        const tab = this.getAttribute("role") === "tab" ? [...(this.parentElement?.children ?? [])].indexOf(this) : -1;
        return tab < 0 ? new DOMRect(0, 0, 100, 28) : new DOMRect(200 + tab * 90, 0, 90, 28);
      });
    }
    const strip = () => screen.getByRole("tablist", { name: "Inspector panels" });
    const sized = () => {
      Object.defineProperty(strip(), "scrollWidth", { value: 550, configurable: true });
      Object.defineProperty(strip(), "clientWidth", { value: 100, configurable: true });
    };

    it("a vertical wheel scrolls it sideways, and leaves the page's scroll alone at either end", () => {
      show({ tabs, propertiesName: "Properties" });
      sized();
      strip().scrollLeft = 0;
      const wheel = (deltaY: number) => {
        const event = new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true });
        strip().dispatchEvent(event);
        return event.defaultPrevented;
      };
      expect(wheel(120)).toBe(true);
      expect(strip().scrollLeft).toBe(120);
      expect(wheel(-500)).toBe(true);
      expect(strip().scrollLeft).toBe(0);
      // Already at the start: the page scrolls instead
      expect(wheel(-50)).toBe(false);
    });

    it("leaves Ctrl or Cmd with the wheel (and a trackpad pinch) to the browser's zoom", () => {
      show({ tabs, propertiesName: "Properties" });
      sized();
      strip().scrollLeft = 0;
      for (const key of [{ ctrlKey: true }, { metaKey: true }]) {
        const event = new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true, ...key });
        strip().dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
      }
      expect(strip().scrollLeft).toBe(0);
    });

    it("takes a wheel counted in lines or pages, not as pixels", () => {
      show({ tabs, propertiesName: "Properties" });
      sized();
      strip().scrollLeft = 0;
      strip().dispatchEvent(new WheelEvent("wheel", { deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_LINE, bubbles: true, cancelable: true }));
      expect(strip().scrollLeft).toBe(48);
      strip().dispatchEvent(new WheelEvent("wheel", { deltaY: 1, deltaMode: WheelEvent.DOM_DELTA_PAGE, bubbles: true, cancelable: true }));
      expect(strip().scrollLeft).toBe(148);
    });

    it("Home shows the strip from its start, padding included, and End to its end", () => {
      const rect = geometry();
      try {
        show({ tabs, propertiesName: "Properties" });
        sized();
        const first = screen.getByRole("tab", { name: "Properties" });
        first.focus();
        fireEvent.keyDown(first, { key: "End" });
        expect(strip().scrollLeft).toBe(550);
        fireEvent.keyDown(screen.getByRole("tab", { name: "Schema" }), { key: "Home" });
        expect(strip().scrollLeft).toBe(0);
      } finally {
        rect.mockRestore();
      }
    });

    it("a tab added later brings the chosen one back into view", () => {
      const rect = geometry();
      try {
        const view = show({ tabs: tabs.slice(0, 3), propertiesName: "Properties", tab: "import" });
        sized();
        strip().scrollLeft = 0;
        view.rerender(
          <ThemeProvider>
            <CategoryProvider>
              <Inspector result={result} selectedId="a" onSelect={() => {}} tabs={tabs} propertiesName="Properties" tab="import" />
            </CategoryProvider>
          </ThemeProvider>,
        );
        expect(strip().scrollLeft).toBeGreaterThan(0);
      } finally {
        rect.mockRestore();
      }
    });
  });

  it("in jsdom without scrollIntoView or scrollTo, bringing a tab into view neither throws nor needs a stub", () => {
    const proto = Element.prototype as Partial<Element>;
    expect(proto.scrollIntoView).toBeUndefined();
    expect(proto.scrollTo).toBeUndefined();
    // Every tab lies right of a 100px strip, so each choice has to scroll it
    const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const tab = this.getAttribute("role") === "tab" ? [...(this.parentElement?.children ?? [])].indexOf(this) : -1;
      return tab < 0 ? new DOMRect(0, 0, 100, 28) : new DOMRect(200 + tab * 90, 0, 90, 28);
    });
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const tabs = ["Transaction", "Stats", "Import", "Vector", "Schema"].map((name) => ({ id: name.toLowerCase(), name, content: <p>{name} body</p> }));
      const view = show({ tabs, propertiesName: "Properties" });
      fireEvent.click(screen.getByRole("tab", { name: "Import" }));
      expect(screen.getByText("Import body")).toBeVisible();
      const vector = screen.getByRole("tab", { name: "Vector" });
      vector.focus();
      fireEvent.keyDown(vector, { key: "End" });
      expect(screen.getByRole("tab", { name: "Schema" })).toHaveAttribute("aria-selected", "true");
      view.rerender(
        <ThemeProvider>
          <CategoryProvider>
            <Inspector result={result} selectedId="a" onSelect={() => {}} tabs={tabs} tab="stats" />
          </CategoryProvider>
        </ThemeProvider>,
      );
      expect(screen.getByRole("tab", { name: "Stats" })).toHaveAttribute("aria-selected", "true");
      expect(errors).not.toHaveBeenCalled();
    } finally {
      rect.mockRestore();
      errors.mockRestore();
    }
  });

  it("with only the inspector mounted, the node's label chip gets its slot colour, not Other", () => {
    const { container } = show();
    const swatch = container.querySelector<HTMLElement>(".gu-inspector-labels .gu-legend-swatch")!;
    expect(swatch.style.getPropertyValue("--gu-swatch")).toMatch(/^var\(--gu-data-\d\)$/);
  });

  it("a nested bigint shows as its digits instead of crashing", () => {
    const r: QueryResult = { ...result, nodes: [{ id: "a", labels: [], properties: { ids: [1n, 2n] } }], edges: [] };
    show({ result: r });
    expect(screen.getByText('["1","2"]')).toHaveAttribute("title", '["1","2"]');
  });

  it("a circular value shows as text instead of crashing", () => {
    const loop: Record<string, unknown> = { name: "loop" };
    loop.self = loop;
    const r: QueryResult = { ...result, nodes: [{ id: "a", labels: [], properties: { loop } }], edges: [] };
    show({ result: r });
    expect(screen.getByText("loop", { selector: "dt" })).toBeInTheDocument();
    expect(screen.getByText("[object Object]")).toHaveClass("gu-inspector-value");
  });

  it("a relationship to a node missing from the result is not listed", () => {
    const r: QueryResult = {
      ...result,
      edges: [...result.edges, { id: "e3", type: "GHOST", source: "a", target: "gone", properties: {} },
        { id: "e4", type: "HAUNTS", source: "gone", target: "a", properties: {} }],
    };
    show({ result: r });
    const items = within(screen.getByRole("list", { name: "Relationships" })).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(screen.queryByText("GHOST")).toBeNull();
    expect(screen.queryByText("HAUNTS")).toBeNull();
  });
});

describe("Inspector vector values", () => {
  it("a Float32Array property shows as a list of numbers", () => {
    const typed: QueryResult = { ...result, nodes: [{ id: "a", labels: ["Paper"], properties: { embedding: new Float32Array([0.5, 0.1]) } }] };
    show({ result: typed });
    expect(screen.getByText("[0.5,0.1]")).toBeInTheDocument();
  });
});
