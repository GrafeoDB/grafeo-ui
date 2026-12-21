import { VIEW_NOTES } from "kosmeo-view/parts";

// The views' own texts that Grafeo keeps as they are, under their old names
export { OTHER_LABEL } from "kosmeo-view/parts";
export const LAYOUT_NOTE = VIEW_NOTES.layout;

export const EMPTY_NOTE = "Nothing to show yet. Run a query.";
export const RUNNING_NOTE = "Running query…";
export const NO_GRAPH_NOTE = "This result has no nodes or relationships. The table shows it.";
/** The views' note for a result with no rows, when it wrote nothing. */
export const EMPTY_RESULT_NOTE = "The query returned no rows.";

const counted = (n: number, one: string, many: string) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

/**
 * What a write changed, from its counters: "Created 2 nodes and 1 relationship; deleted 1 node.". Properties and
 * labels count only when no node or relationship was created or deleted, since those carry their own. Null when it
 * changed nothing.
 */
export function writtenText(counters: Record<string, number> | undefined): string | null {
  const clause = (verb: string, items: [string, string, string][]) => {
    const parts = items.filter(([key]) => (counters?.[key] ?? 0) > 0).map(([key, one, many]) => counted(counters![key], one, many));
    return parts.length > 0 ? `${verb} ${parts.join(" and ")}` : null;
  };
  const graph = [
    clause("created", [["nodes_created", "node", "nodes"], ["edges_created", "relationship", "relationships"]]),
    clause("deleted", [["nodes_deleted", "node", "nodes"], ["edges_deleted", "relationship", "relationships"]]),
  ];
  const rest = [
    clause("set", [["properties_set", "property", "properties"]]),
    clause("added", [["labels_added", "label", "labels"]]),
    clause("removed", [["labels_removed", "label", "labels"]]),
  ];
  const text = (graph.some(Boolean) ? graph : rest).filter(Boolean).join("; ");
  return text ? `${text[0].toUpperCase()}${text.slice(1)}.` : null;
}
export const NO_WEBGL_NOTE =
  "The graph view needs WebGL, which this browser has turned off. The table still shows the result.";
/** Shown with the error's message after it, in parentheses. */
export const GRAPH_LOAD_NOTE = "The graph view did not load. Reload the page to try again; the table still shows the result.";
/** The stage's note when kosmeo refused a layout: the preset, kosmeo's reason, and what drew the graph instead. */
export const layoutFallbackNote = VIEW_NOTES.layoutFallback;
/**
 * The 3D view's note when kosmeo refused its layout and classic drew the graph: a layout without a 3D form yet says
 * so; any other refusal (a graph too large, say) gives kosmeo's reason.
 */
export const fallback3dNote = VIEW_NOTES.fallback3d;
/** The 3D view's note when kosmeo refused classic too, with kosmeo's reason. */
export const layout3dFailedNote = (error: string): string => `The 3D layout failed: ${error.replace(/\.$/, "")}. The table still shows the result.`;
export const GRAPH3D_LOAD_NOTE = "The 3D view did not load. Reload the page to try again; the table still shows the result.";
export const NO_SELECTION_NOTE = "Select a node to see its properties.";
export const NO_PLAN_NOTE = "No plan for this query yet. Use Explain.";
export const SCHEMA_EMPTY_NOTE = "No labels yet.";
export const ERROR_TITLE = "The query failed.";
export const UNAUTHENTICATED_NOTE = "Not signed in. The server refused this request; sign in to load it.";
export const FORBIDDEN_NOTE = "No access. The server refused this request for this account.";

// The query editor's names; the first three are part of the test contract (accessible names)
export const QUERY_EDITOR_NAME = "Query editor";
export const RUN_LABEL = "Run";
export const RUNNING_LABEL = "Running…";
export const EXPLAIN_LABEL = "Explain";
export const SAVE_LABEL = "Save";
export const LANGUAGE_LABEL = "Query language";
export const DATABASE_PREFIX = "database:";

// Page primitives: dialogs and keyboard help
export const CANCEL_LABEL = "Cancel";
export const CLOSE_LABEL = "Close";
export const SHORTCUTS_LABEL = "Keyboard shortcuts";
/** ShortcutHelp's switch for the shortcuts of one key (WCAG 2.1.4). */
export const CHARACTER_KEYS_LABEL = "Single-key shortcuts";
export const CHARACTER_KEYS_HINT = "Keys pressed without Ctrl, Alt or Cmd, such as ?. Turn them off when they get in the way of speech input.";
export const BREADCRUMB_LABEL = "Breadcrumb";
/** The field label of a typed confirmation reads "Type <text> to confirm". */
export const CONFIRM_TYPE_START = "Type";
export const CONFIRM_TYPE_END = "to confirm";

/** Why the server refused a request: 401 is "unauthenticated", 403 is "forbidden". */
export type Refusal = "unauthenticated" | "forbidden";

// The selection and the working set (one count everywhere: the bar, the table, the status bar and the inspector)
/** "12 selected": the nodes in a selection, for the bar, the inspector and an app's `StatusItem`. */
export const selectedText = (nodes: number): string => `${nodes.toLocaleString("en")} selected`;
/** The working set's changes to what is shown, as their buttons and undo name them. */
export type ShownChange = "expand" | "remove" | "keep" | "focus";
const CHANGE_NAMES: Record<ShownChange, string> = { expand: "expand", remove: "remove", keep: "keep only", focus: "show neighbours only" };
/** "Undo remove": the bar's Undo, named for the change it takes back. */
export const undoLabel = (change: ShownChange): string => `Undo ${CHANGE_NAMES[change]}`;
/** "Remove undone": the status after an undo. */
export const undoneText = (change: ShownChange): string => `${CHANGE_NAMES[change][0].toUpperCase()}${CHANGE_NAMES[change].slice(1)} undone`;
export const removedText = (nodes: number): string => `${nodes.toLocaleString("en")} removed`;
export const keptText = (nodes: number): string => `${nodes.toLocaleString("en")} kept`;
/** What an expansion added: its new nodes, or its new relationships when it added only those. */
export const addedText = (nodes: number, edges: number): string =>
  nodes > 0 ? `${nodes.toLocaleString("en")} added` : `${edges.toLocaleString("en")} ${edges === 1 ? "relationship" : "relationships"} added`;
export const NOTHING_NEW_NOTE = "Nothing new to add";
export const SELECTION_CLEARED_NOTE = "Selection cleared";
export const SHOW_NEIGHBOURS_LABEL = "Show neighbours only";
export const EXPAND_NEIGHBOURS_LABEL = "Expand neighbours";
export const REMOVE_FROM_VIEW_LABEL = "Remove from view";
/** The selection table's note while nothing is selected. */
export const NO_SELECTION_TABLE_NOTE = "Select nodes on the graph to list them here.";
export const NO_NODES_NOTE = "No nodes in the selection.";
export const NO_EDGES_NOTE = "No relationships between the selected nodes.";
export const NO_MATCH_NOTE = "No rows match the filter.";
