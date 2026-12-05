import { useEffect, useState } from "react";
import { CLOSE_LABEL, SHORTCUTS_LABEL } from "../states.js";
import { Button } from "./Button.js";
import { Dialog } from "./Dialog.js";
import { Tooltip } from "./Tooltip.js";

export interface Shortcut {
  /** The keys pressed together, each drawn as one key cap: `["Ctrl", "Enter"]`. */
  keys: string[];
  action: string;
}

export interface ShortcutHelpProps {
  shortcuts: Shortcut[];
}

/** True when a key press there types text: a text field, a select or the query editor (contenteditable). */
function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.closest("[contenteditable='true'], .cm-editor")) return true;
  const tag = target.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (target as HTMLInputElement).type;
    return !["button", "checkbox", "radio", "range", "reset", "submit", "color", "file", "image"].includes(type);
  }
  return false;
}

/**
 * The help button (an icon button named "Keyboard shortcuts") and the list it opens. `?` opens the
 * list too, except while typing in a field or the editor.
 */
export function ShortcutHelp({ shortcuts }: ShortcutHelpProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (typingIn(e.target)) return;
      // Another dialog is open (a confirmation, or this one): help never stacks on top
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setOpen(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <Tooltip content={SHORTCUTS_LABEL} side="bottom" type="label">
        <button
          type="button"
          className="gu-icon-button"
          aria-label={SHORTCUTS_LABEL}
          aria-keyshortcuts="?"
          onClick={() => setOpen(true)}
        >
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="8" cy="8" r="6.2" />
            <path d="M6.3 6.2a1.8 1.8 0 1 1 2.5 1.7c-.5.2-.8.6-.8 1.1M8 11.3v.1" />
          </svg>
        </button>
      </Tooltip>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={SHORTCUTS_LABEL}
        footer={<Button onClick={() => setOpen(false)}>{CLOSE_LABEL}</Button>}
      >
        <dl className="gu-shortcuts">
          {shortcuts.map((s) => (
            <div className="gu-shortcut" key={`${s.keys.join("+")} ${s.action}`}>
              <dt>
                {s.keys.map((k, i) => (
                  <kbd key={i}>{k}</kbd>
                ))}
              </dt>
              <dd>{s.action}</dd>
            </div>
          ))}
        </dl>
      </Dialog>
    </>
  );
}
