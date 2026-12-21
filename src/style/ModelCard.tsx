import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import type { EditOutcome, ModelEditing, PropertyType } from "../editing/types.js";
import { parseInput } from "../editing/values.js";
import { Button, Select } from "kosmeo-view/parts";
import { ConfirmDialog } from "../page/ConfirmDialog.js";
import { TextInput } from "../page/Input.js";
import { PointInput } from "../editing/PointInput.js";
import { EMPTY_POINT, readPointDraft, type PointDraft, type PointField } from "../result/point.js";
import { StateNote } from "../StateNote.js";

export interface ModelCardProperty {
  key: string;
  /** The types seen in the sample. */
  types: PropertyType[];
  /** How many of the `count` elements have this property. */
  filled: number;
}

export interface ModelCardConstraint {
  name: string;
  property: string;
  kind: "unique" | "required";
}

export interface ModelCardProps {
  /** A node label or a relationship type. */
  kind: "label" | "type";
  name: string;
  /** How many nodes or relationships there are. */
  count: number;
  properties: ModelCardProperty[];
  /** Each index with the property it covers. */
  indexes: { name: string; property: string }[];
  /** Each constraint with the property it covers and what it asks of it. */
  constraints: ModelCardConstraint[];
  /** Runs the writes. Without it the card is read-only. */
  editing?: ModelEditing;
  /** Every outcome of a write, also a failed one. */
  onEdited?(outcome: EditOutcome): void;
  /** The labels or types of the same kind; Rename refuses these. */
  existingNames?: string[];
  /** Adds Close to the card's header. */
  onClose?(): void;
  /**
   * The types Fill and Add property offer, in the type list's order. Default: string, number, boolean, null, list,
   * vector and date. With `"point"`, a point is typed as a system and its coordinates and written as its tag.
   */
  types?: PropertyType[];
}

const TYPES: PropertyType[] = ["string", "number", "boolean", "null", "list", "vector", "date"];
const BOOLEAN_OPTIONS = [
  { value: "true", label: "true" },
  { value: "false", label: "false" },
];

type Open = { form: "rename" } | { form: "fill"; key: string } | { form: "renameKey"; key: string } | { form: "add" } | null;
type Ask =
  | { ask: "remove"; key: string }
  | { ask: "drop"; key: string; index: string }
  | { ask: "unconstrain"; constraint: ModelCardConstraint }
  | { ask: "delete" }
  | null;

const CONSTRAINT_KINDS = ["unique", "required"] as const;
const KEY_NEEDED = "A key is needed.";
const KEY_USED = "That key is already used.";

/**
 * A label's or relationship type's model: properties with types and fill, indexes and constraints; writes when
 * `editing` is given. Each optional `ModelEditing` method (rename or add a property, indexes and constraints on a
 * label) adds its controls only when present.
 */
