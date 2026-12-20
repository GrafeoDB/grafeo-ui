import { stepBy, stepFromKey, formatNumber } from "@ui-sdk/core/number";
import { Input } from "@ui-sdk/react/input";
import type { ComponentProps } from "react";

type NativeInput = Omit<ComponentProps<"input">, "value" | "defaultValue" | "onChange" | "type" | "children">;

export interface TextInputProps extends NativeInput {
  value: string;
  onChange(value: string): void;
  type?: "text" | "search" | "email" | "url" | "tel" | "password";
}

/** A one-line text field, with the native attributes (`name`, `pattern`, `maxLength`, `autoComplete` and the rest). */
export function TextInput({ value, onChange, type = "text", className, ...rest }: TextInputProps) {
  return (
    <Input
      {...rest}
      type={type}
      className={className ? `gu-input ${className}` : "gu-input"}
      value={value}
      onValueChange={(next) => onChange(next)}
    />
  );
}

export interface NumberInputProps extends Omit<NativeInput, "min" | "max" | "step" | "inputMode"> {
  /** The text as typed: every digit stays, and the app checks it (through `Field`'s `error`). */
  value: string;
  onChange(value: string): void;
  min?: number;
  max?: number;
  /** What Up and Down move by, on a grid from `min` (or 0). Default 1. */
  step?: number;
}

const write = (n: number) => formatNumber(n, "en", { useGrouping: false, maximumFractionDigits: 20 });

/**
 * A number field that keeps the text as typed: nothing is clamped, snapped or read with the page's locale. Up, Down,
 * Page Up and Page Down step from the number the text reads as (a dot as the decimal sign); Left, Right, Home and End
 * stay the caret's. A field without a `min` of 0 or more opens the full keyboard on phones, since their number pads
 * have no minus.
 */
export function NumberInput({ value, onChange, min, max, step, className, onKeyDown, ...rest }: NumberInputProps) {
  const now = value.trim() === "" ? NaN : Number(value);
  return (
    <Input
      {...rest}
      type="text"
      role="spinbutton"
      // iOS's numeric and decimal keypads have no minus, so a field that can go below 0 asks for the full keyboard
      inputMode={min === undefined || min < 0 ? "text" : step !== undefined && Number.isInteger(step) ? "numeric" : "decimal"}
      aria-valuenow={Number.isFinite(now) ? now : undefined}
      aria-valuemin={min}
      aria-valuemax={max}
      className={className ? `gu-input ${className}` : "gu-input"}
      value={value}
      onValueChange={(next) => onChange(next)}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;
        const move = stepFromKey(event, { arrows: "vertical" });
        if (!move || move.bound) return;
        event.preventDefault();
        const range = { min: min ?? -Infinity, max: max ?? Infinity, step: step ?? 1 };
        // Text that reads as no number starts at 0 within the bounds, as a native number field does
        onChange(write(Number.isFinite(now) ? stepBy(now, move, range) : Math.min(Math.max(0, range.min), range.max)));
      }}
    />
  );
}
