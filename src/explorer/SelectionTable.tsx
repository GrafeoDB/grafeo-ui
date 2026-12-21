import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button, isEditableTarget, useOptionalCategories } from "kosmeo-view/parts";
import { DataTable, type DataColumn } from "../page/DataTable.js";
import { TextInput } from "../page/Input.js";
import { tagText, tagTitle } from "../result/cells.js";
import { toCsv } from "../result/csv.js";
import { displayName } from "../result/display.js";
import type { QueryResult } from "../result/types.js";
import { propertyText } from "../result/value-text.js";
import { ROW_LIMIT, RowLimitLine } from "../results/ResultsTable.js";
import { NO_EDGES_NOTE, NO_MATCH_NOTE, NO_NODES_NOTE, NO_SELECTION_TABLE_NOTE } from "../states.js";
import { EXPANDING_REASON } from "./SelectionBar.js";
import type { Selection, WorkingSet } from "./useWorkingSet.js";

export interface SelectionTableProps {
  workingSet: WorkingSet;
  /** Shows Query, as in the bar. */
  onQuerySelection?(selection: Selection): void;
  /** Leaves out the property columns whose key starts with `_`, as `ResultsTable`'s `hideUnderscored`. Default false. */
  hideUnderscored?: boolean;
}

type Tab = "nodes" | "edges";
type Row = Record<string, unknown> & { id: string; text: string };

/** A property's column key: prefixed, so a property named `labels` or `type` keeps clear of the fixed columns. */
const prop = (key: string) => `p:${key}`;

/** The rows of one tab, in the selection's order, their property keys in first-seen order and the CSV's head. */
function tableOf(items: { id: string; fixed: [string, string][]; properties: Record<string, unknown> }[], hideUnderscored: boolean) {
  const keys = [...new Set(items.flatMap((item) => Object.keys(item.properties)))].filter((key) => !(hideUnderscored && key.startsWith("_")));
  const rows = items.map((item): Row => {
    const row: Row = { id: item.id, text: "" };
    for (const [key, value] of item.fixed) row[key] = value;
    for (const key of keys) row[prop(key)] = item.properties[key];
    row.text = [...item.fixed.map(([, v]) => v), ...keys.map((key) => (key in item.properties ? propertyText(item.properties[key]) : ""))].join(" ").toLowerCase();
    return row;
  });
  return { keys, rows };
}

function ValueCell({ value }: { value: unknown }) {
  if (value === undefined) return null;
  const text = propertyText(value);
  return (
    <span className="gu-data-table-text" title={tagTitle(value, text)}>
      {text}
    </span>
  );
}

/** A cell's value in the CSV: a point, a temporal value or a decimal as the text its cell shows, bytes as their base64. */
function csvValue(value: unknown): unknown {
  const text = tagText(value);
  return text === undefined ? value : tagTitle(value, text);
}

/** Starts a download of `text` as a file, through a Blob and an `<a download>`. */
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * The selection as a table, for the app to place (an `InspectorTab`, a sidebar section, a phone tab): Nodes and
 * Relationships tabs, sortable, with a filter, Download CSV, Keep only, Remove, Expand and Query. A row's button opens
 * its item in the Inspector (`open`); the row buttons are one Tab stop.
 */
