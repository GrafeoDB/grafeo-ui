import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Button, CategoryProvider, CopyResults, DARK, NO_PLAN_NOTE, PlanView, ResultsHeader, ResultsPanel, ResultsTable, ThemeProvider, ROW_LIMIT, toCsv,
  FORBIDDEN_NOTE,
  type QueryResult,
} from "../../src/index.js";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  // The clipboard mock never leaks into the next test
  Reflect.deleteProperty(navigator, "clipboard");
});

function clipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

const node = { id: "a", labels: ["Person"], properties: { name: "Richard" } };

function small(extra: Partial<QueryResult> = {}): QueryResult {
  return {
    columns: ["n", "age"],
    rows: [[node, 30], [{ id: "b", labels: [], properties: {} }, null]],
    nodes: [node],
    edges: [],
    timeMs: 4,
    ...extra,
  };
}

function many(count: number): QueryResult {
  return {
    columns: ["i", "s"],
    rows: Array.from({ length: count }, (_, i) => [i, `row ${i}`]),
    nodes: [],
    edges: [],
    timeMs: 12,
  };
}

function wrap(ui: React.ReactNode) {
  return render(
    <ThemeProvider>
      <CategoryProvider>{ui}</CategoryProvider>
    </ThemeProvider>,
  );
}

