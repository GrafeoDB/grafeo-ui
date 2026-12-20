import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { GraphView3DApi, GraphViewApi, HideChoice } from "kosmeo-view";
import { mergeGraph } from "kosmeo-view/parts";
import type { QueryResult, ResultNode } from "../result/types.js";
import {
  addedText, keptText, NOTHING_NEW_NOTE, removedText, selectedText, SELECTION_CLEARED_NOTE, undoneText, type ShownChange,
} from "../states.js";

/** A selection's nodes and relationships by id, in the selection's order. */
export interface Selection {
  nodes: readonly string[];
  edges: readonly string[];
}

/** How the nodes were selected: one by one, in a box or with a lasso. */
export type SelectedBy = "click" | "box" | "lasso";

type Point = { x: number; y: number };
type Relayout = "auto" | "none" | "warm";

/** Where focus goes after an action, for the part that owns the target (the bar's Undo or count, a table row). */
export interface FocusRequest {
  target: "undo" | "after-undo" | "row";
  /** The row to return to, for `"row"`. */
  id?: string;
  n: number;
}

export interface WorkingSetOptions {
  /** Expands the nodes one hop: query the database the result came from and resolve with the answer, or null. */
  onExpand?(ids: string[]): Promise<QueryResult | null>;
  /** An item of the selection was opened (bring the Inspector's tab forward); null when Back returned to the selection. */
  onOpen?(id: string | null): void;
  /** As the view's: passed through, so the view and the Inspector's summary read one source. */
  hiddenCategories?: (string | null)[];
  /** As the view's: passed through, as `hiddenCategories`. */
  hide?: HideChoice | null;
  /** The element the views sit in (as `useStageShortcuts`'s), focused after an undo in 3D, where the view has no focus target. */
  stage?: RefObject<HTMLElement | null>;
}

interface Picked {
  selectedId: string | null;
  many: string[];
  edges: string[];
  by: SelectedBy | null;
  inspected: string | null;
}

interface State extends Picked {
  base: QueryResult | null;
  shown: QueryResult | null;
  pins: string[];
  /** The last change to what is shown, and what to put back. */
  last: { kind: ShownChange; shown: QueryResult; picked: Picked; positions: Map<string, Point> } | null;
  anchorId: string | null;
  relayout: Relayout;
  status: string;
  error: string | null;
  /** An expansion is under way: it counts only while `base` is still the result it started from. */
  pending: boolean;
  focus: FocusRequest | null;
}

const NONE: Picked = { selectedId: null, many: [], edges: [], by: null, inspected: null };

function fresh(result: QueryResult | null, pins: string[]): State {
  const ids = new Set(result?.nodes.map((n) => n.id));
  return {
    ...NONE, base: result, shown: result, pins: pins.filter((id) => ids.has(id)), last: null, anchorId: null, relayout: "auto",
    status: "", error: null, pending: false, focus: null,
  };
}

/** `shown` with only these nodes, and the relationships between them. */
function only(shown: QueryResult, keep: Set<string>): QueryResult {
  return { ...shown, nodes: shown.nodes.filter((n) => keep.has(n.id)), edges: shown.edges.filter((e) => keep.has(e.source) && keep.has(e.target)) };
}

/** The selection without the nodes and relationships `next` no longer shows. */
function pruned(s: Picked, next: QueryResult): Picked {
  const nodes = new Set(next.nodes.map((n) => n.id));
  const edges = new Set(next.edges.map((e) => e.id));
  const kept = (id: string | null) => (id !== null && (nodes.has(id) || edges.has(id)) ? id : null);
  return { selectedId: kept(s.selectedId), many: s.many.filter((id) => nodes.has(id)), edges: s.edges.filter((id) => edges.has(id)), by: s.by, inspected: kept(s.inspected) };
}

const pick = ({ selectedId, many, edges, by, inspected }: Picked): Picked => ({ selectedId, many, edges, by, inspected });

