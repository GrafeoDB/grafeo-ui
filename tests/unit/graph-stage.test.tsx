import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GraphView3DProps, GraphViewProps } from "../../src/index.js";
import type { Dimension } from "../../src/graph/DimensionSwitch.js";
import { sampleResult } from "../../src/sample/index.js";
import { FORBIDDEN_NOTE } from "../../src/states.js";

// What the stub's kosmeo hides with "auto": a type, or nothing worth hiding
const auto = vi.hoisted(() => ({ hides: { kind: "node", type: "City" } as { kind: "node" | "edge"; type: string } | null }));

// Both views as the stage sees them: they report what kosmeo hid, once per choice
const stub = vi.hoisted(
  () =>
    (testId: string) =>
    ({ layout, hide, tools, onHideResult, placeholder }: Pick<GraphViewProps & GraphView3DProps, "layout" | "hide" | "tools" | "onHideResult"> & { placeholder?: ReactNode }) => {
      useEffect(() => {
        if (hide === "auto") onHideResult?.({ hidden: auto.hides });
        else if (hide) onHideResult?.({ hidden: hide.node ? { kind: "node", type: hide.node } : { kind: "edge", type: hide.edge! } });
        // The real views report once per layout, not per render
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [hide]);
      return (
        <div data-testid={testId} data-layout={layout} data-hide={JSON.stringify(hide)}>
          {tools}
          {placeholder}
        </div>
      );
    },
);

vi.mock("../../src/graph/GraphView.js", async (original) => ({
  ...(await original<typeof import("../../src/graph/GraphView.js")>()),
  GraphView: stub("view"),
}));
vi.mock("../../src/graph3d/GraphView3D.js", () => ({ GraphView3D: stub("view3d") }));

const { GraphStage } = await import("../../src/views/GraphStage.js");

const result = sampleResult();

function Stage({ layout = "tree", start = "2d" as Dimension }) {
  const [dimension, setDimension] = useState<Dimension>(start);
  return <GraphStage result={result} layout={layout} dimension={dimension} onDimensionChange={setDimension} />;
}

afterEach(() => {
  cleanup();
  auto.hides = { kind: "node", type: "City" };
});

const to = (d: string) => userEvent.click(screen.getByRole("radio", { name: d }));

describe("GraphStage", () => {
  it("keeps the layout across a switch, under its 2D name in every view", async () => {
    render(<Stage />);
    expect(screen.getByRole("radiogroup", { name: "Dimension" })).toBeTruthy();
    expect(screen.getByTestId("view").dataset.layout).toBe("tree");
    await to("3D");
    expect(screen.queryByTestId("view")).toBeNull();
    expect(screen.getByTestId("view3d").dataset.layout).toBe("tree");
    await to("2D");
    expect(screen.getByTestId("view").dataset.layout).toBe("tree");
  });

  it("reads a 3D name as its 2D layout", () => {
    render(<Stage layout="cone" start="3d" />);
    expect(screen.getByTestId("view3d").dataset.layout).toBe("tree");
  });

  it("hides nothing in 2D and has no hide control there; 2.5D starts from auto, 3D from off", async () => {
    render(<Stage />);
    expect(screen.getByTestId("view").dataset.hide).toBe("null");
    expect(screen.queryByRole("button", { name: /^Hide/ })).toBeNull();
    await to("2.5D");
    expect(screen.getByTestId("view").dataset.hide).toBe('"auto"');
    expect(screen.getByRole("button", { name: "Hide: auto, City" })).toBeTruthy();
    await to("3D");
    expect(screen.getByTestId("view3d").dataset.hide).toBe("null");
    expect(screen.getByRole("button", { name: "Hide: off" })).not.toHaveAttribute("aria-disabled");
  });

  it("hides a type in 3D from the same menu, and says what auto hid there", async () => {
    render(<Stage start="3d" />);
    await userEvent.click(screen.getByRole("button", { name: "Hide: off" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /^auto/ }));
    expect(screen.getByTestId("view3d").dataset.hide).toBe('"auto"');
    expect(screen.getByRole("button", { name: "Hide: auto, City" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /^Hide:/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "LIVES_IN" }));
    expect(screen.getByTestId("view3d").dataset.hide).toBe('{"edge":"LIVES_IN"}');
    // 2.5D keeps its own pick
    await to("2.5D");
    expect(screen.getByTestId("view").dataset.hide).toBe('"auto"');
  });

  it("keeps each dimension's own pick across a round trip", async () => {
    render(<Stage start="2.5d" />);
    await userEvent.click(screen.getByRole("button", { name: /^Hide:/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "LIVES_IN" }));
    expect(screen.getByTestId("view").dataset.hide).toBe('{"edge":"LIVES_IN"}');
    await to("2D");
    expect(screen.getByTestId("view").dataset.hide).toBe("null");
    await to("3D");
    await to("2.5D");
    expect(screen.getByTestId("view").dataset.hide).toBe('{"edge":"LIVES_IN"}');
  });

  it("says when auto finds nothing worth hiding, on the hide control and on the 2.5D setting", async () => {
    auto.hides = null;
    render(<Stage start="2.5d" />);
    expect(screen.getByRole("button", { name: "Hide: nothing worth hiding" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "2.5D" })).toHaveAccessibleDescription("Nothing worth hiding: drawn as 2D");
  });

  it("says when auto finds nothing worth hiding in 3D, on the hide control only", async () => {
    auto.hides = null;
    render(<Stage start="3d" />);
    await userEvent.click(screen.getByRole("button", { name: "Hide: off" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /^auto/ }));
    expect(screen.getByRole("button", { name: "Hide: nothing worth hiding" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "2.5D" })).toHaveAccessibleDescription("A type on a lower layer, drawn faint");
  });

  it("forgets what auto hid when the graph changes, also by its edges alone", async () => {
    const { GraphStage: ViewStage } = await import("../../src/graph/GraphStage.js");
    const view = render(<ViewStage nodes={result.nodes} edges={result.edges} dimension="2.5d" />);
    expect(screen.getByRole("button", { name: "Hide: auto, City" })).toBeTruthy();
    // The same nodes with new edges are a new graph, which the stub's view hasn't reported on
    view.rerender(<ViewStage nodes={result.nodes} edges={result.edges.slice()} dimension="2.5d" />);
    expect(screen.getByRole("button", { name: "Hide: auto" })).toBeTruthy();
  });

  it("shows a refused query in 3D as in 2D", () => {
    const view = render(<GraphStage result={null} dimension="2d" view={{ refused: "forbidden" }} />);
    expect(screen.getByTestId("view")).toHaveTextContent(FORBIDDEN_NOTE);
    view.rerender(<GraphStage result={null} dimension="3d" view={{ refused: "forbidden" }} />);
    expect(screen.getByTestId("view3d")).toHaveTextContent(FORBIDDEN_NOTE);
  });

  it("draws no switch without onDimensionChange", () => {
    render(<GraphStage result={result} dimension="2.5d" />);
    expect(screen.queryByRole("radiogroup")).toBeNull();
    expect(screen.getByRole("button", { name: /^Hide:/ })).toBeTruthy();
  });
});
