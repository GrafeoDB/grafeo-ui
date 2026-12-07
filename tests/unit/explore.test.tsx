import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GraphViewProps } from "../../src/graph/GraphView.js";
import type { GraphView3DProps } from "../../src/graph3d/GraphView3D.js";

// The views are stubs, with the stage's tools: these tests are about the toolbar driving them and the URL, not about laying out
vi.mock("../../src/graph/GraphView.js", async (original) => ({
  ...(await original<typeof import("../../src/graph/GraphView.js")>()),
  GraphView: ({ layout, hide, nodes, layoutOptions, tools }: GraphViewProps) => (
    <div data-testid="view" data-layout={layout} data-hide={JSON.stringify(hide)} data-nodes={nodes?.length} data-options={JSON.stringify(layoutOptions)}>
      {tools}
    </div>
  ),
}));
vi.mock("../../src/graph3d/GraphView3D.js", () => ({
  GraphView3D: ({ layout, nodes, tools }: GraphView3DProps) => (
    <div data-testid="view3d" data-layout={layout} data-nodes={nodes?.length}>
      {tools}
    </div>
  ),
}));

// A kosmeo build without "springs" yet, and without focus in 3D
vi.mock("kosmeo", () => ({
  default: async () => {},
  Options: class {
    preset?: string;
    dimensions?: number;
    free() {}
  },
  Layout: class {
    constructor(_n: number, _edges: number[], options: { preset?: string; dimensions?: number }) {
      if (options.preset === "springs") throw new Error("springs: the spring engine isn't built yet");
      if (options.preset === "focus" && options.dimensions === 3) throw new Error("focus isn't built in 3D yet");
    }
    free() {}
  },
}));

const { ExplorePart } = await import("../../demo/explore.js");

afterEach(() => {
  cleanup();
  history.replaceState(null, "", "/");
});

