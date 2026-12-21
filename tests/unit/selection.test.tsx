import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useLayoutEffect, useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CategoryProvider, Inspector, NO_SELECTION_NOTE, SelectionBar, SelectionTable, ThemeProvider, useWorkingSet,
  type QueryResult, type SelectedBy, type Selection, type WorkingSet, type WorkingSetOptions,
} from "../../src/index.js";
import { summarize } from "../../src/inspector/selection-summary.js";
import { toCsv } from "../../src/result/csv.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const RESULT: QueryResult = {
  columns: ["n"],
  rows: [["row"]],
  nodes: [
    { id: "a", labels: ["Person", "Founder"], properties: { name: "Richard", age: 30 } },
    { id: "b", labels: ["Company"], properties: { name: "Pied Piper", founded: 2014 } },
    { id: "c", labels: ["Person"], properties: { name: "Gilfoyle", age: "unknown" } },
    { id: "d", labels: [], properties: { name: "Box" } },
  ],
  edges: [
    { id: "e1", type: "WORKS_AT", source: "a", target: "b", properties: { since: 2014 } },
    { id: "e2", type: "KNOWS", source: "c", target: "a", properties: {} },
    { id: "e3", type: "KNOWS", source: "a", target: "d", properties: {} },
  ],
};

const holder: { ws?: WorkingSet } = {};
const ws = () => holder.ws!;

interface ExplorerProps extends WorkingSetOptions {
  result?: QueryResult;
  onQuerySelection?(selection: Selection): void;
}

/** The working set with the bar, the table and the Inspector, as an app lays them out, and a stage to focus. */
function Explorer({ result = RESULT, onQuerySelection, ...options }: ExplorerProps) {
  const stage = useRef<HTMLDivElement>(null);
  const set = useWorkingSet(result, { ...options, stage });
  useLayoutEffect(() => {
    holder.ws = set;
  });
  return (
    <ThemeProvider>
      <CategoryProvider>
        <div ref={stage} tabIndex={-1} aria-label="Graph" />
        <div data-testid="bar">
          <SelectionBar workingSet={set} onQuerySelection={onQuerySelection} />
        </div>
        <section aria-label="Table">
          <SelectionTable workingSet={set} onQuerySelection={onQuerySelection} />
        </section>
        <section aria-label="Details">
          <Inspector {...set.inspector} />
        </section>
      </CategoryProvider>
    </ThemeProvider>
  );
}

const select = (nodes: string[], edges: string[] = [], by: SelectedBy = "box") => act(() => ws().view.onSelectMany(nodes, by, edges));
const bar = () => within(screen.getByTestId("bar"));
const table = () => within(screen.getByRole("region", { name: "Table" }));
const details = () => within(screen.getByRole("region", { name: "Details" }));
const status = () => screen.getByTestId("bar").querySelector<HTMLElement>(".gu-selection-status")!;

