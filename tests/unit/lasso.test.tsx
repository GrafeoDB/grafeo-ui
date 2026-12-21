import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { GraphStageProps, GraphView3DProps, GraphViewProps } from "../../src/index.js";

// The kit's views, stubbed to keep the props Grafeo's wrappers hand them
const seen: Record<string, Record<string, unknown>> = {};
vi.mock("kosmeo-view", async (original) => ({
  ...(await original<typeof import("kosmeo-view")>()),
  GraphView: (props: Record<string, unknown>) => ((seen.view = props), null),
  GraphView3D: (props: Record<string, unknown>) => ((seen.view3d = props), null),
  GraphStage: (props: Record<string, unknown>) => ((seen.stage = props), null),
}));

const { GraphStage, GraphView, GraphView3D, nodesInBox, nodesInPolygon } = await import("../../src/index.js");
const graph = await import("../../src/entries/graph.js");
const kit = await import("kosmeo-view");

afterEach(cleanup);

const result = { columns: [], rows: [], nodes: [{ id: "a", labels: [], properties: {} }, { id: "b", labels: [], properties: {} }], edges: [{ id: "e", type: "KNOWS", source: "a", target: "b", properties: {} }] };

describe("lasso and multi-select through the wrappers", () => {
  it("takes the lasso mode and gives `by` its three kinds, in GraphView and GraphStage", () => {
    type By = Parameters<NonNullable<GraphViewProps["onSelectMany"]>>[1];
    expectTypeOf<By>().toEqualTypeOf<"box" | "click" | "lasso">();
    expectTypeOf<Parameters<NonNullable<NonNullable<GraphStageProps["view"]>["onSelectMany"]>>[1]>().toEqualTypeOf<By>();
    expectTypeOf<"lasso">().toMatchTypeOf<NonNullable<GraphViewProps["selectionMode"]>>();
    expectTypeOf<"lasso">().toMatchTypeOf<NonNullable<NonNullable<GraphStageProps["view"]>["selectionMode"]>>();
    expectTypeOf<Parameters<NonNullable<GraphViewProps["onSelectMany"]>>[2]>().toEqualTypeOf<(string | [string, string])[]>();
    render(<GraphView result={result} selectionMode="lasso" onSelectionModeChange={() => {}} />);
    render(<GraphStage result={result} dimension="2d" view={{ selectionMode: "lasso", onSelectionModeChange: () => {} }} />);
    expect(seen.view.selectionMode).toBe("lasso");
    expect((seen.stage.view as GraphViewProps).selectionMode).toBe("lasso");
  });

  it("hands a lasso's ids and relationships to the app's onSelectMany unchanged", () => {
    const onSelectMany = vi.fn();
    render(<GraphView result={result} onSelectMany={onSelectMany} />);
    const ids = ["b", "a"];
    const edges = ["e"];
    (seen.view.onSelectMany as GraphViewProps["onSelectMany"])!(ids, "lasso", edges);
    expect(onSelectMany).toHaveBeenCalledWith(ids, "lasso", edges);
    expect(onSelectMany.mock.calls[0][0]).toBe(ids);
    expect(onSelectMany.mock.calls[0][2]).toBe(edges);
  });

  it("carries the 3D view's selection and path props, in GraphView3D and GraphStage's view3d", () => {
    expectTypeOf<GraphView3DProps["selectedIds"]>().toEqualTypeOf<string[] | undefined>();
    expectTypeOf<NonNullable<GraphStageProps["view3d"]>["onSelectMany"]>().toEqualTypeOf<GraphView3DProps["onSelectMany"]>();
    expectTypeOf<NonNullable<GraphStageProps["view3d"]>["onFindPath"]>().toEqualTypeOf<GraphView3DProps["onFindPath"]>();
    const onSelectMany = vi.fn();
    const onFindPath = vi.fn();
    render(<GraphView3D result={result} selectedIds={["a"]} onSelectMany={onSelectMany} onFindPath={onFindPath} />);
    expect(seen.view3d.selectedIds).toEqual(["a"]);
    expect(seen.view3d.onSelectMany).toBe(onSelectMany);
    expect(seen.view3d.onFindPath).toBe(onFindPath);
  });

  it("the root and /graph export the kit's nodesInPolygon beside nodesInBox", () => {
    expect(nodesInPolygon).toBe(kit.nodesInPolygon);
    expect(graph.nodesInPolygon).toBe(kit.nodesInPolygon);
    expect(graph.nodesInBox).toBe(nodesInBox);
    const at = new Map([["in", { x: 1, y: 1 }], ["out", { x: 5, y: 5 }]]);
    expect(nodesInPolygon(at, [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }])).toEqual(["in"]);
  });
});
