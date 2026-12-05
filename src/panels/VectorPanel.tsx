import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import type { EditOutcome } from "../editing/types.js";
import { parseInput } from "../editing/values.js";
import { Button } from "../page/Button.js";
import { DataTable, type DataColumn } from "../page/DataTable.js";
import { StateNote } from "../StateNote.js";
import { Field } from "../page/Field.js";
import { Choice } from "./Choice.js";

export type SearchMode = "vector" | "text" | "hybrid";
export type IndexKind = "vector" | "text";

export interface VectorIndex {
  name: string;
  label: string;
  key: string;
  kind: IndexKind;
  dims?: number;
}

export interface SearchInput {
  mode: SearchMode;
  label: string;
  /** Set in text and hybrid mode. */
  textKey?: string;
  /** Set in vector and hybrid mode. */
  vectorKey?: string;
  query: string;
  k: number;
}

export interface SearchHit {
  id: string;
  name: string;
  /** A distance in vector mode, a score otherwise. */
  score: number;
}

export interface CreateIndexInput {
  label: string;
  key: string;
  kind: IndexKind;
  /** Vector indexes only. */
  dims?: number;
  metric?: string;
  /** Left out for full precision. */
  quantization?: string;
}

export interface VectorPanelProps {
  indexes: VectorIndex[];
  onCreateIndex(input: CreateIndexInput): Promise<EditOutcome>;
  onSearch(input: SearchInput): Promise<SearchHit[]>;
  /** Adds View in graph under the results, with the ids of every hit. */
  onViewInGraph?(ids: string[]): void;
}

const MODES: { id: SearchMode; name: string }[] = [
  { id: "vector", name: "Vector" },
  { id: "text", name: "Text" },
  { id: "hybrid", name: "Hybrid" },
];

const METRICS = [
  { id: "cosine", name: "cosine" },
  { id: "euclidean", name: "euclidean" },
  { id: "dot_product", name: "dot product" },
  { id: "manhattan", name: "manhattan" },
];

const QUANTIZATIONS = [
  { id: "none", name: "none (full precision)" },
  { id: "scalar", name: "scalar" },
  { id: "binary", name: "binary" },
  { id: "product", name: "product" },
];

const K_PROBLEM = "Pick 1 to 100 results.";
const KEY_PROBLEM = "A label and a key are needed.";
const DIMS_PROBLEM = "Dimensions must be a whole number above 0.";

type SearchField = "label" | "query" | "k";
type IndexField = "label" | "key" | "dims";

