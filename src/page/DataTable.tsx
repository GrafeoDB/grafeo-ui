import { usePart, usePrimitive, type PrimitiveHandle } from "@ui-sdk/react/primitive";
import { useEffect, useMemo, useRef, useState, type Key, type ReactNode } from "react";
import { isDev } from "../dev.js";
import { tagText, tagTitle } from "../result/cells.js";
import { toJson } from "../result/json.js";
import { propertyText } from "../result/value-text.js";
import { StateNote } from "../StateNote.js";
import type { Refusal } from "../states.js";
import { rowStop } from "./row-stop.js";

export interface DataColumn<Row> {
  key: string;
  header: ReactNode;
  /** The column's name for assistive technology when `header` is empty, such as an actions column. Default: `key`. */
  label?: string;
  /** `end` right-aligns the column in tabular figures, for numbers, sizes and dates. */
  align?: "start" | "end";
  /** Draws the cell; without it the cell shows `row[key]` as text. */
  render?: (row: Row) => ReactNode;
}

export interface DataTableProps<Row> {
  /** The table's accessible name. */
  label: string;
  columns: DataColumn<Row>[];
  rows: Row[];
  /** Shown instead of the table when there are no rows. */
  empty?: string;
  /** The server refused the list: the refusal shows instead of rows or the empty text. */
  refused?: Refusal;
  rowKey?: (row: Row, index: number) => Key;
  /**
   * Rows open something: a click anywhere in the row opens it, and the row gets the hover mark. When the first column
   * shows its value as text (no `render`), that text becomes a button, which Enter and Space press. A first column with
   * `render` may hold controls of its own, which a button cannot: its rows open from a click only, and in development
   * a warning says so.
   */
  onRowClick?: (row: Row) => void;
  /** Marks rows, for example the token created just now. */
  isMarked?: (row: Row) => boolean;
  /**
   * Each column with a header sorts the rows by `row[key]` from a button in its header (`aria-sort`): ascending, then
   * descending. Empty values go last; numbers and bigints come before text and compare exactly by value, text by
   * `localeCompare`. Default false.
   */
  sortable?: boolean;
  /**
   * The row buttons are one Tab stop, which Up, Down, Home and End move, for a long list; give `rowKey`, so the stop
   * follows its row through a sort. Default false: each row button is a Tab stop.
   */
  oneTabStop?: boolean;
  /** Shows at most this many rows, after sorting; the app says how many there are. */
  rowLimit?: number;
}

type Sort = { key: string; dir: 1 | -1 };

const isEmpty = (v: unknown) => v === null || v === undefined;
const isNumber = (v: unknown): v is number | bigint => typeof v === "number" || typeof v === "bigint";

/** Two cells' order, ascending: numbers and bigints first and exactly (`<` compares a number and a bigint by value), then text. */
export function compareCells(a: unknown, b: unknown): number {
  if (isNumber(a) || isNumber(b)) {
    if (!isNumber(b)) return -1;
    if (!isNumber(a)) return 1;
    return a < b ? -1 : a > b ? 1 : 0;
  }
  return (typeof a === "string" ? a : propertyText(a)).localeCompare(typeof b === "string" ? b : propertyText(b));
}

/** `rows` sorted by `key`, empty values last in either direction; stable, so rows that tie keep their order. */
export function sortRows<Row>(rows: readonly Row[], { key, dir }: Sort): Row[] {
  const at = (row: Row) => (row as Record<string, unknown>)[key];
  return [...rows].sort((x, y) => {
    const [a, b] = [at(x), at(y)];
    if (isEmpty(a) || isEmpty(b)) return Number(isEmpty(a)) - Number(isEmpty(b));
    return dir * compareCells(a, b);
  });
}

/** A row button in the table's one Tab stop. */
function StopButton({ handle, value, onClick, children }: { handle: PrimitiveHandle<typeof rowStop>; value: string; onClick(): void; children: ReactNode }) {
  // The row's key on the button, for an app that brings focus back to a row
  const data: Record<string, string> = { "data-row": value };
  return usePart(handle, "row", { value }, { type: "button", className: "gu-data-table-open", onClick, children, ...data }, "button");
}

/** Controls in a cell that act on their own: a click on one is not a click on the row. */
const INTERACTIVE = "a[href], button, input, select, textarea, summary, label, [role='button'], [role='link']";

