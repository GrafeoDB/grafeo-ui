import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button, Select } from "kosmeo-view/parts";
import { PointInput } from "../editing/PointInput.js";
import { NumberInput, TextInput } from "../page/Input.js";
import type { PointField } from "../result/point.js";
import { nameProblem, paramDraft, readParam, retypedParam, TIMESTAMP_EXAMPLE, type ParamDraft, type ParamType } from "./params.js";

export interface QueryParametersProps {
  /**
   * The parameters the rows start with, as grafeo 0.6.4's JSON params object (a saved query's): plain JSON plus its
   * tags, a whole number past 2^53 as a bigint. Read when the part mounts; give it a `key` to load others.
   */
  defaultValue?: Record<string, unknown>;
  /**
   * Every change, with the params object in the rows' order, as grafeo-server's HTTP `params` reads it: plain JSON plus
   * grafeo's tags (`$point`, `$timestamp_us`, `$float`, `$decimal`), a whole number past 2^53 as a bigint, so write it
   * with `paramsJson`. `null` while a row does not read; its message shows under it. An empty row is left out.
   */
  onChange(params: Record<string, unknown> | null): void;
}

interface Row extends ParamDraft {
  id: number;
  name: string;
}

interface Problem {
  name?: string;
  value?: string;
  /** The coordinate a point's refusal names. */
  field?: PointField;
}

const TYPE_OPTIONS: { value: ParamType; label: string }[] = [
  { value: "string", label: "string" },
  { value: "integer", label: "integer" },
  { value: "float", label: "float" },
  { value: "boolean", label: "boolean" },
  { value: "null", label: "null" },
  { value: "point", label: "point" },
  { value: "timestamp", label: "timestamp" },
  { value: "json", label: "JSON" },
];
const BOOLEAN_OPTIONS = [
  { value: "true", label: "true" },
  { value: "false", label: "false" },
];
const PLACEHOLDERS: Partial<Record<ParamType, string>> = { integer: "42", float: "1.5", timestamp: TIMESTAMP_EXAMPLE, json: "[1, 2]", null: "null" };
const SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const STEPS: Record<string, bigint> = { ArrowUp: 1n, ArrowDown: -1n, PageUp: 10n, PageDown: -10n };

/** A row added and left as it came: no name, an empty string. */
const blank = (row: Row) => row.name === "" && row.type === "string" && row.text === "";

function problemsOf(rows: Row[]): Map<number, Problem> {
  const taken = new Map<string, number>();
  for (const row of rows) if (!blank(row)) taken.set(row.name, (taken.get(row.name) ?? 0) + 1);
  const out = new Map<number, Problem>();
  for (const row of rows) {
    if (blank(row)) continue;
    const name = nameProblem(row.name, taken);
    const read = readParam(row);
    if (name || !read.ok) out.set(row.id, { name, ...(read.ok ? {} : { value: read.message, field: read.field }) });
  }
  return out;
}

/** The params object of rows that all read, else null. */
function paramsOf(rows: Row[]): Record<string, unknown> | null {
  if (problemsOf(rows).size > 0) return null;
  // fromEntries makes own properties, so a parameter named __proto__ stays a parameter
  return Object.fromEntries(rows.filter((row) => !blank(row)).map((row) => [row.name, (readParam(row) as { value: unknown }).value]));
}

/**
 * Query parameters as rows of `$name`, type and value: string, integer, float, boolean, null, point (a system and a
 * text field per coordinate), timestamp (ISO 8601) and JSON for the rest. Each row moves up or down or goes by its
 * buttons; a name that is empty, taken or no parameter name, and a value grafeo would not read, show their message on
 * the field.
 */