/** Search by vector, text or both, and create the indexes the search runs on. */
export function VectorPanel({ indexes, onCreateIndex, onSearch, onViewInGraph }: VectorPanelProps) {
  const ids = useId();

  const [mode, setMode] = useState<SearchMode>("vector");
  const [labelPick, setLabelPick] = useState("");
  const [textPick, setTextPick] = useState("");
  const [vectorPick, setVectorPick] = useState("");
  const [query, setQuery] = useState("");
  const [k, setK] = useState("10");
  const [problem, setProblem] = useState<{ field: SearchField; message: string } | null>(null);
  const [hits, setHits] = useState<{ rows: SearchHit[]; mode: SearchMode } | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchFailure, setSearchFailure] = useState<string | null>(null);

  const [label, setLabel] = useState("");
  const [key, setKey] = useState("");
  const [kind, setKind] = useState<IndexKind>("vector");
  const [dims, setDims] = useState("");
  const [metric, setMetric] = useState("cosine");
  const [quantization, setQuantization] = useState("none");
  const [indexProblem, setIndexProblem] = useState<{ field: IndexField; message: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [ran, setRan] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  // A pick that is no longer offered falls back to the first option
  const labels = [...new Set(indexes.map((i) => i.label))];
  const chosenLabel = labels.includes(labelPick) ? labelPick : (labels[0] ?? "");
  const keysOf = (of: IndexKind) => indexes.filter((i) => i.label === chosenLabel && i.kind === of).map((i) => i.key);
  const textKeys = keysOf("text");
  const vectorKeys = keysOf("vector");
  const textKey = textKeys.includes(textPick) ? textPick : textKeys[0];
  const vectorKey = vectorKeys.includes(vectorPick) ? vectorPick : vectorKeys[0];

  const wrongSearch = (field: SearchField, message: string) => setProblem({ field, message });
  const wrongIndex = (field: IndexField, message: string) => setIndexProblem({ field, message });
  // Focus once the field has its aria-invalid and aria-describedby, so it is announced with its message
  useLayoutEffect(() => {
    if (problem) document.getElementById(`${ids}-${problem.field}`)?.focus();
  }, [problem, ids]);
  useLayoutEffect(() => {
    if (indexProblem) document.getElementById(`${ids}-index-${indexProblem.field}`)?.focus();
  }, [indexProblem, ids]);
  const searchError = `${ids}-search-error`;
  const indexError = `${ids}-index-error`;
  const invalid = (field: SearchField) => (problem?.field === field ? { "aria-invalid": true, "aria-describedby": searchError } : {});
  const indexInvalid = (field: IndexField) => (indexProblem?.field === field ? { "aria-invalid": true, "aria-describedby": indexError } : {});

  // The search whose outcome may still show: a mode change drops the one in flight
  const latest = useRef(0);

  function changeMode(next: SearchMode) {
    latest.current++;
    setMode(next);
    setProblem(null);
    setHits(null);
    setSearchFailure(null);
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    if (searching) return;
    const needsVector = mode !== "text";
    const needsText = mode !== "vector";
    if (needsVector && vectorKey === undefined) return wrongSearch("label", `${chosenLabel} has no vector index. Create one below.`);
    if (needsText && textKey === undefined) return wrongSearch("label", `${chosenLabel} has no text index. Create one below.`);
    // In the fields' order, so focus goes to the first one that needs a change
    if (query.trim() === "") return wrongSearch("query", "Type a query.");
    if (mode === "vector") {
      const parsed = parseInput(query, "vector");
      if (!parsed.ok) return wrongSearch("query", parsed.message);
    }
    const count = Number(k);
    if (k.trim() === "" || !Number.isInteger(count) || count < 1 || count > 100) return wrongSearch("k", K_PROBLEM);
    setProblem(null);
    setSearching(true);
    setSearchFailure(null);
    const input: SearchInput = {
      mode,
      label: chosenLabel,
      ...(needsText ? { textKey } : {}),
      ...(needsVector ? { vectorKey } : {}),
      query,
      k: count,
    };
    const ticket = ++latest.current;
    try {
      const rows = await onSearch(input);
      if (ticket === latest.current) setHits({ rows, mode });
    } catch (error) {
      if (ticket === latest.current) {
        setHits(null);
        setSearchFailure(error instanceof Error ? error.message : String(error));
      }
    }
    setSearching(false);
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    if (creating) return;
    if (label.trim() === "") return wrongIndex("label", KEY_PROBLEM);
    if (key.trim() === "") return wrongIndex("key", KEY_PROBLEM);
    // Empty dimensions come from the data; text a number field cannot read also reads "", but flags badInput
    const unreadable = (document.getElementById(`${ids}-index-dims`) as HTMLInputElement | null)?.validity.badInput;
    const size = dims.trim() === "" ? undefined : Number(dims);
    if (kind === "vector" && (unreadable || (size !== undefined && (!Number.isInteger(size) || size < 1)))) {
      return wrongIndex("dims", DIMS_PROBLEM);
    }
    setIndexProblem(null);
    setCreating(true);
    setRan(null);
    setFailure(null);
    const input: CreateIndexInput =
      kind === "vector"
        ? { label: label.trim(), key: key.trim(), kind, ...(size === undefined ? {} : { dims: size }), metric, ...(quantization === "none" ? {} : { quantization }) }
        : { label: label.trim(), key: key.trim(), kind };
    let outcome: EditOutcome;
    try {
      outcome = await onCreateIndex(input);
    } catch (error) {
      outcome = { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
    setCreating(false);
    if (outcome.ok) setRan(outcome.statement);
    else setFailure(outcome.message);
  }

  const columns: DataColumn<SearchHit>[] = [
    { key: "name", header: "Name" },
    { key: "id", header: "Id" },
    { key: "score", header: hits?.mode === "vector" ? "Distance" : "Score", align: "end", render: (h) => h.score.toFixed(4) },
  ];

  return (
    <section className="gu-panel" aria-label="Vector search">
      <form className="gu-panel-form" noValidate onSubmit={(e) => void search(e)}>
        <Choice<SearchMode> label="Search mode" value={mode} options={MODES} onChange={changeMode} />
        <Field label="Label">
          <select
            className="gu-input"
            id={`${ids}-label`}
            value={chosenLabel}
            disabled={labels.length === 0}
            onChange={(e) => setLabelPick(e.target.value)}
            {...invalid("label")}
          >
            {labels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </Field>
        {mode !== "text" ? (
          <Field label="Vector property">
            <select className="gu-input" value={vectorKey ?? ""} disabled={vectorKeys.length === 0} onChange={(e) => setVectorPick(e.target.value)}>
              {vectorKeys.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        {mode !== "vector" ? (
          <Field label="Text property">
            <select className="gu-input" value={textKey ?? ""} disabled={textKeys.length === 0} onChange={(e) => setTextPick(e.target.value)}>
              {textKeys.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <Field label="Query">
          <input
            className="gu-input gu-panel-mono"
            id={`${ids}-query`}
            autoComplete="off"
            spellCheck={false}
            placeholder={mode === "vector" ? "[0.1, 0.2, 0.3]" : "Words to look for"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            {...invalid("query")}
          />
        </Field>
        <Field label="Results">
          <input
            className="gu-input gu-panel-number"
            id={`${ids}-k`}
            type="number"
            min={1}
            max={100}
            value={k}
            onChange={(e) => setK(e.target.value)}
            {...invalid("k")}
          />
        </Field>
        {problem ? (
          <p className="gu-props-error" id={searchError}>
            {problem.message}
          </p>
        ) : null}
        <div className="gu-panel-actions">
          <Button type="submit" size="sm" variant="primary" disabled={searching || indexes.length === 0}>
            {searching ? "Searching…" : "Search"}
          </Button>
        </div>
      </form>
      {indexes.length === 0 ? <StateNote kind="note" message="No indexes yet. Create one below." /> : null}
      {searchFailure !== null ? <StateNote kind="error" message={searchFailure} /> : null}
      {hits !== null ? (
        <>
          {hits.rows.length === 0 ? (
            <StateNote kind="note" message="No matches." />
          ) : (
            <DataTable label="Search results" columns={columns} rows={hits.rows} rowKey={(h) => h.id} />
          )}
          {onViewInGraph && hits.rows.length > 0 ? (
            <div className="gu-panel-actions">
              <Button size="sm" onClick={() => onViewInGraph(hits.rows.map((h) => h.id))}>
                View in graph
              </Button>
            </div>
          ) : null}
        </>
      ) : null}

      <h4 className="gu-eyebrow">New index</h4>
      <form className="gu-panel-form" noValidate onSubmit={(e) => void create(e)}>
        {/* Not "Label" as in the search form: a list of the page's fields tells them apart */}
        <Field label="Index label">
          <input
            className="gu-input"
            id={`${ids}-index-label`}
            autoComplete="off"
            spellCheck={false}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            {...indexInvalid("label")}
          />
        </Field>
        <Field label="Key">
          <input
            className="gu-input"
            id={`${ids}-index-key`}
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            {...indexInvalid("key")}
          />
        </Field>
        <Field label="Kind">
          <select className="gu-input" value={kind} onChange={(e) => setKind(e.target.value as IndexKind)}>
            <option value="vector">vector</option>
            <option value="text">text</option>
          </select>
        </Field>
        {kind === "vector" ? (
          <>
            <Field label="Dimensions" hint="Leave empty to take it from the data.">
              <input
                className="gu-input gu-panel-number"
                id={`${ids}-index-dims`}
                type="number"
                min={1}
                step={1}
                value={dims}
                onChange={(e) => setDims(e.target.value)}
                {...indexInvalid("dims")}
              />
            </Field>
            <Field label="Metric">
              <select className="gu-input" value={metric} onChange={(e) => setMetric(e.target.value)}>
                {METRICS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Quantization">
              <select className="gu-input" value={quantization} onChange={(e) => setQuantization(e.target.value)}>
                {QUANTIZATIONS.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name}
                  </option>
                ))}
              </select>
            </Field>
          </>
        ) : null}
        {indexProblem ? (
          <p className="gu-props-error" id={indexError}>
            {indexProblem.message}
          </p>
        ) : null}
        <div className="gu-panel-actions">
          <Button type="submit" size="sm" disabled={creating}>
            Create index
          </Button>
        </div>
      </form>
      {failure !== null ? <StateNote kind="error" message={failure} /> : null}
      {/* Mounted from the start: a live region born with its text can go unannounced */}
      <p className="gu-panel-ran" role="status">
        {ran !== null ? `Ran: ${ran}` : null}
      </p>
    </section>
  );
}