export function ModelCard({
  kind, name, count, properties, indexes, constraints, editing, onEdited, existingNames, onClose, types = TYPES,
}: ModelCardProps) {
  const typeOptions = types.map((t) => ({ value: t, label: t }));
  const ids = useId();
  const [open, setOpen] = useState<Open>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [value, setValue] = useState("");
  // The key of the Add property form; its value and type are `value` and `type`
  const [newKey, setNewKey] = useState("");
  const [type, setType] = useState<PropertyType>("string");
  // A point's system and coordinates as typed, while the type is point
  const [point, setPoint] = useState<PointDraft>(EMPTY_POINT);
  const [problem, setProblem] = useState<string | null>(null);
  // The coordinate the problem is about, for a point
  const [problemField, setProblemField] = useState<PointField | undefined>(undefined);
  const [ran, setRan] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  // The label or type a write runs for: the card is busy only while it shows that one
  const [busyOn, setBusyOn] = useState<string | null>(null);
  // The card's heading: focus goes there after a write removed or disabled the control that started it
  const heading = useRef<HTMLHeadingElement>(null);
  // The button that opened a form and the card it opened on, so closing the form hands focus back to it
  const back = useRef<{ to: HTMLElement | null; on: string } | null>(null);
  const wasOpen = useRef(false);
  // Another label or type starts clean: no open form, confirm, statement or error of the last one
  const [shown, setShown] = useState(`${kind}:${name}`);
  const busy = busyOn === shown;
  useEffect(() => {
    // A form closed by another label's card does not hand focus to the last card's button
    if (wasOpen.current && !open && back.current?.on === shown) back.current.to?.focus();
    wasOpen.current = open !== null;
  }, [open, shown]);

  if (shown !== `${kind}:${name}`) {
    setShown(`${kind}:${name}`);
    setOpen(null);
    setAsk(null);
    setValue("");
    setNewKey("");
    setProblem(null);
    setRan(null);
    setFailure(null);
  }
  // The card a running write must still be on to show its result
  const current = useRef(shown);
  useLayoutEffect(() => {
    current.current = shown;
  });

  const noun = kind === "label" ? "node" : "relationship";
  const plural = (n: number) => `${n.toLocaleString("en")} ${noun}${n === 1 ? "" : "s"}`;
  // "13 Person nodes", "1 KNOWS relationship"
  const counted = (n: number) => `${n.toLocaleString("en")} ${name} ${noun}${n === 1 ? "" : "s"}`;

  function close() {
    setOpen(null);
    setProblem(null);
    setProblemField(undefined);
  }

  function show(form: Open, opener: HTMLElement, text = "", as: PropertyType = "string") {
    back.current = { to: opener, on: shown };
    setOpen(form);
    setValue(text);
    setNewKey("");
    chooseType(as, text);
    setProblem(null);
    setProblemField(undefined);
  }

  /** A boolean is picked from true and false, so its value starts as one of them, never empty; a point starts empty. */
  function chooseType(as: PropertyType, current = value) {
    setType(as);
    if (as === "boolean" && current !== "true") setValue("false");
    if (as === "point") setPoint(EMPTY_POINT);
  }

  async function run(write: () => Promise<EditOutcome>): Promise<boolean> {
    const startedOn = shown;
    setBusyOn(startedOn);
    setFailure(null);
    setRan(null);
    let outcome: EditOutcome;
    try {
      outcome = await write();
    } catch (error) {
      outcome = { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
    setBusyOn((on) => (on === startedOn ? null : on));
    onEdited?.(outcome);
    // A write started for another label or type: its statement or error is not this card's
    if (current.current !== startedOn) return false;
    if (outcome.ok) setRan(outcome.statement);
    else setFailure(outcome.message);
    return outcome.ok;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!editing || busy || !open) return;
    if (open.form === "rename") {
      const next = value.trim();
      if (next === name) return close();
      if (next === "") return setProblem("A name is needed.");
      if (existingNames?.includes(next)) return setProblem("That name is already used.");
      if (await run(() => editing.rename(kind, name, next))) close();
      return;
    }
    const taken = (key: string) => properties.some((p) => p.key === key);
    if (open.form === "renameKey") {
      const { key } = open;
      const next = value.trim();
      if (next === key) return close();
      if (next === "") return setProblem(KEY_NEEDED);
      if (taken(next)) return setProblem(KEY_USED);
      // The renamed key's row, and the button that opened the form, go away
      if (await run(() => editing.renameProperty!(kind, name, key, next))) closeTo(heading.current);
      return;
    }
    const key = open.form === "add" ? newKey.trim() : open.key;
    if (open.form === "add") {
      if (key === "") return setProblem(KEY_NEEDED);
      if (taken(key)) return setProblem(KEY_USED);
    }
    let raw = type === "null" ? "" : value;
    if (type === "point") {
      const read = readPointDraft(point);
      if (!read.ok) {
        setProblem(read.message);
        setProblemField(read.field);
        // The coordinate at fault, already on screen, takes focus as the form marks it
        event.currentTarget.querySelector<HTMLElement>(`[data-coordinate="${read.field}"]`)?.focus();
        return;
      }
      raw = JSON.stringify(read.value);
    } else {
      const parsed = parseInput(value, type);
      if (!parsed.ok) return setProblem(parsed.message);
    }
    const write = open.form === "add" ? editing.addProperty! : editing.fillProperty;
    // A filled key has nothing left to fill, so its Fill button is disabled next
    if (!(await run(() => write(kind, name, key, raw, type)))) return;
    if (open.form === "fill") closeTo(heading.current);
    else close();
  }

  function closeTo(target: HTMLElement | null) {
    if (back.current) back.current.to = target;
    close();
  }

  function onKeyDown(event: KeyboardEvent) {
    // An Escape an open select took (marked handled) closes only its list
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }

  // Set by confirm and read by the dialog as it closes; Cancel and Escape hand focus back to the opener
  const confirmed = useRef(false);
  async function confirm() {
    const pending = ask;
    confirmed.current = true;
    setAsk(null);
    if (!editing || !pending) return;
    await run(() =>
      pending.ask === "delete"
        ? editing.deleteAll(kind, name)
        : pending.ask === "drop"
          ? editing.dropIndex!(kind, name, pending.index)
          : pending.ask === "unconstrain"
            ? editing.dropConstraint!(kind, name, pending.constraint.name)
            : editing.removeProperty(kind, name, pending.key),
    );
  }

  const indexOf = (key: string) => (kind === "label" ? indexes.find((i) => i.property === key) : undefined);
  const constraintOf = (key: string, what: ModelCardConstraint["kind"]) =>
    constraints.find((c) => c.property === key && c.kind === what);
  // In the Add property form a key problem marks the key field, any other the value field
  const keyProblem = problem === KEY_NEEDED || problem === KEY_USED;
  const field = (label: string, focus = true, invalid = problem !== null) => ({
    "aria-label": label,
    "aria-invalid": invalid ? true : undefined,
    "aria-describedby": invalid ? error : undefined,
    autoFocus: focus,
    autoComplete: "off",
    spellCheck: false,
  });
  // The value and its type, for Fill (`<key>`) and Add property ("new property")
  const valueFields = (valueLabel: string, typeLabel: string, pointLabel: (part: string) => string, focus: boolean, placeholder?: string) => (
    <div className="gu-model-fill">
      {type === "point" ? (
        <PointInput
          label={pointLabel}
          value={point}
          onChange={setPoint}
          invalid={problem !== null && !keyProblem ? { field: problemField, errorId: error } : undefined}
          autoFocus={focus}
        />
      ) : type === "boolean" ? (
        <Select
          className="gu-select-fill"
          aria-label={valueLabel}
          autoFocus={focus}
          options={BOOLEAN_OPTIONS}
          value={value === "true" ? "true" : "false"}
          onChange={setValue}
        />
      ) : (
        <TextInput
          {...field(valueLabel, focus && type !== "null", problem !== null && !keyProblem)}
          spellCheck={undefined}
          placeholder={type === "null" ? undefined : placeholder}
          disabled={type === "null"}
          value={type === "null" ? "" : value}
          onChange={setValue}
        />
      )}
      {/* A null value has no text to type: focus starts on its type */}
      <Select
        className="gu-select-fill"
        aria-label={typeLabel}
        autoFocus={focus && type === "null"}
        options={types.includes(type) ? typeOptions : [...typeOptions, { value: type, label: type }]}
        value={type}
        onChange={(next) => {
          // Nothing typed for a point carries into another type
          if (type === "point") setValue("");
          chooseType(next as PropertyType, type === "point" ? "" : value);
        }}
      />
    </div>
  );
  const error = `${ids}-error`;
  const form = (fields: ReactNode, submitLabel: string) => (
    <form className="gu-model-form" noValidate onSubmit={(e) => void submit(e)} onKeyDown={onKeyDown}>
      {fields}
      {problem ? (
        <p className="gu-props-error" id={error}>
          {problem}
        </p>
      ) : null}
      <div className="gu-model-actions">
        <Button type="submit" variant="primary" size="sm" disabled={busy}>
          {submitLabel}
        </Button>
        <Button size="sm" onClick={close}>
          Cancel
        </Button>
      </div>
    </form>
  );

  return (
    <section className="gu-model" aria-label={`${name} model`}>
      <header className="gu-model-head">
        <h3 ref={heading} className="gu-model-name" title={name} tabIndex={-1}>
          {name}
        </h3>
        <span className="gu-model-count">{plural(count)}</span>
        {editing ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            hidden={open?.form === "rename"}
            onClick={(e) => show({ form: "rename" }, e.currentTarget, name)}
          >
            Rename
          </Button>
        ) : null}
        {onClose ? (
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        ) : null}
      </header>
      {open?.form === "rename"
        ? form(
            <TextInput {...field(`New name for ${name}`)} value={value} onChange={setValue} />,
            "Rename",
          )
        : null}

      <h4 className="gu-eyebrow">Properties</h4>
      {properties.length === 0 ? (
        <p className="gu-model-empty">No properties yet.</p>
      ) : (
        <ul className="gu-model-rows" role="list">
          {properties.map((p) => (
            <li className="gu-model-row" key={p.key}>
              <span className="gu-model-key" title={p.key}>
                {p.key}
              </span>
              <span className="gu-model-meta">
                {indexOf(p.key) ? <span className="gu-model-badge">index</span> : null}
                {CONSTRAINT_KINDS.map((what) =>
                  constraintOf(p.key, what) ? (
                    <span className="gu-model-badge" key={what}>
                      {what}
                    </span>
                  ) : null,
                )}
                <span className="gu-model-types">{p.types.join(", ")}</span>
              </span>
              <span className="gu-model-filled">
                {p.filled.toLocaleString("en")} of {count.toLocaleString("en")}
              </span>
              {editing ? (
                <span className="gu-model-row-actions">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Fill property ${p.key}`}
                    disabled={busy || p.filled >= count}
                    onClick={(e) => show({ form: "fill", key: p.key }, e.currentTarget, "", p.types.find((t) => types.includes(t)) ?? "string")}
                  >
                    Fill
                  </Button>
                  {editing.renameProperty ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Rename property ${p.key}`}
                      disabled={busy}
                      onClick={(e) => show({ form: "renameKey", key: p.key }, e.currentTarget, p.key)}
                    >
                      Rename
                    </Button>
                  ) : null}
                  {kind === "label" && !indexOf(p.key) && editing.createIndex ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Index property ${p.key}`}
                      disabled={busy}
                      onClick={() => void run(() => editing.createIndex!(kind, name, p.key))}
                    >
                      Index
                    </Button>
                  ) : null}
                  {kind === "label" && indexOf(p.key) && editing.dropIndex ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Drop index on property ${p.key}`}
                      disabled={busy}
                      onClick={() => setAsk({ ask: "drop", key: p.key, index: indexOf(p.key)!.name })}
                    >
                      Drop index
                    </Button>
                  ) : null}
                  {kind === "label"
                    ? CONSTRAINT_KINDS.map((what) => {
                        const set = constraintOf(p.key, what);
                        const named = what === "unique" ? "Unique" : "Required";
                        if (set && editing.dropConstraint) {
                          return (
                            <Button
                              key={what}
                              size="sm"
                              variant="ghost"
                              aria-label={`Drop ${what} constraint on property ${p.key}`}
                              disabled={busy}
                              onClick={() => setAsk({ ask: "unconstrain", constraint: set })}
                            >
                              {`Drop ${what}`}
                            </Button>
                          );
                        }
                        if (!set && editing.createConstraint) {
                          return (
                            <Button
                              key={what}
                              size="sm"
                              variant="ghost"
                              aria-label={`${named} property ${p.key}`}
                              disabled={busy}
                              onClick={() => void run(() => editing.createConstraint!(kind, name, p.key, what))}
                            >
                              {named}
                            </Button>
                          );
                        }
                        return null;
                      })
                    : null}
                  <button
                    type="button"
                    className="gu-props-remove"
                    aria-label={`Remove property ${p.key}`}
                    disabled={busy}
                    onClick={() => setAsk({ ask: "remove", key: p.key })}
                  >
                    ×
                  </button>
                </span>
              ) : null}
              {open?.form === "fill" && open.key === p.key
                ? form(valueFields(`Value for ${p.key}`, `Type for ${p.key}`, (part) => `${part} for ${p.key}`, true), "Fill")
                : null}
              {open?.form === "renameKey" && open.key === p.key
                ? form(
                    <TextInput {...field(`New name for ${p.key}`)} value={value} onChange={setValue} />,
                    "Rename key",
                  )
                : null}
            </li>
          ))}
        </ul>
      )}
      {editing?.addProperty ? (
        // Hidden, not unmounted, while its form is open: closing the form hands focus back to it
        <div className="gu-model-add" hidden={open?.form === "add"}>
          <Button size="sm" variant="ghost" disabled={busy} onClick={(e) => show({ form: "add" }, e.currentTarget)}>
            Add property
          </Button>
        </div>
      ) : null}
      {open?.form === "add"
        ? form(
            <>
              <TextInput {...field("New property key", true, keyProblem)} placeholder="Key" value={newKey} onChange={setNewKey} />
              {valueFields("New property value", "New property type", (part) => `New property ${part.toLowerCase()}`, false, "Value")}
            </>,
            "Add",
          )
        : null}

      {indexes.length > 0 ? (
        <>
          <h4 className="gu-eyebrow">Indexes</h4>
          <ul className="gu-model-list" role="list">
            {indexes.map((i) => (
              <li key={i.name}>{i.name}</li>
            ))}
          </ul>
        </>
      ) : null}
      {constraints.length > 0 ? (
        <>
          <h4 className="gu-eyebrow">Constraints</h4>
          <ul className="gu-model-list" role="list">
            {constraints.map((c) => (
              <li key={c.name}>{c.name}</li>
            ))}
          </ul>
        </>
      ) : null}

      {editing ? (
        <div className="gu-model-danger">
          <Button size="sm" variant="danger" disabled={busy} onClick={() => setAsk({ ask: "delete" })}>
            {`Delete all ${name}`}
          </Button>
        </div>
      ) : null}
      {failure !== null ? <StateNote kind="error" message={failure} /> : null}
      {/* Mounted from the start: a live region born with its text can go unannounced */}
      <p className="gu-model-ran" role="status">
        {ran !== null ? `Ran: ${ran}` : null}
      </p>

      <ConfirmDialog
        open={ask !== null}
        danger
        title={
          ask?.ask === "remove"
            ? `Remove ${ask.key} from ${counted(properties.find((p) => p.key === ask.key)?.filled ?? 0)}?`
            : ask?.ask === "drop"
              ? `Drop the index on ${ask.key}?`
              : ask?.ask === "unconstrain"
                ? `Drop the ${ask.constraint.kind} constraint on ${ask.constraint.property}?`
                : `Delete all ${counted(count)}?`
        }
        body={
          ask?.ask === "remove"
            ? "The property is removed from each of them. This cannot be undone."
            : ask?.ask === "drop"
              ? "Queries on this property may get slower. The index can be created again."
              : ask?.ask === "unconstrain"
                ? ask.constraint.kind === "unique"
                  ? "Two nodes may then share a value here. The constraint can be created again."
                  : "Nodes without this property are then allowed. The constraint can be created again."
                : "They are deleted for good. This cannot be undone."
        }
        confirmLabel={
          ask?.ask === "remove"
            ? `Remove ${ask.key}`
            : ask?.ask === "drop"
              ? "Drop index"
              : ask?.ask === "unconstrain"
                ? "Drop constraint"
                : "Delete all"
        }
        // A confirmed write removes or disables the button that asked (opener disabled while busy, a removed row)
        finalFocus={() => (confirmed.current ? heading.current : null)}
        onConfirm={() => void confirm()}
        onCancel={() => {
          confirmed.current = false;
          setAsk(null);
        }}
      />
    </section>
  );
}
