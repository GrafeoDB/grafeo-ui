import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Select, type GraphView3DApi, type GraphViewApi, type QueryResult } from "../../src/index.js";
import { chooseOption, GraphView3DStub, GraphViewStub, installDomShims } from "../../src/testing/index.js";

afterEach(() => {
  cleanup();
  GraphViewStub.reset();
  GraphView3DStub.reset();
});

const result: QueryResult = { columns: [], rows: [], nodes: [], edges: [] };

describe("GraphViewStub", () => {
  it("records its props, draws the Graph canvas and hands out an api with it as the focus target", () => {
    const onReady = vi.fn<(api: GraphViewApi | null) => void>();
    const { rerender } = render(<GraphViewStub result={result} onReady={onReady} highlight="a" />);
    rerender(<GraphViewStub result={result} onReady={onReady} highlight="b" />);
    expect(GraphViewStub.props?.highlight).toBe("b");
    expect(GraphViewStub.renders.map((p) => p.highlight)).toEqual(["a", "b"]);
    const canvas = screen.getByRole("group", { name: "Graph canvas" });
    const api = onReady.mock.calls[0][0]!;
    expect(api.focusTarget()).toBe(canvas);
    expect(api.layoutState()).toBe("done");
    expect(api.screenOf("x")).toBeNull();
    expect(api.sigma).toBeUndefined();
  });

  it("an inline onReady that sets state renders a bounded number of times, with one api per result", () => {
    let renders = 0;
    const apis: (GraphViewApi | null)[] = [];
    function App() {
      const [, setApi] = useState<GraphViewApi | null>(null);
      renders++;
      return (
        <GraphViewStub
          result={result}
          onReady={(api) => {
            apis.push(api);
            setApi(api);
          }}
        />
      );
    }
    render(<App />);
    expect(renders).toBeLessThan(5);
    expect(apis).toHaveLength(1);
  });

  it("a new result hands out a new api; the old one's settled() rejects with GraphViewGone, as does an unmounted one's", async () => {
    const onReady = vi.fn<(api: GraphViewApi | null) => void>();
    const people: QueryResult = { columns: [], rows: [], nodes: [{ id: "a", labels: [], properties: {} }, { id: "b", labels: [], properties: {} }], edges: [{ id: "e", source: "a", target: "b", type: "KNOWS", properties: {} }] };
    const { rerender, unmount } = render(<GraphViewStub result={result} onReady={onReady} />);
    const first = onReady.mock.calls[0][0]!;
    await expect(first.settled()).resolves.toBeUndefined();
    rerender(<GraphViewStub result={people} onReady={onReady} />);
    expect(onReady.mock.calls.map(([api]) => api === null)).toEqual([false, true, false]);
    await expect(first.settled()).rejects.toMatchObject({ name: "GraphViewGone" });
    const second = onReady.mock.calls[2][0]!;
    expect([second.graph.hasNode("a"), second.graph.hasNode("x"), second.graph.order, second.graph.size]).toEqual([true, false, 2, 1]);
    // A node of the result is drawn somewhere on the canvas; one it lacks is not
    expect(second.screenOf("a")).toEqual({ x: expect.any(Number), y: expect.any(Number) });
    expect(second.screenOf("x")).toBeNull();
    unmount();
    expect(onReady).toHaveBeenLastCalledWith(null);
    await expect(second.settled()).rejects.toMatchObject({ name: "GraphViewGone" });
  });

  it("takes Escape in the capture phase while connecting, as GraphView does", () => {
    const seen: boolean[] = [];
    const listen = (e: KeyboardEvent) => seen.push(e.defaultPrevented);
    window.addEventListener("keydown", listen);
    const { rerender } = render(<GraphViewStub result={result} connectFrom="a" />);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    rerender(<GraphViewStub result={result} connectFrom={null} />);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    window.removeEventListener("keydown", listen);
    expect(seen).toEqual([true, false]);
  });
});

describe("GraphView3DStub", () => {
  it("records its props and hands out an empty scene's api", () => {
    const onReady = vi.fn();
    render(<GraphView3DStub result={result} showLabels={false} onReady={onReady} />);
    expect(GraphView3DStub.props?.showLabels).toBe(false);
    expect(onReady.mock.calls[0][0].positions().size).toBe(0);
  });

  it("an inline onReady that sets state fires once per result, not per render", () => {
    let calls = 0;
    function App() {
      const [, setApi] = useState<GraphView3DApi | null>(null);
      return (
        <GraphView3DStub
          result={result}
          onReady={(api) => {
            calls++;
            setApi(api);
          }}
        />
      );
    }
    render(<App />);
    expect(calls).toBe(1);
  });
});

