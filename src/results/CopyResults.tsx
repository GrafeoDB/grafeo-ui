import { useEffect, useRef, useState } from "react";
import { Button } from "../page/Button.js";
import { toCsv } from "../result/csv.js";
import { toJson } from "../result/json.js";
import type { QueryResult } from "../result/types.js";

export interface CopyResultsProps {
  result: QueryResult;
  /**
   * The value Copy JSON copies. Default: the result's columns and every row. An app whose JSON view shows the rows as
   * its server sent them passes that value, so the copy matches what the view shows.
   */
  json?: unknown;
  /** A refused request has nothing to copy. */
  disabled?: boolean;
}

type Format = "csv" | "json";

/**
 * Copy CSV and Copy JSON: every row, not only the drawn ones. A button says Copied or Copy failed for 2 s, and a
 * polite live region says the same, also for a second copy within those 2 s. The results panel holds one in its
 * header; an app shows its own where the panel is hidden (the main area showing the table).
 *
 * The rows are written out on the click, on the main thread: about 20 ms for 10,000 rows and 190 ms for 100,000,
 * before the clipboard takes them.
 */
export function CopyResults({ result, json, disabled = false }: CopyResultsProps) {
  // seq tells two copies apart, so the second one is announced too
  const [done, setDone] = useState<{ format: Format; ok: boolean; seq: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async (format: Format) => {
    let ok = true;
    try {
      const text = format === "csv" ? toCsv(result.columns, result.rows) : toJson(json !== undefined ? json : { columns: result.columns, rows: result.rows }, 2);
      // An insecure origin has no navigator.clipboard: that throws here too, and says Copy failed
      await navigator.clipboard.writeText(text);
    } catch {
      ok = false;
    }
    setDone((before) => ({ format, ok, seq: (before?.seq ?? 0) + 1 }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDone(null), 2000);
  };

  // Every label the button can show sits in the same grid cell, the unseen ones hidden: the button is as wide as the
  // longest, so the swap never moves its neighbour
  const label = (format: Format, idle: string) => {
    const shown = done?.format === format ? (done.ok ? "Copied" : "Copy failed") : idle;
    return (
      <span className="gu-results-copy-labels">
        {[idle, "Copied", "Copy failed"].map((text) => (
          <span key={text} aria-hidden={text === shown ? undefined : true}>
            {text}
          </span>
        ))}
      </span>
    );
  };
  return (
    <div className="gu-results-copy" role="group" aria-label="Copy results">
      <Button size="sm" disabled={disabled} onClick={() => void copy("csv")}>
        {label("csv", "Copy CSV")}
      </Button>
      <Button size="sm" disabled={disabled} onClick={() => void copy("json")}>
        {label("json", "Copy JSON")}
      </Button>
      <span className="gu-sr-only" aria-live="polite">
        {done ? <span key={done.seq}>{done.ok ? `Copied as ${done.format.toUpperCase()}` : "Copy failed"}</span> : null}
      </span>
    </div>
  );
}
