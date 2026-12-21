import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ViewCoverContext, ViewRootContext, VIEW_NOTES } from "kosmeo-view";
import { sampleResult } from "../../src/sample/index.js";
import { ShellCoverContext, ShellRootContext } from "../../src/shell/context.js";
import { EMPTY_NOTE } from "../../src/states.js";

// The kit's views, stubbed to keep the props Grafeo's wrappers hand them
const seen = vi.hoisted(() => ({} as Record<string, Record<string, unknown>>));
vi.mock("kosmeo-view", async (original) => {
  const keep = (name: string) => (props: Record<string, unknown>) => {
    seen[name] = props;
    return null;
  };
  return { ...(await original<typeof import("kosmeo-view")>()), GraphView: keep("view"), GraphView3D: keep("view3d"), GraphStage: keep("stage") };
});

const { CategoryProvider, GraphStage, GraphView, GraphView3D, Inspector, mergeGraph, ResultsTable } = await import("../../src/index.js");
const { GRAFEO_VIEW_NOTES } = await import("../../src/views/notes.js");

// The kit's own default key (GraphView3D's flyHelpKey), which a Grafeo app never writes
const KIT_FLY_HELP_KEY = "kosmeo-view-fly-help";

afterEach(cleanup);

describe("what a Grafeo app passes the kit, against the kit's default", () => {
  it("the views get Grafeo's notes, which point at the results table, not the kit's", () => {
    expect(GRAFEO_VIEW_NOTES.empty).toBe(EMPTY_NOTE);
    expect(GRAFEO_VIEW_NOTES.empty).not.toBe(VIEW_NOTES.empty);
    render(<GraphView result={null} />);
    expect(seen.view.notes).toBe(GRAFEO_VIEW_NOTES);
    render(<GraphView3D result={null} />);
    expect(seen.view3d.notes).toBe(GRAFEO_VIEW_NOTES);
    render(<GraphStage result={null} dimension="2d" />);
    expect((seen.stage.view as { notes: unknown }).notes).toBe(GRAFEO_VIEW_NOTES);
    expect((seen.stage.view3d as { notes: unknown }).notes).toBe(GRAFEO_VIEW_NOTES);
  });

  it("the 3D view keeps its fly help under grafeo-fly-help, and an app's own key wins", () => {
    render(<GraphView3D result={null} />);
    expect(seen.view3d.flyHelpKey).toBe("grafeo-fly-help");
    expect(seen.view3d.flyHelpKey).not.toBe(KIT_FLY_HELP_KEY);
    render(<GraphStage result={null} dimension="3d" />);
    expect((seen.stage.view3d as { flyHelpKey: string }).flyHelpKey).toBe("grafeo-fly-help");
    render(<GraphView3D result={null} flyHelpKey="my-app-fly-help" />);
    expect(seen.view3d.flyHelpKey).toBe("my-app-fly-help");
  });

  it("onFindPath and directed reach the kit's view, and an answer merges into a query result, rows kept", async () => {
    const onFindPath = vi.fn(async () => ({ legs: [null] }));
    render(<GraphView result={null} onFindPath={onFindPath} directed />);
    expect(seen.view.onFindPath).toBe(onFindPath);
    expect(seen.view.directed).toBe(true);
    render(<GraphStage result={null} dimension="2d" onFindPath={onFindPath} directed />);
    expect(seen.stage.onFindPath).toBe(onFindPath);
    expect(seen.stage.directed).toBe(true);
    // An app merges a leg the database found into its result: the new nodes and edges join, the table's rows stay
    const result = sampleResult();
    const leg = { nodes: [result.nodes[0], { id: "far", labels: ["Person"], properties: {} }], edges: [{ id: "far-edge", type: "KNOWS", source: result.nodes[0].id, target: "far", properties: {} }] };
    const merged = mergeGraph({ ...result, rows: [["kept"]] }, leg);
    expect(merged.rows).toEqual([["kept"]]);
    expect(merged.nodes.slice(-1)[0].id).toBe("far");
    expect(merged.nodes).toHaveLength(result.nodes.length + 1);
    expect(merged.edges).toHaveLength(result.edges.length + 1);
  });

  it("kosmeo-view 0.4.1's search steps and 3D selection reach the kit's views", () => {
    const onHighlightMatches = vi.fn();
    render(<GraphView result={null} highlight="a" highlightIndex={2} onHighlightMatches={onHighlightMatches} />);
    expect(seen.view.highlightIndex).toBe(2);
    expect(seen.view.onHighlightMatches).toBe(onHighlightMatches);
    const onSelectMany = vi.fn();
    const onFindPath = vi.fn(async () => ({ legs: [null] }));
    render(<GraphView3D result={null} selectedIds={["a", "b"]} onSelectMany={onSelectMany} directed onFindPath={onFindPath} />);
    expect(seen.view3d.selectedIds).toEqual(["a", "b"]);
    expect(seen.view3d.onSelectMany).toBe(onSelectMany);
    expect(seen.view3d.directed).toBe(true);
    expect(seen.view3d.onFindPath).toBe(onFindPath);
    render(<GraphStage result={null} dimension="3d" view3d={{ selectedIds: ["a"], onSelectMany }} />);
    expect((seen.stage.view3d as { selectedIds: string[] }).selectedIds).toEqual(["a"]);
    expect((seen.stage.view3d as { onSelectMany: unknown }).onSelectMany).toBe(onSelectMany);
  });

  it("a timeline's shown reaches the kit's 2D view through Grafeo's", () => {
    const shown = { nodes: new Set(["a"]), outside: "hide" as const };
    render(<GraphView result={null} shown={shown} />);
    expect(seen.view.shown).toBe(shown);
  });

  it("the shell's cover and root are the views' own contexts, so a drawer the shell opens moves the kit's camera", () => {
    expect(ShellCoverContext).toBe(ViewCoverContext);
    expect(ShellRootContext).toBe(ViewRootContext);
  });

  it("the table's chips take the categories the views use: the provider's categoryOf, else the first label", () => {
    const person = sampleResult().nodes.find((n) => n.labels[0] === "Person")!;
    const result = { columns: ["n"], rows: [[person]], nodes: [person], edges: [] };
    render(<ResultsTable result={result} />);
    expect(screen.getAllByText("Person").length).toBeGreaterThan(0);
    cleanup();
    render(
      <CategoryProvider categoryOf={() => "Team"}>
        <ResultsTable result={result} />
      </CategoryProvider>,
    );
    expect(screen.getAllByText("Team").length).toBeGreaterThan(0);
    expect(screen.queryByText("Person")).toBeNull();
  });

  describe("a node's name in the table and the inspector", () => {
    const a = { id: "a", labels: ["Person"], properties: { name: "Richard" } };
    const b = { id: "b", labels: ["Company"], properties: { name: "Pied Piper" } };
    const result = { columns: ["n"], rows: [[a], [b]], nodes: [a, b], edges: [{ id: "e", type: "WORKS_AT", source: "a", target: "b", properties: {} }] };
    // An app's caption, unlike displayName's (the name property)
    const caption = (n: { id: string }) => `node ${n.id}`;

    it("is displayName without a provider, and without a caption on the provider", () => {
      render(<ResultsTable result={result} />);
      expect(screen.getByText("Richard")).toBeTruthy();
      cleanup();
      render(
        <CategoryProvider>
          <Inspector result={result} selectedId="a" onSelect={() => {}} />
        </CategoryProvider>,
      );
      expect(screen.getAllByText("Richard").length).toBeGreaterThan(0);
      expect(screen.getByText("Pied Piper")).toBeTruthy();
    });

    it("is the provider's caption when the app gives one, as in the views", () => {
      render(
        <CategoryProvider caption={caption}>
          <ResultsTable result={result} />
        </CategoryProvider>,
      );
      expect(screen.getByText("node a")).toBeTruthy();
      expect(screen.queryByText("Richard")).toBeNull();
      cleanup();
      render(
        <CategoryProvider caption={caption}>
          <Inspector result={result} selectedId="a" onSelect={() => {}} />
        </CategoryProvider>,
      );
      // The selected node's heading and the other end of its relationship; its name property still lists as data
      expect(screen.getByRole("heading", { name: "node a" })).toBeTruthy();
      expect(screen.getByText("node b")).toBeTruthy();
      expect(screen.queryByRole("heading", { name: "Richard" })).toBeNull();
    });
  });
});