/** The default cell: the value as text, truncated with an ellipsis, the full value in `title`. */
function cellText(row: unknown, key: string): ReactNode {
  const value = (row as Record<string, unknown>)[key];
  if (value === null || value === undefined) return "";
  // A point as its text, a typed array (an engine vector) as a bracketed list; any other value as its own text, as before
  const text = tagText(value) ?? (ArrayBuffer.isView(value) && !(value instanceof DataView) ? toJson(value) : String(value));
  return (
    <span className="gu-data-table-text" title={tagTitle(value, text)}>
      {text}
    </span>
  );
}

/** A compact table for a page: mono headers, hairline rows, numbers right-aligned in tabular figures. */
export function DataTable<Row>({
  label, columns, rows: given, empty, refused, rowKey, onRowClick, isMarked, sortable = false, oneTabStop = false, rowLimit,
}: DataTableProps<Row>) {
  const [sort, setSort] = useState<Sort | null>(null);
  const stop = usePrimitive(rowStop, {});
  const sorted = useMemo(() => (sortable && sort ? sortRows(given, sort) : given), [given, sortable, sort]);
  const rows = rowLimit !== undefined && sorted.length > rowLimit ? sorted.slice(0, rowLimit) : sorted;
  // Only rows on screen have an action to reach: the empty text and a refusal do not warn
  const hasRows = !refused && rows.length > 0;
  const clickOnly = hasRows && onRowClick !== undefined && columns[0]?.render !== undefined;
  // Once per table, however often its rows come and go
  const warned = useRef(false);
  useEffect(() => {
    if (clickOnly && !warned.current && isDev()) {
      warned.current = true;
      console.warn(
        `DataTable "${label}": the row action has no keyboard path, because the first column has a render. ` +
          "Show the first column as text (no render) for a row button, or put a control in a cell.",
      );
    }
  }, [clickOnly, label]);
  if (refused) {
    return (
      <div className="gu-data-table-note">
        <StateNote kind={refused} />
      </div>
    );
  }
  if (rows.length === 0 && empty !== undefined) {
    return (
      <p className="gu-data-table-empty" role="status">
        {empty}
      </p>
    );
  }
  const align = (c: DataColumn<Row>) => (c.align === "end" ? "gu-data-table-end" : undefined);
  // The row's action for the keyboard and assistive technology: a button around the first cell's text
  const rowButton = onRowClick !== undefined && columns[0] !== undefined && columns[0].render === undefined;
  return (
    <table className={onRowClick ? "gu-data-table gu-data-table-links" : "gu-data-table"} aria-label={label}>
      <thead>
        <tr>
          {columns.map((c) => {
            const blank = c.header === "" || c.header === null || c.header === undefined || typeof c.header === "boolean";
            const by = sort?.key === c.key ? sort.dir : 0;
            return (
              <th key={c.key} scope="col" className={align(c)} aria-sort={sortable && by !== 0 ? (by === 1 ? "ascending" : "descending") : undefined}>
                {blank ? (
                  <span className="gu-sr-only">{c.label ?? c.key}</span>
                ) : sortable ? (
                  <button type="button" className="gu-data-table-sort" onClick={() => setSort({ key: c.key, dir: by === 1 ? -1 : 1 })}>
                    {c.header}
                    <span className="gu-data-table-arrow" aria-hidden="true">
                      {by === 1 ? "↑" : by === -1 ? "↓" : ""}
                    </span>
                  </button>
                ) : (
                  c.header
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr
            key={rowKey ? rowKey(row, i) : i}
            className={isMarked?.(row) ? "gu-data-table-marked" : undefined}
            onClick={
              onRowClick
                ? (e) => {
                    // A button or link in the row runs its own action; the row opens only from the rest of it
                    const control = (e.target as Element).closest(INTERACTIVE);
                    if (control === null || !e.currentTarget.contains(control)) onRowClick(row);
                  }
                : undefined
            }
          >
            {columns.map((c, at) => {
              const content = c.render ? c.render(row) : cellText(row, c.key);
              return (
                <td key={c.key} className={align(c)}>
                  {rowButton && at === 0 && oneTabStop ? (
                    <StopButton handle={stop} value={String(rowKey ? rowKey(row, i) : i)} onClick={() => onRowClick?.(row)}>
                      {content}
                    </StopButton>
                  ) : rowButton && at === 0 ? (
                    // A click on it is not the row's too: the row's handler skips clicks inside controls
                    <button type="button" className="gu-data-table-open" onClick={() => onRowClick?.(row)}>
                      {content}
                    </button>
                  ) : (
                    content
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
