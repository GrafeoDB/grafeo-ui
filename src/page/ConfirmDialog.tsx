import {
  AlertDialog, AlertDialogBackdrop, AlertDialogClose, AlertDialogContent, AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { useId, useRef, useState, type ReactNode, type RefObject } from "react";
import { CANCEL_LABEL, CONFIRM_TYPE_END, CONFIRM_TYPE_START } from "../states.js";
import { Button } from "kosmeo-view/parts";
import type { FinalFocus } from "./Dialog.js";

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
  /** Called on Cancel and Escape. */
  onCancel: () => void;
  /**
   * Where focus goes when the dialog closes: an element, or a function that finds one (read at close; when it finds
   * none, the opener). `false` moves it nowhere. Default: the button that opened it. Useful when a confirmed action
   * removes or disables that button.
   */
  finalFocus?: FinalFocus;
}

/**
 * A question with Cancel and one confirm action, optionally guarded by typing a name: an alert dialog, which opens on
 * Cancel (or on the field, when there is one) and which only an answer or Escape closes.
 */
export function ConfirmDialog({ open, onCancel, finalFocus, confirmText, ...question }: ConfirmDialogProps) {
  const field = useRef<HTMLInputElement>(null);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <AlertDialogBackdrop className="gu-dialog-backdrop" />
      <AlertDialogContent
        className="gu-dialog"
        initialFocus={confirmText !== undefined ? () => field.current : undefined}
        finalFocus={finalFocus === false ? "none" : finalFocus}
      >
        {/* Mounted with the content, so every opening starts with an empty field */}
        <Question {...question} confirmText={confirmText} field={field} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Question({
  title, body, confirmLabel, danger = false, confirmText, onConfirm, field,
}: Pick<ConfirmDialogProps, "title" | "body" | "confirmLabel" | "danger" | "confirmText" | "onConfirm"> & {
  field: RefObject<HTMLInputElement | null>;
}) {
  const [typed, setTyped] = useState("");
  const fieldId = useId();
  const ready = confirmText === undefined || (confirmText !== "" && typed === confirmText);
  return (
    <div className="gu-dialog-frame">
      <AlertDialogTitle className="gu-dialog-title">{title}</AlertDialogTitle>
      <div className="gu-dialog-body">
        <div className="gu-dialog-text">{body}</div>
        {confirmText !== undefined ? (
          <div className="gu-field">
            <label htmlFor={fieldId}>
              {CONFIRM_TYPE_START} <span className="gu-mono">{confirmText}</span> {CONFIRM_TYPE_END}
            </label>
            <input
              ref={field}
              id={fieldId}
              className="gu-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={confirmText}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        ) : null}
      </div>
      <div className="gu-dialog-footer">
        <AlertDialogClose render={<Button />}>{CANCEL_LABEL}</AlertDialogClose>
        <Button variant={danger ? "danger" : "primary"} disabled={!ready} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}
