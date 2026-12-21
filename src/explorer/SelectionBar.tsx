import { useEffect, useRef, type KeyboardEvent } from "react";
import { Button } from "kosmeo-view/parts";
import { selectedText, undoLabel } from "../states.js";
import type { Selection, WorkingSet } from "./useWorkingSet.js";

export interface SelectionBarProps {
  workingSet: WorkingSet;
  /** Shows Query: the app writes the selection as a statement in its language and runs nothing until the user does. */
  onQuerySelection?(selection: Selection): void;
}

/** Why Expand and Undo wait while an expansion is under way. */
export const EXPANDING_REASON = "An expansion is under way.";

/**
 * The selection's strip and status, for the views' `tools`: "12 selected" with Expand, Query and Clear while two or
 * more nodes are selected, and Undo named for the last change to what is shown. Its polite status, always mounted,
 * says the count and each outcome. Keep it mounted while the view is, so the status is in place before its first text.
 */
export function SelectionBar({ workingSet: ws, onQuerySelection }: SelectionBarProps) {
  const count = ws.selection.nodes.length;
  const many = count >= 2;
  const undoRef = useRef<HTMLButtonElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  // After Clear or Escape the strip may go: focus moves to Undo, or to the graph
  const refocus = useRef(false);
  useEffect(() => {
    if (ws.claimFocus("undo")) undoRef.current?.focus();
    else if (ws.claimFocus("after-undo")) {
      if (countRef.current) countRef.current.focus();
      else ws.focusGraph();
    }
  }, [ws]);
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    if (undoRef.current) undoRef.current.focus();
    else ws.focusGraph();
  });
  const clear = () => {
    refocus.current = true;
    ws.clear();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !ws.hasSelection) return;
    event.preventDefault();
    clear();
  };
  const strip = many || ws.undoKind !== null;
  // The count is in the strip: the status says it to screen readers only
  const quiet = ws.status === "" || (many && ws.status === selectedText(count));
  return (
    <div className="gu-selection-bar" data-empty={!strip && ws.status === "" ? "" : undefined} onKeyDown={onKeyDown}>
      {strip ? (
        <div className="gu-selection-strip" role="group" aria-label="Selection">
          {many ? (
            <>
              <span ref={countRef} className="gu-selection-count" tabIndex={-1}>
                {selectedText(count)}
              </span>
              {ws.canExpand ? (
                <Button size="sm" variant="ghost" disabled={ws.pending} disabledReason={EXPANDING_REASON} onClick={() => void ws.expand(ws.selection.nodes)}>
                  Expand
                </Button>
              ) : null}
              {onQuerySelection ? (
                <Button size="sm" variant="ghost" onClick={() => onQuerySelection({ nodes: ws.selection.nodes, edges: ws.selection.edges })}>
                  Query
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" aria-keyshortcuts="Escape" onClick={clear}>
                Clear
              </Button>
            </>
          ) : null}
          {ws.undoKind !== null ? (
            <Button ref={undoRef} size="sm" variant="ghost" disabled={!ws.canUndo} disabledReason={EXPANDING_REASON} onClick={ws.undo}>
              {undoLabel(ws.undoKind)}
            </Button>
          ) : null}
        </div>
      ) : null}
      <p className={quiet ? "gu-selection-status gu-sr-only" : "gu-selection-status"} role="status">
        {ws.status}
      </p>
    </div>
  );
}
