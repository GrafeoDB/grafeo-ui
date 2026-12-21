import { createContext, useContext, type ReactNode } from "react";

// Inside `start`, where an item can be cut: its text becomes its title
const CanCut = createContext(false);

export interface StatusBarProps {
  /** Items on the left: state, language, model. */
  start?: ReactNode;
  /** Items on the right: counts, host. */
  end?: ReactNode;
}

/**
 * The 26px bar along the bottom, in mono 11px with tabular figures. The `end` items are never cut; when room runs out,
 * the first `start` item is, with an ellipsis, so a long state (an error) leaves the items after it whole.
 */
export function StatusBar({ start, end }: StatusBarProps) {
  return (
    <footer className="gu-statusbar">
      <div className="gu-statusbar-group">
        <CanCut.Provider value={true}>{start}</CanCut.Provider>
      </div>
      <div className="gu-statusbar-group gu-statusbar-end">{end}</div>
    </footer>
  );
}

export interface StatusItemProps {
  /** A coloured 6px dot before the text. The text always carries the meaning; the dot never stands alone. */
  tone?: "ok" | "warn" | "error";
  /**
   * The full text when it is truncated. Default, in `start` (the items that can be cut): the text itself, when the
   * item is a string or a number; `end` items are never cut and get none.
   */
  title?: string;
  children: ReactNode;
}

export function StatusItem({ tone, title, children }: StatusItemProps) {
  const canCut = useContext(CanCut);
  const text = canCut && (typeof children === "string" || typeof children === "number") ? String(children) : undefined;
  return (
    <span className="gu-status-item" data-tone={tone} title={title ?? text}>
      {tone ? <span className="gu-status-dot" aria-hidden="true" /> : null}
      <span className="gu-status-text">{children}</span>
    </span>
  );
}