describe("SelectionBar", () => {
  it("shows its strip from two selected nodes, its status in the page before the first text", () => {
    render(<Explorer onExpand={async () => null} />);
    const live = status();
    expect(live).toHaveAttribute("role", "status");
    expect(live).toBeEmptyDOMElement();
    expect(bar().queryByRole("group", { name: "Selection" })).toBeNull();
    select(["a"], [], "click");
    expect(bar().queryByRole("group", { name: "Selection" })).toBeNull();
    select(["a", "b"], ["e1"]);
    const strip = bar().getByRole("group", { name: "Selection" });
    expect(within(strip).getByText("2 selected")).toBeInTheDocument();
    expect(within(strip).getByRole("button", { name: "Expand" })).toBeInTheDocument();
    expect(within(strip).getByRole("button", { name: "Clear" })).toHaveAttribute("aria-keyshortcuts", "Escape");
    expect(within(strip).queryByRole("button", { name: "Query" })).toBeNull();
    // The same live region, now with its text; the strip shows the count, so it is said, not drawn twice
    expect(status()).toBe(live);
    expect(live).toHaveTextContent("2 selected");
    expect(live).toHaveClass("gu-sr-only");
    select([]);
    expect(bar().queryByRole("group", { name: "Selection" })).toBeNull();
  });

  it("has no Expand without onExpand", () => {
    render(<Explorer />);
    select(["a", "b"]);
    expect(bar().queryByRole("button", { name: "Expand" })).toBeNull();
  });

  it("sends focus to Undo after Remove, says the outcome, and to the count after Undo", () => {
    render(<Explorer />);
    select(["a", "b", "c"], ["e1", "e2"]);
    fireEvent.click(table().getByRole("button", { name: "Remove 3" }));
    const undo = bar().getByRole("button", { name: "Undo remove" });
    expect(document.activeElement).toBe(undo);
    expect(status()).toHaveTextContent("3 removed");
    expect(status()).not.toHaveClass("gu-sr-only");
    expect(ws().result?.nodes.map((n) => n.id)).toEqual(["d"]);
    fireEvent.click(undo);
    expect(ws().result?.nodes.map((n) => n.id)).toEqual(["a", "b", "c", "d"]);
    expect(document.activeElement).toBe(bar().getByText("3 selected"));
    expect(status()).toHaveTextContent("Remove undone");
  });

  it("sends focus to Undo after Keep only, and to the graph after an Undo that leaves no strip", () => {
    render(<Explorer />);
    select(["a"], [], "click");
    act(() => ws().keepOnly(["a"]));
    expect(document.activeElement).toBe(bar().getByRole("button", { name: "Undo keep only" }));
    fireEvent.click(bar().getByRole("button", { name: "Undo keep only" }));
    expect(bar().queryByRole("group", { name: "Selection" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText("Graph"));
  });

  it("clears on Clear and on Escape, focus going to Undo or else to the graph", () => {
    render(<Explorer />);
    select(["a", "b"]);
    fireEvent.click(bar().getByRole("button", { name: "Clear" }));
    expect(ws().hasSelection).toBe(false);
    expect(document.activeElement).toBe(screen.getByLabelText("Graph"));
    select(["a", "b", "c"]);
    act(() => ws().remove(["c"]));
    select(["a", "b"]);
    fireEvent.keyDown(bar().getByRole("button", { name: "Clear" }), { key: "Escape" });
    expect(ws().hasSelection).toBe(false);
    expect(document.activeElement).toBe(bar().getByRole("button", { name: "Undo remove" }));
  });
});

describe("the selection as a query", () => {
  it("hands the app the ids, nodes and relationships apart, in the selection's order, from the bar and the table", () => {
    const query = vi.fn();
    render(<Explorer onQuerySelection={query} />);
    select(["c", "a"], ["e2"], "click");
    fireEvent.click(bar().getByRole("button", { name: "Query" }));
    fireEvent.click(table().getByRole("button", { name: "Query" }));
    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0]).toEqual([{ nodes: ["c", "a"], edges: ["e2"] }]);
    expect(query.mock.calls[1]).toEqual([{ nodes: ["c", "a"], edges: ["e2"] }]);
  });
});

