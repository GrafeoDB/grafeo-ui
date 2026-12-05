import { cloneElement, useId, type ReactElement } from "react";

export interface FieldProps {
  /** The field's name, shown above the control and naming it. */
  label: string;
  /** A line under the control, read as part of its description. */
  hint?: string;
  /** What is wrong with the value: shown under the control, read first in its description, and marks it invalid. */
  error?: string;
  /**
   * One control: an input, a select or a textarea, which the label names and a click on it focuses. An `aria-describedby`
   * of its own, such as a form's message about it, is kept: after the field's error and before its hint. A component
   * is not wrapped in the label, so a click on the label text does not press a group's first option: it gets the label
   * as its `aria-labelledby` and the hint and error through its `aria-describedby`, so one that passes its props on to
   * an input is named and described as an input is. A `Choice` keeps the name it gives itself (its `label`).
   */
  children: ReactElement<{ "aria-describedby"?: string; "aria-labelledby"?: string; "aria-invalid"?: boolean | "true" | "false" }>;
}

/** A labelled control with an optional hint and error, wired to it by ids: the panels' field. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const own = children.props["aria-describedby"];
  const describedBy = [error ? errorId : null, own ?? null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;
  const native = typeof children.type === "string";
  const labelId = `${id}-label`;
  const control = cloneElement(children, {
    "aria-describedby": describedBy,
    ...(error ? { "aria-invalid": true } : {}),
    ...(native ? {} : { "aria-labelledby": children.props["aria-labelledby"] ?? labelId }),
  });
  const field = native ? (
    <label className="gu-panel-field">
      <span>{label}</span>
      {control}
    </label>
  ) : (
    <div className="gu-panel-field">
      <span id={labelId}>{label}</span>
      {control}
    </div>
  );
  if (!hint && !error) return field;
  return (
    <div className="gu-panel-field-group">
      {field}
      {error ? (
        <p className="gu-props-error" id={errorId}>
          {error}
        </p>
      ) : null}
      {hint ? (
        <p className="gu-panel-hint" id={hintId}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