describe("ResultsTable", () => {
  it("with hideUnderscored, columns that start with _ are left out; without it every column shows", () => {
    const chip: QueryResult = { columns: ["name", "_keys", "_path"], rows: [["Big Head", ["richard", "big-head"], ["richard", "big-head"]]], nodes: [], edges: [] };
    const view = wrap(<ResultsTable result={chip} hideUnderscored />);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["name"]);
    expect(screen.getAllByRole("cell").map((c) => c.textContent)).toEqual(["Big Head"]);
    view.unmount();
    wrap(<ResultsTable result={chip} />);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["name", "_keys", "_path"]);
  });

  it("ResultsPanel passes hideUnderscored to its table", () => {
    const chip: QueryResult = { columns: ["name", "_keys"], rows: [["Big Head", ["big-head"]]], nodes: [], edges: [] };
    wrap(<ResultsPanel result={chip} hideUnderscored />);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["name"]);
  });

  it("with onSelect, a node cell is a button named as it reads, label then node, that selects it on click and Enter", async () => {
    const onSelect = vi.fn();
    wrap(<ResultsTable result={small()} onSelect={onSelect} />);
    const button = screen.getByRole("button", { name: "Person Richard" });
    // The name holds the text it shows, in its order (WCAG 2.5.3)
    expect(button.textContent).toBe("Person Richard");
    fireEvent.click(button);
    expect(onSelect).toHaveBeenLastCalledWith("a");
    onSelect.mockClear();
    button.focus();
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("a");
  });

  it("the node buttons are one tab stop: arrows, Home and End move between them, Tab leaves the table", async () => {
    const people = ["Richard", "Gavin", "Monica", "Jared"].map((name, i) => ({ id: `p${i}`, labels: ["Person"], properties: { name } }));
    const result: QueryResult = {
      columns: ["a", "b"],
      rows: [[people[0], people[1]], [people[2], 7], [null, people[3]]],
      nodes: people,
      edges: [],
    };
    wrap(
      <>
        <ResultsTable result={result} onSelect={() => {}} />
        <button>After</button>
      </>,
    );
    const user = userEvent.setup();
    const b = (name: string) => screen.getByRole("button", { name: name === "After" ? name : `Person ${name}` });
    await user.tab();
    expect(b("Richard")).toHaveFocus();
    expect(screen.getAllByRole("button").filter((x) => x.tabIndex === 0)).toEqual([b("Richard"), b("After")]);
    await user.keyboard("{ArrowRight}");
    expect(b("Gavin")).toHaveFocus();
    // Down keeps the column, skipping a row without a node there
    await user.keyboard("{ArrowDown}");
    expect(b("Jared")).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(b("Gavin")).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowDown}");
    expect(b("Monica")).toHaveFocus();
    await user.keyboard("{End}");
    expect(b("Jared")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(b("Richard")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    await user.tab();
    expect(b("After")).toHaveFocus();
    // Back in, the last node button used is the stop
    await user.tab({ shift: true });
    expect(b("Gavin")).toHaveFocus();
  });

  it("a new result leaves one tab stop, on its first node button, wherever the last one was", async () => {
    const people = ["Richard", "Gavin", "Monica"].map((name, i) => ({ id: `p${i}`, labels: ["Person"], properties: { name } }));
    const first: QueryResult = { columns: ["a"], rows: [[7], [people[0]], [people[1]]], nodes: people, edges: [] };
    const next: QueryResult = { columns: ["a"], rows: [[people[2]], [people[0]], [people[1]]], nodes: people, edges: [] };
    const { rerender } = wrap(<ResultsTable result={first} onSelect={() => {}} />);
    screen.getByRole("button", { name: "Person Gavin" }).focus();
    rerender(
      <ThemeProvider>
        <CategoryProvider>
          <ResultsTable result={next} onSelect={() => {}} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(screen.getAllByRole("button").filter((b) => b.tabIndex === 0)).toEqual([screen.getByRole("button", { name: "Person Monica" })]);
  });

  it("with onSelect, an edge cell is a button named by its type and ends, in the same tab stop as the nodes", async () => {
    const richard = { id: "r", labels: ["Person"], properties: { name: "Richard Hendricks" } };
    const piper = { id: "pp", labels: ["Company"], properties: { name: "Pied Piper" } };
    const works = { id: "e1", type: "WORKS_AT", source: "r", target: "pp", properties: {} };
    // An end the result does not hold is named by its id
    const lost = { id: "e2", type: "KNOWS", source: "r", target: "ghost", properties: {} };
    const result: QueryResult = { columns: ["a", "w", "b"], rows: [[richard, works, piper], [richard, lost, null]], nodes: [richard, piper], edges: [works, lost] };
    const onSelect = vi.fn();
    wrap(<ResultsTable result={result} onSelect={onSelect} />);
    const edge = screen.getByRole("button", { name: "WORKS_AT, Richard Hendricks to Pied Piper" });
    expect(edge).toHaveTextContent("WORKS_AT");
    fireEvent.click(edge);
    expect(onSelect).toHaveBeenLastCalledWith("e1");
    expect(screen.getByRole("button", { name: "KNOWS, Richard Hendricks to ghost" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Results" })).toHaveAccessibleDescription("Arrow keys, Home and End move between the nodes and relationships.");
    const user = userEvent.setup();
    await user.tab();
    expect(screen.getAllByRole("button", { name: "Person Richard Hendricks" })[0]).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(edge).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: "KNOWS, Richard Hendricks to ghost" })).toHaveFocus();
    onSelect.mockClear();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("e2");
    expect(screen.getAllByRole("button").filter((b) => b.tabIndex === 0)).toEqual([screen.getByRole("button", { name: "KNOWS, Richard Hendricks to ghost" })]);
  });

  it("a table of relationships only starts its tab stop on the first one, and says so", () => {
    const works = { id: "e1", type: "WORKS_AT", source: "r", target: "pp", properties: {} };
    wrap(<ResultsTable result={{ columns: ["w"], rows: [[works]], nodes: [], edges: [works] }} onSelect={() => {}} />);
    expect(screen.getByRole("button", { name: "WORKS_AT, r to pp" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("table", { name: "Results" })).toHaveAccessibleDescription("Arrow keys, Home and End move between the relationships.");
  });

  it("a relationship without a type is named and shown as Relationship", () => {
    const bare = { id: "e1", type: "", source: "r", target: "pp", properties: {} };
    wrap(<ResultsTable result={{ columns: ["w"], rows: [[bare]], nodes: [], edges: [bare] }} onSelect={() => {}} />);
    expect(screen.getByRole("button", { name: "Relationship, r to pp" })).toHaveTextContent("Relationship");
  });

  it("an edge button is a 24px target, its text level with the row's", () => {
    const css = readFileSync(path.join(import.meta.dirname, "../../src/results/results.css"), "utf8");
    const at = css.indexOf(".gu-cell-edge-button {");
    expect(at).toBeGreaterThanOrEqual(0);
    expect(css.slice(at, css.indexOf("}", at))).toMatch(/display:\s*inline-flex;[\s\S]*align-items:\s*center;[\s\S]*min-height:\s*24px;[\s\S]*vertical-align:\s*middle/);
  });

  it("without onSelect, an edge cell is plain text", () => {
    const works = { id: "e1", type: "WORKS_AT", source: "r", target: "pp", properties: {} };
    wrap(<ResultsTable result={{ columns: ["w"], rows: [[works]], nodes: [], edges: [works] }} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("cell")).toHaveTextContent("WORKS_AT");
  });

  it("with node buttons the table says how to move between them", () => {
    wrap(<ResultsTable result={small()} onSelect={() => {}} />);
    expect(screen.getByRole("table", { name: "Results" })).toHaveAccessibleDescription("Arrow keys, Home and End move between the nodes.");
    cleanup();
    wrap(<ResultsTable result={small()} />);
    expect(screen.getByRole("table", { name: "Results" })).not.toHaveAttribute("aria-describedby");
  });

  it("without onSelect, node cells are plain", () => {
    wrap(<ResultsTable result={small()} />);
    const table = screen.getByRole("table", { name: "Results" });
    expect(within(table).queryAllByRole("button")).toHaveLength(0);
  });

  it("ResultsPanel passes onSelect through to the table", () => {
    const onSelect = vi.fn();
    wrap(<ResultsPanel result={small()} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "Person Richard" }));
    expect(onSelect).toHaveBeenCalledWith("a");
  });

  it("with only the results mounted, a new label's chip gets its slot colour, not Other", () => {
    const { container } = wrap(<ResultsPanel result={small()} />);
    const swatches = [...container.querySelectorAll<HTMLElement>(".gu-cell-node .gu-legend-swatch")];
    // Person is the result's one category, so it takes the first slot; the unlabelled node is Other
    expect(swatches[0].style.getPropertyValue("--gu-swatch")).toBe("var(--gu-data-1)");
    expect(swatches[1].style.getPropertyValue("--gu-swatch")).toBe(DARK.other);
  });

  it("a ResultsTable on its own assigns its result's colours too", () => {
    const { container } = wrap(<ResultsTable result={small()} />);
    const swatch = container.querySelector<HTMLElement>(".gu-cell-node .gu-legend-swatch")!;
    expect(swatch.style.getPropertyValue("--gu-swatch")).toBe("var(--gu-data-1)");
  });

  it("node cell shows chip and name", () => {
    wrap(<ResultsTable result={small()} />);
    const table = screen.getByRole("table", { name: "Results" });
    expect(within(table).getByText("Richard")).toBeInTheDocument();
    expect(within(table).getByText("Person")).toBeInTheDocument();
    expect(within(table).getByText("null")).toBeInTheDocument();
  });

  it("long values truncate with the full value in title", () => {
    const long = "x".repeat(500);
    wrap(<ResultsTable result={{ columns: ["v"], rows: [[long]], nodes: [], edges: [] }} />);
    expect(screen.getByTitle(long)).toBeInTheDocument();
  });

  it("10,000 rows render 1,000 and the count line", () => {
    const { container } = wrap(<ResultsTable result={many(12345)} />);
    expect(ROW_LIMIT).toBe(1000);
    expect(container.querySelectorAll("tbody tr")).toHaveLength(1000);
    expect(screen.getByText("Showing 1,000 of 12,345 rows.")).toBeInTheDocument();
  });

  it("test contract name", () => {
    wrap(<ResultsTable result={small()} />);
    expect(screen.getByRole("table", { name: "Results" })).toBeInTheDocument();
  });
});

