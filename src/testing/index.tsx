// @grafeo-db/ui/testing: stand-ins for the WebGL views and the DOM shims jsdom needs, for an app's own unit tests.
// Mock the parts with them, importing the stubs inside the factory (vi.mock runs before the file's imports), as in
//   vi.mock("@grafeo-db/ui", async (original) => {
//     const { GraphViewStub, GraphView3DStub } = await import("@grafeo-db/ui/testing");
//     return { ...(await original<object>()), GraphView: GraphViewStub, GraphView3D: GraphView3DStub };
//   });

import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import type { GraphViewApi } from "kosmeo-view";
import type { GraphViewProps } from "../views/GraphView.js";
import type { GraphView3DApi } from "kosmeo-view";
import type { GraphView3DProps } from "../views/GraphView3D.js";
import type { Drawing } from "kosmeo-view";

/** What a stub reports it draws: the drawing of a sparse graph, nothing faded or scaled. */
const STILL_DRAWING: Drawing = { edgeAlpha: 1, edgeTint: false, nodeScale: 1, edgesOnMove: "shown", coverage: 0, medianEdge: 0, spacing: 0 };

/** What a stub was rendered with: the newest props, every render's props, and `reset()` between tests. */
export interface StubRecord<P> {
  props: P | null;
  renders: P[];
  reset(): void;
}

/** The component with its record on it, so a test reads `Stub.props` after a render. */
function recording<P, F extends (props: P) => ReactNode>(component: F): F & StubRecord<P> {
  const stub = component as F & StubRecord<P>;
  stub.props = null;
  stub.renders = [];
  stub.reset = () => {
    stub.props = null;
    stub.renders = [];
  };
  return stub;
}

/** A stable function calling the newest callback, so an effect does not run again when an inline one changes on each render. */
function useStableCallback<A extends unknown[]>(callback: ((...args: A) => void) | undefined) {
  const latest = useRef(callback);
  useLayoutEffect(() => {
    latest.current = callback;
  });
  return useCallback((...args: A) => latest.current?.(...args), []);
}

/**
 * GraphView without WebGL: it records its props (`GraphViewStub.props`, `.renders`), draws a focusable "Graph canvas"
 * in a `.gu-graph`, takes Escape in the capture phase while `connectFrom` is set (as GraphView does, marking it
 * `defaultPrevented`), and calls `onReady` once per result, with `null` when that result goes, as GraphView does. Its
 * api: `graph` answers `hasNode`, `order` and `size` for the result, `sigma` is undefined (there is no renderer),
 * `screenOf` puts every node of the result at the canvas's centre, the layout is done at once, and `settled()`
 * resolves at once, rejecting with an Error named "GraphViewGone" once the result went.
 */
export const GraphViewStub = recording<GraphViewProps, (props: GraphViewProps) => ReactNode>(
  function StubGraphView(props: GraphViewProps) {
    GraphViewStub.props = props;
    GraphViewStub.renders.push(props);
    const canvas = useRef<HTMLDivElement>(null);
    const connecting = props.connectFrom !== undefined && props.connectFrom !== null;
    useEffect(() => {
      if (!connecting) return;
      const cancel = (e: KeyboardEvent) => {
        if (e.key === "Escape") e.preventDefault();
      };
      window.addEventListener("keydown", cancel, { capture: true });
      return () => window.removeEventListener("keydown", cancel, { capture: true });
    }, [connecting]);
    const ready = useStableCallback(props.onReady);
    const { result } = props;
    useEffect(() => {
      let gone = false;
      const nodes = new Set(result?.nodes.map((n) => n.id));
      const api = {
        graph: { hasNode: (id: string) => nodes.has(id), order: nodes.size, size: result?.edges.length ?? 0 },
        sigma: undefined,
        focusTarget: () => canvas.current!,
        unpin: () => {},
        screenOf: (id: string) => {
          if (gone || !nodes.has(id) || !canvas.current) return null;
          const box = canvas.current.getBoundingClientRect();
          return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        },
        layoutState: () => "done",
        settled: () => (gone ? Promise.reject(Object.assign(new Error("The graph view is gone"), { name: "GraphViewGone" })) : Promise.resolve()),
        drawing: () => ({ ...STILL_DRAWING }),
      } as unknown as GraphViewApi;
      ready(api);
      return () => {
        gone = true;
        ready(null);
      };
    }, [result, ready]);
    return (
      <div className="gu-graph" data-layout="done">
        <div className="gu-graph-focus" ref={canvas} role="group" aria-label="Graph canvas" tabIndex={0} />
      </div>
    );
  },
);

