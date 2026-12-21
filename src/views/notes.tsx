import { useMemo, type ReactNode } from "react";
import type { GraphEdge, GraphNode } from "kosmeo-view/parts";
import { VIEW_NOTES, type ViewNotes } from "kosmeo-view/parts";
import type { QueryResult } from "../result/types.js";
import {
  EMPTY_NOTE, ERROR_TITLE, GRAPH3D_LOAD_NOTE, GRAPH_LOAD_NOTE, layout3dFailedNote, NO_GRAPH_NOTE, NO_WEBGL_NOTE, type Refusal,
} from "../states.js";
import { StateNote } from "../StateNote.js";

/** Grafeo's texts for the views' own notes: they point at the results table, which a Grafeo app shows beside the graph. */
export const GRAFEO_VIEW_NOTES: ViewNotes = {
  ...VIEW_NOTES,
  empty: EMPTY_NOTE,
  noGraph: NO_GRAPH_NOTE,
  noWebgl: NO_WEBGL_NOTE,
  loadFailed: GRAPH_LOAD_NOTE,
  load3dFailed: GRAPH3D_LOAD_NOTE,
  errorTitle: ERROR_TITLE,
  layout3dFailed: layout3dFailedNote,
};

/** Where a Grafeo app remembers that the 3D view's fly help was seen. */
export const GRAFEO_FLY_HELP_KEY = "grafeo-fly-help";

/** Where the app's query stands, as the Grafeo views take it. */
export interface QueryState {
  running?: boolean;
  error?: string | null;
  refused?: Refusal;
}

/** The note a view shows in place of its graph for the query's state: refused, failed or running; else none. */
export function queryNote({ running, error, refused }: QueryState): ReactNode {
  if (refused) return <StateNote kind={refused} />;
  if (error) return <StateNote kind="error" message={error} />;
  if (running) return <StateNote kind="running" />;
  return null;
}

/** As `queryNote`, and in 3D a result with neither nodes nor rows is empty, where one with rows only says the table shows it. */
export function queryNote3d(result: QueryResult | null, state: QueryState): ReactNode {
  return queryNote(state) ?? (result && result.nodes.length === 0 && result.rows.length === 0 ? <StateNote kind="empty" /> : null);
}

/**
 * The result's nodes and edges for a view. The views take a new array as a new graph; a Grafeo app counts a new result
 * as a new graph even when it shares its arrays (`{ ...result }`), so each result gets arrays of its own.
 */
export function useResultGraph(result: QueryResult | null): { nodes?: GraphNode[]; edges?: GraphEdge[] } {
  return useMemo(() => (result ? { nodes: result.nodes.slice(), edges: result.edges.slice() } : {}), [result]);
}