describe("installDomShims", () => {
  it("matches the given media queries and adds what jsdom lacks", () => {
    const restoreFirst = installDomShims({ matches: ["(max-width: 640px), (max-height: 500px)"] });
    expect(window.matchMedia("(max-width: 640px), (max-height: 500px)").matches).toBe(true);
    expect(window.matchMedia("(max-width: 899.98px)").matches).toBe(false);
    expect(typeof Element.prototype.scrollIntoView).toBe("function");
    expect(typeof HTMLElement.prototype.showPopover).toBe("function");
    const dialog = document.createElement("dialog");
    dialog.showModal();
    expect(dialog.open).toBe(true);
    const restore = installDomShims();
    expect(document.querySelectorAll("#gu-testing-popover")).toHaveLength(1);
    // The second call added nothing, so its restore leaves the first's shims in place
    restore();
    expect(window.matchMedia("(max-width: 640px), (max-height: 500px)").matches).toBe(true);
    expect(document.getElementById("gu-testing-popover")).not.toBeNull();
    restoreFirst();
  });

  it("patches only what is missing, leaves an app's own matchMedia alone without matches, and restore undoes it", () => {
    const own = vi.fn() as unknown as typeof window.matchMedia;
    window.matchMedia = own;
    const ownScroll = () => {};
    Element.prototype.scrollIntoView = ownScroll;
    try {
      const restore = installDomShims();
      expect(window.matchMedia).toBe(own);
      expect(Element.prototype.scrollIntoView).toBe(ownScroll);
      restore();
      const withMatches = installDomShims({ matches: ["(prefers-reduced-motion: reduce)"] });
      expect(window.matchMedia).not.toBe(own);
      withMatches();
      expect(window.matchMedia).toBe(own);
      expect(document.getElementById("gu-testing-popover")).toBeNull();
    } finally {
      delete (window as Partial<Window>).matchMedia;
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("shows an open popover and keeps a closed one hidden", () => {
    const showPopover = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "showPopover");
    const hidePopover = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "hidePopover");
    // As in jsdom without this repo's own test setup
    delete (HTMLElement.prototype as Partial<HTMLElement>).showPopover;
    delete (HTMLElement.prototype as Partial<HTMLElement>).hidePopover;
    const styles = [...document.head.querySelectorAll("style")];
    styles.forEach((s) => s.remove());
    const restore = installDomShims();
    const popup = document.body.appendChild(document.createElement("div"));
    popup.setAttribute("popover", "auto");
    try {
      expect(getComputedStyle(popup).display).toBe("none");
      popup.showPopover();
      expect(getComputedStyle(popup).display).toBe("block");
      popup.hidePopover();
      expect(getComputedStyle(popup).display).toBe("none");
    } finally {
      popup.remove();
      restore();
      expect(HTMLElement.prototype.showPopover).toBeUndefined();
      document.head.append(...styles);
      Object.defineProperty(HTMLElement.prototype, "showPopover", showPopover!);
      Object.defineProperty(HTMLElement.prototype, "hidePopover", hidePopover!);
    }
  });
});

describe("chooseOption", () => {
  const OPTIONS = [
    { value: "cosine", label: "Cosine" },
    { value: "dot", label: "Dot product", detail: "For normalised vectors." },
  ];
  function Metric({ onChange }: { onChange(value: string): void }) {
    const [value, setValue] = useState<string | null>("cosine");
    return (
      <Select
        aria-label="Metric"
        options={OPTIONS}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    );
  }

  it("opens the select and picks the option by its whole text, or by a pattern", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Metric onChange={onChange} />);
    const metric = screen.getByRole("combobox", { name: "Metric" });
    await chooseOption(user, metric, "Dot product For normalised vectors.");
    expect(onChange).toHaveBeenLastCalledWith("dot");
    expect(metric).toHaveTextContent("Dot product");
    await chooseOption(user, metric, /^Cos/);
    expect(onChange).toHaveBeenLastCalledWith("cosine");
  });

  it("names the options it found when none matches", async () => {
    render(<Metric onChange={() => {}} />);
    await expect(chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "Metric" }), "Dot")).rejects.toThrow(
      "chooseOption: no option Dot in [Cosine, Dot product For normalised vectors.]",
    );
  });
});