/**
 * What the graph views show and what is selected in them, with expand, remove, keep only, show neighbours only and one
 * undo. Spread `view` into `GraphView` (or `GraphStage`'s `view`), `view3d` into `GraphView3D` (or `view3d`) and
 * `inspector` into `Inspector`. A new `result` starts afresh: no selection, no undo, and pins only on nodes it still has.
 * The app runs every query: `onExpand` asks it for a node's neighbours.
 */
export function useWorkingSet(result: QueryResult | null, options: WorkingSetOptions = {}) {
  const { onExpand, hiddenCategories, hide } = options;
  const [state, setState] = useState(() => fresh(result, []));
  // The latest state, also between two calls in one event (the kit hands a selection over with onSelectMany, then
  // onSelect(null)); every change goes through it
  const latest = useRef(state);
  let s = state;
  if (result !== state.base) {
    s = fresh(result, state.pins);
    setState(s);
  }
  useLayoutEffect(() => {
    latest.current = state;
  }, [state]);
  const update = useCallback((change: (s: State) => State) => {
    const next = change(latest.current);
    if (next === latest.current) return;
    latest.current = next;
    setState(next);
  }, []);
  const opts = useRef(options);
  useEffect(() => {
    opts.current = options;
  });
  const api2d = useRef<GraphViewApi | null>(null);
  const api3d = useRef<GraphView3DApi | null>(null);
  const claimed = useRef(0);

  const focusOn = (target: FocusRequest["target"], s: State, id?: string): FocusRequest => ({ target, id, n: (s.focus?.n ?? 0) + 1 });

  /** Shows `next` in place of what is shown, as a change undo can take back. */
  const change = useCallback(
    (kind: ShownChange, next: (shown: QueryResult) => QueryResult, status: (shown: QueryResult, next: QueryResult) => string, layout: { anchorId: string | null; relayout: Relayout }) =>
      update((s) => {
        if (!s.shown) return s;
        const after = next(s.shown);
        if (after === s.shown) return s;
        // In 2D a node the change takes away comes back from undo where it was drawn
        const graph = api2d.current?.graph;
        const positions = new Map<string, Point>();
        const still = new Set(after.nodes.map((n) => n.id));
        if (graph) {
          for (const n of s.shown.nodes) {
            if (!still.has(n.id) && graph.hasNode(n.id)) positions.set(n.id, { x: graph.getNodeAttribute(n.id, "x") as number, y: graph.getNodeAttribute(n.id, "y") as number });
          }
        }
        return {
          ...s, ...pruned(s, after), shown: after, ...layout, error: null, status: status(s.shown, after),
          last: { kind, shown: s.shown, picked: pick(s), positions },
          focus: kind === "expand" ? s.focus : focusOn("undo", s),
        };
      }),
    [update],
  );

  const remove = useCallback(
    (ids: readonly string[]) => {
      const drop = new Set(ids);
      change(
        "remove",
        (shown) => (shown.nodes.some((n) => drop.has(n.id)) ? only(shown, new Set(shown.nodes.filter((n) => !drop.has(n.id)).map((n) => n.id))) : shown),
        (before, after) => removedText(before.nodes.length - after.nodes.length),
        { anchorId: null, relayout: "none" },
      );
    },
    [change],
  );

  const keepOnly = useCallback(
    (ids: readonly string[], kind: ShownChange = "keep") => {
      const keep = new Set(ids);
      change(
        kind,
        (shown) => (shown.nodes.every((n) => keep.has(n.id)) ? shown : only(shown, keep)),
        (_, after) => keptText(after.nodes.length),
        { anchorId: null, relayout: "none" },
      );
    },
    [change],
  );

  const focus = useCallback(
    (id: string) => {
      const shown = latest.current.shown;
      if (!shown) return;
      // The node and its neighbours among what is shown
      const keep = new Set([id]);
      for (const e of shown.edges) {
        if (e.source === id) keep.add(e.target);
        if (e.target === id) keep.add(e.source);
      }
      keepOnly([...keep], "focus");
    },
    [keepOnly],
  );

  const expand = useCallback(
    async (ids: readonly string[]) => {
      const ask = opts.current.onExpand;
      const base = latest.current.base;
      if (!ask || latest.current.pending || ids.length === 0) return;
      update((s) => ({ ...s, pending: true }));
      // An answer for a result the app has since replaced is dropped
      const current = () => latest.current.base === base;
      try {
        const answer = await ask([...ids]);
        if (!current()) return;
        let added = false;
        change(
          "expand",
          (shown) => {
            const merged = answer ? mergeGraph(shown, answer) : shown;
            added = merged !== shown;
            return merged;
          },
          (before, after) => addedText(after.nodes.length - before.nodes.length, after.edges.length - before.edges.length),
          // One node: the new nodes ring it, the shown ones pinned. Several: an edit, each new node beside its first
          // shown neighbour; kosmeo's warm start would move shown nodes (11 px on the median, 55 px at most on the sample)
          ids.length === 1 ? { anchorId: ids[0], relayout: "auto" } : { anchorId: null, relayout: "none" },
        );
        if (!added) update((s) => ({ ...s, status: NOTHING_NEW_NOTE, error: null }));
      } catch (error) {
        if (!current()) return;
        const message = error instanceof Error ? error.message : String(error);
        update((s) => ({ ...s, status: message, error: message }));
      } finally {
        if (current()) update((s) => ({ ...s, pending: false }));
      }
    },
    [change, update],
  );

  const undo = useCallback(() => {
    update((s) => {
      const last = s.last;
      if (!last || !s.shown || s.pending) return s;
      const now = new Set(s.shown.nodes.map((n) => n.id));
      const nodes = last.shown.nodes.map((n): ResultNode => (now.has(n.id) || !last.positions.has(n.id) ? n : { ...n, position: last.positions.get(n.id) }));
      return {
        ...s, ...last.picked, shown: { ...last.shown, nodes }, last: null, anchorId: null, relayout: "none", error: null,
        status: undoneText(last.kind), focus: focusOn("after-undo", s),
      };
    });
  }, [update]);

  /** Focus on the graph: the 2D view's canvas, else the stage (3D). */
  const focusGraph = useCallback(() => {
    const el = api2d.current?.focusTarget() ?? opts.current.stage?.current;
    (el?.matches("[tabindex]") ? el : el?.querySelector<HTMLElement>("[tabindex]"))?.focus();
  }, []);
  const clear = useCallback(() => {
    update((s) => (s.selectedId === null && s.many.length === 0 && s.inspected === null ? s : { ...s, ...NONE, status: SELECTION_CLEARED_NOTE }));
    // Focus on a part that went with the selection (a drawer the app closes on it) goes to the graph, never to body
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        if (document.activeElement === null || document.activeElement === document.body) focusGraph();
      });
    }
  }, [update, focusGraph]);

  // The kit hands a single selected node over to a multi-selection with onSelect(null) in the same call as
  // onSelectMany: that onSelect(null) keeps the set
  const handover = useRef(false);
  const select = useCallback(
    (id: string | null) =>
      update((s) => {
        if (id === null && handover.current) return s;
        if (id === null) return { ...s, ...NONE, status: s.many.length > 1 ? SELECTION_CLEARED_NOTE : s.status };
        return { ...s, ...NONE, selectedId: id, by: "click", status: "" };
      }),
    [update],
  );

  const selectMany = useCallback(
    (ids: string[], by: SelectedBy, edges: (string | [string, string])[]) => {
      handover.current = true;
      queueMicrotask(() => (handover.current = false));
      update((s) => ({
        ...s, selectedId: null, inspected: null, many: ids, by,
        // A result's relationships always have an id
        edges: edges.filter((e): e is string => typeof e === "string"),
        status: ids.length > 1 ? selectedText(ids.length) : "",
      }));
    },
    [update],
  );

  const pin = useCallback((id: string) => update((s) => (s.pins.includes(id) ? s : { ...s, pins: [...s.pins, id] })), [update]);
  const unpin = useCallback((id: string) => update((s) => (s.pins.includes(id) ? { ...s, pins: s.pins.filter((p) => p !== id) } : s)), [update]);
  const open = useCallback(
    (id: string) => {
      update((s) => ({ ...s, inspected: id }));
      opts.current.onOpen?.(id);
    },
    [update],
  );
  const back = useCallback(() => {
    const from = latest.current.inspected;
    update((s) => ({ ...s, inspected: null, focus: from === null ? s.focus : focusOn("row", s, from) }));
    opts.current.onOpen?.(null);
  }, [update]);
  const announce = useCallback((status: string) => update((s) => ({ ...s, status })), [update]);
  /** The latest focus request for `target`, once: the part that owns the target calls it from an effect. */
  const claimFocus = useCallback((target: FocusRequest["target"]): FocusRequest | null => {
    const request = latest.current.focus;
    if (!request || request.target !== target || request.n <= claimed.current) return null;
    claimed.current = request.n;
    return request;
  }, []);

  const onReady = useCallback((api: GraphViewApi | null) => {
    api2d.current = api;
  }, []);
  const onReady3d = useCallback((api: GraphView3DApi) => {
    api3d.current = api;
  }, []);

  const selection = useMemo<Selection>(() => ({ nodes: s.many, edges: s.edges }), [s.many, s.edges]);
  const shown = s.shown;
  const inspectedId = s.inspected ?? s.selectedId ?? (s.many.length === 1 && s.edges.length === 0 ? s.many[0] : null);
  const canExpand = onExpand !== undefined;
  const expandOne = useCallback((id: string) => void expand([id]), [expand]);
  const removeOne = useCallback((id: string) => remove([id]), [remove]);

  return {
    view: {
      result: shown, selectedId: s.selectedId, onSelect: select, selectedIds: s.many, onSelectMany: selectMany, pinnedIds: s.pins, onPin: pin,
      anchorId: s.anchorId, relayout: s.relayout, onReady, hiddenCategories, hide,
    },
    view3d: { result: shown, selectedId: s.selectedId, onSelect: select, selectedIds: s.many, onSelectMany: selectMany, onReady: onReady3d },
    inspector: {
      // Inside a multi-selection a relationship's other end is inspected, and the selection stays
      result: shown, selectedId: inspectedId, onSelect: s.inspected !== null ? open : select, selection, pinnedIds: s.pins, hiddenCategories, hide,
      onBack: s.inspected !== null ? back : undefined, onClearSelection: clear,
      onFocusNode: focus, onExpand: canExpand ? expandOne : undefined, onPin: pin, onUnpin: unpin, onRemove: removeOne,
    },
    /** What the views show: the result's nodes and edges as the changes left them, its columns and rows the query's. */
    result: shown,
    selection,
    by: s.by,
    selectedId: s.selectedId,
    inspectedId,
    /** One or more items are selected: for an app that opens its inspector drawer on a selection. */
    hasSelection: s.selectedId !== null || s.many.length > 0,
    pinnedIds: s.pins,
    pending: s.pending,
    error: s.error,
    canExpand,
    canUndo: s.last !== null && !s.pending,
    /** The change undo takes back, for its button's name. */
    undoKind: s.last?.kind ?? null,
    /** The bar's polite status: the count and each outcome; empty when there is nothing to say. */
    status: s.status,
    focusRequest: s.focus,
    expand, remove, keepOnly, focus, pin, unpin, undo, clear, open, back, select, announce, claimFocus, focusGraph,
    /** The views' APIs, as their `onReady` gave them: the 2D one while that view is mounted, the 3D one once it was. */
    apis: () => ({ view: api2d.current, view3d: api3d.current }),
  };
}

export type WorkingSet = ReturnType<typeof useWorkingSet>;
