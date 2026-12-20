import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// The kit's views, stubbed to keep the props Grafeo's wrappers hand them
const seen: Record<string, Record<string, unknown>> = {};
vi.mock("kosmeo-view", async (original) => ({
  ...(await original<typeof import("kosmeo-view")>()),
  GraphView: (props: Record<string, unknown>) => ((seen.view = props), null),
  GraphView3D: (props: Record<string, unknown>) => ((seen.view3d = props), null),
  GraphStage: (props: Record<string, unknown>) => ((seen.stage = props), null),
}));

const { GraphStage, GraphView, GraphView3D, locationOf, pointOf, pointText } = await import("../../src/index.js");
const graph = await import("../../src/entries/graph.js");
const results = await import("../../src/entries/results.js");

afterEach(cleanup);

const result = {
  columns: ["c"],
  rows: [],
  nodes: [{ id: "ams", labels: ["City"], properties: { name: "Amsterdam", location: { $point: { crs: "wgs-84", longitude: 4.9041, latitude: 52.3676 } } } }],
  edges: [],
};

describe("positionOf through the package's views", () => {
  it("reaches the kit's GraphView, GraphView3D and GraphStage", () => {
    render(<GraphView result={result} positionOf={locationOf} />);
    render(<GraphView3D result={result} positionOf={locationOf} />);
    render(<GraphStage result={result} dimension="2d" positionOf={locationOf} />);
    expect(seen.view.positionOf).toBe(locationOf);
    expect(seen.view3d.positionOf).toBe(locationOf);
    expect(seen.stage.positionOf).toBe(locationOf);
    expect(locationOf(result.nodes[0])).toEqual({ crs: "wgs-84", longitude: 4.9041, latitude: 52.3676 });
  });

  it("is the stage's, not its views'", () => {
    // @ts-expect-error positionOf is GraphStage's own prop, so one inside `view` would be dropped
    render(<GraphStage result={result} dimension="2d" view={{ positionOf: locationOf }} />);
    // @ts-expect-error the same for the 3D view
    render(<GraphStage result={result} dimension="3d" view3d={{ positionOf: locationOf }} />);
  });

  it("the root and /graph export the kit's point names, /results its reading and text", () => {
    expect(graph.locationOf).toBe(locationOf);
    expect(graph.pointOf).toBe(pointOf);
    expect(graph.pointText).toBe(pointText);
    expect(results.pointOf).toBe(pointOf);
    expect(results.pointText).toBe(pointText);
  });
});
