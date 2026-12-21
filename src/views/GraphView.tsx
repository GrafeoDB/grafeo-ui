import { GraphView as ViewGraph, type GraphViewProps as ViewGraphProps } from "kosmeo-view";
import type { QueryResult } from "../result/types.js";
import type { Refusal } from "../states.js";
import { GRAFEO_VIEW_NOTES, viewNote, useResultGraph } from "./notes.js";

export interface GraphViewProps extends Omit<ViewGraphProps, "nodes" | "edges" | "placeholder" | "notes"> {
  result: QueryResult | null;
  running?: boolean;
  error?: string | null;
  refused?: Refusal;
}

/**
 * The result graph in Sigma (WebGL), laid out by kosmeo (or on a circle, or at random), with the floating legend
 * and zoom controls. Without a graph to draw it shows a written state instead: refused, failed, running, empty,
 * a write's changes, no rows, table-only or no WebGL. It assigns the result's categories itself.
 */
export function GraphView({ result, running, error, refused, ...view }: GraphViewProps) {
  const { nodes, edges } = useResultGraph(result);
  return <ViewGraph {...view} nodes={nodes} edges={edges} placeholder={viewNote(result, { running, error, refused })} notes={GRAFEO_VIEW_NOTES} />;
}
