import { cleanup, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PhoneTabs, ThemeProvider, TopBar } from "../../src/index.js";

afterEach(cleanup);

describe("TopBar home link", () => {
  it("with href, the mark and the app name are one link home, named by the app", () => {
    render(
      <ThemeProvider>
        <TopBar appName="Playground" version="0.6.3" href="/" />
      </ThemeProvider>,
    );
    const home = screen.getByRole("link", { name: "Playground" });
    expect(home).toHaveAttribute("href", "/");
    expect(within(home).getByText("Playground")).toBeInTheDocument();
    expect(home.querySelector("img.gu-topbar-mark")).not.toBeNull();
    // The version is not part of the link
    expect(within(home).queryByText("0.6.3")).toBeNull();
    expect(screen.getByText("0.6.3")).toBeInTheDocument();
  });

  it("without href there is no link, as before", () => {
    render(
      <ThemeProvider>
        <TopBar appName="Playground" />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Playground").parentElement).toHaveClass("gu-topbar-brand");
  });

  it("the link has the focus ring and keeps the bar's text colour", () => {
    const css = readFileSync(path.join(import.meta.dirname, "../../src/shell/shell.css"), "utf8");
    const rule = (selector: string) => {
      const at = css.indexOf(`${selector} {`);
      expect(at, selector).toBeGreaterThanOrEqual(0);
      return css.slice(at, css.indexOf("}", at));
    };
    expect(rule(".gu-topbar-home")).toMatch(/color:\s*inherit/);
    expect(rule(".gu-topbar-home:focus-visible")).toMatch(/outline:\s*var\(--gu-focus-width\) solid var\(--gu-ring\)/);
  });
});

describe("PhoneTabs count", () => {
  it("a tab's count shows after its name and is read with its unit; a tab without one keeps its name", () => {
    render(
      <PhoneTabs
        tabs={[
          { id: "graph", name: "Graph", content: <p>graph</p> },
          { id: "table", name: "Table", count: 1234, countLabel: "rows", content: <p>table</p> },
        ]}
        active="graph"
        onChange={() => {}}
      />,
    );
    const table = screen.getByRole("tab", { name: "Table, 1,234 rows" });
    expect(within(table).getByText("1,234")).toHaveClass("gu-phone-count");
    // The name holds the visible words, "Table" and "1,234", in order (WCAG 2.5.3); the comma and the unit are not drawn
    expect(table).toHaveAttribute("aria-label", "Table, 1,234 rows");
    expect(table).toHaveTextContent(/^Table 1,234$/);
    expect(screen.getByRole("tab", { name: "Graph" })).toBeInTheDocument();
  });

  it("a count of 0 still shows; without a unit the count alone is read", () => {
    render(<PhoneTabs tabs={[{ id: "table", name: "Table", count: 0, content: null }]} active="table" onChange={() => {}} />);
    expect(screen.getByRole("tab", { name: "Table, 0" })).toBeInTheDocument();
  });
});
