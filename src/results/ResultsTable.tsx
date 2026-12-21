import { memo, useCallback, useId, useLayoutEffect, useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useAssignFrom, useOptionalCategories } from "kosmeo-view/parts";
import { LabelChip } from "../inspector/LabelChip.js";
import { categoryOf, displayName, relationshipName } from "../result/display.js";
import { tagText, tagTitle } from "../result/cells.js";
import { toJson } from "../result/json.js";
import { isResultEdge, isResultNode, type QueryResult, type ResultNode } from "../result/types.js";
import { OTHER_LABEL } from "../states.js";

/** The table renders at most this many rows; Copy CSV still has all of them. */
export const ROW_LIMIT = 1000;

function plain(value: unknown): string {
  const tagged = tagText(value);
  if (tagged !== undefined) return tagged;
  if (typeof value === "object") return toJson(value);
  return String(value);
}

function cellClass(value: unknown): string | undefined {
  if (typeof value === "number" || typeof value === "bigint") return "gu-cell-num";
  if (typeof value === "boolean" || typeof value === "object") return "gu-cell-mono";
  return undefined;
}

/** The line under a capped list: "Showing 1,000 of 12,345 rows." */
export function RowLimitLine({ total }: { total: number }) {
  return (
    <p className="gu-results-limit">
      Showing {ROW_LIMIT.toLocaleString("en")} of {total.toLocaleString("en")} rows.
    </p>
  );
}

function Cell({
  value,
  column,
  onSelect,
  formatCell,
  stop,
  nodeOf,
}: {
  value: unknown;
  column: string;
  onSelect?: (id: string) => void;
  formatCell?: ResultsTableProps["formatCell"];
  /** The table's one tab stop, until another cell button takes it. */
  stop: boolean;
  /** The result's node by id, to name an edge's ends. */
  nodeOf: (id: string) => ResultNode | undefined;
}) {
  // The provider's categoryOf and caption, so the chip's colour and the node's name are the graph's
  const categories = useOptionalCategories();
  const caption = categories?.caption ?? displayName;
  const custom = formatCell?.(value, column);
  if (custom !== undefined) {
    return (
      <td className={cellClass(value)}>
        <span className="gu-cell-text">{custom}</span>
      </td>
    );
  }
  if (isResultNode(value)) {
    const name = caption(value);
    const label = (categories?.categoryOf ?? categoryOf)(value);
    // A space between the chip and the name that the flex row does not draw: the text reads "Person Richard", as the
    // button's name does (WCAG 2.5.3)
    const content = (
      <>
        <LabelChip label={label ?? OTHER_LABEL} category={label} />{" "}
        <span className="gu-cell-text" title={name}>
          {name}
        </span>
      </>
    );
    // With onSelect the chip and name are one button, named as it reads (label, then node), so a keyboard can select it
    return (
      <td>
        {onSelect ? (
          <button
            type="button"
            className="gu-cell-node gu-cell-node-button"
            aria-label={`${label ?? OTHER_LABEL} ${name}`}
            tabIndex={stop ? 0 : -1}
            onClick={() => onSelect(value.id)}
          >
            {content}
          </button>
        ) : (
          <span className="gu-cell-node">{content}</span>
        )}
      </td>
    );
  }
  if (isResultEdge(value)) {
    const type = value.type || "Relationship";
    const text = (
      <span className="gu-cell-text" title={type}>
        {type}
      </span>
    );
    // With onSelect the type is a button, named by the type and both ends, in the same tab stop as the nodes
    return (
      <td className="gu-cell-edge">
        {onSelect ? (
          <button
            type="button"
            className="gu-cell-edge-button"
            aria-label={relationshipName(value, nodeOf, caption)}
            tabIndex={stop ? 0 : -1}
            onClick={() => onSelect(value.id)}
          >
            {text}
          </button>
        ) : (
          text
        )}
      </td>
    );
  }
  if (value === null || value === undefined) {
    return (
      <td>
        <span className="gu-cell-null">null</span>
      </td>
    );
  }
  const text = plain(value);
  return (
    <td className={cellClass(value)}>
      <span className="gu-cell-text" title={tagTitle(value, text)}>
        {text}
      </span>
    </td>
  );
}

/** The table's cell buttons: where the first is (row, column), leaving out `formatCell`'s cells, and which kinds there are. */
function buttonCells(rows: unknown[][], columns: string[], formatCell: ResultsTableProps["formatCell"]) {
  let first: [number, number] | null = null;
  let nodes = false;
  let edges = false;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < columns.length; c++) {
      const value = rows[r][c];
      const node = isResultNode(value);
      if ((!node && !isResultEdge(value)) || formatCell?.(value, columns[c]) !== undefined) continue;
      first ??= [r, c];
      if (node) nodes = true;
      else edges = true;
    }
  }
  return { first, nodes, edges };
}

const CELL_BUTTON = "button.gu-cell-node-button, button.gu-cell-edge-button";
const isCellButton = (el: EventTarget): el is HTMLButtonElement => el instanceof HTMLButtonElement && el.matches(CELL_BUTTON);
const cellButtons = (table: HTMLElement | null) => [...(table?.querySelectorAll<HTMLButtonElement>(CELL_BUTTON) ?? [])];