async function pick(menu: RegExp, item: string) {
  await userEvent.click(screen.getByRole("button", { name: menu }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}

describe("the explore page", () => {
  it("starts from the URL's graph and layout", () => {
    history.replaceState(null, "", "/?part=explore&graph=tree-100&layout=radial&hide=auto");
    render(<ExplorePart />);
    expect(screen.getByRole("button", { name: "Graph: Random tree 100" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Layout: radial" })).toBeTruthy();
    const view = screen.getByTestId("view");
    expect(view.dataset.layout).toBe("radial");
    expect(view.dataset.nodes).toBe("100");
    expect(view.dataset.hide).toBe('"auto"');
  });

  it("lays out with the picked layout and graph, and keeps both in the URL", async () => {
    history.replaceState(null, "", "/?part=explore");
    render(<ExplorePart />);
    expect(screen.getByTestId("view").dataset.layout).toBe("classic");

    await pick(/^Layout:/, "tree");
    expect(screen.getByTestId("view").dataset.layout).toBe("tree");
    await waitFor(() => expect(new URLSearchParams(location.search).get("layout")).toBe("tree"));

    await pick(/^Graph:/, "Random DAG 100");
    expect(screen.getByTestId("view").dataset.nodes).toBe("100");
    await waitFor(() => expect(new URLSearchParams(location.search).get("graph")).toBe("dag-100"));
    expect(new URLSearchParams(location.search).get("layout")).toBe("tree");

    // 2.5D starts from auto
    await userEvent.click(screen.getByRole("radio", { name: "2.5D" }));
    expect(screen.getByTestId("view").dataset.hide).toBe('"auto"');
    await waitFor(() => expect(new URLSearchParams(location.search).get("hide")).toBe("auto"));
    expect(new URLSearchParams(location.search).get("dimension")).toBe("2.5d");
  });

  it("hides a type of the dataset's, by node label or relationship type", async () => {
    history.replaceState(null, "", "/?part=explore&layout=classic&dimension=2.5d");
    render(<ExplorePart />);
    await pick(/^Hide:/, "City");
    expect(screen.getByTestId("view").dataset.hide).toBe('{"node":"City"}');
    await waitFor(() => expect(new URLSearchParams(location.search).get("hide")).toBe("node:City"));
    await pick(/^Hide:/, "LIVES_IN");
    expect(screen.getByTestId("view").dataset.hide).toBe('{"edge":"LIVES_IN"}');
    expect(screen.getByRole("button", { name: "Hide: LIVES_IN" })).toBeTruthy();
  });

  it("offers a preset kosmeo hasn't built with kosmeo's reason", async () => {
    history.replaceState(null, "", "/?part=explore&layout=classic");
    render(<ExplorePart />);
    await waitFor(() => expect(screen.getByRole("toolbar", { name: "Explore" }).hasAttribute("data-probed")).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: /^Layout:/ }));
    const springs = await screen.findByRole("menuitem", { name: "springs" });
    expect(springs.getAttribute("aria-disabled")).toBeNull();
    expect(springs.textContent).toContain("isn't built yet");
    await userEvent.click(springs);
    expect(screen.getByTestId("view").dataset.layout).toBe("springs");
  });

  it("names each layout in 3D by its 3D name, and says which have no 3D form yet", async () => {
    history.replaceState(null, "", "/?part=explore&layout=classic&hide=auto");
    render(<ExplorePart />);
    await waitFor(() => expect(screen.getByRole("toolbar", { name: "Explore" }).hasAttribute("data-probed")).toBe(true));
    await userEvent.click(screen.getByRole("radio", { name: "3D" }));
    expect(screen.queryByTestId("view")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /^Layout:/ }));
    const orbit = await screen.findByRole("menuitem", { name: "orbit (focus)" });
    expect(orbit.textContent).toContain("no 3D form yet: focus isn't built in 3D yet");
    const ball = screen.getByRole("menuitem", { name: "ball (circle)" });
    expect(ball.textContent).not.toContain("no 3D form");
    await userEvent.click(ball);
    // The views take the 2D name; hide starts off in 3D
    expect(screen.getByTestId("view3d").dataset.layout).toBe("circle");
    expect(screen.getByRole("button", { name: "Hide: off" })).not.toHaveAttribute("aria-disabled");
    await waitFor(() => expect(new URLSearchParams(location.search).get("layout")).toBe("circle"));
    expect(new URLSearchParams(location.search).get("dimension")).toBe("3d");
  });

  it("reads a 3D name in the URL as its 2D layout, in 3D", () => {
    history.replaceState(null, "", "/?part=explore&layout=cone");
    render(<ExplorePart />);
    expect(screen.getByTestId("view3d").dataset.layout).toBe("tree");
    expect(screen.getByRole("button", { name: "Layout: cone (tree)" })).toBeTruthy();
  });

  it("sets kosmeo's options from the Options fold, into the layout and the URL", async () => {
    history.replaceState(null, "", "/?part=explore&layout=tree&o.blockWidth=4");
    render(<ExplorePart />);
    expect(JSON.parse(screen.getByTestId("view").dataset.options!)).toEqual({ blockWidth: 4 });
    // Open from the start: the URL sets an option
    expect(screen.getByRole("button", { name: "Options" })).toHaveAttribute("aria-expanded", "true");
    await userEvent.click((await screen.findAllByRole("button", { name: "off" }))[0]);
    expect(JSON.parse(screen.getByTestId("view").dataset.options!)).toEqual({ leafStacking: false, blockWidth: 4 });
    await waitFor(() => expect(new URLSearchParams(location.search).get("o.leafStacking")).toBe("false"));
    // Auto again: the option is unset, kosmeo's default
    await userEvent.click(screen.getAllByRole("button", { name: "auto" })[1]);
    expect(JSON.parse(screen.getByTestId("view").dataset.options!)).toEqual({ blockWidth: 4 });
    await waitFor(() => expect(new URLSearchParams(location.search).has("o.leafStacking")).toBe(false));
  });
});
