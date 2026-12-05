import { useMemo } from "react";
import { toJson } from "../result/json.js";
import { ROW_LIMIT, RowLimitLine } from "./ResultsTable.js";

export interface JsonViewProps {
  /** The value to show, as indented JSON. */
  value: unknown;
  /**
   * The full row count when `value` holds only the first 1,000 rows: above the limit, a count line says how many
   * there are. JsonView does not cut `value` itself.
   */
  total?: number;
}

/** A value as indented JSON, in mono. With `total` above the row limit, a count line follows. */
export function JsonView({ value, total }: JsonViewProps) {
  const text = useMemo(() => toJson(value, 2), [value]);
  return (
    <div className="gu-results-scroll">
      <pre className="gu-results-pre">{text}</pre>
      {total !== undefined && total > ROW_LIMIT ? <RowLimitLine total={total} /> : null}
    </div>
  );
}
