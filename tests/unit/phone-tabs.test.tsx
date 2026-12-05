import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell, PHONE_QUERY, PhoneTabs, usePhone, type PhoneTabsProps } from "../../src/index.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const TABS = [
  { id: "query", name: "Query", content: <><p>query content</p><input aria-label="Draft" /></> },
  { id: "graph", name: "Graph", content: <p>graph content</p> },
  { id: "table", name: "Table", content: <p>table content</p> },
];

function Controlled({ onChange }: { onChange?: PhoneTabsProps["onChange"] }) {
  const [active, setActive] = useState("query");
  return (
    <PhoneTabs
      tabs={TABS}
      active={active}
      onChange={(id) => {
        setActive(id);
        onChange?.(id);
      }}
    />
  );
}

function stubMatchMedia(phone: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: phone && query === PHONE_QUERY,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

describe("PhoneTabs", () => {
  it("names the tab list Views and shows the active tab's content only", () => {
    render(<Controlled />);
    expect(screen.getByRole("tablist", { name: "Views" })).toBeInTheDocument();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Query", "Graph", "Table"]);
    expect(screen.getByText("query content")).toBeVisible();
    // Inactive panels stay mounted but are hidden, so they are not in the accessibility tree
    expect(screen.queryByText("graph content")).not.toBeVisible();
    expect(screen.queryByRole("tabpanel", { name: "Graph" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  });

  it("switching away and back keeps a panel's state", () => {
    render(<Controlled />);
    fireEvent.change(screen.getByRole("textbox", { name: "Draft" }), { target: { value: "MATCH (n)" } });
    fireEvent.click(screen.getByRole("tab", { name: "Graph" }));
    expect(screen.getByText("graph content")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Draft" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Query" }));
    expect(screen.getByRole("textbox", { name: "Draft" })).toHaveValue("MATCH (n)");
  });

  it("arrow keys switch tabs", () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    screen.getByRole("tab", { name: "Query" }).focus();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Query" }), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("graph");
    expect(screen.getByRole("tab", { name: "Graph" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("graph content")).toBeVisible();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Graph" }), { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("query");
  });

  it("clicking a tab reports its id", () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    fireEvent.click(screen.getByRole("tab", { name: "Table" }));
    expect(onChange).toHaveBeenLastCalledWith("table");
  });
});

describe("AppShell on a phone", () => {
  const shell = (phone: boolean) => {
    stubMatchMedia(phone);
    return render(
      <AppShell
        variant="workbench"
        top={<header>top bar</header>}
        editor={<div>the editor</div>}
        main={<div>the graph</div>}
        status={<footer>status bar</footer>}
        phoneTabs={{ tabs: TABS, active: "query", onChange: () => {} }}
      />,
    );
  };

  it("renders the top bar, the tabs and the status bar instead of the grid under the phone query", () => {
    shell(true);
    expect(screen.getByText("top bar")).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "Views" })).toBeInTheDocument();
    expect(screen.getByText("query content")).toBeVisible();
    expect(screen.getByText("status bar")).toBeInTheDocument();
    expect(screen.queryByText("the editor")).not.toBeInTheDocument();
    expect(screen.queryByText("the graph")).not.toBeInTheDocument();
  });

  it("renders the grid when the phone query does not match", () => {
    shell(false);
    expect(screen.queryByRole("tablist", { name: "Views" })).not.toBeInTheDocument();
    expect(screen.getByText("the editor")).toBeInTheDocument();
    expect(screen.getByText("the graph")).toBeInTheDocument();
  });

  it("on a phone, sets the height of the bars below the views on the page, for a toast next to the shell", () => {
    const html = document.documentElement.style;
    shell(true);
    expect(html.getPropertyValue("--gu-shell-bottom")).toBe("71px");
    cleanup();
    expect(html.getPropertyValue("--gu-shell-bottom")).toBe("");
    shell(false);
    expect(html.getPropertyValue("--gu-shell-bottom")).toBe("");
  });

  it("at phone width without phone tabs, the bottom bars are the status bar alone", () => {
    const html = document.documentElement.style;
    stubMatchMedia(true);
    render(<AppShell variant="workbench" top={<header>top bar</header>} main={<div>the graph</div>} status={<footer>status</footer>} />);
    expect(html.getPropertyValue("--gu-shell-bottom")).toBe("26px");
    cleanup();
    expect(html.getPropertyValue("--gu-shell-bottom")).toBe("");
  });

  it("sets the bar heights on the shell root: top, status and, on a phone, the tabs", () => {
    const { container } = shell(true);
    const root = container.querySelector<HTMLElement>(".gu-shell")!;
    expect(root.style.getPropertyValue("--gu-shell-top-height")).toBe("44px");
    expect(root.style.getPropertyValue("--gu-shell-status-height")).toBe("26px");
    expect(root.style.getPropertyValue("--gu-shell-tabs-height")).toBe("45px");
    cleanup();

    const grid = shell(false).container.querySelector<HTMLElement>(".gu-shell")!;
    expect(grid.style.getPropertyValue("--gu-shell-top-height")).toBe("44px");
    expect(grid.style.getPropertyValue("--gu-shell-status-height")).toBe("26px");
    expect(grid.style.getPropertyValue("--gu-shell-tabs-height")).toBe("");
    cleanup();

    // No status bar: nothing to stay above
    stubMatchMedia(false);
    const bare = render(<AppShell variant="workbench" top={<header>top bar</header>} main={<div>the graph</div>} />);
    expect(bare.container.querySelector<HTMLElement>(".gu-shell")!.style.getPropertyValue("--gu-shell-status-height")).toBe("0px");
  });

  it("renders the grid without phoneTabs even on a phone", () => {
    stubMatchMedia(true);
    render(<AppShell variant="workbench" top={<header>top bar</header>} main={<div>the graph</div>} />);
    expect(screen.getByText("the graph")).toBeInTheDocument();
  });
});

