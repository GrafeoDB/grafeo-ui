import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { Tooltip } from "../page/Tooltip.js";

export interface ChoiceProps<T extends string> {
  /** The group's accessible name. */
  label: string;
  value: T;
  options: { id: T; name: string }[];
  onChange(id: T): void;
  disabled?: boolean;
  /**
   * Why it is disabled, read only while `disabled`: each option shows it as its tooltip and description, on a press
   * too. Disabled options stay focusable (`aria-disabled`) and ignore presses, with or without a reason. Pass it
   * whether or not the group is disabled, so the options keep focus when `disabled` changes.
   */
  disabledReason?: string;
  /** The id of an element of the app's own that describes the group, such as a note next to it. */
  "aria-describedby"?: string;
}

/** One of a few options as a segmented group: one stays chosen, arrows, Home and End move between them. */
export function Choice<T extends string>({ label, value, options, onChange, disabled, disabledReason, "aria-describedby": describedBy }: ChoiceProps<T>) {
  return (
    <ToggleGroup
      className="gu-choice"
      aria-label={label}
      aria-describedby={describedBy}
      value={[value]}
      deselectable={false}
      disabled={disabled}
      onValueChange={(next) => {
        if (next[0] !== undefined) onChange(next[0] as T);
      }}
    >
      {options.map((o) => {
        const item = (
          <Toggle key={o.id} value={o.id} className="gu-choice-item">
            {o.name}
          </Toggle>
        );
        return disabledReason ? (
          <Tooltip key={o.id} content={disabledReason} disabled={!disabled} openOnPress>
            {item}
          </Tooltip>
        ) : (
          item
        );
      })}
    </ToggleGroup>
  );
}
