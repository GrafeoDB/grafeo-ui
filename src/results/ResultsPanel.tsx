import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { useAssignFrom } from "../colour/CategoryProvider.js";
import type { QueryResult, QueryWarning } from "../result/types.js";
import { StateNote } from "../StateNote.js";
import { useShellResults } from "../shell/context.js";
import type { Refusal } from "../states.js";
import { CopyResults } from "./CopyResults.js";
import { JsonView } from "./JsonView.js";
import { PlanView } from "./PlanView.js";
import { ROW_LIMIT, ResultsTable } from "./ResultsTable.js";

export type ResultsTab = "table" | "json" | "plan";

export interface ResultsPanelProps {
  result: QueryResult;
  /** The tabs to offer, in order. Default: all three. */
  tabs?: ResultsTab[];
  /** The tab shown. Leave it undefined to let the panel keep its own (starting on the first). */
  tab?: ResultsTab;
  /** A tab was chosen (a click or the arrow keys), also while `tab` is left to the panel. */
  onTabChange?(tab: ResultsTab): void;
  collapsed?: boolean;
  onCollapsedChange?(collapsed: boolean): void;
  /**
   * False drops the collapse toggle and ignores `collapsed`, for a panel that is all its area shows (a phone tab).
   * Default true.
   */
  collapsible?: boolean;
  /** Hide the panel (the main area shows the table). Warnings stay visible as a summary line. */
  hidden?: boolean;
  refused?: Refusal;
  /** Makes the table's node cells buttons that select the node (by its id). */
  onSelect?(id: string): void;
  /**
   * The value the JSON tab shows and Copy JSON copies, such as the rows as the server sent them. Default: the result's
   * columns and rows (the tab draws the first 1,000; the copy has them all). A value given here is shown whole.
   */
  json?: unknown;
  /** Renders a table cell's value, such as a vector or a decimal; undefined falls back to the built-in rendering. */
  formatCell?(value: unknown, column: string): ReactNode | undefined;
  /**
   * The table leaves out the columns whose name starts with `_` (ResultsTable's `hideUnderscored`); the copies and the
   * JSON tab keep them. Default false.
   */
  hideUnderscored?: boolean;
  /**
   * A view of the app's own, such as a comparison, shown in place of the tabs and in the panel's margins: `title` is
   * the header's eyebrow and `actions` sit on its right, such as a Show table button.
   */
  view?: { title: string; actions?: ReactNode; content: ReactNode };
}

const TAB_NAMES: Record<ResultsTab, string> = { table: "Table", json: "JSON", plan: "Plan" };
const ALL_TABS: ResultsTab[] = ["table", "json", "plan"];

function WarnIcon() {
  return (
    <svg
      className="gu-warn-icon"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8 2 14.5 13.5h-13z" />
      <path d="M8 6.5v3.5M8 12v.01" />
    </svg>
  );
}

