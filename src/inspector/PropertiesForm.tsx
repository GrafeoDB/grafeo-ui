import { useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import type { EdgePatch, EditOutcome, NodePatch, PropertyDraft, PropertyType } from "../editing/types.js";
import { isFormDate, parseInput, valueText, valueType } from "../editing/values.js";
import { Button, Select } from "kosmeo-view/parts";
import { toJson } from "../result/json.js";
import { EMPTY_POINT, pointDraft, readPointDraft, type PointDraft, type PointField } from "../result/point.js";
import { PointInput } from "../editing/PointInput.js";
import { TextInput } from "../page/Input.js";
import { StateNote } from "../StateNote.js";
import { LabelChip } from "./LabelChip.js";

interface FormProps {
  /** The level of the Labels and Properties headings. */
  heading: "h3" | "h4" | "h5" | "h6";
  /** The node's labels; leave out for an edge, which has none to edit. */
  labels?: string[];
  /** The rows the form starts with: the stored properties, or for a new node the keys to fill in. */
  properties: Record<string, unknown>;
  /** Also called by Save when nothing changed (edit mode). */
  onCancel(): void;
  /** Focus the first field once the form is on screen (for a form opened from elsewhere, such as a menu). */
  autoFocus?: boolean;
  /**
   * Fields of the app's own, inside the form before the labels (a new relationship's type): Enter in them submits the
   * form, and `autoFocus` starts there.
   */
  children?: ReactNode;
  /** The form element. */
  ref?: Ref<HTMLFormElement>;
  /**
   * The types a row can take, in the type list's order. Default: string, number, boolean, null, list, vector and
   * date. With `"point"`, a stored point loads as a point row and a row can be typed as one; without it a point is a
   * read-only map row.
   */
  types?: PropertyType[];
}

export type PropertiesFormProps = FormProps &
  (
    | {
        /** "edit" (the default): changes to stored labels and properties, saved as a patch. */
        mode?: "edit";
        /**
         * Runs the write with only what changed (`labels` only when they changed). On a failed outcome the form stays
         * open and shows the message; on success the caller usually closes or remounts it (kept, it can save again).
         */
        onSave(patch: NodePatch): Promise<EditOutcome>;
      }
    | {
        /**
         * "create": a new node or edge. The given keys have no Remove, and one left empty is not sent (a shortcut row,
         * such as name); Save always submits.
         */
        mode: "create";
        /**
         * Runs the create with the labels and every property row (map values left out). On a failed outcome the form
         * stays open and shows the message; on success the caller usually closes or remounts it (kept, it can save again).
         */
        onSubmit(labels: string[], properties: PropertyDraft[]): Promise<EditOutcome>;
      }
  );

const TYPES: PropertyType[] = ["string", "number", "boolean", "null", "list", "vector", "date"];
const BOOLEAN_OPTIONS = [
  { value: "true", label: "true" },
  { value: "false", label: "false" },
];
const PLACEHOLDERS: Partial<Record<PropertyType, string>> = { list: '["a", "b"]', vector: "[0.1, 0.2]", date: "YYYY-MM-DD" };

interface Row extends PropertyDraft {
  id: number;
  touched: boolean;
  /** The row as loaded; absent for an added row. */
  original?: PropertyDraft;
  /** A map value: the form cannot write it, so the row is read-only and only Remove applies. */
  map?: boolean;
  /** A point row's system and coordinates as typed; `raw` is the point's tag as JSON once it reads as one. */
  point?: PointDraft;
}

/** A plain object that is not a form date, decimal or vector: no PropertyType holds it. */
function isMap(value: unknown): boolean {
  return (
    typeof value === "object" && value !== null && !Array.isArray(value) && !ArrayBuffer.isView(value) && !isFormDate(value) && !("$decimal" in value)
  );
}

function loadRow([key, value]: [string, unknown], id: number, points: boolean): Row {
  // A point is a map unless the form offers points
  const point = points ? pointDraft(value) : undefined;
  if (point) {
    const draft: PropertyDraft = { key, raw: valueText(value), type: "point" };
    return { id, ...draft, touched: false, original: draft, point };
  }
  const draft: PropertyDraft = isMap(value)
    ? { key, raw: toJson(value), type: "string" }
    : { key, raw: valueText(value), type: valueType(value) };
  return { id, ...draft, touched: false, original: draft, map: isMap(value) };
}

/** A point row's raw text: the tag as JSON when the draft reads as a point, else empty. */
function pointRaw(point: PointDraft): string {
  const read = readPointDraft(point);
  return read.ok ? JSON.stringify(read.value) : "";
}

/** A loaded row as it was loaded. */
const unchanged = (r: Row) => !!r.original && r.original.key === r.key.trim() && r.original.raw === r.raw && r.original.type === r.type;

/** Only what changed: added or changed rows to set, removed or renamed loaded keys to remove. */
function patchOf(rows: Row[], loaded: string[]): EdgePatch {
  const set = rows
    .filter((r) => !r.map && !unchanged(r))
    .map(({ key, raw, type }) => ({ key: key.trim(), raw, type }));
  const remove = loaded.filter(
    (k) => !rows.some((r) => r.original?.key === k && r.key.trim() === k) && !set.some((s) => s.key === k),
  );
  return { set, remove };
}

/** The text a row keeps on a type change: a boolean, null or point has no text of its own to carry into another type. */
function retyped(row: PropertyDraft, type: PropertyType): string {
  if (type === "null" || type === "point") return "";
  if (type === "boolean") return row.raw === "true" ? "true" : "false";
  return row.type === "boolean" || row.type === "null" || row.type === "point" ? "" : row.raw;
}

interface Problem {
  key?: string;
  value?: string;
  /** The coordinate a point's refusal names. */
  field?: PointField;
}

function problems(rows: Row[], create: boolean): Map<number, Problem> {
  // Every row with a repeated key is marked, so the row being edited shows it, not only the later one
  const count = new Map<string, number>();
  for (const row of rows) count.set(row.key.trim(), (count.get(row.key.trim()) ?? 0) + 1);
  const out = new Map<number, Problem>();
  for (const row of rows) {
    const key = row.key.trim();
    const keyError = key === "" ? "A key is needed." : (count.get(key) ?? 0) > 1 ? "This key is already used." : undefined;
    // An edit never sends an unchanged stored value, so one the form cannot read back (a bigint past a number's range) is not checked
    const parsed: { ok: true } | { ok: false; message: string; field?: PointField } =
      !create && unchanged(row) ? { ok: true }
      : row.type === "point" ? readPointDraft(row.point ?? EMPTY_POINT)
      : parseInput(row.raw, row.type);
    const valueError = parsed.ok ? undefined : parsed.message;
    const field = parsed.ok ? undefined : parsed.field;
    if (keyError || valueError) out.set(row.id, { key: keyError, value: valueError, ...(field ? { field } : {}) });
  }
  return out;
}

const FIRST_FIELD = 'input:not([disabled]):not([readonly]), [role="combobox"]:not([disabled])';

/** Focus a form's first field, or its first button when it has none (an edge without properties). */
export function focusFirstField(form: Element) {
  (form.querySelector<HTMLElement>(FIRST_FIELD) ?? form.querySelector<HTMLElement>("button"))?.focus();
}

/**
 * The form for a node's or an edge's labels (nodes only) and properties: label chips, one row per property, Add
 * property, Save and Cancel. It edits stored values (`mode` "edit") or fills in a new node or edge ("create").
 */
export function PropertiesForm(props: PropertiesFormProps) {
  const { heading: Heading, labels: initialLabels, properties, onCancel, autoFocus = false, children, ref, types = TYPES } = props;
  const typeOptions = types.map((type) => ({ value: type, label: type }));
  const create = props.mode === "create";
  const ids = useId();
  const form = useRef<HTMLFormElement>(null);
  // The form element is attached before this runs
  useImperativeHandle(ref, () => form.current!, []);
  const [labels, setLabels] = useState(initialLabels ?? []);
  const [newLabel, setNewLabel] = useState("");
  const [rows, setRows] = useState<Row[]>(() => Object.entries(properties).map((entry, id) => loadRow(entry, id, types.includes("point"))));
  // The keys as loaded: a refresh while the form is open must not turn a new property into a removal
  const [loaded] = useState(() => Object.keys(properties));
  // Row ids stay stable while keys are typed; new rows count on from the loaded ones
  const next = useRef(rows.length);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // A selector to focus once the next render is on screen
  const [focus, setFocus] = useState<{ selector: string } | null>(autoFocus ? { selector: FIRST_FIELD } : null);
  useEffect(() => {
    if (!focus || !form.current) return;
    if (focus.selector === FIRST_FIELD) focusFirstField(form.current);
    else form.current.querySelector<HTMLElement>(focus.selector)?.focus();
  }, [focus]);

  const bad = problems(rows, create);
  const change = (id: number, patch: Partial<Row>) =>
    setRows((all) => all.map((row) => (row.id === id ? { ...row, ...patch, touched: true } : row)));

  function addLabel() {
    const label = newLabel.trim();
    if (label && !labels.includes(label)) setLabels([...labels, label]);
    setNewLabel("");
  }

  async function save() {
    if (busy) return;
    if (bad.size > 0) {
      setTried(true);
      // The first bad field of a row the user changed, else the first bad field
      const mine = rows.some((r) => r.touched && bad.has(r.id));
      setFocus({ selector: mine ? '[data-touched] [aria-invalid="true"]' : '[aria-invalid="true"]' });
      return;
    }
    const pending = newLabel.trim();
    const all = pending && !labels.includes(pending) ? [...labels, pending] : labels;
    let write: () => Promise<EditOutcome>;
    if (props.mode === "create") {
      // A given key left empty (and still a string) is a shortcut row the user did not fill
      const drafts = rows
        .filter((r) => !r.map && !(r.original && r.type === "string" && r.raw === ""))
        .map(({ key, raw, type }) => ({ key: key.trim(), raw, type }));
      const { onSubmit } = props;
      write = () => onSubmit(all, drafts);
    } else {
      const relabelled = !!initialLabels && (all.length !== initialLabels.length || all.some((l, i) => l !== initialLabels[i]));
      const patch: NodePatch = { ...(relabelled ? { labels: all } : {}), ...patchOf(rows, loaded) };
      if (!relabelled && patch.set.length === 0 && patch.remove.length === 0) {
        onCancel();
        return;
      }
      const { onSave } = props;
      write = () => onSave(patch);
    }
    setBusy(true);
    setFailure(null);
    let outcome: EditOutcome;
    try {
      outcome = await write();
    } catch (error) {
      outcome = { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
    // On success the caller usually closes the form; one kept on screen can save again
    if (!outcome.ok) setFailure(outcome.message);
    setBusy(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    // An Escape an open select took (marked handled) closes only its list
    if (event.key === "Escape" && !event.defaultPrevented) {
      // Escape cancels the form only, not a drawer the Inspector sits in; during a write it waits for the outcome
      event.preventDefault();
      event.stopPropagation();
      if (!busy) onCancel();
    }
  }

  return (
    <form
      ref={form}
      className="gu-props-form"
      noValidate
      onKeyDown={onKeyDown}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {children}
      {initialLabels ? (
        <>
          <Heading className="gu-eyebrow">Labels</Heading>
          <div className="gu-inspector-labels">
            {labels.map((label, index) => (
              <span className="gu-props-label" key={`${index}:${label}`}>
                <LabelChip label={label} />
                {/* A node keeps at least one label */}
                {labels.length > 1 ? (
                  <button
                    type="button"
                    className="gu-props-remove"
                    aria-label={`Remove ${label}`}
                    onClick={() => {
                      setLabels(labels.filter((_, i) => i !== index));
                      setFocus({ selector: "[data-add-label]" });
                    }}
                  >
                    ×
                  </button>
                ) : null}
              </span>
            ))}
            <TextInput
              className="gu-props-add-label"
              data-add-label=""
              aria-label="Add label"
              placeholder="Add label"
              value={newLabel}
              onChange={setNewLabel}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                addLabel();
              }}
            />
          </div>
        </>
      ) : null}
      <Heading className="gu-eyebrow">Properties</Heading>
      <div className="gu-props-rows">
        {rows.map((row) => {
          const shown = tried || row.touched ? bad.get(row.id) : undefined;
          const key = row.key.trim();
          const name = key || "new property";
          const keyError = `${ids}-key-${row.id}`;
          const valueError = `${ids}-value-${row.id}`;
          return (
            <div className="gu-props-row" key={row.id} data-touched={row.touched ? "" : undefined}>
              <TextInput
                data-row-key={row.id}
                aria-label="Key"
                aria-invalid={shown?.key ? true : undefined}
                aria-describedby={shown?.key ? keyError : undefined}
                readOnly={row.map || (create && !!row.original)}
                value={row.key}
                onChange={(key) => change(row.id, { key })}
              />
              {row.map ? (
                <span className="gu-props-map">map</span>
              ) : (
                <Select
                  className="gu-select-fill gu-props-type"
                  size="sm"
                  aria-label={`Type of ${name}`}
                  // A loaded type the app does not offer still shows as the row's own
                  options={types.includes(row.type) ? typeOptions : [...typeOptions, { value: row.type, label: row.type }]}
                  value={row.type}
                  onChange={(next) => {
                    const type = next as PropertyType;
                    change(row.id, { type, raw: retyped(row, type), point: type === "point" ? EMPTY_POINT : undefined });
                  }}
                />
              )}
              {/* A new node's given keys stay; only rows added here can go */}
              {create && row.original ? null : (
                <button
                  type="button"
                  className="gu-props-remove"
                  aria-label={`Remove ${name}`}
                  onClick={() => {
                    setRows(rows.filter((r) => r.id !== row.id));
                    setFocus({ selector: "[data-add-property]" });
                  }}
                >
                  ×
                </button>
              )}
              {row.type === "point" ? (
                <PointInput
                  label={(part) => `${part} of ${name}`}
                  value={row.point ?? EMPTY_POINT}
                  onChange={(point) => change(row.id, { point, raw: pointRaw(point) })}
                  invalid={shown?.value ? { field: shown.field, errorId: valueError } : undefined}
                />
              ) : row.type === "boolean" ? (
                <Select
                  className="gu-select-fill gu-props-value"
                  aria-label={`Value of ${name}`}
                  options={BOOLEAN_OPTIONS}
                  value={row.raw === "true" ? "true" : "false"}
                  onChange={(raw) => change(row.id, { raw })}
                />
              ) : (
                <TextInput
                  className="gu-props-value"
                  aria-label={`Value of ${name}`}
                  aria-invalid={shown?.value ? true : undefined}
                  aria-describedby={shown?.value ? valueError : undefined}
                  readOnly={row.map}
                  disabled={row.type === "null"}
                  placeholder={row.type === "null" ? "null" : PLACEHOLDERS[row.type]}
                  inputMode={row.type === "number" ? "decimal" : undefined}
                  value={row.type === "null" ? "" : row.raw}
                  onChange={(raw) => change(row.id, { raw })}
                />
              )}
              {shown?.key ? (
                <p className="gu-props-error" id={keyError}>
                  {shown.key}
                </p>
              ) : null}
              {shown?.value ? (
                <p className="gu-props-error" id={valueError}>
                  {shown.value}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <Button
        size="sm"
        variant="ghost"
        className="gu-props-add"
        data-add-property=""
        onClick={() => {
          const id = next.current++;
          setRows([...rows, { id, key: "", raw: "", type: "string", touched: false }]);
          setFocus({ selector: `[data-row-key="${id}"]` });
        }}
      >
        Add property
      </Button>
      {failure !== null ? <StateNote kind="error" message={failure} /> : null}
      <div className="gu-props-actions">
        <Button type="submit" variant="primary" disabled={busy}>
          Save
        </Button>
        <Button onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
