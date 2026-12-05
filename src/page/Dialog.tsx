import { useEffect, useId, useRef, type ReactNode } from "react";

export interface DialogProps {
  open: boolean;
  /**
   * Called on Escape, on a click on the backdrop, by the dialog's own close actions and when the dialog closes
   * natively (a form with `method="dialog"`).
   */
  onClose: () => void;
  title: ReactNode;
  children?: ReactNode;
  /** The action row under a hairline, right-aligned. */
  footer?: ReactNode;
  /**
   * Where focus goes when the dialog closes: an element, or a function that finds one (read at close; when it finds
   * none, the opener). `false` moves it nowhere, for an app that moves focus itself. Default: whatever opened it.
   */
  finalFocus?: FinalFocus;
}

export type FinalFocus = HTMLElement | (() => HTMLElement | null) | false;

/**
 * A modal dialog on the native `<dialog>`: `showModal` makes the rest of the page inert, Escape and
 * a click on the backdrop close it, and focus goes back to whatever opened it.
 */
export function Dialog({ open, onClose, title, children, footer, finalFocus }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const latestClose = useRef(onClose);
  const latestFinal = useRef(finalFocus);
  useEffect(() => {
    latestClose.current = onClose;
    latestFinal.current = finalFocus;
  });
  // Set while React closes the dialog, so the close event that follows is not reported as the user's
  const closing = useRef(false);
  // Where the press began and ended: only a press and release both on the backdrop is a backdrop click; a drag from
  // a field (selecting typed text) to the backdrop, or from the backdrop into the dialog, is not
  const pressedBackdrop = useRef(false);
  const releasedBackdrop = useRef(false);

  useEffect(() => {
    if (!open) return;
    const dialog = ref.current!;
    closing.current = false;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // jsdom and old engines have no showModal; the open attribute still shows the dialog
    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    // Native dialogs focus their first control; elsewhere the dialog takes focus itself
    if (!dialog.contains(document.activeElement)) {
      (dialog.querySelector<HTMLElement>("[autofocus], input, select, textarea, button") ?? dialog).focus();
    }
    return () => {
      closing.current = true;
      if (typeof dialog.close === "function" && dialog.open) dialog.close();
      else dialog.removeAttribute("open");
      const final = latestFinal.current;
      if (final === false) return;
      const target = (typeof final === "function" ? final() : final) ?? opener;
      if (target?.isConnected) target.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      className="gu-dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={(e) => {
        // A popup inside (a label's style popover) that took the Escape marks it handled: the dialog stays
        if (e.key === "Escape" && !e.defaultPrevented) {
          // Handled here, so the browser's own cancel does not close the dialog behind React's back
          e.preventDefault();
          e.stopPropagation();
          latestClose.current();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        latestClose.current();
      }}
      onClose={(e) => {
        // A native close (a form with method="dialog") hides the dialog; the parent's open state follows it. A close
        // event that finds the dialog open again is the late one of a close React made: StrictMode's cleanup and rerun
        if (!closing.current && !e.currentTarget.open) latestClose.current();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
        releasedBackdrop.current = false;
      }}
      onPointerUp={(e) => {
        releasedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        // A click on the dialog element itself, not on its content, is a click on the backdrop
        if (e.target === e.currentTarget && pressedBackdrop.current && releasedBackdrop.current) latestClose.current();
        pressedBackdrop.current = false;
        releasedBackdrop.current = false;
      }}
    >
      <div className="gu-dialog-frame">
        <h2 className="gu-dialog-title" id={titleId}>{title}</h2>
        <div className="gu-dialog-body">{children}</div>
        {footer ? <div className="gu-dialog-footer">{footer}</div> : null}
      </div>
    </dialog>
  );
}
