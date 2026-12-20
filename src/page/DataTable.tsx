import { useEffect, useRef, type Key, type ReactNode } from "react";
import { isDev } from "../dev.js";
import { tagText, tagTitle } from "../result/cells.js";
import { toJson } from "../result/json.js";
import { StateNote } from "../StateNote.js";
import type { Refusal } from "../states.js";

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
  label, columns, rows, empty, refused, rowKey, onRowClick, isMarked,
}: DataTableProps<Row>) {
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
          {columns.map((c) => (
            <th key={c.key} scope="col" className={align(c)}>
              {c.header === "" || c.header === null || c.header === undefined || typeof c.header === "boolean" ? (
                <span className="gu-sr-only">{c.label ?? c.key}</span>
              ) : (
                c.header
              )}
            </th>
          ))}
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
                  {rowButton && at === 0 ? (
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
