import {
  Checkbox as SdkCheckbox, CheckboxGroup as SdkCheckboxGroup, CheckboxIndicator,
} from "@ui-sdk/react/checkbox";
import { Field as SdkField, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import type { ComponentProps } from "react";

type BoxProps = Omit<ComponentProps<typeof SdkCheckbox>, "className" | "children">;

function Box(props: BoxProps) {
  return (
    <SdkCheckbox {...props} className="gu-checkbox">
      <CheckboxIndicator className="gu-checkbox-mark">
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      </CheckboxIndicator>
    </SdkCheckbox>
  );
}

/** The box with its text and hint beside it: a press on the text toggles the box, and the hint describes it. */
function Labelled({ label, hint, ...box }: BoxProps & { label: string; hint?: string }) {
  return (
    <SdkField className="gu-check">
      <Box {...box} />
      <span className="gu-check-text">
        <FieldLabel>{label}</FieldLabel>
        {hint ? <FieldDescription className="gu-panel-hint">{hint}</FieldDescription> : null}
      </span>
    </SdkField>
  );
}

export interface CheckboxProps {
  /** The text beside the box. Leave it out inside a `Field`, whose label names the box. */
  label?: string;
  /** A line under the text that describes the box (with `label` only). */
  hint?: string;
  checked: boolean;
  onChange(checked: boolean): void;
  /** The name it submits under while checked, with `value` ("on" by default). */
  name?: string;
  value?: string;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
}

/** One choice someone checks or unchecks; Space toggles it. */
export function Checkbox({ label, hint, checked, onChange, ...rest }: CheckboxProps) {
  const box = { ...rest, checked, onCheckedChange: (next: boolean | "indeterminate") => onChange(next === true) };
  return label ? <Labelled {...box} label={label} hint={hint} /> : <Box {...box} />;
}

export interface CheckboxGroupProps<T extends string> {
  /** The group's accessible name. Leave it out inside a `FieldSet`, whose legend names it. */
  label?: string;
  options: { value: T; label: string; hint?: string }[];
  /** The checked options, in the order the options come. */
  value: T[];
  onChange(value: T[]): void;
  /** The name every checked option submits its value under. */
  name?: string;
  disabled?: boolean;
  "aria-describedby"?: string;
}

/** Several choices that make one value: a list of the checked options' values. */
export function CheckboxGroup<T extends string>({ label, options, value, onChange, ...rest }: CheckboxGroupProps<T>) {
  return (
    <SdkCheckboxGroup {...rest} className="gu-check-group" aria-label={label} value={value} onValueChange={(next) => onChange(next as T[])}>
      {options.map((o) => (
        <Labelled key={o.value} value={o.value} label={o.label} hint={o.hint} />
      ))}
    </SdkCheckboxGroup>
  );
}
