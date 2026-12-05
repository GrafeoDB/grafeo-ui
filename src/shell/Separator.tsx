import { useRef, type KeyboardEvent, type PointerEvent } from "react";

/** One arrow key press moves a separator this far. */
export const SEPARATOR_STEP = 16;

export interface SeparatorProps {
  /** "horizontal" lies between rows and moves up and down; "vertical" lies between columns. */
  orientation: "horizontal" | "vertical";
  label: string;
  /** The size in px of the panel the separator resizes (the results height, the inspector width). */
  value: number;
  min: number;
  max: number;
  /** Called with the new size; the panel lies after the separator, so moving it up or left makes the panel larger. */
  onChange(value: number): void;
  className?: string;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * A window splitter: a focusable separator whose value is the size of the panel after it. Arrow keys move it by
 * 16px, Home and End jump to the smallest and largest size, and a pointer drag moves it freely.
 */
export function Separator({ orientation, label, value, min, max, onChange, className }: SeparatorProps) {
  const drag = useRef<{ start: number; size: number; pointer: number } | null>(null);
  const horizontal = orientation === "horizontal";

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // The panel sits after the separator: moving the separator up (or left) makes it larger
    const grow = horizontal ? "ArrowUp" : "ArrowLeft";
    const shrink = horizontal ? "ArrowDown" : "ArrowRight";
    let next: number;
    if (event.key === grow) next = value + SEPARATOR_STEP;
    else if (event.key === shrink) next = value - SEPARATOR_STEP;
    else if (event.key === "Home") next = min;
    else if (event.key === "End") next = max;
    else return;
    event.preventDefault();
    onChange(clamp(next, min, max));
  };

  const at = (event: PointerEvent) => (horizontal ? event.clientY : event.clientX);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    drag.current = { start: at(event), size: value, pointer: event.pointerId };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.focus();
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    onChange(clamp(Math.round(d.size + (d.start - at(event))), min, max));
  };

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };

  return (
    <div
      className={`gu-shell-separator ${className ?? ""}`.trim()}
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={orientation}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      data-orientation={orientation}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    />
  );
}
