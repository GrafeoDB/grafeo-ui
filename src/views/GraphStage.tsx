import { GraphStage as ViewStage, type GraphStageProps as ViewStageProps } from "kosmeo-view";
import type { QueryResult } from "../result/types.js";
import type { GraphView3DProps } from "./GraphView3D.js";
import type { GraphViewProps } from "./GraphView.js";
import { GRAFEO_FLY_HELP_KEY, GRAFEO_VIEW_NOTES, queryNote, queryNote3d, useResultGraph } from "./notes.js";

export interface GraphStageProps extends Omit<ViewStageProps, "nodes" | "edges" | "view" | "view3d"> {
  result: QueryResult | null;
  /** The 2D and 2.5D view's other props; its `refused` shows in 3D too, as the query's. `positionOf` is the stage's. */
  view?: Omit<GraphViewProps, "result" | "layout" | "hide" | "onHideChange" | "positionOf">;
  /** The 3D view's other props. */
  view3d?: Omit<GraphView3DProps, "result" | "layout" | "hide" | "positionOf">;
}

/**
 * The graph in 2D, 2.5D or 3D: GraphView for the first two, GraphView3D for 3D, with the dimension switch and the hide
 * menu at the head of the view's tools. The layout keeps its pick across a switch ("tree" in 2D is "cone" in 3D).
 */
export function GraphStage({ result, view = {}, view3d = {}, ...stage }: GraphStageProps) {
  const { running, error, refused, ...flat } = view;
  const { running: running3d, error: error3d, flyHelpKey = GRAFEO_FLY_HELP_KEY, ...deep } = view3d;
  const { nodes, edges } = useResultGraph(result);
  return (
    <ViewStage
      {...stage}
      nodes={nodes}
      edges={edges}
      view={{ ...flat, placeholder: queryNote({ running, error, refused }), notes: GRAFEO_VIEW_NOTES }}
      view3d={{ ...deep, placeholder: queryNote3d(result, { running: running3d, error: error3d, refused }), notes: GRAFEO_VIEW_NOTES, flyHelpKey }}
    />
  );
}