export function QueryParameters({ defaultValue, onChange }: QueryParametersProps) {
  const ids = useId();
  const root = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Row[]>(() =>
    Object.entries(defaultValue ?? {}).map(([name, value], id) => ({ id, name, ...paramDraft(value) })),
  );
  // Row ids stay stable while names are typed; new rows count on from the loaded ones
  const next = useRef(rows.length);
  const [status, setStatus] = useState("");
  // A selector to focus once the next render is on screen
  const [focus, setFocus] = useState<{ selector: string } | null>(null);
  useEffect(() => {
    if (focus) root.current?.querySelector<HTMLElement>(focus.selector)?.focus();
  }, [focus]);

  const bad = problemsOf(rows);
  const commit = (changed: Row[]) => {
    setRows(changed);
    onChange(paramsOf(changed));
  };
  const change = (id: number, patch: Partial<Row>) => commit(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const label = (row: Row, index: number) => (row.name ? `$${row.name}` : `parameter ${index + 1}`);

  function move(index: number, by: -1 | 1, button: "up" | "down") {
    const to = index + by;
    if (to < 0 || to >= rows.length) return;
    const changed = [...rows];
    const [row] = changed.splice(index, 1);
    changed.splice(to, 0, row);
    commit(changed);
    // React moves the row's element, which drops the focus in some browsers: put it back on the same button
    setFocus({ selector: `[data-param-row="${row.id}"] [data-param-move="${button}"]` });
    setStatus(`Moved ${label(row, index)} to ${to + 1} of ${rows.length}.`);
  }

  // Exact steps for a whole number, which NumberInput would round past 2^53
  function stepInteger(event: KeyboardEvent<HTMLInputElement>, row: Row) {
    const by = STEPS[event.key];
    const text = row.text.trim();
    if (by === undefined || event.altKey || event.ctrlKey || event.metaKey || !/^[+-]?\d+$/.test(text)) return;
    const n = BigInt(text);
    if (n >= -SAFE && n <= SAFE) return;
    event.preventDefault();
    change(row.id, { text: String(n + by) });
  }

  return (
    <div ref={root} className="gu-params" role="group" aria-label="Parameters">
      {rows.length > 0 ? (
        <div className="gu-params-head" aria-hidden="true">
          <span className="gu-eyebrow">Name</span>
          <span className="gu-eyebrow">Type</span>
          <span className="gu-eyebrow">Value</span>
        </div>
      ) : (
        <p className="gu-params-empty">No parameters.</p>
      )}
      {rows.length > 0 ? (
        <ol className="gu-params-rows">
          {rows.map((row, index) => {
            const shown = bad.get(row.id);
            const name = label(row, index);
            const nameError = `${ids}-name-${row.id}`;
            const valueError = `${ids}-value-${row.id}`;
            const invalid = shown?.value ? { "aria-invalid": true, "aria-describedby": valueError } : {};
            const valueProps = { className: "gu-params-value", "aria-label": `Value of ${name}`, ...invalid };
            return (
              <li className="gu-params-row" key={row.id} data-param-row={row.id}>
                <span className="gu-params-name">
                  <span className="gu-params-dollar" aria-hidden="true">
                    $
                  </span>
                  <TextInput
                    data-param-name={row.id}
                    aria-label={`Name of parameter ${index + 1}`}
                    aria-invalid={shown?.name ? true : undefined}
                    aria-describedby={shown?.name ? nameError : undefined}
                    autoComplete="off"
                    spellCheck={false}
                    value={row.name}
                    onChange={(value) => change(row.id, { name: value })}
                  />
                </span>
                <Select
                  className="gu-select-fill gu-params-type"
                  size="sm"
                  aria-label={`Type of ${name}`}
                  options={TYPE_OPTIONS}
                  value={row.type}
                  onChange={(type) => change(row.id, retypedParam(row, type as ParamType))}
                />
                {row.type === "point" ? (
                  <PointInput
                    label={(part) => `${part} of ${name}`}
                    value={row.point}
                    onChange={(point) => change(row.id, { point })}
                    invalid={shown?.value ? { field: shown.field, errorId: valueError } : undefined}
                  />
                ) : row.type === "boolean" ? (
                  <Select
                    className="gu-select-fill gu-params-value"
                    size="sm"
                    aria-label={`Value of ${name}`}
                    options={BOOLEAN_OPTIONS}
                    value={row.text === "true" ? "true" : "false"}
                    onChange={(text) => change(row.id, { text })}
                  />
                ) : row.type === "integer" || row.type === "float" ? (
                  <NumberInput
                    {...valueProps}
                    autoComplete="off"
                    placeholder={PLACEHOLDERS[row.type]}
                    value={row.text}
                    onChange={(text) => change(row.id, { text })}
                    onKeyDown={row.type === "integer" ? (event) => stepInteger(event, row) : undefined}
                  />
                ) : (
                  <TextInput
                    {...valueProps}
                    autoComplete="off"
                    spellCheck={row.type === "string" ? undefined : false}
                    disabled={row.type === "null"}
                    placeholder={PLACEHOLDERS[row.type]}
                    value={row.type === "null" ? "" : row.text}
                    onChange={(text) => change(row.id, { text })}
                  />
                )}
                <span className="gu-params-buttons">
                  <button
                    type="button"
                    className="gu-params-button"
                    data-param-move="up"
                    aria-label={`Move ${name} up`}
                    aria-disabled={index === 0 ? true : undefined}
                    onClick={() => move(index, -1, "up")}
                  >
                    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M4 10l4-4 4 4" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="gu-params-button"
                    data-param-move="down"
                    aria-label={`Move ${name} down`}
                    aria-disabled={index === rows.length - 1 ? true : undefined}
                    onClick={() => move(index, 1, "down")}
                  >
                    <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M4 6l4 4 4-4" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="gu-params-button"
                    aria-label={`Remove ${name}`}
                    onClick={() => {
                      commit(rows.filter((r) => r.id !== row.id));
                      setFocus({ selector: "[data-param-add]" });
                      setStatus(`Removed ${name}.`);
                    }}
                  >
                    ×
                  </button>
                </span>
                {shown?.name ? (
                  <p className="gu-params-error" id={nameError}>
                    {shown.name}
                  </p>
                ) : null}
                {shown?.value ? (
                  <p className="gu-params-error" id={valueError}>
                    {shown.value}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
      <Button
        size="sm"
        variant="ghost"
        className="gu-params-add"
        data-param-add=""
        onClick={() => {
          const id = next.current++;
          commit([...rows, { id, name: "", ...paramDraft("") }]);
          setFocus({ selector: `[data-param-name="${id}"]` });
        }}
      >
        Add parameter
      </Button>
      <p className="gu-sr-only" role="status">
        {status}
      </p>
    </div>
  );
}
