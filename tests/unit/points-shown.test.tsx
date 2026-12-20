import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  CategoryProvider, DataTable, Inspector, NodeDetailsCard, ResultsTable, ThemeProvider, toCsv, toJson, type QueryResult,
} from "../../src/index.js";

afterEach(cleanup);

// grafeo 0.6.4's four systems, as it writes them, and the text the kit gives each
const POINTS = [
  { crs: "wgs-84", tag: { $point: { crs: "wgs-84", longitude: 4.9041, latitude: 52.3676 } }, text: "52.3676, 4.9041" },
  { crs: "wgs-84-3d", tag: { $point: { crs: "wgs-84-3d", longitude: 6.8652, latitude: 45.8326, height: 4805.59 } }, text: "45.8326, 6.8652, 4805.59 m" },
  { crs: "cartesian", tag: { $point: { crs: "cartesian", x: 3.0, y: -0.5 } }, text: "x 3, y -0.5" },
  { crs: "cartesian-3d", tag: { $point: { crs: "cartesian-3d", x: 0.1, y: 0.2, z: 0.3 } }, text: "x 0.1, y 0.2, z 0.3" },
];

const table = (rows: unknown[][]): QueryResult => ({ columns: ["place"], rows, nodes: [], edges: [] });

describe("a point in the results table", () => {
  it.each(POINTS)("shows $crs as its text, mono, the text again in its title", ({ tag, text }) => {
    render(<ResultsTable result={table([[tag]])} />);
    const cell = screen.getByRole("cell");
    expect(cell).toHaveTextContent(text);
    expect(cell).toHaveClass("gu-cell-mono");
    expect(within(cell).getByTitle(text)).toBeInTheDocument();
  });

  it("an app's formatCell still wins", () => {
    render(<ResultsTable result={table([[POINTS[0].tag]])} formatCell={() => "Amsterdam"} />);
    expect(screen.getByRole("cell")).toHaveTextContent("Amsterdam");
  });

  it("a list of points, and a map shaped like one, keep their JSON", () => {
    const list = [POINTS[0].tag, null];
    const map = { $point: { x: 1, y: 2 }, name: "Paris" };
    render(<ResultsTable result={table([[list], [map]])} />);
    const [first, second] = screen.getAllByRole("cell");
    expect(first).toHaveTextContent(toJson(list));
    expect(second).toHaveTextContent(toJson(map));
  });

  it("Copy CSV and the JSON keep the tag", () => {
    const result = table([[POINTS[0].tag]]);
    expect(toCsv(result.columns, result.rows)).toContain('"{""$point"":{""crs"":""wgs-84"",""longitude"":4.9041,""latitude"":52.3676}}"');
    expect(toJson(result.rows)).toContain('"$point"');
  });
});

describe("a point in a DataTable", () => {
  it.each(POINTS)("shows $crs as its text, the text again in its title", ({ tag, text }) => {
    render(<DataTable label="Places" columns={[{ key: "place", header: "Place" }]} rows={[{ id: 1, place: tag }]} rowKey={(row) => row.id} />);
    const cell = screen.getByRole("cell");
    expect(cell).toHaveTextContent(text);
    expect(within(cell).getByTitle(text)).toBeInTheDocument();
  });
});

describe("a point in the inspector", () => {
  const inspect = (properties: Record<string, unknown>) =>
    render(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={{ columns: [], rows: [], nodes: [{ id: "a", labels: ["Place"], properties: { name: "Here", ...properties } }], edges: [] }} selectedId="a" onSelect={() => {}} />
        </CategoryProvider>
      </ThemeProvider>,
    );

  it.each(POINTS)("shows $crs as its text", ({ tag, text }) => {
    inspect({ location: tag });
    expect(screen.getByText("location")).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("a map shaped like a point keeps its JSON", () => {
    inspect({ location: { $point: { longitude: 4.9, latitude: 95 } } });
    expect(screen.getByText('{"$point":{"longitude":4.9,"latitude":95}}')).toBeInTheDocument();
  });
});

describe("a point on the kit's details card, through the root", () => {
  it("shows as the kit writes it", () => {
    render(
      <CategoryProvider>
        <NodeDetailsCard name="Amsterdam" labels={["City"]} properties={{ name: "Amsterdam", location: POINTS[0].tag }} anchor={{ x: 200, y: 120 }} sheet={false} onClose={() => {}} />
      </CategoryProvider>,
    );
    expect(within(screen.getByRole("dialog")).getByText("52.3676, 4.9041")).toBeInTheDocument();
  });
});