describe("ResultsPanel", () => {
  it("Copy CSV copies every row", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    clipboard(writeText);
    wrap(<ResultsPanel result={many(10000)} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy CSV" }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect((writeText.mock.calls[0][0] as string).split("\r\n")).toHaveLength(10001);
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("shows the row count and time", () => {
    wrap(<ResultsPanel result={small()} />);
    expect(screen.getByText("2 rows · 4 ms")).toBeInTheDocument();
  });

  it("collapsed panel keeps its header", () => {
    wrap(<ResultsPanel result={small()} collapsed />);
    expect(screen.getByText("Results")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Table" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("a tab controls the panel only while the panel is in the page", () => {
    const { unmount } = wrap(<ResultsPanel result={small()} collapsed />);
    for (const tab of screen.getAllByRole("tab")) expect(tab).not.toHaveAttribute("aria-controls");
    unmount();
    wrap(<ResultsPanel result={small()} collapsed={false} />);
    // Only the selected tab's panel is in the page, so only that tab points at one
    const selected = screen.getByRole("tab", { selected: true });
    expect(document.getElementById(selected.getAttribute("aria-controls")!)).toHaveAttribute("role", "tabpanel");
  });

  it("Copied goes back to Copy CSV after 2 s, and a polite status says it", async () => {
    vi.useFakeTimers();
    clipboard(vi.fn().mockResolvedValue(undefined));
    wrap(<ResultsPanel result={small()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy CSV" })));
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent("Copied as CSV");
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole("button", { name: "Copy CSV" })).toBeInTheDocument();
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent("");
  });

  it("a second copy within 2 s is announced again: the live region gets new content, not the same text left in place", async () => {
    vi.useFakeTimers();
    clipboard(vi.fn().mockResolvedValue(undefined));
    wrap(<ResultsPanel result={small()} />);
    const region = document.querySelector('[aria-live="polite"]')!;
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy CSV" })));
    const first = region.firstElementChild;
    expect(first).toHaveTextContent("Copied as CSV");
    act(() => vi.advanceTimersByTime(500));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copied" })));
    // A screen reader announces content added to the region; a text that stays the same is not news
    expect(region.firstElementChild).toHaveTextContent("Copied as CSV");
    expect(region.firstElementChild).not.toBe(first);
    // The 2 s count from the second copy
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(500));
    expect(screen.getByRole("button", { name: "Copy CSV" })).toBeInTheDocument();
  });

  it("a refused clipboard says Copy failed, never nothing", async () => {
    vi.useFakeTimers();
    clipboard(vi.fn().mockRejectedValue(new Error("denied")));
    wrap(<ResultsPanel result={small()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy CSV" })));
    expect(screen.getByRole("button", { name: "Copy failed" })).toBeInTheDocument();
    expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent("Copy failed");
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole("button", { name: "Copy CSV" })).toBeInTheDocument();
  });

  it("without a clipboard (an insecure origin) Copy fails visibly too", async () => {
    wrap(<ResultsPanel result={small()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy JSON" })));
    expect(screen.getByRole("button", { name: "Copy failed" })).toBeInTheDocument();
  });

  it("Copy JSON copies every row as JSON, or the json value the app gives, which the JSON tab shows too", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    clipboard(writeText);
    const { unmount } = wrap(<ResultsPanel result={many(1500)} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy JSON" })));
    expect(JSON.parse(writeText.mock.calls[0][0]).rows).toHaveLength(1500);
    unmount();
    const raw = { rows: [{ _id: 1, _labels: ["Person"] }] };
    wrap(<ResultsPanel result={small()} json={raw} tabs={["json", "table"]} />);
    expect(screen.getByText(/"_labels"/)).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy JSON" })));
    expect(JSON.parse(writeText.mock.calls[1][0])).toEqual(raw);
  });

  it("with no tabs given it still shows the table", () => {
    wrap(<ResultsPanel result={small()} tabs={[]} />);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(3);
  });

  it("an explicit json of null is what Copy JSON copies, as the JSON tab shows it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    clipboard(writeText);
    wrap(<ResultsPanel result={small()} json={null} tabs={["json"]} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy JSON" })));
    expect(writeText).toHaveBeenCalledWith("null");
  });

  it("CopyResults offers the same copies where the panel is hidden", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    clipboard(writeText);
    wrap(<CopyResults result={small()} />);
    expect(screen.getByRole("group", { name: "Copy results" })).toBeInTheDocument();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy CSV" })));
    expect(writeText).toHaveBeenCalledWith(toCsv(small().columns, small().rows));
  });

  it("the collapse toggle keeps one name and says its state with aria-expanded; the tabs are a named list", () => {
    wrap(<ResultsPanel result={small()} />);
    const toggle = screen.getByRole("button", { name: "Results" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Results" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("tablist", { name: "Result views" })).toBeInTheDocument();
  });

  it("collapsible={false} drops the collapse toggle and always shows the view, also with collapsed set", () => {
    const onCollapsedChange = vi.fn();
    wrap(<ResultsPanel result={small()} collapsible={false} collapsed onCollapsedChange={onCollapsedChange} />);
    expect(screen.queryByRole("button", { name: "Results" })).toBeNull();
    expect(screen.getByRole("table", { name: "Results" })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Result views" }).closest(".gu-results")).not.toHaveAttribute("data-collapsed");
    expect(screen.getByText("Results")).toHaveClass("gu-eyebrow");
    expect(onCollapsedChange).not.toHaveBeenCalled();
  });

  it("arrow keys, Home and End move between the tabs", () => {
    wrap(<ResultsPanel result={small()} />);
    const tab = (name: string) => screen.getByRole("tab", { name });
    act(() => tab("Table").focus());
    fireEvent.keyDown(tab("Table"), { key: "ArrowRight" });
    expect(tab("JSON")).toHaveFocus();
    expect(tab("JSON")).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(tab("JSON"), { key: "End" });
    expect(tab("Plan")).toHaveFocus();
    fireEvent.keyDown(tab("Plan"), { key: "ArrowRight" });
    expect(tab("Table")).toHaveFocus();
    fireEvent.keyDown(tab("Table"), { key: "ArrowLeft" });
    expect(tab("Plan")).toHaveFocus();
    fireEvent.keyDown(tab("Plan"), { key: "Home" });
    expect(tab("Table")).toHaveFocus();
  });

  it("a collapsed panel with warnings keeps them as a summary line that opens", () => {
    const warnings = [{ code: "01X01", kind: "deprecation", message: "Old syntax." }];
    wrap(<ResultsPanel result={small({ warnings })} collapsed />);
    const summary = screen.getByRole("button", { name: /1 warning/ });
    expect(screen.queryByText("Old syntax.")).toBeNull();
    fireEvent.click(summary);
    expect(screen.getByText("Old syntax.")).toBeInTheDocument();
  });

  it("the table is memoised, so Copied or a collapse does not redraw 1,000 rows", () => {
    expect((ResultsTable as unknown as { $$typeof: symbol }).$$typeof).toBe(Symbol.for("react.memo"));
  });

  it("warnings show above the table, as icon and text", () => {
    const warnings = [
      { code: "01X01", kind: "deprecation", message: "Old syntax." },
      { code: "01X02", kind: "deprecation", message: "Another one.", position: { line: 2, column: 5 } },
    ];
    wrap(<ResultsPanel result={small({ warnings })} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]).getByText("Old syntax.")).toBeInTheDocument();
    expect(within(items[0]).getByText("01X01")).toBeInTheDocument();
    expect(items[0].querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(within(items[1]).getByText("2:5")).toBeInTheDocument();
    expect(screen.getByText("2 warnings")).toBeInTheDocument();
  });

  it("warnings stay visible while the panel is hidden", () => {
    const warnings = [
      { code: "01X01", kind: "deprecation", message: "Old syntax." },
      { code: "01X02", kind: "deprecation", message: "Another one." },
    ];
    wrap(<ResultsPanel result={small({ warnings })} hidden />);
    expect(screen.queryByText("Old syntax.")).toBeNull();
    const summary = screen.getByRole("button", { name: /2 warnings/ });
    expect(summary).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(summary);
    expect(screen.getByText("Old syntax.")).toBeInTheDocument();
  });

  it("no strip without warnings", () => {
    wrap(<ResultsPanel result={small()} />);
    expect(screen.queryByText(/warning/i)).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("a refused panel shows the refusal, no \"0 rows\", and Copy CSV disabled", () => {
    wrap(<ResultsPanel result={many(0)} refused="forbidden" />);
    expect(screen.getByRole("status")).toHaveTextContent(FORBIDDEN_NOTE);
    expect(screen.queryByText(/rows/)).toBeNull();
    expect(screen.getByRole("button", { name: "Copy CSV" })).toBeDisabled();
  });

  it("switches to JSON and plan tabs", () => {
    wrap(<ResultsPanel result={small()} tabs={["table", "json", "plan"]} />);
    fireEvent.click(screen.getByRole("tab", { name: "Plan" }));
    expect(screen.getByText(NO_PLAN_NOTE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "JSON" }));
    expect(screen.getByText(/"columns"/)).toBeInTheDocument();
  });
});

describe("PlanView", () => {
  it("PlanView empty note", () => {
    wrap(<PlanView />);
    expect(screen.getByRole("status")).toHaveTextContent(NO_PLAN_NOTE);
  });

  it("shows the plan as text", () => {
    wrap(<PlanView plan={"Scan\n  Filter"} />);
    expect(screen.getByText(/Scan/)).toBeInTheDocument();
  });
});

describe("fix round", () => {
  it("10,000 rows in the JSON tab render 1,000 rows plus the count line", () => {
    const { container } = wrap(<ResultsPanel result={many(10000)} tabs={["json"]} />);
    const text = container.querySelector("pre")!.textContent!;
    expect(text).toContain('"row 999"');
    expect(text).not.toContain('"row 1000"');
    expect(screen.getByText("Showing 1,000 of 10,000 rows.")).toBeInTheDocument();
  });

  it("a bigint in a row renders in the table, in JSON and in CSV", () => {
    const result: QueryResult = { columns: ["v"], rows: [[{ big: 10n }]], nodes: [], edges: [] };
    wrap(<ResultsTable result={result} />);
    expect(screen.getByTitle('{"big":10}')).toBeInTheDocument();
    cleanup();
    const { container } = wrap(<ResultsPanel result={result} tabs={["json"]} />);
    expect(container.querySelector("pre")!.textContent).toContain('"big": 10');
    expect(toCsv(result.columns, result.rows)).toBe('v\r\n"{""big"":10}"');
  });

  it("boolean and object cells use the mono cell class, strings do not", () => {
    const result: QueryResult = { columns: ["b", "o", "s"], rows: [[true, { a: 1 }, "text"]], nodes: [], edges: [] };
    wrap(<ResultsTable result={result} />);
    expect(screen.getByTitle("true").closest("td")).toHaveClass("gu-cell-mono");
    expect(screen.getByTitle('{"a":1}').closest("td")).toHaveClass("gu-cell-mono");
    expect(screen.getByTitle("text").closest("td")).not.toHaveClass("gu-cell-mono");
  });
});

describe("formatCell", () => {
  const withNumbers: QueryResult = { columns: ["v", "n"], rows: [[[1, 2], 3.5]], nodes: [], edges: [] };
  const fmt = (value: unknown, column: string) => (column === "v" ? `vec(${(value as number[]).length})` : undefined);

  it("shows the returned text in the cell, and the usual text where it returns undefined", () => {
    render(<ResultsTable result={withNumbers} formatCell={fmt} />);
    expect(screen.getByText("vec(2)")).toBeTruthy();
    expect(screen.getByText("3.5")).toBeTruthy();
  });

  it("the panel passes it to the table", () => {
    render(<ResultsPanel result={withNumbers} formatCell={fmt} />);
    expect(screen.getByText("vec(2)")).toBeTruthy();
  });

  it("is asked for every cell, nodes and edges too; undefined keeps their own rendering", () => {
    const seen = vi.fn(() => undefined);
    const edge = { id: "e1", type: "KNOWS", source: "a", target: "b", properties: {} };
    render(<ResultsTable result={small({ columns: ["n", "age", "r"], rows: [[node, 30, edge]] })} formatCell={seen} />);
    expect(seen.mock.calls).toEqual([[node, "n"], [30, "age"], [edge, "r"]]);
    expect(screen.getByText("Richard")).toBeTruthy();
    expect(screen.getByText("KNOWS")).toBeTruthy();
  });
});

describe("ResultsPanel controlled tab", () => {
  it("tab shows that view; a tab click calls onTabChange and the view follows the prop", async () => {
    const onTabChange = vi.fn();
    const { rerender } = wrap(<ResultsPanel result={small()} tab="plan" onTabChange={onTabChange} />);
    expect(screen.getByRole("tab", { name: "Plan" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText(NO_PLAN_NOTE)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "JSON" }));
    expect(onTabChange).toHaveBeenCalledWith("json");
    // Controlled: the view stays on the prop until the app changes it
    expect(screen.getByRole("tab", { name: "Plan" })).toHaveAttribute("aria-selected", "true");
    rerender(
      <ThemeProvider>
        <CategoryProvider>
          <ResultsPanel result={small()} tab="json" onTabChange={onTabChange} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(screen.getByRole("tab", { name: "JSON" })).toHaveAttribute("aria-selected", "true");
  });

  it("uncontrolled, a tab click still switches the view and reports it", async () => {
    const onTabChange = vi.fn();
    wrap(<ResultsPanel result={small()} onTabChange={onTabChange} />);
    await userEvent.click(screen.getByRole("tab", { name: "Plan" }));
    expect(onTabChange).toHaveBeenCalledWith("plan");
    expect(screen.getByRole("tab", { name: "Plan" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("ResultsTable vector values", () => {
  it("a Float32Array cell shows as a list of numbers", () => {
    wrap(<ResultsTable result={{ columns: ["v"], rows: [[new Float32Array([0.5, 0.1])]], nodes: [], edges: [] }} />);
    expect(screen.getByText("[0.5,0.1]")).toBeInTheDocument();
  });
});

describe("ResultsHeader", () => {
  it("is the results panel's header row: the eyebrow, the meta and the app's actions on the right", () => {
    const onShow = vi.fn();
    const { container } = render(
      <section className="gu-results" aria-label="Compare">
        <ResultsHeader title="Compare" meta="4 languages">
          <Button size="sm" onClick={onShow}>Show table</Button>
        </ResultsHeader>
      </section>,
    );
    const row = container.querySelector(".gu-results-header")!;
    expect(row).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Compare" })).getByText("Compare")).toHaveClass("gu-eyebrow");
    expect(screen.getByText("4 languages")).toHaveClass("gu-results-meta");
    expect([...row.children].map((c) => c.className)).toEqual([
      "gu-eyebrow", "gu-results-spacer", "gu-results-meta", "gu-button gu-button-secondary gu-button-sm",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Show table" }));
    expect(onShow).toHaveBeenCalledTimes(1);
  });

  it("without meta there is no meta span", () => {
    const { container } = render(<ResultsHeader title="Compare" />);
    expect(container.querySelector(".gu-results-meta")).toBeNull();
    expect(container.querySelector(".gu-results-header .gu-eyebrow")).toHaveTextContent("Compare");
  });
});
