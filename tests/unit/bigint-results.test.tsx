import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CategoryProvider, CopyResults, DataTable, JsonView, parseParamsJson, ResultsTable, ThemeProvider, toCsv, toJson, type QueryResult,
} from "../../src/index.js";
import { taggedText } from "../../src/result/tagged.js";
import { temporalText } from "../../src/result/temporal.js";

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "clipboard");
});

// A server's answer read as an app reads it with parseParamsJson: an integer past 2^53 a bigint, every other number a number
const TEXT =
  '{"columns":["big","small","float","list","when"],"rows":[[9007199254740993,42,1.5,[-9007199254740993,1],{"$timestamp_us":9007199254740993}]]}';
const response = parseParamsJson(TEXT) as { columns: string[]; rows: unknown[][] };
const result: QueryResult = { ...response, nodes: [], edges: [] };

function wrap(ui: React.ReactNode) {
  return render(
    <ThemeProvider>
      <CategoryProvider>{ui}</CategoryProvider>
    </ThemeProvider>,
  );
}

describe("integers past 2^53 in a result", () => {
  it("are read exact, and the other numbers stay numbers", () => {
    expect(response.rows[0]).toEqual([9007199254740993n, 42, 1.5, [-9007199254740993n, 1], { $timestamp_us: 9007199254740993n }]);
  });

  it("are written back as the server sent them", () => {
    expect(toJson(response)).toBe(TEXT);
  });

  it("show every digit in ResultsTable and DataTable", () => {
    wrap(<ResultsTable result={result} />);
    expect(screen.getByRole("cell", { name: "9007199254740993" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "[-9007199254740993,1]" })).toBeInTheDocument();
    cleanup();
    const [row] = response.rows;
    render(<DataTable label="Values" columns={[{ key: "big", header: "big" }]} rows={[{ big: row[0] }]} />);
    expect(screen.getByRole("cell", { name: "9007199254740993" })).toBeInTheDocument();
  });

  it("show as bare digits in JsonView", () => {
    const { container } = render(<JsonView value={response} />);
    expect(container.querySelector("pre")!.textContent).toContain("9007199254740993,\n");
    expect(container.querySelector("pre")!.textContent).not.toContain('"9007199254740993"');
  });

  it("are copied with every digit, as CSV and as JSON", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<CopyResults result={result} json={response} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy CSV" }));
    fireEvent.click(screen.getByRole("button", { name: "Copy JSON" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(writeText.mock.calls[0][0]).toBe(toCsv(result.columns, result.rows));
    expect(writeText.mock.calls[0][0]).toContain("\r\n9007199254740993,42,1.5,");
    expect(JSON.parse(writeText.mock.calls[1][0] as string)).toBeTruthy();
    expect(toJson(parseParamsJson(writeText.mock.calls[1][0] as string))).toBe(TEXT);
  });

  it("are read by the tagged values", () => {
    expect(taggedText({ $float: 2n ** 60n })).toBe("1152921504606846976");
    expect(taggedText({ $gcounter: { a: 9007199254740993n, b: 1 } })).toBe("9007199254740994");
    expect(temporalText(response.rows[0][4])).toBe("2255-06-05T23:47:34.740993Z");
  });
});