function count(n: number, one: string, many: string): string {
  return `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
}

function Warnings({ warnings, summary }: { warnings: QueryWarning[]; summary: boolean }) {
  const label = count(warnings.length, "warning", "warnings");
  const items = (
    <>
      {warnings.map((w, i) => (
        <li key={i} className="gu-warning">
          <WarnIcon />
          <span className="gu-warning-message">{w.message}</span>
          <span className="gu-warning-code">
            {w.code}
            {w.position ? <span className="gu-warning-position">{`${w.position.line}:${w.position.column}`}</span> : null}
          </span>
        </li>
      ))}
    </>
  );
  const head = (
    <>
      <WarnIcon />
      <span className="gu-eyebrow">Warnings</span>
      <span className="gu-warnings-count">{label}</span>
    </>
  );
  if (!summary) {
    return (
      <div className="gu-warnings">
        <div className="gu-warnings-head">{head}</div>
        <ul className="gu-warnings-list">{items}</ul>
      </div>
    );
  }
  // A disclosure: the summary line opens the list
  return (
    <Collapsible className="gu-warnings">
      <CollapsibleTrigger className="gu-warnings-head">{head}</CollapsibleTrigger>
      <CollapsiblePanel render={<ul className="gu-warnings-list" />}>{items}</CollapsiblePanel>
    </Collapsible>
  );
}

/** The results area: a header (eyebrow, tabs, row count, Copy CSV and Copy JSON), a warnings strip, and the active view. */
export function ResultsPanel({
  result,
  tabs = ALL_TABS,
  tab,
  onTabChange,
  collapsed,
  onCollapsedChange,
  collapsible = true,
  hidden = false,
  refused,
  onSelect,
  json,
  formatCell,
  hideUnderscored,
  view,
}: ResultsPanelProps) {
  // The chips get their colours from this result even when no graph view is mounted (and while hidden)
  useAssignFrom(refused ? null : result);
  const [innerCollapsed, setInnerCollapsed] = useState(false);
  const isCollapsed = collapsible && (collapsed ?? innerCollapsed);
  // In the shell's results area, the shell sizes the area to the header while the panel is collapsed
  const reportCollapsed = useShellResults();
  useLayoutEffect(() => {
    if (!reportCollapsed) return;
    // Hidden, only the warnings line (if any) shows: the area is as tall as that
    reportCollapsed(isCollapsed || hidden);
    return () => reportCollapsed(false);
  }, [reportCollapsed, isCollapsed, hidden]);
  const [active, setActive] = useState<ResultsTab>(tabs[0] ?? "table");
  const shown = tab ?? active;
  const current = tabs.includes(shown) ? shown : (tabs[0] ?? "table");

  // Memoised on the result: the first 1,000 rows only, so a re-render never rebuilds a huge value
  const jsonValue = useMemo(
    () => ({ columns: result.columns, rows: result.rows.slice(0, ROW_LIMIT) }),
    [result.columns, result.rows],
  );

  const toggle = () => {
    const next = !isCollapsed;
    setInnerCollapsed(next);
    onCollapsedChange?.(next);
  };

  const warnings = !refused && result.warnings && result.warnings.length > 0 ? result.warnings : null;
  const warningStrip = warnings ? <Warnings warnings={warnings} summary={isCollapsed || hidden} /> : null;

  if (hidden) {
    return warningStrip ? <section className="gu-results gu-results-hidden">{warningStrip}</section> : null;
  }

  const meta = refused
    ? null
    : [
        count(result.rows.length, "row", "rows"),
        result.timeMs !== undefined ? `${Math.round(result.timeMs).toLocaleString("en")} ms` : null,
      ]
        .filter(Boolean)
        .join(" · ");

  const body = (view: ResultsTab) => {
    if (refused) return <StateNote kind={refused} />;
    if (view === "json") return json !== undefined ? <JsonView value={json} /> : <JsonView value={jsonValue} total={result.rows.length} />;
    if (view === "plan") return <PlanView plan={result.plan} />;
    return <ResultsTable result={result} onSelect={onSelect} formatCell={formatCell} hideUnderscored={hideUnderscored} />;
  };

  const toggleButton = collapsible ? (
    <button type="button" className="gu-results-toggle" aria-expanded={!isCollapsed} aria-label="Results" onClick={toggle}>
      <svg
        width="12"
        height="12"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d={isCollapsed ? "M4 10l4-4 4 4" : "M4 6l4 4 4-4"} />
      </svg>
    </button>
  ) : null;

  if (view) {
    return (
      <section className="gu-results" data-collapsed={isCollapsed ? "true" : undefined}>
        {warningStrip}
        <div className="gu-results-header">
          {toggleButton}
          <span className="gu-eyebrow">{view.title}</span>
          <span className="gu-results-spacer" />
          {view.actions}
        </div>
        {isCollapsed ? null : <div className="gu-results-body gu-results-view">{view.content}</div>}
      </section>
    );
  }

  // Arrow keys, Home and End move between the tabs and select them (UI SDK's tabs pattern); collapsed, no panel shows
  return (
    <Tabs
      render={<section />}
      className="gu-results"
      data-collapsed={isCollapsed ? "true" : undefined}
      value={current}
      onValueChange={(next) => {
        if (next === null) return;
        setActive(next as ResultsTab);
        onTabChange?.(next as ResultsTab);
      }}
    >
      {warningStrip}
      <div className="gu-results-header">
        {toggleButton}
        <span className="gu-eyebrow">Results</span>
        <TabsList className="gu-results-tabs" aria-label="Result views">
          {tabs.map((t) => (
            <TabsTab key={t} value={t}>
              {TAB_NAMES[t]}
            </TabsTab>
          ))}
        </TabsList>
        <span className="gu-results-spacer" />
        {meta ? <span className="gu-results-meta">{meta}</span> : null}
        <CopyResults result={result} json={json} disabled={Boolean(refused)} />
      </div>
      {isCollapsed
        ? null
        : // No tabs given: the table still shows
          (tabs.length > 0 ? tabs : [current]).map((t) => (
            <TabsPanel key={t} value={t} className="gu-results-body">
              {body(t)}
            </TabsPanel>
          ))}
    </Tabs>
  );
}

export interface ResultsHeaderProps {
  /** The eyebrow on the left, such as "Compare". */
  title: string;
  /** Mono text before the actions, such as a count. */
  meta?: ReactNode;
  /** The actions on the right, such as a Show table button. */
  children?: ReactNode;
}

/**
 * The results panel's header row for a view of the app's own in the results area, such as a comparison: the
 * eyebrow, then `meta` and the actions on the right. Put it at the top of a `<section className="gu-results">`.
 */
export function ResultsHeader({ title, meta, children }: ResultsHeaderProps) {
  return (
    <div className="gu-results-header">
      <span className="gu-eyebrow">{title}</span>
      <span className="gu-results-spacer" />
      {meta !== undefined && meta !== null ? <span className="gu-results-meta">{meta}</span> : null}
      {children}
    </div>
  );
}
