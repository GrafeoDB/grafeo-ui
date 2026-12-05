import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CategoryProvider, EMPTY_NOTE, LAYOUT_NOTE, ERROR_TITLE, FORBIDDEN_NOTE, GraphView, Legend, NO_GRAPH_NOTE, NO_WEBGL_NOTE,
  RUNNING_NOTE, ThemeProvider, UNAUTHENTICATED_NOTE, ViewSwitch, ZoomControls,
  type GraphViewProps, type MainView, type QueryResult,
} from "../../src/index.js";

afterEach(cleanup);

const graphResult: QueryResult = {
  columns: ["a", "b"],
  rows: [],
  nodes: [
    { id: "a", labels: ["Person"], properties: { name: "Richard" } },
    { id: "b", labels: ["Company"], properties: { name: "Pied Piper" } },
  ],
  edges: [{ id: "e", type: "WORKS_AT", source: "a", target: "b", properties: {} }],
};

const tableOnly: QueryResult = { columns: ["n"], rows: [[1], [2]], nodes: [], edges: [] };

function view(props: GraphViewProps) {
  return render(
    <ThemeProvider>
      <CategoryProvider>
        <GraphView {...props} />
      </CategoryProvider>
    </ThemeProvider>,
  );
}

describe("GraphView", () => {
  it("shows the empty note with no result", () => {
    view({ result: null });
    expect(screen.getByRole("status")).toHaveTextContent(EMPTY_NOTE);
  });

  it("shows the running note", () => {
    view({ result: null, running: true });
    expect(screen.getByRole("status")).toHaveTextContent(RUNNING_NOTE);
  });

  it("shows the error", () => {
    view({ result: graphResult, error: "Unknown label :Persn at 1:9" });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("The query failed.");
    expect(alert).toHaveTextContent(ERROR_TITLE);
    expect(alert).toHaveTextContent("Unknown label :Persn at 1:9");
  });

  it("shows the no-graph note for a table-only result", () => {
    view({ result: tableOnly });
    expect(screen.getByRole("status")).toHaveTextContent(NO_GRAPH_NOTE);
    expect(screen.queryByText(EMPTY_NOTE)).toBeNull();
  });

  it("falls back without WebGL", async () => {
    // jsdom has no WebGL: the renderer cannot start, so the note shows and nothing throws
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(() => view({ result: graphResult, layout: "circular" })).not.toThrow();
      expect(await screen.findByText(NO_WEBGL_NOTE)).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(NO_WEBGL_NOTE);
    } finally {
      quiet.mockRestore();
    }
  });

  it("a refused request shows the refusal, not the empty note", () => {
    for (const [refused, note] of [["unauthenticated", UNAUTHENTICATED_NOTE], ["forbidden", FORBIDDEN_NOTE]] as const) {
      const { unmount } = view({ result: null, refused });
      expect(screen.getByRole("status")).toHaveTextContent(note);
      expect(screen.queryByText(EMPTY_NOTE)).toBeNull();
      unmount();
      // The refusal wins over a stale result and a running query too
      const again = view({ result: graphResult, running: true, refused });
      expect(screen.getByRole("status")).toHaveTextContent(note);
      again.unmount();
    }
  });
});

describe("reduced motion", () => {
  function reduceMotion() {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
  }
  afterEach(() => vi.unstubAllGlobals());

  it("a large graph shows the layout note while it lays out", async () => {
    reduceMotion();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const nodes = Array.from({ length: 1001 }, (_, i) => ({ id: `n${i}`, labels: ["N"], properties: {} }));
      view({ result: { columns: [], rows: [], nodes, edges: [] } });
      expect(screen.getByRole("status")).toHaveTextContent(LAYOUT_NOTE);
      // jsdom has no WebGL, so the note gives way to the no-WebGL note
      expect(await screen.findByText(NO_WEBGL_NOTE)).toBeInTheDocument();
      expect(screen.queryByText(LAYOUT_NOTE)).toBeNull();
    } finally {
      quiet.mockRestore();
    }
  });

  it("a small graph shows no layout note", () => {
    reduceMotion();
    view({ result: graphResult });
    expect(screen.queryByText(LAYOUT_NOTE)).toBeNull();
  });
});

describe("ViewSwitch", () => {
  it("arrow keys move the selection and call onChange", () => {
    const changes: MainView[] = [];
    function Host() {
      const [value, setValue] = useState<MainView>("graph");
      return (
        <ViewSwitch
          value={value}
          onChange={(v) => {
            changes.push(v);
            setValue(v);
          }}
        />
      );
    }
    render(<Host />);
    const group = screen.getByRole("radiogroup");
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Graph", "Table", "JSON", "Plan"]);
    const graph = screen.getByRole("radio", { name: "Graph" });
    expect(graph).toHaveAttribute("aria-checked", "true");
    expect(graph).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "Table" })).toHaveAttribute("tabindex", "-1");

    graph.focus();
    fireEvent.keyDown(graph, { key: "ArrowRight" });
    const table = screen.getByRole("radio", { name: "Table" });
    expect(table).toHaveAttribute("aria-checked", "true");
    expect(table).toHaveFocus();
    fireEvent.keyDown(table, { key: "ArrowDown" });
    expect(screen.getByRole("radio", { name: "JSON" })).toHaveAttribute("aria-checked", "true");
    fireEvent.keyDown(screen.getByRole("radio", { name: "JSON" }), { key: "ArrowLeft" });
    expect(screen.getByRole("radio", { name: "Table" })).toHaveAttribute("aria-checked", "true");
    // Wraps at both ends
    fireEvent.keyDown(screen.getByRole("radio", { name: "Table" }), { key: "ArrowUp" });
    fireEvent.keyDown(screen.getByRole("radio", { name: "Graph" }), { key: "ArrowLeft" });
    expect(screen.getByRole("radio", { name: "Plan" })).toHaveAttribute("aria-checked", "true");
    expect(changes).toEqual(["table", "json", "table", "graph", "plan"]);
    expect(group).toBeInTheDocument();
  });

  it("shows only the given views, and a click picks one", () => {
    const onChange = vi.fn();
    render(<ViewSwitch value="table" onChange={onChange} views={["graph", "table"]} />);
    expect(screen.getAllByRole("radio").map((r) => r.textContent)).toEqual(["Graph", "Table"]);
    fireEvent.click(screen.getByRole("radio", { name: "Graph" }));
    expect(onChange).toHaveBeenCalledWith("graph");
  });
});

describe("Legend and ZoomControls", () => {
  it("the legend lists each entry with its count", () => {
    render(
      <Legend
        entries={[
          { category: "Person", name: "Person", count: 5, slot: 0 },
          { category: null, name: "Other", count: 2, slot: null },
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items.map((i) => i.textContent)).toEqual(["Person5", "Other2"]);
  });

  it("the zoom controls are named and call back", () => {
    const onZoomIn = vi.fn();
    const onZoomOut = vi.fn();
    const onFit = vi.fn();
    render(<ZoomControls onZoomIn={onZoomIn} onZoomOut={onZoomOut} onFit={onFit} />);
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    fireEvent.click(screen.getByRole("button", { name: "Fit to view" }));
    expect([onZoomIn, onZoomOut, onFit].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });
});
