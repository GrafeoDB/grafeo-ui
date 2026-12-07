import { GraphView3D as ViewGraph3D, type GraphView3DProps as ViewGraph3DProps } from "../graph3d/GraphView3D.js";
import type { QueryResult } from "../result/types.js";
import { GRAFEO_FLY_HELP_KEY, GRAFEO_VIEW_NOTES, queryNote3d, useResultGraph } from "./notes.js";

export interface GraphView3DProps extends Omit<ViewGraph3DProps, "nodes" | "edges" | "placeholder" | "notes"> {
  result: QueryResult | null;
  running?: boolean;
  error?: string | null;
}

/**
 * The result graph in 3D, laid out by kosmeo in its worker. Without a graph to draw it shows a written state instead:
 * failed, running, empty, table-only or no WebGL.
 */
export function GraphView3D({ result, running, error, flyHelpKey = GRAFEO_FLY_HELP_KEY, ...view }: GraphView3DProps) {
  const { nodes, edges } = useResultGraph(result);
  return <ViewGraph3D {...view} nodes={nodes} edges={edges} placeholder={queryNote3d(result, { running, error })} notes={GRAFEO_VIEW_NOTES} flyHelpKey={flyHelpKey} />;
}
