import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CategoryProvider, DataTable, Inspector, ResultsTable, ThemeProvider, toCsv, toJson } from "../../src/index.js";
import { taggedText } from "../../src/result/tagged.js";

afterEach(cleanup);

// The values are grafeo's json.rs cases (bindings/common, value_to_json and its tests)
const XSD_DATE = "http://www.w3.org/2001/XMLSchema#date";
const term = (content: unknown) => ({ $term: content });

describe("taggedText", () => {
  it("names the floats JSON can't write, and gives a tagged number its value", () => {
    expect(taggedText({ $float: "NaN" })).toBe("NaN");
    expect(taggedText({ $float: "Infinity" })).toBe("Infinity");
    expect(taggedText({ $float: "-Infinity" })).toBe("-Infinity");
    expect(taggedText({ $float: 3 })).toBe("3");
  });

  it("gives a decimal its digits with their scale", () => {
    expect(taggedText({ $decimal: "-1.50" })).toBe("-1.50");
    expect(taggedText({ $decimal: "9".repeat(38) })).toBe("9".repeat(38));
    expect(taggedText({ $decimal: ".5" })).toBe(".5");
  });

  it("counts bytes from their base64", () => {
    expect(taggedText({ $bytes: "AQID/w==" })).toBe("4 bytes");
    expect(taggedText({ $bytes: "AQL/" })).toBe("3 bytes");
    expect(taggedText({ $bytes: "AQ==" })).toBe("1 byte");
    expect(taggedText({ $bytes: "" })).toBe("0 bytes");
  });

  it("writes each kind of RDF term as N-Triples does", () => {
    expect(taggedText(term({ type: "uri", value: "http://example.org/Kraków" }))).toBe("<http://example.org/Kraków>");
    expect(taggedText(term({ type: "bnode", value: "b0" }))).toBe("_:b0");
    expect(taggedText(term({ type: "literal", value: "Apple" }))).toBe('"Apple"');
    expect(taggedText(term({ type: "literal", value: "Pomme", "xml:lang": "fr" }))).toBe('"Pomme"@fr');
    expect(taggedText(term({ type: "literal", value: "Pomme", "xml:lang": "FR" }))).toBe('"Pomme"@fr');
    expect(taggedText(term({ type: "literal", value: "2026-01-15", datatype: XSD_DATE }))).toBe(`"2026-01-15"^^<${XSD_DATE}>`);
    expect(taggedText(term({ type: "literal", value: "Apple", datatype: "http://www.w3.org/2001/XMLSchema#string" }))).toBe('"Apple"');
    expect(taggedText(term({ type: "literal", value: 'say "hi"\n' }))).toBe('"say \\"hi\\"\\n"');
  });

  it("gives a counter its total, exactly past 2^53", () => {
    expect(taggedText({ $gcounter: { "node-a": 10, "node-b": 5 } })).toBe("15");
    expect(taggedText({ $pncounter: { pos: { r1: 8 }, neg: { r1: 3 } } })).toBe("5");
    expect(taggedText({ $pncounter: { pos: {}, neg: { r1: 3 } } })).toBe("-3");
    expect(taggedText({ $gcounter: { a: 2n ** 63n, b: 1 } })).toBe("9223372036854775809");
  });

  it("gives a path its length in relationships", () => {
    expect(taggedText({ $path: { nodes: [1, 2], edges: ["e"] } })).toBe("path (1 relationship)");
    expect(taggedText({ $path: { nodes: [1, 2, 3], edges: ["e", "f"] } })).toBe("path (2 relationships)");
    expect(taggedText({ $path: { nodes: [1], edges: [] } })).toBe("path (0 relationships)");
  });

  it("is undefined for a tag grafeo reads as a map, and for any other value", () => {
    for (const value of [
      { $decimal: "1.2.3" },
      { $decimal: "1", other: 2 },
      { $bytes: "not base64!" },
      { $float: "fast" },
      // maps_shaped_like_terms_stay_maps
      { type: "uri", value: "http://example.org/Paris" },
      { $term: { type: "uri", value: "x" }, other: 1 },
      term({ type: "page", value: "x" }),
      term({ type: "uri", value: "x", "xml:lang": "en" }),
      term({ type: "uri", value: "x", extra: 1 }),
      term("http://example.org/Paris"),
      term({ type: "literal", value: "x", "xml:lang": "en", datatype: XSD_DATE }),
      { $gcounter: { a: -1 } },
      { $gcounter: { a: 1.5 } },
      { $pncounter: { pos: { r1: 8 } } },
      { $path: { nodes: [1], edges: "e" } },
      { $date: "2026-12-20" },
      1.5,
      "NaN",
      null,
    ]) {
      expect(taggedText(value), JSON.stringify(value)).toBeUndefined();
    }
  });
});

const BYTES = { $bytes: "AQID/w==" };
const ROW = [{ $float: "NaN" }, { $decimal: "-1.50" }, BYTES, term({ type: "literal", value: "Pomme", "xml:lang": "fr" }), { $gcounter: { a: 10, b: 5 } }, { $path: { nodes: [1, 2], edges: ["e"] } }];
const TEXTS = ["NaN", "-1.50", "4 bytes", '"Pomme"@fr', "15", "path (1 relationship)"];
const COLUMNS = ["f", "d", "b", "t", "c", "p"];

describe("grafeo's other tagged values in the parts", () => {
  it("show as their text in the results table, bytes with their base64 in the title", () => {
    render(<ResultsTable result={{ columns: COLUMNS, rows: [ROW], nodes: [], edges: [] }} />);
    const cells = screen.getAllByRole("cell");
    cells.forEach((cell, i) => expect(cell).toHaveTextContent(TEXTS[i]));
    expect(within(cells[2]).getByTitle("AQID/w==")).toHaveTextContent("4 bytes");
  });

  it("show as their text in a DataTable", () => {
    const row = Object.fromEntries(COLUMNS.map((c, i) => [c, ROW[i]]));
    render(<DataTable label="Values" columns={COLUMNS.map((key) => ({ key, header: key }))} rows={[{ id: 1, ...row }]} rowKey={(r) => r.id} />);
    const cells = screen.getAllByRole("cell");
    cells.forEach((cell, i) => expect(cell).toHaveTextContent(TEXTS[i]));
    expect(within(cells[2]).getByTitle("AQID/w==")).toBeInTheDocument();
  });

  it("show as their text in the inspector", () => {
    render(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={{ columns: [], rows: [], nodes: [{ id: "a", labels: ["File"], properties: { name: "logo", data: BYTES, size: { $decimal: "-1.50" } } }], edges: [] }} selectedId="a" onSelect={() => {}} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(screen.getByText("4 bytes")).toHaveAttribute("title", "AQID/w==");
    expect(screen.getByText("-1.50")).toBeInTheDocument();
  });

  it("keep their tags in the CSV and the JSON", () => {
    expect(toCsv(["b", "d"], [[BYTES, { $float: "NaN" }]])).toBe('b,d\r\n"{""$bytes"":""AQID/w==""}","{""$float"":""NaN""}"');
    expect(toJson({ $decimal: "-1.50" })).toBe('{"$decimal":"-1.50"}');
  });
});
