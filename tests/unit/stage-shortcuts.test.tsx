import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useLayoutEffect, useRef } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { GraphView3DApi, GraphViewApi } from "kosmeo-view";
import {
  ConfirmDialog, ShortcutHelp, STAGE_KEYSHORTCUTS, STAGE_SHORTCUTS, useStageShortcuts, useWorkingSet,
  type Dimension, type QueryResult, type WorkingSet,
} from "../../src/index.js";

const KEY = "test-character-keys";

beforeEach(() => localStorage.clear());
// jsdom has no isContentEditable, which the kit's isEditableTarget and UI SDK read for an editor like CodeMirror
const editable = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "isContentEditable");
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "isContentEditable", {
    configurable: true,
    get(this: HTMLElement) {
      return this.closest('[contenteditable]:not([contenteditable="false"])') !== null;
    },
  });
});
afterAll(() => {
  if (editable) Object.defineProperty(HTMLElement.prototype, "isContentEditable", editable);
  else delete (HTMLElement.prototype as { isContentEditable?: boolean }).isContentEditable;
});
afterEach(cleanup);

const RESULT: QueryResult = {
  columns: [],
  rows: [],
  nodes: [
    { id: "a", labels: ["Person"], properties: { name: "Richard" } },
    { id: "b", labels: ["Person"], properties: { name: "Jared" } },
  ],
  edges: [],
};

const seen: { ws?: WorkingSet; view?: ReturnType<typeof useStageShortcuts>["view"] } = {};
const fit2d = vi.fn();
const fit3d = vi.fn();

interface StageProps {
  dimension?: Dimension;
  enabled?: boolean;
  wrapper?: "inert" | "hidden";
  characterKeys?: string;
}

/** A stage with the keys, a field, an editor, a menu and the help, as an app has them. */
function Stage({ dimension = "2d", enabled, wrapper, characterKeys }: StageProps) {
  const stage = useRef<HTMLDivElement>(null);
  const ws = useWorkingSet(RESULT, { stage });
  const keys = useStageShortcuts({ stage, enabled, dimension, workingSet: ws, characterKeys });
  useLayoutEffect(() => {
    seen.ws = ws;
    seen.view = keys.view;
  });
  // The views hand their APIs over once drawn
  const { onReady } = ws.view;
  const { onReady: onReady3d } = ws.view3d;
  useLayoutEffect(() => {
    onReady({ fit: fit2d, focusTarget: () => null } as unknown as GraphViewApi);
    onReady3d({ fit: fit3d } as unknown as GraphView3DApi);
  }, [onReady, onReady3d]);
  return (
    <>
      <div {...(wrapper === "inert" ? { inert: true } : wrapper === "hidden" ? { hidden: true } : {})}>
        <div ref={stage} tabIndex={-1} aria-label="Graph" />
      </div>
      <input aria-label="Name" />
      <div contentEditable aria-label="Query editor" role="textbox" suppressContentEditableWarning />
      <div role="menu" aria-label="Actions">
        <button type="button" role="menuitem">
          Expand
        </button>
      </div>
      <ShortcutHelp shortcuts={keys.shortcuts} characterKeys={characterKeys} />
    </>
  );
}

const press = (key: string, target: Element = document.body) => fireEvent.keyDown(target, { key });
const status = () => seen.ws!.status;

