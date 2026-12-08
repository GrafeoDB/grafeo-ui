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

const { CategoryProvider, GraphStage, GraphView, GraphView3D, ResultsTable } = await import("../../src/index.js");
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
});
