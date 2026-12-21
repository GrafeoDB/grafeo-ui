import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QueryResult } from "../../src/result/types.js";
import { EMPTY_RESULT_NOTE, FORBIDDEN_NOTE, writtenText } from "../../src/states.js";

// The kit's stage, stubbed to show the placeholder of the view it would draw: what Grafeo's wrapper hands each view
vi.mock("kosmeo-view", async (original) => ({
  ...(await original<typeof import("kosmeo-view")>()),
  GraphStage: ({ dimension, view, view3d }: { dimension: string; view: { placeholder?: ReactNode }; view3d: { placeholder?: ReactNode } }) =>
    dimension === "3d" ? <div data-testid="view3d">{view3d.placeholder}</div> : <div data-testid="view">{view.placeholder}</div>,
}));

const { GraphStage } = await import("../../src/views/GraphStage.js");

afterEach(cleanup);

describe("GraphStage", () => {
  it("shows a refused query in 3D as in 2D", () => {
    const view = render(<GraphStage result={null} dimension="2d" view={{ refused: "forbidden" }} />);
    expect(screen.getByTestId("view")).toHaveTextContent(FORBIDDEN_NOTE);
    view.rerender(<GraphStage result={null} dimension="3d" view={{ refused: "forbidden" }} />);
    expect(screen.getByTestId("view3d")).toHaveTextContent(FORBIDDEN_NOTE);
  });

  it("a result with neither nodes nor rows says what its write changed, or that it returned no rows, in 2D and 3D", () => {
    const empty: QueryResult = { columns: [], rows: [], nodes: [], edges: [] };
    const written: QueryResult = { ...empty, counters: { nodes_created: 2, edges_created: 1, properties_set: 4, labels_added: 2 } };
    for (const dimension of ["2d", "3d"] as const) {
      const id = dimension === "3d" ? "view3d" : "view";
      const view = render(<GraphStage result={empty} dimension={dimension} />);
      expect(screen.getByTestId(id)).toHaveTextContent(EMPTY_RESULT_NOTE);
      view.rerender(<GraphStage result={written} dimension={dimension} />);
      expect(screen.getByTestId(id)).toHaveTextContent("Created 2 nodes and 1 relationship.");
      // Rows without nodes: the view's own note, which points at the table
      view.rerender(<GraphStage result={{ ...written, columns: ["n"], rows: [[2]] }} dimension={dimension} />);
      expect(screen.getByTestId(id)).toBeEmptyDOMElement();
      view.unmount();
    }
  });
});

describe("writtenText", () => {
  it("names what a write created and deleted; properties and labels only when nothing else changed", () => {
    expect(writtenText({ nodes_created: 1, edges_deleted: 3, nodes_deleted: 1, properties_set: 9 })).toBe(
      "Created 1 node; deleted 1 node and 3 relationships.",
    );
    expect(writtenText({ properties_set: 1, labels_removed: 2 })).toBe("Set 1 property; removed 2 labels.");
    expect(writtenText({ nodes_created: 0 })).toBeNull();
    expect(writtenText(undefined)).toBeNull();
  });
});
