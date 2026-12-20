import { Select } from "kosmeo-view/parts";
import { TextInput } from "../page/Input.js";
import { POINT_SYSTEMS, type PointDraft, type PointField } from "../result/point.js";

const SYSTEM_OPTIONS = POINT_SYSTEMS.map(({ crs, label }) => ({ value: crs, label }));

export interface PointInputProps {
  /** A part's accessible name from its visible label ("Value" for the group, "System", "Latitude", "Height (m)", "x"). */
  label(part: string): string;
  value: PointDraft;
  onChange(value: PointDraft): void;
  /** The coordinate a refusal marks, described by `errorId`; a refusal naming no coordinate marks the first. */
  invalid?: { field?: PointField; errorId: string };
  /** Focus the system when it mounts. */
  autoFocus?: boolean;
}

/**
 * A point typed into a form: its system, then a text field per coordinate (decimal text read as typed, never by the
 * page's locale, so `52.36761234` keeps every digit), on the full keyboard, which has a minus.
 */
export function PointInput({ label, value, onChange, invalid, autoFocus }: PointInputProps) {
  const system = POINT_SYSTEMS.find((s) => s.crs === value.crs) ?? POINT_SYSTEMS[0];
  const marked = invalid ? (system.coordinates.find((c) => c.key === invalid.field) ?? system.coordinates[0]).key : undefined;
  return (
    <div className="gu-point-input" role="group" aria-label={label("Value")}>
      <Select
        className="gu-select-fill gu-point-system"
        size="sm"
        aria-label={label("System")}
        autoFocus={autoFocus}
        options={SYSTEM_OPTIONS}
        value={system.crs}
        onChange={(crs) => onChange({ ...value, crs: crs as PointDraft["crs"] })}
      />
      <div className="gu-point-fields">
        {system.coordinates.map(({ key, label: text }) => (
          <label key={key} className="gu-point-field">
            <span className="gu-point-label">{text}</span>
            <TextInput
              data-coordinate={key}
              aria-label={label(text)}
              aria-invalid={marked === key ? true : undefined}
              aria-describedby={marked === key ? invalid?.errorId : undefined}
              // iOS's decimal keypad has no minus, and every coordinate can be negative
              inputMode="text"
              autoComplete="off"
              spellCheck={false}
              value={value.text[key] ?? ""}
              onChange={(typed) => onChange({ ...value, text: { ...value.text, [key]: typed } })}
            />
          </label>
        ))}
      </div>
    </div>
  );
}
