import { Field as SdkField, FieldControl, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { cloneElement, useId, type ReactElement } from "react";

export interface FieldProps {
  /** The field's name, shown above the control and naming it. */
  label: string;
  /** A line under the control, read as part of its description. */
  hint?: string;
  /** What is wrong with the value: shown under the control, read first in its description, and marks it invalid. */
  error?: string;
  /**
   * One control. A native input, select or textarea is the field's control: the label names it and a click on it
   * focuses it. An `aria-describedby` of its own, such as a form's message about it, is kept: after the field's error
   * and before its hint. A component (the kit's `Select` without its own `label`, a `Checkbox`, one that passes its
   * props on to an input) is not wrapped in the label, so a click on the label text does not press a group's first
   * option: it gets the label as its `aria-labelledby` and the error and hint through its `aria-describedby`, and a UI
   * SDK control inside also joins the field (its invalid state). A `Choice` keeps the name it gives itself (its `label`).
   */
  children: ReactElement<{ id?: string; "aria-describedby"?: string; "aria-labelledby"?: string; "aria-invalid"?: boolean | "true" | "false" }>;
}

/** A labelled control with an optional hint and error, on UI SDK's field: the panels' and forms' field. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const labelId = `${id}-label`;
  const own = children.props["aria-describedby"];
  const native = typeof children.type === "string";
  // UI SDK reads a control's own description first and the field's hint after it; the error goes ahead of both, as
  // it always has, so it stays a plain element named in the control's own description
  const ahead = [error ? errorId : null, own ?? null].filter(Boolean).join(" ") || undefined;
  const control = native ? (
    <FieldControl id={children.props.id} render={cloneElement(children, { "aria-describedby": ahead })} />
  ) : (
    cloneElement(children, {
      "aria-describedby": [ahead, hint ? hintId : null].filter(Boolean).join(" ") || undefined,
      "aria-labelledby": children.props["aria-labelledby"] ?? labelId,
      ...(error ? { "aria-invalid": true } : {}),
    })
  );
  const row = (
    <>
      {native ? <FieldLabel>{label}</FieldLabel> : <span id={labelId}>{label}</span>}
      {control}
    </>
  );
  const notes = hint || error;
  return (
    // `invalid` false keeps the browser's own validation out of view: the app says what is wrong, through `error`
    <SdkField className={notes ? "gu-panel-field-group" : "gu-panel-field"} invalid={!!error}>
      {notes ? <div className="gu-panel-field">{row}</div> : row}
      {error ? (
        <p className="gu-props-error" id={errorId}>
          {error}
        </p>
      ) : null}
      {hint ? (
        native ? (
          <FieldDescription className="gu-panel-hint">{hint}</FieldDescription>
        ) : (
          <p className="gu-panel-hint" id={hintId}>
            {hint}
          </p>
        )
      ) : null}
    </SdkField>
  );
}
