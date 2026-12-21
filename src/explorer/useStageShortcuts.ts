import { formatShortcut, useShortcut } from "@ui-sdk/react/shortcuts";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Dimension } from "kosmeo-view";
import { isEditableTarget } from "kosmeo-view/parts";
import { useCharacterKeys } from "../page/character-keys.js";
import type { Shortcut } from "../page/ShortcutHelp.js";
import type { WorkingSet } from "./useWorkingSet.js";

type Mode = "click" | "box" | "lasso";

export interface StageShortcutsOptions {
  /** The element the views sit in: the keys work while it is shown, not hidden and not inside `[inert]`. */
  stage: RefObject<HTMLElement | null>;
  /** False while the app shows another view over the same stage (a table, JSON, a plan). Default true. */
  enabled?: boolean;
  /** The dimension shown: `GraphStage`'s, or `"2d"` for a single `GraphView`. B and S work in 2D and 2.5D. */
  dimension: Dimension;
  /** The working set, for Escape and the views' Fit. */
  workingSet: WorkingSet;
  /** The selection mode; left out, the hook holds it. */
  selectionMode?: Mode;
  onSelectionModeChange?(mode: Mode): void;
  /** The node captions; left out, the hook holds them (on). */
  showLabels?: boolean;
  onShowLabelsChange?(on: boolean): void;
  /** `ShortcutHelp`'s `characterKeys` key: while its switch is off, B, S, L and F do nothing. */
  characterKeys?: string;
}

const KEYS = { box: "b", lasso: "s", labels: "l", fit: "f", clear: "escape" } as const;
const ACTIONS: Record<keyof typeof KEYS, string> = {
  box: "Box select on or off (2D)",
  lasso: "Lasso select on or off (2D)",
  labels: "Labels on or off",
  fit: "Fit the graph to the view",
  clear: "Clear the selection",
};
export const STAGE_2D_NOTE = "B and S work in 2D";

/** The stage's keys for `ShortcutHelp`, each written as the platform writes it. */
export const STAGE_SHORTCUTS: Shortcut[] = (Object.keys(KEYS) as (keyof typeof KEYS)[]).map((name) => ({ keys: [formatShortcut(KEYS[name])], action: ACTIONS[name] }));

/** The `aria-keyshortcuts` of an app's own control for each key. */
export const STAGE_KEYSHORTCUTS = { box: "B", lasso: "S", labels: "L", fit: "F", clear: "Escape" } as const;

/**
 * The graph stage's keys, page-wide while the graph is shown: B box select and S lasso select (again: back to click),
 * L labels, F fit, Escape clears the selection when the view did not take that Escape. None acts while typing in a
 * field or the editor, in a popover, menu or dialog, under a modal, with `enabled` false, or while the stage is hidden or
 * inert. Spread `view` and `view3d` into the views beside the working set's, and add `shortcuts` to `ShortcutHelp`.
 */
export function useStageShortcuts(options: StageShortcutsOptions) {
  const { stage, enabled = true, dimension, workingSet: ws, characterKeys } = options;
  const [ownMode, setOwnMode] = useState<Mode>("click");
  const [ownLabels, setOwnLabels] = useState(true);
  const mode = options.selectionMode ?? ownMode;
  const labels = options.showLabels ?? ownLabels;
  const [characters] = useCharacterKeys(characterKeys);
  // UI SDK's `when` has no event: the target of the key being handled, seen first in the capture phase
  const target = useRef<EventTarget | null>(null);
  useEffect(() => {
    const seen = (event: KeyboardEvent) => {
      target.current = event.composedPath()[0] ?? event.target;
    };
    document.addEventListener("keydown", seen, true);
    return () => document.removeEventListener("keydown", seen, true);
  }, []);
  const setMode = (next: Mode) => {
    options.onSelectionModeChange?.(next);
    if (options.selectionMode === undefined) setOwnMode(next);
  };
  const setLabels = (on: boolean) => {
    options.onShowLabelsChange?.(on);
    if (options.showLabels === undefined) setOwnLabels(on);
  };
  const when = () => {
    const el = stage.current;
    if (!enabled || !el || !el.isConnected || el.closest("[inert], [hidden]") !== null) return false;
    if (typeof el.checkVisibility === "function" && !el.checkVisibility()) return false;
    return !isEditableTarget(target.current);
  };
  const flat = dimension !== "3d";
  const toggle = (to: "box" | "lasso") => {
    if (!flat) return ws.announce(STAGE_2D_NOTE);
    const next = mode === to ? "click" : to;
    setMode(next);
    ws.announce(`${to === "box" ? "Box" : "Lasso"} select ${next === to ? "on" : "off"}`);
  };
  const letter = (key: string) => (characters ? key : null);
  useShortcut(letter(KEYS.box), () => toggle("box"), { when, description: ACTIONS.box });
  useShortcut(letter(KEYS.lasso), () => toggle("lasso"), { when, description: ACTIONS.lasso });
  useShortcut(letter(KEYS.labels), () => {
    setLabels(!labels);
    ws.announce(`Labels ${labels ? "off" : "on"}`);
  }, { when, description: ACTIONS.labels });
  useShortcut(letter(KEYS.fit), () => {
    const apis = ws.apis();
    (flat ? apis.view : apis.view3d)?.fit();
    ws.announce("Graph fitted");
  }, { when, description: ACTIONS.fit });
  useShortcut(KEYS.clear, () => ws.clear(), { when: () => ws.hasSelection && when(), description: ACTIONS.clear });
  return {
    view: { selectionMode: mode, onSelectionModeChange: setMode, showLabels: labels, onShowLabelsChange: setLabels },
    view3d: { showLabels: labels, onShowLabelsChange: setLabels },
    shortcuts: STAGE_SHORTCUTS,
    keyshortcuts: STAGE_KEYSHORTCUTS,
  };
}
