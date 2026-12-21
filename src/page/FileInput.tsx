import { FileInput as SdkFileInput, FileInputItemRemove, FileInputTrigger } from "@ui-sdk/react/file-input";
import { Button } from "kosmeo-view/parts";
import { useId, useRef } from "react";

export interface FileInputProps {
  /** The chosen file, or null for none. */
  value: File | null;
  onChange(file: File | null): void;
  /** File types the picker offers, as the native `accept`: MIME types, wildcards and extensions (`".csv,text/csv"`). */
  accept?: string | readonly string[];
  /** The name the file submits under in a native form. */
  name?: string;
  disabled?: boolean;
  required?: boolean;
  /** The button's text. Default "Choose a file". Inside a `Field`, the field's label names the button with it. */
  buttonLabel?: string;
  /** The text in place of a file name while none is chosen. Default "No file chosen". */
  placeholder?: string;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
}

/**
 * One file from the system picker: a button, the chosen file's name, and a button that removes it. A file `accept`
 * rules out never becomes the value.
 */
export function FileInput({
  value, onChange, accept, name, disabled, required, buttonLabel = "Choose a file", placeholder = "No file chosen",
  "aria-labelledby": labelledBy,
  ...trigger
}: FileInputProps) {
  const button = useRef<HTMLButtonElement>(null);
  const textId = useId();
  return (
    <SdkFileInput
      className="gu-file"
      value={value ? [value] : []}
      onValueChange={(files) => onChange(files[0] ?? null)}
      accept={accept}
      name={name}
      disabled={disabled}
      required={required}
    >
      {/* Named by a label, the button keeps its own text in its name too (WCAG 2.5.3, label in name) */}
      <FileInputTrigger {...trigger} aria-labelledby={labelledBy && `${labelledBy} ${textId}`} ref={button} render={<Button size="sm" />}>
        <span id={textId}>{buttonLabel}</span>
      </FileInputTrigger>
      <span className={value ? "gu-file-name" : "gu-file-name gu-file-none"}>{value ? value.name : placeholder}</span>
      {value && !disabled ? (
        // The remove button goes with the file, so focus goes back to the button that chooses one
        <FileInputItemRemove file={value} className="gu-icon-button gu-file-remove" onClick={() => button.current?.focus()}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </FileInputItemRemove>
      ) : null}
    </SdkFileInput>
  );
}
