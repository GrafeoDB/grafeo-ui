import { useLayoutEffect, useRef, useState } from "react";
import { LANGUAGES, type LanguageId } from "../editor/language-modes.js";
import { DataTable, type DataColumn } from "../page/DataTable.js";
import { StateNote } from "../StateNote.js";

export interface CompareRow {
  language: LanguageId;
  rows: number | null;
  timeMs: number | null;
  error?: string;
  /** The query as it ran in this language; any row with one adds the Query column. */
  query?: string;
}

export interface CompareViewProps {
  rows: CompareRow[];
  running: boolean;
}

export const COMPARE_EMPTY_NOTE = "Pick a query to compare.";

const NAMES = new Map(LANGUAGES.map((l) => [l.id, l.name]));

/** The same query in each language: row count and time, with a text mark where a count differs from the first that ran. */
export function CompareView({ rows, running }: CompareViewProps) {
  const scroller = useRef<HTMLDivElement>(null);
  // A tab stop only while the table is wider than the region: then the keyboard needs it to scroll
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setOverflows(el.scrollWidth > el.clientWidth);
    measure();
    if (typeof ResizeObserver !== "function") return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [rows]);
  if (rows.length === 0) return running ? <StateNote kind="running" /> : <StateNote kind="note" message={COMPARE_EMPTY_NOTE} />;
  const first = rows.find((r) => r.rows !== null && !r.error)?.rows;
  const columns: DataColumn<CompareRow>[] = [
    { key: "language", header: "Language", render: (r) => NAMES.get(r.language) ?? r.language },
    { key: "rows", header: "Rows", align: "end", render: (r) => (r.rows === null ? "–" : r.rows.toLocaleString("en")) },
    { key: "timeMs", header: "Time", align: "end", render: (r) => (r.timeMs === null ? "–" : `${r.timeMs.toLocaleString("en")} ms`) },
    {
      key: "note",
      header: "Note",
      render: (r) =>
        r.error ? (
          <span className="gu-compare-error">{r.error}</span>
        ) : r.rows !== null && first !== undefined && r.rows !== first ? (
          <strong className="gu-compare-differs">Differs</strong>
        ) : null,
    },
    ...(rows.some((r) => r.query !== undefined)
      ? [{ key: "query", header: "Query", render: (r: CompareRow) => <code className="gu-compare-query">{r.query}</code> }]
      : []),
  ];
  return (
    <>
      {running ? <StateNote kind="running" /> : null}
      <div ref={scroller} className="gu-compare-scroll" role="region" aria-label="Results per language" tabIndex={overflows ? 0 : undefined}>
        <DataTable label="Compare" columns={columns} rows={rows} rowKey={(r) => r.language} />
      </div>
    </>
  );
}