describe("useStageShortcuts", () => {
  it("B and S turn box and lasso select on and off, each saying so", () => {
    render(<Stage />);
    expect(seen.view?.selectionMode).toBe("click");
    press("b");
    expect(seen.view?.selectionMode).toBe("box");
    expect(status()).toBe("Box select on");
    press("b");
    expect(seen.view?.selectionMode).toBe("click");
    expect(status()).toBe("Box select off");
    press("s");
    expect(seen.view?.selectionMode).toBe("lasso");
    expect(status()).toBe("Lasso select on");
    press("b");
    expect(seen.view?.selectionMode).toBe("box");
    press("s");
    press("s");
    expect(seen.view?.selectionMode).toBe("click");
    expect(status()).toBe("Lasso select off");
  });

  it("L turns the labels off and on, and F fits the graph", () => {
    fit2d.mockClear();
    render(<Stage />);
    expect(seen.view?.showLabels).toBe(true);
    press("l");
    expect(seen.view?.showLabels).toBe(false);
    expect(status()).toBe("Labels off");
    press("l");
    expect(status()).toBe("Labels on");
    press("f");
    expect(fit2d).toHaveBeenCalledOnce();
    expect(status()).toBe("Graph fitted");
  });

  it("in 3D, B and S say they work in 2D, and F fits the 3D view", () => {
    fit3d.mockClear();
    render(<Stage dimension="3d" />);
    press("b");
    expect(seen.view?.selectionMode).toBe("click");
    expect(status()).toBe("B and S work in 2D");
    press("f");
    expect(fit3d).toHaveBeenCalledOnce();
  });

  it("Escape clears the selection, unless the view took that Escape", () => {
    render(<Stage />);
    act(() => seen.ws!.view.onSelectMany(["a", "b"], "box", []));
    const take = (event: KeyboardEvent) => event.preventDefault();
    window.addEventListener("keydown", take, true);
    press("Escape");
    window.removeEventListener("keydown", take, true);
    expect(seen.ws!.hasSelection).toBe(true);
    press("Escape");
    expect(seen.ws!.hasSelection).toBe(false);
  });

  it("acts on no key typed in a field, the editor or a menu", () => {
    render(<Stage />);
    for (const target of [screen.getByRole("textbox", { name: "Name" }), screen.getByRole("textbox", { name: "Query editor" }), screen.getByRole("menuitem")]) {
      for (const key of ["b", "s", "l", "f"]) press(key, target);
    }
    expect(seen.view?.selectionMode).toBe("click");
    expect(seen.view?.showLabels).toBe(true);
    expect(status()).toBe("");
  });

  it("acts on no key with enabled false, or while the stage is inert or hidden", () => {
    const { rerender } = render(<Stage enabled={false} />);
    press("b");
    expect(seen.view?.selectionMode).toBe("click");
    rerender(<Stage wrapper="inert" />);
    press("b");
    expect(seen.view?.selectionMode).toBe("click");
    rerender(<Stage wrapper="hidden" />);
    press("b");
    expect(seen.view?.selectionMode).toBe("click");
    rerender(<Stage />);
    press("b");
    expect(seen.view?.selectionMode).toBe("box");
  });

  it("acts on no key under an open dialog", async () => {
    render(
      <>
        <ConfirmDialog open title="Delete movies?" body="Gone for good." confirmLabel="Delete" onConfirm={() => {}} onCancel={() => {}} />
        <Stage />
      </>,
    );
    await screen.findByRole("alertdialog");
    press("b");
    expect(seen.view?.selectionMode).toBe("click");
  });

  it("lists every key with its action for the help, and gives aria-keyshortcuts for an app's controls", async () => {
    expect(STAGE_SHORTCUTS.map((s) => s.action)).toEqual([
      "Box select on or off (2D)",
      "Lasso select on or off (2D)",
      "Labels on or off",
      "Fit the graph to the view",
      "Clear the selection",
    ]);
    // formatShortcut keeps each key left to right in any text direction
    expect(STAGE_SHORTCUTS.map((s) => s.keys.join("").replace(/[\u2066\u2069]/g, ""))).toEqual(["B", "S", "L", "F", "Esc"]);
    expect(STAGE_KEYSHORTCUTS).toEqual({ box: "B", lasso: "S", labels: "L", fit: "F", clear: "Escape" });
    render(<Stage />);
    press("?");
    const dialog = await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    for (const s of STAGE_SHORTCUTS) expect(dialog).toHaveTextContent(s.action);
  });
});

describe("the switch for single-key shortcuts", () => {
  it("shows in the help only with a key", async () => {
    render(<Stage />);
    fireEvent.click(screen.getByRole("button", { name: "Keyboard shortcuts" }));
    await screen.findByRole("dialog", { name: "Keyboard shortcuts" });
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("turns B, S, L, F and ? off, leaves Escape on, and stays off after a reload", async () => {
    const { unmount } = render(<Stage characterKeys={KEY} />);
    fireEvent.click(screen.getByRole("button", { name: "Keyboard shortcuts" }));
    const box = await screen.findByRole("checkbox", { name: "Single-key shortcuts" });
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect(box).not.toBeChecked();
    expect(localStorage.getItem(KEY)).toBe("off");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: "Keyboard shortcuts" })).not.toHaveAttribute("aria-keyshortcuts");
    for (const key of ["b", "s", "l", "f"]) press(key);
    expect(seen.view?.selectionMode).toBe("click");
    expect(seen.view?.showLabels).toBe(true);
    fireEvent.keyDown(document.body, { key: "?", shiftKey: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => seen.ws!.view.onSelectMany(["a", "b"], "box", []));
    press("Escape");
    expect(seen.ws!.hasSelection).toBe(false);
    unmount();
    render(<Stage characterKeys={KEY} />);
    press("b");
    expect(seen.view?.selectionMode).toBe("click");
    fireEvent.click(screen.getByRole("button", { name: "Keyboard shortcuts" }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Single-key shortcuts" }));
    expect(localStorage.getItem(KEY)).toBe("on");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    press("b");
    expect(seen.view?.selectionMode).toBe("box");
  });
});
