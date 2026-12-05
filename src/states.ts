export const EMPTY_NOTE = "Nothing to show yet. Run a query.";
export const RUNNING_NOTE = "Running query…";
export const LAYOUT_NOTE = "Laying out the graph…";
export const NO_GRAPH_NOTE = "This result has no nodes or relationships. The table shows it.";
export const NO_WEBGL_NOTE =
  "The graph view needs WebGL, which this browser has turned off. The table still shows the result.";
/** Shown with the error's message after it, in parentheses. */
export const GRAPH_LOAD_NOTE = "The graph view did not load. Reload the page to try again; the table still shows the result.";
/** The stage's note when kosmeo refused a layout: the preset, kosmeo's reason, and what drew the graph instead. */
export const layoutFallbackNote = (preset: string, error: string, ran: "classic" | "circular"): string =>
  `Shown ${ran === "classic" ? "with classic" : "on a circle"} instead of ${preset}: ${error.replace(/\.$/, "")}.`;
/**
 * The 3D view's note when kosmeo refused its layout and classic drew the graph: a layout without a 3D form yet says
 * so; any other refusal (a graph too large, say) gives kosmeo's reason.
 */
export const fallback3dNote = (name: string, failure: { error: string; code?: string }): string =>
  failure.code === "Unsupported" || failure.code === "NotImplemented"
    ? `${name} in 3D isn't built yet: showing it with classic.`
    : layoutFallbackNote(name, failure.error, "classic");
/** The 3D view's note when kosmeo refused classic too, with kosmeo's reason. */
export const layout3dFailedNote = (error: string): string => `The 3D layout failed: ${error.replace(/\.$/, "")}. The table still shows the result.`;
export const GRAPH3D_LOAD_NOTE = "The 3D view did not load. Reload the page to try again; the table still shows the result.";
export const NO_SELECTION_NOTE = "Select a node to see its properties.";
export const NO_PLAN_NOTE = "No plan for this query yet. Use Explain.";
export const OTHER_LABEL = "Other";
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
export const BREADCRUMB_LABEL = "Breadcrumb";
/** The field label of a typed confirmation reads "Type <text> to confirm". */
export const CONFIRM_TYPE_START = "Type";
export const CONFIRM_TYPE_END = "to confirm";

/** Why the server refused a request: 401 is "unauthenticated", 403 is "forbidden". */
export type Refusal = "unauthenticated" | "forbidden";
