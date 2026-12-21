import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataTable, type DataColumn } from "../../src/entries/results.js";
import { compareCells, sortRows } from "../../src/page/DataTable.js";

afterEach(cleanup);

type Row = { id: string; value: unknown };

// Past 2^53 a number can't hold these exactly; as bigints they still compare by value
const BIG = 2n ** 53n + 1n;
const MIXED: Row[] = [
  { id: "text-b", value: "banana" },
  { id: "null", value: null },
  { id: "big", value: BIG },
  { id: "two", value: 2 },
  { id: "missing", value: undefined },
  { id: "text-a", value: "apple" },
  { id: "big-less", value: BIG - 1n },
  { id: "half", value: 1.5 },
  { id: "safe", value: 2 ** 53 - 1 },
];

const order = (rows: Row[]) => rows.map((r) => r.id);

describe("DataTable sorting", () => {
  it("puts numbers and bigints first, by exact value, then text, and empty values last, both ways", () => {
    expect(order(sortRows(MIXED, { key: "value", dir: 1 }))).toEqual(["half", "two", "safe", "big-less", "big", "text-a", "text-b", "null", "missing"]);
    expect(order(sortRows(MIXED, { key: "value", dir: -1 }))).toEqual(["text-b", "text-a", "big", "big-less", "safe", "two", "half", "null", "missing"]);
  });

  it("tells 2^53 + 1 from 2^53, which a number can't", () => {
    expect(compareCells(BIG, 2 ** 53)).toBe(1);
    expect(compareCells(2 ** 53, BIG)).toBe(-1);
    expect(compareCells(BIG - 1n, 2 ** 53)).toBe(0);
  });

  it("keeps rows that tie in their order", () => {
    const rows = [
      { id: "1", value: "x" },
      { id: "2", value: "x" },
      { id: "3", value: "a" },
    ];
    expect(order(sortRows(rows, { key: "value", dir: 1 }))).toEqual(["3", "1", "2"]);
    expect(order(sortRows(rows, { key: "value", dir: -1 }))).toEqual(["1", "2", "3"]);
  });

  const columns: DataColumn<Row>[] = [
    { key: "id", header: "Id" },
    { key: "value", header: "Value" },
  ];

  it("sorts from a header button, ascending then descending, and says so in aria-sort", () => {
    render(<DataTable label="Rows" columns={columns} rows={MIXED} sortable />);
    const header = screen.getByRole("columnheader", { name: /Value/ });
    expect(header).not.toHaveAttribute("aria-sort");
    const ids = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0].textContent);
    expect(ids()).toEqual(order(MIXED));
    fireEvent.click(within(header).getByRole("button", { name: "Value" }));
    expect(header).toHaveAttribute("aria-sort", "ascending");
    expect(ids()[0]).toBe("half");
    fireEvent.click(within(header).getByRole("button", { name: "Value" }));
    expect(header).toHaveAttribute("aria-sort", "descending");
    expect(ids()[0]).toBe("text-b");
    expect(screen.getByRole("columnheader", { name: "Id" })).not.toHaveAttribute("aria-sort");
  });

  it("has no header buttons unless asked", () => {
    render(<DataTable label="Rows" columns={columns} rows={MIXED} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows at most rowLimit rows, after sorting", () => {
    render(<DataTable label="Rows" columns={columns} rows={MIXED} sortable rowLimit={3} />);
    expect(screen.getAllByRole("row")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Value" }));
    expect(screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0].textContent)).toEqual(["half", "two", "safe"]);
  });
});

describe("DataTable with one Tab stop", () => {
  const ROWS: Row[] = ["a", "b", "c", "d"].map((id) => ({ id, value: id }));

  function Filtered({ onRowClick = () => {} }: { onRowClick?(row: Row): void }) {
    const [gone, setGone] = useState<string[]>([]);
    return (
      <>
        <button type="button" onClick={() => setGone(["c"])}>
          Filter
        </button>
        <DataTable
          label="Rows"
          columns={[{ key: "id", header: "Id" }]}
          rows={ROWS.filter((r) => !gone.includes(r.id))}
          rowKey={(r) => r.id}
          onRowClick={onRowClick}
          oneTabStop
        />
      </>
    );
  }

  const stops = () => screen.getAllByRole("button").filter((b) => b.getAttribute("tabindex") === "0");

  it("makes the row buttons one Tab stop that Up, Down, Home and End move", () => {
    const opened = vi.fn();
    render(<Filtered onRowClick={opened} />);
    const rows = screen.getAllByRole("button").filter((b) => b.dataset.row !== undefined);
    expect(rows.map((b) => b.dataset.row)).toEqual(["a", "b", "c", "d"]);
    expect(stops().filter((b) => b.dataset.row !== undefined)).toEqual([rows[0]]);
    rows[0].focus();
    fireEvent.keyDown(rows[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(rows[1]);
    fireEvent.keyDown(rows[1], { key: "End" });
    expect(document.activeElement).toBe(rows[3]);
    fireEvent.keyDown(rows[3], { key: "ArrowUp" });
    expect(document.activeElement).toBe(rows[2]);
    fireEvent.keyDown(rows[2], { key: "Home" });
    expect(document.activeElement).toBe(rows[0]);
    expect(stops().filter((b) => b.dataset.row !== undefined)).toEqual([rows[0]]);
    fireEvent.click(rows[0]);
    expect(opened).toHaveBeenCalledWith(ROWS[0]);
  });

  it("moves the stop to the first row when its row is filtered out", async () => {
    render(<Filtered />);
    const rows = () => screen.getAllByRole("button").filter((b) => b.dataset.row !== undefined);
    rows()[0].focus();
    fireEvent.keyDown(rows()[0], { key: "End" });
    fireEvent.keyDown(rows()[3], { key: "ArrowUp" });
    expect(document.activeElement?.getAttribute("data-row")).toBe("c");
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    expect(rows().map((b) => b.dataset.row)).toEqual(["a", "b", "d"]);
    await waitFor(() => expect(stops().filter((b) => b.dataset.row !== undefined).map((b) => b.dataset.row)).toEqual(["a"]));
  });

  it("leaves every row button a Tab stop without it", () => {
    render(<DataTable label="Rows" columns={[{ key: "id", header: "Id" }]} rows={ROWS} onRowClick={() => {}} />);
    expect(screen.getAllByRole("button").every((b) => b.getAttribute("tabindex") === null)).toBe(true);
  });
});
