import { useShortcut, useShortcutHint } from "@ui-sdk/react/shortcuts";
import { useState } from "react";
import { CHARACTER_KEYS_HINT, CHARACTER_KEYS_LABEL, CLOSE_LABEL, SHORTCUTS_LABEL } from "../states.js";
import { Button } from "kosmeo-view/parts";
import { useCharacterKeys } from "./character-keys.js";
import { Checkbox } from "./Checkbox.js";
import { Dialog } from "./Dialog.js";
import { Tooltip } from "kosmeo-view/parts";

export interface Shortcut {
  /** The keys pressed together, each drawn as one key cap: `["Ctrl", "Enter"]`. */
  keys: string[];
  action: string;
}

export interface ShortcutHelpProps {
  shortcuts: Shortcut[];
  /**
   * The key the switch for single-character shortcuts is stored under (`localStorage`), named for the app. With it the
   * list shows the switch (WCAG 2.1.4), on by default; off, `?` and the stage's B, S, L and F do nothing, after a
   * reload too. Pass the same key to `useStageShortcuts`.
   */
  characterKeys?: string;
}

/**
 * The help button (an icon button named "Keyboard shortcuts") and the list it opens. `?` opens the list too, except
 * while typing in a field or the editor, and never over an open dialog (UI SDK's shortcuts pause under a modal).
 */
export function ShortcutHelp({ shortcuts, characterKeys }: ShortcutHelpProps) {
  const [open, setOpen] = useState(false);
  const [characters, setCharacters] = useCharacterKeys(characterKeys);
  const show = () => setOpen(true);
  // UI SDK matches Shift exactly, and `?` takes Shift on most layouts: both forms open the list
  useShortcut(characters ? "shift+?" : null, show, { description: SHORTCUTS_LABEL });
  useShortcut(characters ? "?" : null, show, { description: SHORTCUTS_LABEL });
  const hint = useShortcutHint("?");

  return (
    <>
      <Tooltip content={SHORTCUTS_LABEL} side="bottom" type="label">
        <button
          type="button"
          className="gu-icon-button"
          aria-label={SHORTCUTS_LABEL}
          aria-keyshortcuts={characters ? hint.ariaKeyshortcuts : undefined}
          onClick={show}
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
        {characterKeys !== undefined ? (
          <div className="gu-shortcuts-switch">
            <Checkbox label={CHARACTER_KEYS_LABEL} hint={CHARACTER_KEYS_HINT} checked={characters} onChange={setCharacters} />
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