export function SelectionTable({ workingSet: ws, onQuerySelection, hideUnderscored = false }: SelectionTableProps) {
  const caption = useOptionalCategories()?.caption ?? displayName;
  const [tab, setTab] = useState<Tab>("nodes");
  const [filter, setFilter] = useState("");
  const { nodes: nodeIds, edges: edgeIds } = ws.selection;
  const shown: QueryResult | null = ws.result;
  const tables = useMemo(() => {
    const nodes = new Map(shown?.nodes.map((n) => [n.id, n]));
    const edges = new Map(shown?.edges.map((e) => [e.id, e]));
    const name = (id: string) => {
      const n = nodes.get(id);
      return n ? caption(n) : id;
    };
    const nodeItems = nodeIds.flatMap((id) => {
      const n = nodes.get(id);
      return n ? [{ id, fixed: [["caption", caption(n)], ["labels", n.labels.join(", ")]] as [string, string][], properties: n.properties }] : [];
    });
    const edgeItems = edgeIds.flatMap((id) => {
      const e = edges.get(id);
      return e ? [{ id, fixed: [["type", e.type], ["from", name(e.source)], ["to", name(e.target)]] as [string, string][], properties: e.properties }] : [];
    });
    return { nodes: tableOf(nodeItems, hideUnderscored), edges: tableOf(edgeItems, hideUnderscored) };
  }, [shown, nodeIds, edgeIds, caption, hideUnderscored]);
  const fixed: Record<Tab, [string, string][]> = {
    nodes: [["caption", "Name"], ["labels", "Labels"]],
    edges: [["type", "Type"], ["from", "From"], ["to", "To"]],
  };
  const needle = filter.trim().toLowerCase();
  const filtered = (t: Tab) => (needle === "" ? tables[t].rows : tables[t].rows.filter((row) => row.text.includes(needle)));
  const columnsOf = (t: Tab): DataColumn<Row>[] => [
    ...fixed[t].map(([key, header]) => ({ key, header })),
    ...tables[t].keys.map((key) => ({ key: prop(key), header: key, render: (row: Row) => <ValueCell value={row[prop(key)]} /> })),
  ];
  const root = useRef<HTMLDivElement>(null);
  const emptyRef = useRef<HTMLParagraphElement>(null);
  // Focus to bring back after a render: a row (Back in the Inspector) or the empty note (Escape)
  const refocus = useRef<{ row: string } | "empty" | null>(null);
  const request = ws.focusRequest;
  // Back from an item: its tab comes forward in this render, and focus goes to its row once drawn
  const [seen, setSeen] = useState(request);
  if (request !== seen) {
    setSeen(request);
    if (request?.target === "row" && request.id !== undefined) setTab(edgeIds.includes(request.id) ? "edges" : "nodes");
  }
  useEffect(() => {
    const back = ws.claimFocus("row");
    if (back?.id !== undefined) refocus.current = { row: back.id };
  }, [ws, request]);
  useEffect(() => {
    const wanted = refocus.current;
    if (wanted === null) return;
    refocus.current = null;
    if (wanted === "empty") return emptyRef.current?.focus();
    // The tab shown in this render: UI SDK may hide the other panel only after this effect
    const panel = root.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
    // The row that opened the item, or the table's Tab stop when that row has gone
    const row = [...(panel?.querySelectorAll<HTMLElement>("[data-row]") ?? [])].find((el) => el.dataset.row === wanted.row);
    (row ?? panel?.querySelector<HTMLElement>('[data-row][tabindex="0"]') ?? panel?.querySelector<HTMLElement>("[data-row]"))?.focus();
  });
  const count = nodeIds.length;
  const onKeyDown = (event: KeyboardEvent) => {
    // Escape in the filter field is the field's (a search field clears itself)
    if (event.key !== "Escape" || event.defaultPrevented || !ws.hasSelection || isEditableTarget(event.target)) return;
    event.preventDefault();
    refocus.current = "empty";
    ws.clear();
  };
  if (nodeIds.length === 0 && edgeIds.length === 0) {
    return (
      <p ref={emptyRef} className="gu-selection-empty" tabIndex={-1}>
        {NO_SELECTION_TABLE_NOTE}
      </p>
    );
  }
  const csv = () => {
    const rows = filtered(tab);
    const head = [...fixed[tab].map(([, header]) => header), ...tables[tab].keys];
    const keys = [...fixed[tab].map(([key]) => key), ...tables[tab].keys.map(prop)];
    download(tab === "nodes" ? "selection-nodes.csv" : "selection-relationships.csv", toCsv(head, rows.map((row) => keys.map((key) => csvValue(row[key])))));
  };
  const panel = (t: Tab) => {
    const rows = filtered(t);
    return (
      <>
        <div className="gu-selection-rows" data-tab={t}>
          <DataTable<Row>
            label={t === "nodes" ? "Selected nodes" : "Selected relationships"}
            columns={columnsOf(t)}
            rows={rows}
            rowKey={(row) => row.id}
            onRowClick={(row) => ws.open(row.id)}
            empty={needle !== "" ? NO_MATCH_NOTE : t === "nodes" ? NO_NODES_NOTE : NO_EDGES_NOTE}
            sortable
            oneTabStop
            rowLimit={ROW_LIMIT}
          />
        </div>
        {rows.length > ROW_LIMIT ? <RowLimitLine total={rows.length} /> : null}
      </>
    );
  };
  return (
    <div ref={root} className="gu-selection-table" onKeyDown={onKeyDown}>
      <Tabs className="gu-selection-tabbed" value={tab} onValueChange={(next) => next !== null && setTab(next as Tab)}>
        {/* The tabs, the actions and the filter share one line where they fit, so the rows get the height */}
        <div className="gu-selection-head">
          <TabsList className="gu-selection-tabs" aria-label="Selection">
            <TabsTab value="nodes">Nodes ({tables.nodes.rows.length.toLocaleString("en")})</TabsTab>
            <TabsTab value="edges">Relationships ({tables.edges.rows.length.toLocaleString("en")})</TabsTab>
          </TabsList>
          <div className="gu-selection-actions" role="group" aria-label="Selection actions">
            <Button size="sm" variant="ghost" onClick={csv}>
              Download CSV
            </Button>
            {count > 0 ? (
              <>
                <Button size="sm" variant="ghost" onClick={() => ws.keepOnly(nodeIds)}>
                  Keep only {count.toLocaleString("en")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => ws.remove(nodeIds)}>
                  Remove {count.toLocaleString("en")}
                </Button>
                {ws.canExpand ? (
                  <Button size="sm" variant="ghost" disabled={ws.pending} disabledReason={EXPANDING_REASON} onClick={() => void ws.expand(nodeIds)}>
                    Expand {count.toLocaleString("en")}
                  </Button>
                ) : null}
              </>
            ) : null}
            {onQuerySelection ? (
              <Button size="sm" variant="ghost" onClick={() => onQuerySelection({ nodes: nodeIds, edges: edgeIds })}>
                Query
              </Button>
            ) : null}
          </div>
          <TextInput
            className="gu-selection-filter gu-input-sm"
            type="search"
            aria-label="Filter rows"
            placeholder="Filter rows"
            value={filter}
            onChange={setFilter}
          />
        </div>
        <TabsPanel value="nodes">{panel("nodes")}</TabsPanel>
        <TabsPanel value="edges">{panel("edges")}</TabsPanel>
      </Tabs>
    </div>
  );
}
