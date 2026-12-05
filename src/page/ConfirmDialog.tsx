import { useId, useState, type ReactNode } from "react";
import { CANCEL_LABEL, CONFIRM_TYPE_END, CONFIRM_TYPE_START } from "../states.js";
import { Button } from "./Button.js";
import { Dialog, type FinalFocus } from "./Dialog.js";

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  body: ReactNode;
  confirmLabel: string;
  /** An action that destroys data: the confirm button is the outlined danger button. */
  danger?: boolean;
  /** When set, the confirm button stays disabled until the field holds exactly this text; an empty text never enables it. */
  confirmText?: string;
  onConfirm: () => void;
  /** Called on Cancel, Escape and a click on the backdrop. */
  onCancel: () => void;
  /**
   * Where focus goes when the dialog closes: an element, or a function that finds one (read at close; when it finds
   * none, the opener). `false` moves it nowhere. Default: the button that opened it. Useful when a confirmed action
   * removes or disables that button.
   */
  finalFocus?: FinalFocus;
}

/** A question with Cancel and one confirm action, optionally guarded by typing a name. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  // Mounted only while open, so every opening starts with an empty field
  return props.open ? <OpenConfirmDialog {...props} /> : null;
}

function OpenConfirmDialog({
  title, body, confirmLabel, danger = false, confirmText, onConfirm, onCancel, finalFocus,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState("");
  const fieldId = useId();
  const ready = confirmText === undefined || (confirmText !== "" && typed === confirmText);

  return (
    <Dialog
      open
      onClose={onCancel}
      title={title}
      finalFocus={finalFocus}
      footer={
        <>
          <Button onClick={onCancel}>{CANCEL_LABEL}</Button>
          <Button variant={danger ? "danger" : "primary"} disabled={!ready} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="gu-dialog-text">{body}</div>
      {confirmText !== undefined ? (
        <div className="gu-field">
          <label htmlFor={fieldId}>
            {CONFIRM_TYPE_START} <span className="gu-mono">{confirmText}</span> {CONFIRM_TYPE_END}
          </label>
          <input
            id={fieldId}
            className="gu-input"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={confirmText}
            autoComplete="off"
            spellCheck={false}
            autoFocus
          />
        </div>
      ) : null}
    </Dialog>
  );
}