/** A cell button that takes focus (a click, a key) becomes the table's tab stop. */
function takeStop(event: { target: EventTarget; currentTarget: HTMLElement }) {
  const target = event.target;
  if (!isCellButton(target)) return;
  for (const b of cellButtons(event.currentTarget)) b.tabIndex = b === target ? 0 : -1;
}

/** Arrows move between the cell buttons (Up and Down within the column), Home and End to the first and last. */
function moveStop(event: KeyboardEvent<HTMLTableElement>) {
  const from = event.target;
  if (!isCellButton(from) || event.altKey || event.ctrlKey || event.metaKey) return;
  const buttons = cellButtons(event.currentTarget);
  const at = buttons.indexOf(from);
  const column = (b: HTMLElement) => (b.closest("td") as HTMLTableCellElement).cellIndex;
  let to: HTMLButtonElement | undefined;
  if (event.key === "ArrowRight") to = buttons[at + 1];
  else if (event.key === "ArrowLeft") to = buttons[at - 1];
  else if (event.key === "ArrowDown") to = buttons.slice(at + 1).find((b) => column(b) === column(from));
  else if (event.key === "ArrowUp") to = buttons.slice(0, at).reverse().find((b) => column(b) === column(from));
  else if (event.key === "Home") to = buttons[0];
  else if (event.key === "End") to = buttons[buttons.length - 1];
  else return;
  event.preventDefault();
  to?.focus();
}

export interface ResultsTableProps {
  result: QueryResult;
  /** Makes each node and edge cell a button that selects it (by its id), for example in the inspector. */
  onSelect?(id: string): void;
  /** Renders a cell's value, such as a vector or a decimal; undefined falls back to the built-in rendering. */
  formatCell?(value: unknown, column: string): ReactNode | undefined;
  /**
   * Leaves out of the table the columns whose name starts with `_`, such as the keys a query returns for a match.
   * The table only: Copy CSV, Copy JSON and the JSON tab keep them, and a result of only such columns shows empty rows.
   * Default false.
   */
  hideUnderscored?: boolean;
}

/** The result with its `_` columns left out, or as it is. */
function withoutUnderscored(result: QueryResult, hide: boolean): QueryResult {
  const keep = result.columns.map((column, i) => (column.startsWith("_") ? -1 : i)).filter((i) => i >= 0);
  if (!hide || keep.length === result.columns.length) return result;
  return { ...result, columns: keep.map((i) => result.columns[i]), rows: result.rows.map((row) => keep.map((i) => row[i])) };
}

/**
 * The result as a table: a mono header, label chips for nodes, the type for edges, the first 1,000 rows. Memoised, so
 * a parent's own state (Copied, a collapse) does not redraw the rows; that holds only while `onSelect` and
 * `formatCell` are stable (`useCallback`, or defined outside the component), as a new function redraws every row. The
 * node and edge buttons are one tab stop: the arrow keys, Home and End move between them.
 */
export const ResultsTable = memo(function ResultsTable({ result: given, onSelect, formatCell, hideUnderscored = false }: ResultsTableProps) {
  useAssignFrom(given);
  const result = useMemo(() => withoutUnderscored(given, hideUnderscored), [given, hideUnderscored]);
  const total = result.rows.length;
  const shown = total > ROW_LIMIT ? result.rows.slice(0, ROW_LIMIT) : result.rows;
  const table = useRef<HTMLTableElement>(null);
  // The first cell button is the table's tab stop; the arrow keys move it, without a render of the rows
  const cells = onSelect ? buttonCells(shown, result.columns, formatCell) : null;
  const first = cells?.first ?? null;
  const byId = useMemo(() => new Map(given.nodes.map((n) => [n.id, n])), [given.nodes]);
  const nodeOf = useCallback((id: string) => byId.get(id), [byId]);
  useLayoutEffect(() => {
    // A new result starts the stop on its first cell button: the arrows set tabIndex outside React, so React's own
    // value can be stale on a button it reuses
    cellButtons(table.current).forEach((b, i) => (b.tabIndex = i === 0 ? 0 : -1));
  }, [result]);
  const keysId = useId();
  return (
    <div className="gu-results-scroll">
      {first !== null ? (
        <span hidden id={keysId}>
          Arrow keys, Home and End move between the {cells?.nodes && cells.edges ? "nodes and relationships" : cells?.edges ? "relationships" : "nodes"}.
        </span>
      ) : null}
      <table
        className="gu-results-table"
        aria-label="Results"
        aria-describedby={first !== null ? keysId : undefined}
        ref={table}
        onKeyDown={moveStop}
        onFocus={takeStop}
      >
        <thead>
          <tr>
            {result.columns.map((column, i) => (
              <th key={i} scope="col" title={column}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, r) => (
            <tr key={r}>
              {result.columns.map((column, c) => (
                <Cell
                  key={c}
                  value={row[c]}
                  column={column}
                  onSelect={onSelect}
                  formatCell={formatCell}
                  stop={first !== null && first[0] === r && first[1] === c}
                  nodeOf={nodeOf}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {total > ROW_LIMIT ? <RowLimitLine total={total} /> : null}
    </div>
  );
});
