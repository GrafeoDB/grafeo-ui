/**
 * The shell's grid, as the strings its stylesheet reads from custom properties. Every variant is built from the same
 * rows and columns, so optional areas (no sidebar, no inspector, no results) drop out without a special case.
 */

export type ShellVariant = "workbench" | "simple" | "lesson";

export interface GridTemplate {
  columns: string;
  rows: string;
  areas: string;
}

export interface GridInput {
  variant: ShellVariant;
  sidebar: boolean;
  page: boolean;
  editor: boolean;
  inspector: boolean;
  /** Whether the results take a grid row (workbench and lesson); the simple variant's drawer floats instead. */
  results: boolean;
  lessonHeader: boolean;
  lessonPanel: boolean;
  resultsHeight: number;
  /** The results panel is collapsed to its header: its row takes the header's height. */
  resultsCollapsed?: boolean;
  inspectorWidth: number;
}

// From the approved workbench mockup
export const TOP_HEIGHT = 44;
export const STATUS_HEIGHT = 26;
/** A phone's view tabs: 44px targets under a hairline. */
export const PHONE_TABS_HEIGHT = 45;
export const SIDEBAR_WIDTH = 248;
export const INSPECTOR_WIDTH = 288;
export const RESULTS_HEIGHT = 210;
export const LESSON_PANEL_WIDTH = 400;

const px = (n: number) => `${n}px`;
const resultsRow = (input: GridInput) => (input.resultsCollapsed ? "auto" : px(input.resultsHeight));

/** One row: its height and, per column, the area it shows. */
type Row = [height: string, cells: string[]];

function template(columns: string[], rows: Row[]): GridTemplate {
  return {
    columns: columns.join(" "),
    rows: rows.map(([h]) => h).join(" "),
    areas: rows.map(([, cells]) => `"${cells.join(" ")}"`).join(" "),
  };
}

/** The desktop grid (900px and wider). */
export function wideGrid(input: GridInput): GridTemplate {
  const side = input.sidebar ? ["side"] : [];
  const sideCol = input.sidebar ? [px(SIDEBAR_WIDTH)] : [];
  const top = (n: number): Row => [px(TOP_HEIGHT), Array(n).fill("top")];
  const status = (n: number): Row => [px(STATUS_HEIGHT), Array(n).fill("status")];

  if (input.page) {
    const n = side.length + 1;
    return template([...sideCol, "1fr"], [top(n), ["1fr", [...side, "page"]], status(n)]);
  }

  if (input.variant === "lesson" && input.lessonPanel) {
    const n = side.length + 2;
    const rows: Row[] = [top(n)];
    if (input.lessonHeader) rows.push(["auto", [...side, "lhead", "lhead"]]);
    if (input.editor) rows.push(["auto", [...side, "lpanel", "editor"]]);
    rows.push(["1fr", [...side, "lpanel", "canvas"]]);
    if (input.results) rows.push([resultsRow(input), [...side, "lpanel", "results"]]);
    rows.push(status(n));
    return template([...sideCol, px(LESSON_PANEL_WIDTH), "1fr"], rows);
  }

  // Workbench, simple, and a lesson without a panel: the main column, plus the inspector column on the workbench
  const insp = input.variant === "workbench" && input.inspector;
  const main = (area: string) => (insp ? [area, area] : [area]);
  const n = side.length + main("x").length;
  const rows: Row[] = [top(n)];
  if (input.variant === "lesson" && input.lessonHeader) rows.push(["auto", [...side, ...main("lhead")]]);
  if (input.editor) rows.push(["auto", [...side, ...main("editor")]]);
  rows.push(["1fr", [...side, "canvas", ...(insp ? ["insp"] : [])]]);
  if (input.results && input.variant !== "simple") rows.push([resultsRow(input), [...side, ...main("results")]]);
  rows.push(status(n));
  return template([...sideCol, "1fr", ...(insp ? [px(input.inspectorWidth)] : [])], rows);
}

/**
 * The narrow grid (below 900px): one column. The sidebar becomes a drawer and the inspector a drawer over the graph,
 * so neither takes a track; the lesson panel stacks above the editor.
 */
export function narrowGrid(input: GridInput): GridTemplate {
  const rows: Row[] = [[px(TOP_HEIGHT), ["top"]]];
  if (input.page) {
    rows.push(["1fr", ["page"]]);
  } else {
    if (input.variant === "lesson" && input.lessonHeader) rows.push(["auto", ["lhead"]]);
    if (input.variant === "lesson" && input.lessonPanel) rows.push(["auto", ["lpanel"]]);
    if (input.editor) rows.push(["auto", ["editor"]]);
    rows.push(["1fr", ["canvas"]]);
    if (input.results && input.variant !== "simple") rows.push([resultsRow(input), ["results"]]);
  }
  rows.push([px(STATUS_HEIGHT), ["status"]]);
  return template(["1fr"], rows);
}
