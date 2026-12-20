import { Dialog as SdkDialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import type { FormEvent, ReactNode } from "react";

export interface DialogProps {
  open: boolean;
  /**
   * Called on Escape, on a press on the backdrop that also ends there (not a drag that started in a field), by the
   * dialog's own close actions and when a form with `method="dialog"` closes it. An Escape a popup inside took and
   * marked handled (`preventDefault`) leaves the dialog open.
   */
  onClose: () => void;
  title: ReactNode;
  children?: ReactNode;
  /** The action row under a hairline, right-aligned. */
  footer?: ReactNode;
  /**
   * Makes the body and the footer one form: a footer button of `type="submit"`, and Enter in a field, call it (the
   * page does not navigate). The fields' checks are the app's (`noValidate`), shown through `Field`'s `error`.
   */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /**
   * Where focus goes when the dialog closes: an element, or a function that finds one (read at close; when it finds
   * none, the opener). `false` moves it nowhere, for an app that moves focus itself. Default: whatever opened it.
   */
  finalFocus?: FinalFocus;
}

export type FinalFocus = HTMLElement | (() => HTMLElement | null) | false;

/**
 * A modal dialog on UI SDK's: the rest of the page is inert, Tab stays inside, the title names it, and focus starts on
 * its first field and goes back to whatever opened it.
 */
export function Dialog({ open, onClose, title, children, footer, finalFocus, onSubmit }: DialogProps) {
  const frame = (
    <>
      <DialogTitle className="gu-dialog-title">{title}</DialogTitle>
      <div className="gu-dialog-body">{children}</div>
      {footer ? <div className="gu-dialog-footer">{footer}</div> : null}
    </>
  );
  return (
    <SdkDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop className="gu-dialog-backdrop" />
      <DialogContent className="gu-dialog" finalFocus={finalFocus === false ? "none" : finalFocus}>
        {onSubmit ? (
          <form
            className="gu-dialog-frame"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit(event);
            }}
          >
            {frame}
          </form>
        ) : (
          <div className="gu-dialog-frame">{frame}</div>
        )}
      </DialogContent>
    </SdkDialog>
  );
}
