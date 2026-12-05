import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CategoryProvider, EMPTY_NOTE, ERROR_TITLE, GraphView3D, NO_GRAPH_NOTE, NO_WEBGL_NOTE, RUNNING_NOTE, ThemeProvider,
  type GraphView3DProps, type QueryResult,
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

function view(props: GraphView3DProps) {
  return render(
    <ThemeProvider>
      <CategoryProvider>
        <GraphView3D {...props} />
      </CategoryProvider>
    </ThemeProvider>,
  );
}

describe("GraphView3D", () => {
  it("shows the empty note with no result, and for a result with nothing in it", () => {
    view({ result: null });
    expect(screen.getByRole("status")).toHaveTextContent(EMPTY_NOTE);
    cleanup();
    view({ result: { columns: [], rows: [], nodes: [], edges: [] } });
    expect(screen.getByRole("status")).toHaveTextContent(EMPTY_NOTE);
    expect(screen.queryByRole("region", { name: "3D graph" })).toBeNull();
  });

  it("shows the running note, also over a result", () => {
    view({ result: graphResult, running: true });
    expect(screen.getByRole("status")).toHaveTextContent(RUNNING_NOTE);
  });

  it("shows the error", () => {
    view({ result: graphResult, error: "Unknown label :Persn at 1:9" });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(ERROR_TITLE);
    expect(alert).toHaveTextContent("Unknown label :Persn at 1:9");
  });

  it("says a table-only result has no graph", () => {
    view({ result: { columns: ["n"], rows: [[1]], nodes: [], edges: [] } });
    expect(screen.getByRole("status")).toHaveTextContent(NO_GRAPH_NOTE);
  });

  it("falls back to the no-WebGL note without WebGL, and nothing throws", async () => {
    // jsdom has no WebGL: the renderer cannot start
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(() => view({ result: graphResult })).not.toThrow();
      expect(await screen.findByText(NO_WEBGL_NOTE)).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(NO_WEBGL_NOTE);
      expect(document.querySelector("canvas")).toBeNull();
      expect(screen.queryByRole("button", { name: "Fit" })).toBeNull();
    } finally {
      quiet.mockRestore();
    }
  });
});