describe("PHONE_QUERY and usePhone", () => {
  function Probe() {
    return <p>{usePhone() ? "phone" : "not a phone"}</p>;
  }

  it("PHONE_QUERY is the query AppShell switches to its tabs on", () => {
    expect(PHONE_QUERY).toBe("(max-width: 640px), (max-height: 500px)");
  });

  it("usePhone follows the phone query, and is false without matchMedia", () => {
    stubMatchMedia(true);
    render(<Probe />);
    expect(screen.getByText("phone")).toBeInTheDocument();
    cleanup();
    stubMatchMedia(false);
    render(<Probe />);
    expect(screen.getByText("not a phone")).toBeInTheDocument();
    cleanup();
    vi.unstubAllGlobals();
    expect(window.matchMedia).toBeUndefined();
    render(<Probe />);
    expect(screen.getByText("not a phone")).toBeInTheDocument();
  });

  it("usePhone updates when the query starts to match", () => {
    let listener: (() => void) | null = null;
    let matches = false;
    vi.stubGlobal("matchMedia", (query: string) => ({
      get matches() {
        return matches && query === PHONE_QUERY;
      },
      media: query,
      addEventListener: (_: string, l: () => void) => (listener = l),
      removeEventListener: () => {},
    }));
    render(<Probe />);
    expect(screen.getByText("not a phone")).toBeInTheDocument();
    matches = true;
    act(() => listener?.());
    expect(screen.getByText("phone")).toBeInTheDocument();
  });
});

describe("usePhone subscription", () => {
  function Probe() {
    return <p>{usePhone() ? "phone" : "not a phone"}</p>;
  }

  it("subscribes once, not on every render", () => {
    let adds = 0;
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: () => adds++, removeEventListener: () => {} }));
    try {
      const { rerender } = render(<Probe />);
      rerender(<Probe />);
      rerender(<Probe />);
      expect(adds).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