/** GraphView3D without WebGL: it records its props (`GraphView3DStub.props`, `.renders`) and calls `onReady` once per result with an empty scene's api. */
export const GraphView3DStub = recording<GraphView3DProps, (props: GraphView3DProps) => ReactNode>(
  function StubGraphView3D(props: GraphView3DProps) {
    GraphView3DStub.props = props;
    GraphView3DStub.renders.push(props);
    const ready = useStableCallback(props.onReady);
    const { result } = props;
    useEffect(() => {
      ready({ positions: () => new Map(), camera: () => ({ position: [0, 0, 1], target: [0, 0, 0], lowered: 0 }), fit: () => {}, drawing: () => ({ ...STILL_DRAWING, depthCue: false }) } satisfies GraphView3DApi);
    }, [result, ready]);
    return <div className="gu-graph3d" data-layout="done" role="region" aria-label="3D graph" tabIndex={0} />;
  },
);

/**
 * Picks `option` in a `Select` (the kit's, which the package's forms use): clicks `combobox`, then the option of its
 * list named `option`, its whole text as a screen reader reads it (a string matches exactly, a RegExp tests it). `user`
 * is Testing Library's `userEvent.setup()`, or anything with an async `click`.
 */
export async function chooseOption(user: { click(element: Element): Promise<unknown> }, combobox: Element, option: string | RegExp): Promise<void> {
  await user.click(combobox);
  const list = combobox.ownerDocument.getElementById(combobox.getAttribute("aria-controls") ?? "");
  const options = [...(list?.querySelectorAll('[role="option"]') ?? [])];
  const name = (el: Element) => (el.textContent ?? "").replace(/\s+/g, " ").trim();
  const found = options.find((el) => (typeof option === "string" ? name(el) === option : option.test(name(el))));
  if (!found) throw new Error(`chooseOption: no option ${String(option)} in [${options.map(name).join(", ")}]`);
  await user.click(found);
}

/**
 * What jsdom lacks and the parts use: Web Animations' `getAnimations`, `scrollIntoView`, `CSS.supports`, the popover
 * API (an open popover shows, a closed one stays hidden) and `<dialog>`'s `showModal` and `close`, each only when
 * missing. With `matches`, `matchMedia` answers true for exactly those queries (`PHONE_QUERY` does not imply
 * `NARROW_QUERY`), and without it a missing `matchMedia` answers false. Call it before rendering: a hook already
 * subscribed hears no change.
 * Returns a function that undoes what this call added.
 */
export function installDomShims({ matches }: { matches?: string[] } = {}): () => void {
  const undo: (() => void)[] = [];
  const patch = <T extends object, K extends keyof T & string>(owner: T, key: K, value: T[K], always = false) => {
    if (!always && owner[key] !== undefined) return;
    const before = Object.getOwnPropertyDescriptor(owner, key);
    Object.defineProperty(owner, key, { value, configurable: true, writable: true });
    undo.push(() => void (before ? Object.defineProperty(owner, key, before) : delete owner[key]));
  };
  const media = (on: string[]) =>
    ((query: string) => ({
      matches: on.includes(query),
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  patch(window, "matchMedia", media(matches ?? []), matches !== undefined);
  patch(Element.prototype, "getAnimations", () => []);
  patch(Element.prototype, "scrollIntoView", () => {});
  // UI SDK's modal dialogs ask CSS.supports for their scroll lock, which jsdom's CSS lacks
  if (typeof CSS !== "undefined") patch(CSS, "supports", () => false);
  // jsdom hides a [popover] that is not :popover-open, which it never is: the shim marks the open ones
  patch(HTMLElement.prototype, "showPopover", function (this: HTMLElement) {
    this.setAttribute("data-gu-popover-open", "");
  });
  patch(HTMLElement.prototype, "hidePopover", function (this: HTMLElement) {
    this.removeAttribute("data-gu-popover-open");
  });
  patch(HTMLDialogElement.prototype, "showModal", function (this: HTMLDialogElement) {
    this.open = true;
  });
  patch(HTMLDialogElement.prototype, "close", function (this: HTMLDialogElement) {
    this.open = false;
  });
  if (!document.getElementById("gu-testing-popover")) {
    const style = document.createElement("style");
    style.id = "gu-testing-popover";
    style.textContent = "[popover][data-gu-popover-open] { display: block !important }";
    document.head.append(style);
    undo.push(() => style.remove());
  }
  return () => {
    for (const step of undo.reverse()) step();
  };
}
