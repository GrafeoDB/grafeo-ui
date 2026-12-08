import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { grafeoTimeValue, Timeline, type QueryResult } from "../../src/index.js";

afterEach(cleanup);

const node = (id: string, published: unknown) => ({ id, labels: ["Paper"], properties: { title: id, published } });

/** Papers dated as each transport sends a Grafeo temporal value, and one undated Topic. */
const result: QueryResult = {
  columns: [],
  rows: [],
  nodes: [
    node("wasm", "2019-03-15"),
    node("server-date", { $date: "2020-06-01" }),
    node("server-datetime", { $datetime: "2021-01-10T09:30:00+01:00" }),
    node("binding-zoned", { $zoned_datetime: "2022-11-05T14:30:00Z" }),
    node("binding-timestamp", { $timestamp_us: Date.UTC(2023, 4, 2) * 1000 }),
    node("server-debug", `Timestamp(${Date.UTC(2024, 7, 20) * 1000}μs)`),
    { id: "topic", labels: ["Topic"], properties: { name: "Graphs" } },
  ],
  edges: [],
};

describe("Timeline", () => {
  it("reads every transport's temporal value as its time", () => {
    const times = result.nodes.slice(0, 6).map((n) => {
      const value = grafeoTimeValue(n.properties.published);
      return value instanceof Date ? value.getTime() : Date.parse(value as string);
    });
    expect(times).toEqual([
      Date.UTC(2019, 2, 15), Date.UTC(2020, 5, 1), Date.UTC(2021, 0, 10, 8, 30), Date.UTC(2022, 10, 5, 14, 30), Date.UTC(2023, 4, 2), Date.UTC(2024, 7, 20),
    ]);
  });

  it("reads a binding's bigint timestamp, outside a number's exact microseconds", () => {
    const at = Date.UTC(1600, 0, 1);
    expect((grafeoTimeValue({ $timestamp_us: BigInt(at) * BigInt(1000) }) as Date).getTime()).toBe(at);
  });

  it("leaves other values as they are: a map with more keys, numbers, plain text", () => {
    const map = { $date: "2020-06-01", note: "x" };
    expect(grafeoTimeValue(map)).toBe(map);
    expect(grafeoTimeValue(42)).toBe(42);
    expect(grafeoTimeValue("Timestamp")).toBe("Timestamp");
    expect(grafeoTimeValue({ $decimal: "1.50" })).toEqual({ $decimal: "1.50" });
  });

  it("auto picks a property of Grafeo temporal values from a query result", () => {
    const onPropertyChange = vi.fn();
    const onShownChange = vi.fn();
    render(<Timeline result={result} onPropertyChange={onPropertyChange} onShownChange={onShownChange} />);
    expect(onPropertyChange).toHaveBeenLastCalledWith("published");
    expect(screen.getByText("published")).toBeTruthy();
    // Everything dated is in range at the start, and the undated Topic shows (undated: "show")
    const shown = onShownChange.mock.lastCall?.[0];
    expect([...shown.nodes].sort()).toEqual(result.nodes.map((n) => n.id).sort());
  });

  it("reads a copy: the result the table, inspector and views show keeps Grafeo's own values", () => {
    const before = result.nodes.map((n) => ({ node: n, properties: n.properties, published: n.properties.published }));
    render(<Timeline result={result} />);
    result.nodes.forEach((n, i) => {
      expect(n).toBe(before[i].node);
      expect(n.properties).toBe(before[i].properties);
      expect(n.properties.published).toBe(before[i].published);
    });
    expect(result.nodes[1].properties.published).toEqual({ $date: "2020-06-01" });
  });

  it("with no result, says nothing is dated", () => {
    render(<Timeline result={null} />);
    expect(screen.getByText(/No date property/)).toBeTruthy();
  });
});
