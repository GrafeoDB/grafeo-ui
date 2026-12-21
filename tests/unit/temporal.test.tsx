import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CategoryProvider, DataTable, Inspector, ResultsTable, temporalText, ThemeProvider, toCsv, toJson } from "../../src/index.js";

afterEach(cleanup);

// The texts are Python's datetime for the same microseconds, so the arithmetic is checked against another calendar
describe("temporalText", () => {
  it("writes a timestamp as ISO 8601 in UTC with every microsecond, as a number or a bigint", () => {
    expect(temporalText({ $timestamp_us: 1797767203123456 })).toBe("2026-12-20T11:46:43.123456Z");
    expect(temporalText({ $timestamp_us: 1797767203123456n })).toBe("2026-12-20T11:46:43.123456Z");
  });

  it("before 1970, at it, on a whole second (no fraction) and on a leap day", () => {
    expect(temporalText({ $timestamp_us: -1 })).toBe("1969-12-31T23:59:59.999999Z");
    expect(temporalText({ $timestamp_us: 0 })).toBe("1970-01-01T00:00:00Z");
    expect(temporalText({ $timestamp_us: 1 })).toBe("1970-01-01T00:00:00.000001Z");
    expect(temporalText({ $timestamp_us: -62135596800000000n })).toBe("0001-01-01T00:00:00Z");
    expect(temporalText({ $timestamp_us: 1797767203000000 })).toBe("2026-12-20T11:46:43Z");
    expect(temporalText({ $timestamp_us: 951868799999999 })).toBe("2000-02-29T23:59:59.999999Z");
  });

  it("keeps the last microsecond past 2^53 as a bigint", () => {
    expect(temporalText({ $timestamp_us: 2n ** 53n + 1n })).toBe("2255-06-05T23:47:34.740993Z");
  });

  it("writes years past 9999 in the expanded form", () => {
    // i64's last microsecond, the furthest a TIMESTAMP reaches
    expect(temporalText({ $timestamp_us: 9223372036854775807n })).toBe("+294247-01-10T04:00:54.775807Z");
  });

  it("gives the text tags their ISO text", () => {
    expect(temporalText({ $date: "2026-12-20" })).toBe("2026-12-20");
    expect(temporalText({ $datetime: "2026-12-20T11:46:43" })).toBe("2026-12-20T11:46:43");
    expect(temporalText({ $zoned_datetime: "2024-01-15T14:30:00+01:00" })).toBe("2024-01-15T14:30:00+01:00");
    expect(temporalText({ $time: "14:30:00" })).toBe("14:30:00");
    expect(temporalText({ $duration: "P1MT-1.5S" })).toBe("P1MT-1.5S");
  });

  it("is undefined for any other value, a tag beside other keys included", () => {
    for (const value of [
      { $timestamp_us: 1, note: "a" },
      { $date: "2026-12-20", name: "x" },
      { $timestamp_us: 1.5 },
      { $timestamp_us: "1" },
      { $date: 20261220 },
      { $decimal: "1.50" },
      [{ $date: "2026-12-20" }],
      "2026-12-20",
      42,
      null,
    ]) {
      expect(temporalText(value), JSON.stringify(value, (_, v: unknown) => (typeof v === "bigint" ? String(v) : v))).toBeUndefined();
    }
  });
});

const STAMP = { $timestamp_us: 1797767203123456 };
const TEXT = "2026-12-20T11:46:43.123456Z";

describe("a temporal value in the parts", () => {
  it("shows as its text in the results table, the text again in its title", () => {
    render(<ResultsTable result={{ columns: ["at", "on"], rows: [[STAMP, { $date: "2026-12-20" }]], nodes: [], edges: [] }} />);
    const [at, on] = screen.getAllByRole("cell");
    expect(at).toHaveTextContent(TEXT);
    expect(within(at).getByTitle(TEXT)).toBeInTheDocument();
    expect(on).toHaveTextContent(/^2026-12-20$/);
  });

  it("a list and a map with a tag beside other keys keep their JSON, an app's formatCell wins, and the copies keep the tag", () => {
    const list = [STAMP];
    const map = { $timestamp_us: 1, note: "a" };
    const rows = [[list], [map]];
    const { unmount } = render(<ResultsTable result={{ columns: ["at"], rows, nodes: [], edges: [] }} />);
    const [first, second] = screen.getAllByRole("cell");
    expect(first).toHaveTextContent(toJson(list));
    expect(second).toHaveTextContent(toJson(map));
    unmount();
    render(<ResultsTable result={{ columns: ["at"], rows: [[STAMP]], nodes: [], edges: [] }} formatCell={() => "today"} />);
    expect(screen.getByRole("cell")).toHaveTextContent("today");
    expect(toCsv(["at"], [[STAMP]])).toBe('at\r\n"{""$timestamp_us"":1797767203123456}"');
  });

  it("shows as its text in a DataTable", () => {
    render(<DataTable label="Backups" columns={[{ key: "at", header: "Taken" }]} rows={[{ id: 1, at: STAMP }]} rowKey={(row) => row.id} />);
    expect(screen.getByRole("cell")).toHaveTextContent(TEXT);
  });

  it("shows as its text in the inspector", () => {
    render(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={{ columns: [], rows: [], nodes: [{ id: "a", labels: ["Paper"], properties: { name: "BERT", published: STAMP } }], edges: [] }} selectedId="a" onSelect={() => {}} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(screen.getByText(TEXT)).toBeInTheDocument();
  });
});
