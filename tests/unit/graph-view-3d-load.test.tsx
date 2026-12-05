import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CategoryProvider, GRAPH3D_LOAD_NOTE, GraphView3D, NO_WEBGL_NOTE, ThemeProvider, type QueryResult } from "../../src/index.js";

// The renderer's chunk does not arrive (offline, or replaced by a new deploy)
vi.mock("../../src/graph3d/scene3d.js", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

afterEach(cleanup);

const result: QueryResult = {
  columns: ["n"],
  rows: [],
  nodes: [{ id: "a", labels: ["Person"], properties: { name: "Richard" } }],
  edges: [],
};

describe("GraphView3D without its chunk", () => {
  it("says the 3D view did not load, not that WebGL is off", async () => {
    render(
      <ThemeProvider>
        <CategoryProvider>
          <GraphView3D result={result} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(await screen.findByText(GRAPH3D_LOAD_NOTE)).toBeInTheDocument();
    expect(screen.queryByText(NO_WEBGL_NOTE)).toBeNull();
  });
});
