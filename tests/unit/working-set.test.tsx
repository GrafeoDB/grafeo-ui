import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { GraphViewApi } from "kosmeo-view";
import { useWorkingSet, type WorkingSetOptions } from "../../src/entries/graph.js";
import type { QueryResult } from "../../src/entries/results.js";

const node = (id: string, labels = ["Person"]) => ({ id, labels, properties: { name: id } });
const edge = (id: string, source: string, target: string) => ({ id, type: "KNOWS", source, target, properties: {} });

// a - b - c, and d alone
const RESULT: QueryResult = {
  columns: ["n"],
  rows: [["row"]],
  nodes: [node("a"), node("b"), node("c"), node("d")],
  edges: [edge("ab", "a", "b"), edge("bc", "b", "c")],
};

function setup(options: WorkingSetOptions = {}, result: QueryResult = RESULT) {
  return renderHook(({ r, o }) => useWorkingSet(r, o), { initialProps: { r: result as QueryResult | null, o: options } });
}

const ids = (r: QueryResult | null) => r?.nodes.map((n) => n.id);
const edgeIds = (r: QueryResult | null) => r?.edges.map((e) => e.id);

/** A promise the test settles, for an expansion's answer. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

describe("useWorkingSet", () => {
  it("shows the result as it is, its columns and rows the query's, with nothing selected", () => {
    const { result } = setup();
    expect(result.current.view.result).toBe(RESULT);
    expect(result.current.hasSelection).toBe(false);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.view.relayout).toBe("auto");
  });

  it("removes nodes and every edge with a removed end, without a layout, and undo puts them back", () => {
    const { result } = setup();
    act(() => result.current.remove(["b"]));
    expect(ids(result.current.result)).toEqual(["a", "c", "d"]);
    expect(edgeIds(result.current.result)).toEqual([]);
    expect(result.current.result?.columns).toBe(RESULT.columns);
    expect(result.current.result?.rows).toBe(RESULT.rows);
    expect(result.current.view.relayout).toBe("none");
    expect(result.current.status).toBe("1 removed");
    expect(result.current.undoKind).toBe("remove");
    act(() => result.current.undo());
    expect(ids(result.current.result)).toEqual(["a", "b", "c", "d"]);
    expect(edgeIds(result.current.result)).toEqual(["ab", "bc"]);
    expect(result.current.view.relayout).toBe("none");
    expect(result.current.status).toBe("Remove undone");
    expect(result.current.canUndo).toBe(false);
  });

  it("keeps only some nodes, and shows a node's neighbours only, each undone", () => {
    const { result } = setup();
    act(() => result.current.keepOnly(["a", "b"]));
    expect(ids(result.current.result)).toEqual(["a", "b"]);
    expect(edgeIds(result.current.result)).toEqual(["ab"]);
    expect(result.current.status).toBe("2 kept");
    act(() => result.current.undo());
    expect(ids(result.current.result)).toEqual(["a", "b", "c", "d"]);
    act(() => result.current.focus("c"));
    expect(ids(result.current.result)).toEqual(["b", "c"]);
    expect(result.current.undoKind).toBe("focus");
    act(() => result.current.undo());
    expect(ids(result.current.result)).toEqual(["a", "b", "c", "d"]);
  });

  it("puts a removed node back where the 2D view drew it", () => {
    const { result } = setup();
    const at: Record<string, { x: number; y: number }> = { b: { x: 12.5, y: -3 } };
    const graph = { hasNode: (id: string) => id in at, getNodeAttribute: (id: string, key: "x" | "y") => at[id][key] };
    act(() => result.current.view.onReady({ graph } as unknown as GraphViewApi));
    act(() => result.current.remove(["b"]));
    act(() => result.current.undo());
    expect(result.current.result?.nodes.find((n) => n.id === "b")?.position).toEqual({ x: 12.5, y: -3 });
    expect(result.current.result?.nodes.find((n) => n.id === "a")?.position).toBeUndefined();
  });

  it("drops removed ids from the selection, and undo brings the selection back", () => {
    const { result } = setup();
    act(() => result.current.view.onSelectMany(["a", "b", "c"], "lasso", ["ab", "bc"]));
    act(() => result.current.remove(["b"]));
    expect(result.current.selection).toEqual({ nodes: ["a", "c"], edges: [] });
    act(() => result.current.undo());
    expect(result.current.selection).toEqual({ nodes: ["a", "b", "c"], edges: ["ab", "bc"] });
    expect(result.current.by).toBe("lasso");
  });

  it("a second change replaces the undo", () => {
    const { result } = setup();
    act(() => result.current.remove(["d"]));
    act(() => result.current.remove(["c"]));
    act(() => result.current.undo());
    expect(ids(result.current.result)).toEqual(["a", "b", "c"]);
    expect(result.current.canUndo).toBe(false);
  });

  it("expands one node with anchorId and several with a warm relayout, and undo takes it back", async () => {
    const onExpand = vi.fn((asked: string[]) =>
      Promise.resolve<QueryResult>({ columns: [], rows: [], nodes: [node(`${asked[0]}-new`)], edges: [edge(`${asked[0]}-e`, asked[0], `${asked[0]}-new`)] }),
    );
    const { result } = setup({ onExpand });
    await act(() => result.current.expand(["d"]));
    expect(onExpand).toHaveBeenCalledWith(["d"]);
    expect(ids(result.current.result)).toEqual(["a", "b", "c", "d", "d-new"]);
    expect(result.current.view.anchorId).toBe("d");
    expect(result.current.view.relayout).toBe("auto");
    expect(result.current.status).toBe("1 added");
    // The columns and rows stay the query's, not the answer's
    expect(result.current.result?.columns).toBe(RESULT.columns);
    await act(() => result.current.expand(["a", "c"]));
    expect(result.current.view.anchorId).toBeNull();
    expect(result.current.view.relayout).toBe("warm");
    act(() => result.current.undo());
    expect(ids(result.current.result)).toEqual(["a", "b", "c", "d", "d-new"]);
  });

  it("an expansion that adds nothing keeps the previous undo and says so", async () => {
    const onExpand = vi.fn(() => Promise.resolve<QueryResult | null>({ columns: [], rows: [], nodes: [node("a")], edges: [] }));
    const { result } = setup({ onExpand });
    act(() => result.current.remove(["d"]));
    await act(() => result.current.expand(["a"]));
    expect(result.current.status).toBe("Nothing new to add");
    expect(result.current.undoKind).toBe("remove");
    onExpand.mockResolvedValueOnce(null);
    await act(() => result.current.expand(["a"]));
    expect(result.current.status).toBe("Nothing new to add");
    expect(result.current.undoKind).toBe("remove");
  });

  it("a rejected expansion changes nothing and gives its message", async () => {
    const { result } = setup({ onExpand: () => Promise.reject(new Error("The database is offline.")) });
    await act(() => result.current.expand(["a"]));
    expect(result.current.result).toBe(RESULT);
    expect(result.current.error).toBe("The database is offline.");
    expect(result.current.status).toBe("The database is offline.");
    expect(result.current.canUndo).toBe(false);
  });

  it("while an expansion is pending, Undo is disabled and another expansion calls nothing", async () => {
    const answer = deferred<QueryResult | null>();
    const onExpand = vi.fn(() => answer.promise);
    const { result } = setup({ onExpand });
    act(() => result.current.remove(["d"]));
    let first!: Promise<void>;
    act(() => {
      first = result.current.expand(["a"]);
    });
    expect(result.current.pending).toBe(true);
    expect(result.current.canUndo).toBe(false);
    act(() => void result.current.expand(["b"]));
    act(() => result.current.undo());
    expect(onExpand).toHaveBeenCalledTimes(1);
    expect(ids(result.current.result)).toEqual(["a", "b", "c"]);
    await act(async () => {
      answer.resolve(null);
      await first;
    });
    expect(result.current.pending).toBe(false);
    expect(result.current.canUndo).toBe(true);
  });

  it("drops an answer that arrives after a new result", async () => {
    const answer = deferred<QueryResult | null>();
    const { result, rerender } = setup({ onExpand: () => answer.promise });
    let first!: Promise<void>;
    act(() => {
      first = result.current.expand(["a"]);
    });
    const next: QueryResult = { ...RESULT, nodes: [node("x")], edges: [] };
    rerender({ r: next, o: { onExpand: () => answer.promise } });
    await act(async () => {
      answer.resolve({ columns: [], rows: [], nodes: [node("late")], edges: [] });
      await first;
    });
    expect(ids(result.current.result)).toEqual(["x"]);
    expect(result.current.pending).toBe(false);
  });

  it("a new result starts afresh: no selection, no undo, pins only on nodes it still has", () => {
    const { result, rerender } = setup();
    act(() => {
      result.current.view.onPin("a");
      result.current.pin("d");
      result.current.view.onSelectMany(["a", "b"], "box", ["ab"]);
      result.current.remove(["c"]);
    });
    expect(result.current.pinnedIds).toEqual(["a", "d"]);
    rerender({ r: { ...RESULT, nodes: [node("a"), node("b")], edges: [] }, o: {} });
    expect(result.current.pinnedIds).toEqual(["a"]);
    expect(result.current.hasSelection).toBe(false);
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.unpin("a"));
    expect(result.current.view.pinnedIds).toEqual([]);
  });

  it("holds a lasso selection with no selected id, and takes a single node handed over to it", async () => {
    const { result } = setup();
    act(() => result.current.view.onSelectMany(["a", "c"], "lasso", []));
    expect(result.current.view.selectedId).toBeNull();
    expect(result.current.hasSelection).toBe(true);
    expect(result.current.status).toBe("2 selected");
    expect(result.current.inspector.selectedId).toBeNull();
    // A click selects one node; Shift+click on another hands it to the set with onSelect(null)
    act(() => result.current.view.onSelect("a"));
    expect(result.current.inspector.selectedId).toBe("a");
    // One event, so the microtasks run only after both calls
    await act(async () => {
      result.current.view.onSelectMany(["a", "b"], "click", ["ab"]);
      result.current.view.onSelect(null);
    });
    expect(result.current.selection).toEqual({ nodes: ["a", "b"], edges: ["ab"] });
    expect(result.current.by).toBe("click");
    // A click on the empty stage clears it
    act(() => result.current.view.onSelect(null));
    expect(result.current.hasSelection).toBe(false);
  });

  it("opens an item of the selection for the inspector, and goes back to the selection", () => {
    const onOpen = vi.fn();
    const { result } = setup({ onOpen });
    act(() => result.current.view.onSelectMany(["a", "b"], "box", ["ab"]));
    act(() => result.current.open("b"));
    expect(onOpen).toHaveBeenLastCalledWith("b");
    expect(result.current.inspector.selectedId).toBe("b");
    expect(result.current.selection.nodes).toEqual(["a", "b"]);
    act(() => result.current.back());
    expect(onOpen).toHaveBeenLastCalledWith(null);
    expect(result.current.inspector.selectedId).toBeNull();
    expect(result.current.focusRequest).toMatchObject({ target: "row", id: "b" });
    act(() => result.current.clear());
    expect(result.current.hasSelection).toBe(false);
    expect(result.current.status).toBe("Selection cleared");
  });

  it("passes the hidden categories and hide through to the view and the inspector", () => {
    const { result } = setup({ hiddenCategories: ["Person"], hide: { edge: "KNOWS" } });
    expect(result.current.view.hiddenCategories).toEqual(["Person"]);
    expect(result.current.inspector.hide).toEqual({ edge: "KNOWS" });
  });
});