describe("SelectionTable", () => {
  const rowsOf = (scope = table()) =>
    scope
      .getAllByRole("row")
      .slice(1)
      .map((r) => within(r).getAllByRole("cell").map((c) => c.textContent));

  it("says what to do while nothing is selected", () => {
    render(<Explorer />);
    expect(table().getByText("Select nodes on the graph to list them here.")).toBeInTheDocument();
  });

  it("lists the nodes in the selection's order: the name as the row button, the labels, then each property in first-seen order", () => {
    const result: QueryResult = {
      columns: [],
      rows: [],
      nodes: [
        { id: "p", labels: ["Thing"], properties: { name: "Plain", labels: "L", type: "T" } },
        { id: "q", labels: ["Thing", "Other"], properties: { from: "F", to: "X", caption: "C" } },
      ],
      edges: [],
    };
    render(<Explorer result={result} />);
    select(["q", "p"], [], "click");
    expect(table().getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Name", "Labels", "from", "to", "caption", "name", "labels", "type"]);
    expect(rowsOf()).toEqual([
      ["q", "Thing, Other", "F", "X", "C", "", "", ""],
      ["Plain", "Thing", "", "", "", "Plain", "L", "T"],
    ]);
    expect(table().getByRole("tab", { name: "Nodes (2)" })).toHaveAttribute("aria-selected", "true");
    expect(table().getByRole("tab", { name: "Relationships (0)" })).toBeInTheDocument();
  });

  it("shows a map, a list, a point and a timestamp as the Inspector writes them", () => {
    const result: QueryResult = {
      columns: [],
      rows: [],
      nodes: [
        {
          id: "v",
          labels: ["Values"],
          properties: {
            map: { a: 1 },
            list: [1, 2],
            place: { $point: { crs: "wgs-84", longitude: 4.9041, latitude: 52.3676 } },
            at: { $timestamp_us: 1797767203123456 },
          },
        },
        { id: "w", labels: ["Values"], properties: {} },
      ],
      edges: [],
    };
    render(<Explorer result={result} />);
    select(["v", "w"]);
    expect(rowsOf()[0].slice(2)).toEqual(['{"a":1}', "[1,2]", "52.3676, 4.9041", "2026-12-20T11:46:43.123456Z"]);
  });

  it("lists the relationships the view gave with the selection: type, from and to", () => {
    render(<Explorer />);
    select(["a", "b", "c"], ["e1", "e2"]);
    fireEvent.click(table().getByRole("tab", { name: "Relationships (2)" }));
    expect(table().getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Type", "From", "To", "since"]);
    expect(rowsOf()).toEqual([
      ["WORKS_AT", "Richard", "Pied Piper", "2014"],
      ["KNOWS", "Gilfoyle", "Richard", ""],
    ]);
  });

  it("says when the selection has no relationships", () => {
    render(<Explorer />);
    select(["b", "d"]);
    fireEvent.click(table().getByRole("tab", { name: "Relationships (0)" }));
    expect(table().getByText("No relationships between the selected nodes.")).toBeInTheDocument();
  });

  it("keeps the rows whose text holds the filter, in any case", () => {
    render(<Explorer />);
    select(["a", "b", "c"]);
    fireEvent.input(table().getByRole("searchbox", { name: "Filter rows" }), { target: { value: "PIED" } });
    expect(rowsOf().map((r) => r[0])).toEqual(["Pied Piper"]);
    fireEvent.input(table().getByRole("searchbox", { name: "Filter rows" }), { target: { value: "founder" } });
    expect(rowsOf().map((r) => r[0])).toEqual(["Richard"]);
    fireEvent.input(table().getByRole("searchbox", { name: "Filter rows" }), { target: { value: "nobody" } });
    expect(table().getByText("No rows match the filter.")).toBeInTheDocument();
  });

  it("downloads the shown tab's filtered rows as toCsv writes them", async () => {
    const blobs: Blob[] = [];
    const names: string[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return "blob:selection";
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    render(<Explorer />);
    select(["c", "a", "b"], ["e1", "e2"]);
    fireEvent.input(table().getByRole("searchbox", { name: "Filter rows" }), { target: { value: "person" } });
    fireEvent.click(table().getByRole("button", { name: "Download CSV" }));
    expect(names).toEqual(["selection-nodes.csv"]);
    expect(await blobs[0].text()).toBe(
      toCsv(["Name", "Labels", "name", "age", "founded"], [
        ["Gilfoyle", "Person", "Gilfoyle", "unknown", undefined],
        ["Richard", "Person, Founder", "Richard", 30, undefined],
      ]),
    );
    fireEvent.input(table().getByRole("searchbox", { name: "Filter rows" }), { target: { value: "" } });
    fireEvent.click(table().getByRole("tab", { name: "Relationships (2)" }));
    fireEvent.click(table().getByRole("button", { name: "Download CSV" }));
    expect(names).toEqual(["selection-nodes.csv", "selection-relationships.csv"]);
    expect(await blobs[1].text()).toBe(
      toCsv(["Type", "From", "To", "since"], [
        ["WORKS_AT", "Richard", "Pied Piper", 2014],
        ["KNOWS", "Gilfoyle", "Richard", undefined],
      ]),
    );
  });

  it("the CSV holds what the table shows for a point, a timestamp and a decimal, not their tags", async () => {
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return "blob:selection";
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const at = { $point: { crs: "wgs-84", longitude: 4.9041, latitude: 52.3676 } };
    const tagged: QueryResult = {
      ...RESULT,
      nodes: [{ id: "a", labels: ["Place"], properties: { at, since: { $timestamp_us: 1797767203000000 }, price: { $decimal: "12.50" } } }],
      edges: [],
    };
    render(<Explorer result={tagged} />);
    select(["a"]);
    const shown = within(table().getAllByRole("row")[1]).getAllByRole("cell").map((cell) => cell.textContent);
    fireEvent.click(table().getByRole("button", { name: "Download CSV" }));
    const [, row] = (await blobs[0].text()).split("\r\n");
    expect(row).toBe(toCsv(["x"], [shown.map((text) => text!)]).split("\r\n")[1]);
    expect(row).not.toContain("$");
    expect(row).toContain("2026-12-20T11:46:43Z");
  });

  it("names its actions with the selection's count", () => {
    const expand = vi.fn(async () => null);
    render(<Explorer onExpand={expand} />);
    select(["a", "b", "c"]);
    const actions = within(table().getByRole("group", { name: "Selection actions" }));
    expect(actions.getAllByRole("button").map((b) => b.textContent)).toEqual(["Download CSV", "Keep only 3", "Remove 3", "Expand 3"]);
    fireEvent.click(actions.getByRole("button", { name: "Expand 3" }));
    expect(expand).toHaveBeenCalledWith(["a", "b", "c"]);
  });

  it("shows at most 1,000 rows, with the results table's note", () => {
    const nodes = Array.from({ length: 1001 }, (_, i) => ({ id: `n${i}`, labels: ["N"], properties: {} }));
    render(<Explorer result={{ columns: [], rows: [], nodes, edges: [] }} />);
    select(nodes.map((n) => n.id));
    expect(table().getAllByRole("row")).toHaveLength(1001);
    expect(table().getByText("Showing 1,000 of 1,001 rows.")).toBeInTheDocument();
    expect(table().getByRole("tab", { name: "Nodes (1,001)" })).toBeInTheDocument();
  });

  it("opens a row's item in the Inspector, focus on its name, and Back brings focus to the row", () => {
    const onOpen = vi.fn();
    render(<Explorer onOpen={onOpen} />);
    select(["a", "b", "c"]);
    fireEvent.click(table().getByRole("button", { name: "Pied Piper" }));
    expect(onOpen).toHaveBeenLastCalledWith("b");
    expect(document.activeElement).toBe(details().getByRole("heading", { name: "Pied Piper" }));
    fireEvent.click(details().getByRole("button", { name: "Back to 3 selected" }));
    expect(onOpen).toHaveBeenLastCalledWith(null);
    expect(document.activeElement).toBe(table().getByRole("button", { name: "Pied Piper" }));
    expect(details().getByRole("heading", { name: "3 selected" })).toBeInTheDocument();
  });

  it("brings the relationship's tab forward when Back returns to one", () => {
    render(<Explorer />);
    select(["a", "b"], ["e1"]);
    fireEvent.click(table().getByRole("tab", { name: "Relationships (1)" }));
    fireEvent.click(table().getByRole("button", { name: "WORKS_AT" }));
    fireEvent.click(table().getByRole("tab", { name: "Nodes (2)" }));
    fireEvent.click(details().getByRole("button", { name: "Back to 2 selected" }));
    expect(table().getByRole("tab", { name: "Relationships (1)" })).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(table().getByRole("button", { name: "WORKS_AT" }));
  });

  it("sends focus to Undo after Keep only", () => {
    render(<Explorer />);
    select(["a", "b"]);
    fireEvent.click(table().getByRole("button", { name: "Keep only 2" }));
    expect(document.activeElement).toBe(bar().getByRole("button", { name: "Undo keep only" }));
  });

  it("clears on Escape, focus going to its empty note, but leaves Escape in the filter to the field", () => {
    render(<Explorer />);
    select(["a", "b"]);
    fireEvent.keyDown(table().getByRole("searchbox", { name: "Filter rows" }), { key: "Escape" });
    expect(ws().hasSelection).toBe(true);
    fireEvent.keyDown(table().getByRole("button", { name: "Richard" }), { key: "Escape" });
    expect(ws().hasSelection).toBe(false);
    expect(document.activeElement).toBe(table().getByText("Select nodes on the graph to list them here."));
  });
});

describe("the selection summed up", () => {
  // a and b selected, ab drawn between them; x a company, h hidden, LIKES lowered
  const GRAPH: QueryResult = {
    columns: [],
    rows: [],
    nodes: [
      { id: "a", labels: ["Person", "Founder"], properties: { age: 30, big: 2n ** 53n, half: 0.5 } },
      { id: "b", labels: ["Person"], properties: { age: "thirty", big: 1, half: 1n } },
      { id: "o", labels: [], properties: { age: Number.NaN } },
      { id: "x", labels: ["Company"], properties: {} },
      { id: "h", labels: ["Hidden"], properties: {} },
      { id: "y", labels: ["Person"], properties: {} },
    ],
    edges: [
      { id: "ab", type: "KNOWS", source: "a", target: "b", properties: {} },
      { id: "ax", type: "WORKS_AT", source: "a", target: "x", properties: {} },
      { id: "ya", type: "KNOWS", source: "y", target: "a", properties: {} },
      { id: "ah", type: "KNOWS", source: "a", target: "h", properties: {} },
      { id: "hb", type: "KNOWS", source: "h", target: "b", properties: {} },
      { id: "ay", type: "LIKES", source: "a", target: "y", properties: {} },
      { id: "xy", type: "OWNS", source: "x", target: "y", properties: {} },
    ],
  };
  const RULES = { hidden: (n: { labels: string[] }) => n.labels.includes("Hidden"), lowered: (type: string) => type === "LIKES" };

  it("counts nodes by label, under both of two labels and under Other with none", () => {
    const s = summarize(GRAPH, { nodes: ["a", "b", "o"], edges: ["ab"] }, RULES);
    expect(s.labels).toEqual([
      { label: "Person", count: 2 },
      { label: "Founder", count: 1 },
      { label: null, count: 1 },
    ]);
  });

  it("splits relationships by type into within, out and into, leaving out hidden ends and lowered types", () => {
    const s = summarize(GRAPH, { nodes: ["a", "b"], edges: ["ab"] }, RULES);
    expect(s.types).toEqual([
      { type: "KNOWS", within: 1, out: 0, into: 1 },
      { type: "WORKS_AT", within: 0, out: 1, into: 0 },
    ]);
  });

  it("sums each numeric property, bigints exactly past 2^53, and counts the values that are not numbers", () => {
    const s = summarize(GRAPH, { nodes: ["a", "b", "o"], edges: [] }, RULES);
    expect(s.numbers).toEqual([
      { key: "age", count: 1, sum: 30, min: 30, max: 30, skipped: 2 },
      { key: "big", count: 2, sum: 2n ** 53n + 1n, min: 1, max: 2n ** 53n, skipped: 0 },
      { key: "half", count: 2, sum: 1.5, min: 0.5, max: 1n, skipped: 0 },
    ]);
  });
});

describe("Inspector with a selection", () => {
  const SELECTION = { nodes: ["a", "b"], edges: ["ab"] };
  function show(props: Partial<Parameters<typeof Inspector>[0]> = {}) {
    return render(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={{ columns: [], rows: [], nodes: GRAPH_NODES, edges: GRAPH_EDGES }} selectedId={null} onSelect={() => {}} {...props} />
        </CategoryProvider>
      </ThemeProvider>,
    );
  }
  const GRAPH_NODES = [
    { id: "a", labels: ["Person"], properties: { name: "Richard", age: 30 } },
    { id: "b", labels: ["Person"], properties: { name: "Jared", age: 2n ** 53n + 1n } },
    { id: "x", labels: ["Company"], properties: { name: "Hooli" } },
  ];
  const GRAPH_EDGES = [
    { id: "ab", type: "KNOWS", source: "a", target: "b", properties: {} },
    { id: "ax", type: "WORKS_AT", source: "a", target: "x", properties: {} },
  ];

  it("sums up two or more selected items in its built-in tab, headings at headingLevel", () => {
    show({ selection: SELECTION, headingLevel: 3 });
    expect(screen.getByRole("heading", { level: 3, name: "2 selected" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 4, name: "Labels" })).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Nodes by label" })).getByRole("listitem")).toHaveTextContent("Person2");
    const types = within(screen.getByRole("table", { name: "Relationships by type" }));
    expect(types.getByRole("row", { name: "KNOWS 1 0 0" })).toBeInTheDocument();
    expect(types.getByRole("row", { name: "WORKS_AT 0 1 0" })).toBeInTheDocument();
    const numbers = within(screen.getByRole("table", { name: "Numeric properties" }));
    expect(numbers.getByRole("row", { name: "age 2 9007199254741023 30 9007199254740993" })).toBeInTheDocument();
    expect(numbers.queryByRole("row", { name: /^name/ })).toBeNull();
  });

  it("leaves out the relationships to a hidden category", () => {
    show({ selection: SELECTION, hiddenCategories: ["Company"] });
    expect(screen.queryByRole("row", { name: /WORKS_AT/ })).toBeNull();
  });

  it("shows an inspected item of the selection with the way back", () => {
    const back = vi.fn();
    show({ selection: SELECTION, selectedId: "b", onBack: back });
    expect(screen.getByRole("heading", { name: "Jared" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to 2 selected" }));
    expect(back).toHaveBeenCalledOnce();
  });

  it("is as before without a selection", () => {
    show({ onBack: () => {} });
    expect(screen.getByText(NO_SELECTION_NOTE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Back to/ })).toBeNull();
  });

  it("offers a node's working-set actions, each only when given", () => {
    const calls: string[] = [];
    const log = (name: string) => (id: string) => calls.push(`${name} ${id}`);
    const { rerender } = show({ selectedId: "a", onFocusNode: log("focus"), onExpand: log("expand"), onPin: log("pin"), onUnpin: log("unpin"), onRemove: log("remove") });
    const actions = within(screen.getByRole("group", { name: "Node actions" }));
    expect(actions.getAllByRole("button").map((b) => b.textContent)).toEqual(["Show neighbours only", "Expand neighbours", "Pin", "Remove from view"]);
    for (const b of actions.getAllByRole("button")) fireEvent.click(b);
    expect(calls).toEqual(["focus a", "expand a", "pin a", "remove a"]);
    rerender(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={{ columns: [], rows: [], nodes: GRAPH_NODES, edges: GRAPH_EDGES }} selectedId="a" onSelect={() => {}} onUnpin={log("unpin")} pinnedIds={["a"]} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Unpin" }));
    expect(calls.at(-1)).toBe("unpin a");
    expect(screen.queryByRole("button", { name: "Remove from view" })).toBeNull();
  });

  it("has no actions without handlers", () => {
    show({ selectedId: "a" });
    expect(screen.queryByRole("group", { name: "Node actions" })).toBeNull();
  });
});

describe("the working set's actions from the Inspector", () => {
  it("clears the selection on Escape in the summary, focus going to the empty note", () => {
    render(<Explorer />);
    select(["a", "b", "c"]);
    fireEvent.keyDown(details().getByRole("heading", { name: "3 selected" }), { key: "Escape" });
    expect(ws().hasSelection).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Details" }).querySelector(".gu-inspector-empty"));
  });

  it("sends focus to Undo after Remove from view", () => {
    render(<Explorer />);
    act(() => ws().view.onSelect("a"));
    fireEvent.click(details().getByRole("button", { name: "Remove from view" }));
    expect(ws().result?.nodes.map((n) => n.id)).toEqual(["b", "c", "d"]);
    expect(document.activeElement).toBe(bar().getByRole("button", { name: "Undo remove" }));
  });
});
