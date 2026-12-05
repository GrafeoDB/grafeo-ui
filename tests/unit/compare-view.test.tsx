import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CompareView, RUNNING_NOTE } from "../../src/index.js";

afterEach(cleanup);

describe("CompareView", () => {
  it("marks only the row whose count differs from the first successful row", () => {
    render(
      <CompareView
        running={false}
        rows={[
          { language: "gql", rows: null, timeMs: null, error: "Syntax error near MATCH." },
          { language: "cypher", rows: 1234, timeMs: 4.25 },
          { language: "gremlin", rows: 1234, timeMs: 9 },
          { language: "sparql", rows: 7, timeMs: 12 },
        ]}
      />,
    );
    const table = screen.getByRole("table", { name: "Compare" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(4);
    expect(rows[0]).not.toHaveTextContent("Differs");
    expect(rows[1]).not.toHaveTextContent("Differs");
    expect(rows[2]).not.toHaveTextContent("Differs");
    expect(rows[3]).toHaveTextContent("Differs");
    expect(within(table).getAllByText("Differs")).toHaveLength(1);
    expect(rows[0]).toHaveTextContent("Syntax error near MATCH.");
    expect(rows[1]).toHaveTextContent("1,234");
    expect(rows[1]).toHaveTextContent("4.25 ms");
    expect(rows[0]).toHaveTextContent("GQL");
  });

  it("shows the running note while there are no rows yet", () => {
    render(<CompareView rows={[]} running />);
    expect(screen.getByText(RUNNING_NOTE)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("asks for a query when empty and idle", () => {
    render(<CompareView rows={[]} running={false} />);
    expect(screen.getByText("Pick a query to compare.")).toBeInTheDocument();
  });

  it("shows a Query column when a row has the query it ran", () => {
    render(
      <CompareView
        running={false}
        rows={[
          { language: "gql", rows: 2, timeMs: 1, query: "MATCH (n) RETURN n" },
          { language: "cypher", rows: 2, timeMs: 1, query: "g.V()" },
        ]}
      />,
    );
    const table = screen.getByRole("table", { name: "Compare" });
    expect(within(table).getByRole("columnheader", { name: "Query" })).toBeInTheDocument();
    expect(within(table).getByText("MATCH (n) RETURN n")).toBeInTheDocument();
  });

  it("has no Query column when no row has a query", () => {
    render(<CompareView running={false} rows={[{ language: "gql", rows: 2, timeMs: 1 }]} />);
    expect(screen.queryByRole("columnheader", { name: "Query" })).toBeNull();
  });

  it("with rows and running, shows the running note above the table", () => {
    render(<CompareView running rows={[{ language: "gql", rows: 2, timeMs: 1 }]} />);
    const note = screen.getByText(RUNNING_NOTE);
    const table = screen.getByRole("table", { name: "Compare" });
    expect(note.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("CompareView scroll region", () => {
  it("is a tab stop only while its table overflows, so a keyboard can scroll it", () => {
    const rows = [{ language: "gql" as const, rows: 1, timeMs: 2 }];
    const { rerender } = render(<CompareView rows={rows} running={false} />);
    const region = screen.getByRole("region", { name: "Results per language" });
    expect(region).not.toHaveAttribute("tabindex");
    Object.defineProperty(region, "scrollWidth", { value: 900, configurable: true });
    Object.defineProperty(region, "clientWidth", { value: 300, configurable: true });
    rerender(<CompareView rows={[...rows]} running={false} />);
    expect(region).toHaveAttribute("tabindex", "0");
  });
});
