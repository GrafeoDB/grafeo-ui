import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ImportPanel, StatsPanel, TransactionPanel, VectorPanel, ERROR_TITLE, UNAUTHENTICATED_NOTE } from "../../src/index.js";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const at = (h: number, m: number, s: number) => new Date(2026, 0, 5, h, m, s).getTime();

describe("TransactionPanel", () => {
  const handlers = { onBegin: vi.fn(), onCommit: vi.fn(), onRollback: vi.fn() };

  it("idle: Begin is enabled and Commit and Roll back are absent", async () => {
    render(<TransactionPanel state="idle" log={[]} {...handlers} />);
    const begin = screen.getByRole("button", { name: "Begin" });
    expect(begin).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Commit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Roll back" })).toBeNull();
    await userEvent.click(begin);
    expect(handlers.onBegin).toHaveBeenCalledOnce();
  });

  it("open: Begin is disabled, not hidden, and Commit and Roll back run", async () => {
    render(<TransactionPanel state="open" log={[]} {...handlers} />);
    expect(screen.getByRole("button", { name: "Begin" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Commit" }));
    await userEvent.click(screen.getByRole("button", { name: "Roll back" }));
    expect(handlers.onCommit).toHaveBeenCalledOnce();
    expect(handlers.onRollback).toHaveBeenCalledOnce();
  });

  it("busy disables every button", () => {
    const log = [{ at: at(9, 5, 3), statement: "INSERT (:A)", ok: true }];
    render(<TransactionPanel state="open" log={log} busy onClearLog={vi.fn()} {...handlers} />);
    for (const name of ["Begin", "Commit", "Roll back", "Clear log"]) expect(screen.getByRole("button", { name })).toBeDisabled();
  });

  it("lists the log newest first with local time, statement and a text marker for failures", () => {
    render(
      <TransactionPanel
        state="open"
        log={[
          { at: at(9, 5, 3), statement: "INSERT (:A)", ok: true },
          { at: at(9, 7, 41), statement: "INSERT (:B", ok: false },
        ]}
        {...handlers}
      />,
    );
    const items = within(screen.getByRole("list", { name: "Transaction log" })).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("09:07:41");
    expect(items[0]).toHaveTextContent("INSERT (:B");
    expect(items[0]).toHaveTextContent("failed");
    expect(items[1]).toHaveTextContent("09:05:03");
    expect(items[1]).not.toHaveTextContent("failed");
  });

  it("entries of the same millisecond are newest first too: the host appends them in order", () => {
    const same = at(9, 5, 3);
    render(
      <TransactionPanel
        state="open"
        log={[
          { at: same, statement: "INSERT (:First)", ok: true },
          { at: same, statement: "INSERT (:Second)", ok: true },
          { at: same, statement: "INSERT (:Third)", ok: true },
        ]}
        {...handlers}
      />,
    );
    const items = within(screen.getByRole("list", { name: "Transaction log" })).getAllByRole("listitem");
    expect(items.map((i) => i.textContent?.match(/:(\w+)\)/)?.[1])).toEqual(["Third", "Second", "First"]);
  });

  it("says so when the log is empty", () => {
    render(<TransactionPanel state="idle" log={[]} {...handlers} />);
    expect(screen.getByText("No statements yet.")).toBeInTheDocument();
  });
});

describe("TransactionPanel log and clock", () => {
  const handlers = { onBegin: vi.fn(), onCommit: vi.fn(), onRollback: vi.fn() };
  const item = { at: at(9, 5, 3), statement: "INSERT (:A)", ok: true };

  it("Clear log shows only when the log has items and runs onClearLog", async () => {
    const onClearLog = vi.fn();
    const { rerender } = render(<TransactionPanel state="idle" log={[]} onClearLog={onClearLog} {...handlers} />);
    expect(screen.queryByRole("button", { name: "Clear log" })).toBeNull();
    rerender(<TransactionPanel state="idle" log={[item]} onClearLog={onClearLog} {...handlers} />);
    await userEvent.click(screen.getByRole("button", { name: "Clear log" }));
    expect(onClearLog).toHaveBeenCalledOnce();
  });

  it("without onClearLog there is no Clear log button", () => {
    render(<TransactionPanel state="idle" log={[item]} {...handlers} />);
    expect(screen.queryByRole("button", { name: "Clear log" })).toBeNull();
  });

  it("while open it says how long, and counts each second", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 5, 10, 0, 0));
    const openedAt = new Date(2026, 0, 5, 10, 0, 0).getTime() - 5000;
    render(<TransactionPanel state="open" log={[]} openedAt={openedAt} {...handlers} />);
    expect(screen.getByText("Open for 5 s")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText("Open for 8 s")).toBeInTheDocument();
  });

  it("leaves no timer behind when it closes or unmounts", () => {
    vi.useFakeTimers();
    const openedAt = Date.now();
    const { rerender, unmount } = render(<TransactionPanel state="open" log={[]} openedAt={openedAt} {...handlers} />);
    expect(vi.getTimerCount()).toBe(1);
    rerender(<TransactionPanel state="idle" log={[]} openedAt={openedAt} {...handlers} />);
    expect(vi.getTimerCount()).toBe(0);
    rerender(<TransactionPanel state="open" log={[]} openedAt={openedAt} {...handlers} />);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("idle shows no clock", () => {
    render(<TransactionPanel state="idle" log={[]} openedAt={Date.now()} {...handlers} />);
    expect(screen.queryByText(/Open for/)).toBeNull();
  });
});

describe("StatsPanel", () => {
  it("formats numbers, follows the value with the unit and hides unknown fields", () => {
    render(
      <StatsPanel
        stats={[
          { label: "Nodes", value: 1234567 },
          { label: "Memory", value: 12.5, unit: "MB" },
          { label: "Disk", value: undefined },
          { label: "Version", value: null },
          { label: "Mode", value: "in-memory" },
        ]}
      />,
    );
    expect(screen.getByText("1,234,567")).toBeInTheDocument();
    expect(screen.getByText("12.5 MB")).toBeInTheDocument();
    expect(screen.getByText("in-memory")).toBeInTheDocument();
    expect(screen.queryByText("Disk")).toBeNull();
    expect(screen.queryByText("Version")).toBeNull();
    expect(screen.getAllByRole("term")).toHaveLength(3);
  });

  it("null shows the loading copy", () => {
    render(<StatsPanel stats={null} />);
    expect(screen.getByText("Reading stats…")).toBeInTheDocument();
  });

  it("a refusal shows the refusal note", () => {
    render(<StatsPanel stats={[{ label: "Nodes", value: 1 }]} refused="unauthenticated" />);
    expect(screen.getByText(UNAUTHENTICATED_NOTE)).toBeInTheDocument();
    expect(screen.queryByText("Nodes")).toBeNull();
  });

  it("an error shows the error note with its message instead of the stats", () => {
    render(<StatsPanel stats={null} error="Storage is not available." />);
    expect(screen.getByText(ERROR_TITLE)).toBeInTheDocument();
    expect(screen.getByText("Storage is not available.")).toBeInTheDocument();
    expect(screen.queryByText("No stats to show.")).toBeNull();
  });

  it("Refresh runs onRefresh and is absent without it", async () => {
    const onRefresh = vi.fn();
    const { rerender } = render(<StatsPanel stats={[{ label: "Nodes", value: 1 }]} />);
    expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
    rerender(<StatsPanel stats={[{ label: "Nodes", value: 1 }]} onRefresh={onRefresh} />);
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it("a stat with a max names the max in text too", () => {
    render(<StatsPanel stats={[{ label: "Nodes", value: 1200, max: 5000 }]} />);
    expect(screen.getByText("1,200 of 5,000")).toBeInTheDocument();
  });

  it("a stat with a max shows a meter with the value text", () => {
    render(<StatsPanel stats={[{ label: "Storage", value: 25, max: 100, unit: "MB" }]} />);
    const meter = screen.getByRole("meter", { name: "Storage" });
    expect(meter).toHaveAttribute("max", "100");
    expect(meter).toHaveAttribute("value", "25");
    expect(screen.getByText("25 MB of 100 MB")).toBeInTheDocument();
  });

  it("groups stats under headings in order of first appearance", () => {
    render(
      <StatsPanel
        stats={[
          { label: "Nodes", value: 1, group: "Graph" },
          { label: "Used", value: 2, group: "Storage" },
          { label: "Edges", value: 3, group: "Graph" },
        ]}
      />,
    );
    const headings = screen.getAllByRole("heading").map((h) => h.textContent);
    expect(headings).toEqual(["Graph", "Storage"]);
    const terms = screen.getAllByRole("term").map((t) => t.textContent);
    expect(terms).toEqual(["Nodes", "Edges", "Used"]);
  });

  it("keeps stats without a group apart from a group named with the empty string", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <StatsPanel
        stats={[
          { label: "Nodes", value: 1 },
          { label: "Used", value: 2, group: "" },
        ]}
      />,
    );
    const keyWarnings = error.mock.calls.filter((c) => String(c[0]).includes("same key"));
    error.mockRestore();
    expect(keyWarnings).toEqual([]);
    expect(screen.getAllByRole("term").map((t) => t.textContent)).toEqual(["Nodes", "Used"]);
  });

  it("the description list has no name of its own", () => {
    render(<StatsPanel stats={[{ label: "Nodes", value: 1 }]} />);
    expect(screen.getByRole("region", { name: "Stats" })).toBeInTheDocument();
    expect(document.querySelector("dl")).not.toHaveAttribute("aria-label");
  });
});

describe("ImportPanel", () => {
  const formats = [
    { id: "cypher", name: "Cypher", accepts: "Cypher statements", input: "text" as const },
    { id: "json", name: "JSON file", accepts: ".json", input: "file" as const },
  ];

  it("shows a text area for a text format and a file input for a file format", async () => {
    render(<ImportPanel formats={formats} onImport={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: "Data to import" })).toBeInTheDocument();
    expect(screen.queryByLabelText("File to import")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "JSON file" }));
    expect(screen.queryByRole("textbox", { name: "Data to import" })).toBeNull();
    expect(screen.getByLabelText("File to import")).toHaveAttribute("accept", ".json");
  });

  it("Format is a group where one stays chosen", async () => {
    render(<ImportPanel formats={formats} onImport={vi.fn()} />);
    const group = screen.getByRole("group", { name: "Format" });
    const cypher = within(group).getByRole("button", { name: "Cypher" });
    expect(cypher).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(cypher);
    expect(cypher).toHaveAttribute("aria-pressed", "true");
  });

  it("sends the text, shows Importing… while it runs, and reports the outcome in a live region", async () => {
    let finish!: (v: { ok: boolean; message: string }) => void;
    const onImport = vi.fn(() => new Promise<{ ok: boolean; message: string }>((r) => (finish = r)));
    render(<ImportPanel formats={formats} onImport={onImport} />);
    expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Data to import" }), "CREATE (:A)");
    await userEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(onImport).toHaveBeenCalledWith({ format: "cypher", text: "CREATE (:A)", fields: {} });
    expect(screen.getByRole("button", { name: "Importing…" })).toBeDisabled();
    finish({ ok: true, message: "Imported 1 node." });
    expect(await screen.findByRole("status")).toHaveTextContent("Imported 1 node.");
    // The sent text is cleared, so there is nothing to import again
    expect(screen.getByRole("textbox", { name: "Data to import" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();
  });

  it("keeps the text after a failure, also a thrown one", async () => {
    const onImport = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, message: "Line 1 is not valid." })
      .mockRejectedValueOnce(new Error("Worker gone."));
    render(<ImportPanel formats={formats} onImport={onImport} />);
    const box = screen.getByRole("textbox", { name: "Data to import" });
    await userEvent.type(box, "CREATE (");
    await userEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByText("Line 1 is not valid.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("failed");
    expect(box).toHaveValue("CREATE (");
    await userEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(await screen.findByText("Worker gone.")).toBeInTheDocument();
    expect(box).toHaveValue("CREATE (");
  });

  it("sends the chosen file", async () => {
    const onImport = vi.fn().mockResolvedValue({ ok: true, message: "Done." });
    render(<ImportPanel formats={formats} onImport={onImport} />);
    await userEvent.click(screen.getByRole("button", { name: "JSON file" }));
    expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();
    const file = new File(["{}"], "a.json", { type: "application/json" });
    await userEvent.upload(screen.getByLabelText("File to import"), file);
    await userEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(onImport).toHaveBeenCalledWith({ format: "json", file, fields: {} });
  });

  it("clears the file input after a successful import, so the same file can be chosen again", async () => {
    const onImport = vi.fn().mockResolvedValue({ ok: true, message: "Done." });
    render(<ImportPanel formats={formats} onImport={onImport} />);
    await userEvent.click(screen.getByRole("button", { name: "JSON file" }));
    const file = new File(["{}"], "a.json", { type: "application/json" });
    await userEvent.upload(screen.getByLabelText("File to import"), file);
    await userEvent.click(screen.getByRole("button", { name: "Import" }));
    await screen.findByText("Done.");
    expect((screen.getByLabelText("File to import") as HTMLInputElement).files).toHaveLength(0);
    await userEvent.upload(screen.getByLabelText("File to import"), file);
    expect(screen.getByRole("button", { name: "Import" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(onImport).toHaveBeenCalledTimes(2);
  });

  describe("format fields", () => {
    const csv = [
      { id: "cypher", name: "Cypher", accepts: "Cypher statements", input: "text" as const },
      {
        id: "csv",
        name: "CSV",
        accepts: ".csv",
        input: "file" as const,
        fields: [
          { id: "mode", name: "Mode", kind: "choice" as const, choices: ["Nodes", "Edges"] },
          { id: "label", name: "Label", kind: "text" as const, when: { field: "mode", equals: "Nodes" } },
          { id: "edgeType", name: "Edge type", kind: "text" as const, when: { field: "mode", equals: "Edges" } },
        ],
      },
      { id: "ttl", name: "Turtle", accepts: ".ttl,.nt", input: "file" as const },
    ];

    it("shows the field that matches Mode and sends the values", async () => {
      const onImport = vi.fn().mockResolvedValue({ ok: true, message: "Done." });
      render(<ImportPanel formats={csv} onImport={onImport} />);
      expect(screen.queryByRole("combobox", { name: "Mode" })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "CSV" }));
      expect(screen.getByRole("combobox", { name: "Mode" })).toHaveValue("Nodes");
      expect(screen.getByRole("textbox", { name: "Label" })).toBeInTheDocument();
      expect(screen.queryByRole("textbox", { name: "Edge type" })).toBeNull();
      await userEvent.type(screen.getByRole("textbox", { name: "Label" }), "Person");
      await userEvent.selectOptions(screen.getByRole("combobox", { name: "Mode" }), "Edges");
      expect(screen.queryByRole("textbox", { name: "Label" })).toBeNull();
      await userEvent.type(screen.getByRole("textbox", { name: "Edge type" }), "KNOWS");
      const file = new File(["a,b"], "a.csv");
      await userEvent.upload(screen.getByLabelText("File to import"), file);
      await userEvent.click(screen.getByRole("button", { name: "Import" }));
      expect(onImport).toHaveBeenCalledWith({ format: "csv", file, fields: { mode: "Edges", edgeType: "KNOWS" } });
    });

    it("hides a field whose controlling field is hidden, and leaves it out of the values", async () => {
      const chained = [
        {
          id: "csv",
          name: "CSV",
          accepts: ".csv",
          input: "file" as const,
          fields: [
            { id: "mode", name: "Mode", kind: "choice" as const, choices: ["Nodes", "Edges"] },
            { id: "header", name: "Header", kind: "choice" as const, choices: ["Yes", "No"], when: { field: "mode", equals: "Nodes" } },
            { id: "names", name: "Column names", kind: "text" as const, when: { field: "header", equals: "No" } },
          ],
        },
      ];
      const onImport = vi.fn().mockResolvedValue({ ok: true, message: "Done." });
      render(<ImportPanel formats={chained} onImport={onImport} />);
      await userEvent.selectOptions(screen.getByRole("combobox", { name: "Header" }), "No");
      await userEvent.type(screen.getByRole("textbox", { name: "Column names" }), "a,b");
      await userEvent.selectOptions(screen.getByRole("combobox", { name: "Mode" }), "Edges");
      expect(screen.queryByRole("combobox", { name: "Header" })).toBeNull();
      expect(screen.queryByRole("textbox", { name: "Column names" })).toBeNull();
      const file = new File(["a,b"], "a.csv");
      await userEvent.upload(screen.getByLabelText("File to import"), file);
      await userEvent.click(screen.getByRole("button", { name: "Import" }));
      expect(onImport).toHaveBeenCalledWith({ format: "csv", file, fields: { mode: "Edges" } });
    });

    it("before a Format is picked, switches to the one whose accepts matches the chosen file", async () => {
      render(<ImportPanel formats={csv.slice(1)} onImport={vi.fn()} />);
      await userEvent.setup({ applyAccept: false }).upload(screen.getByLabelText("File to import"), new File(["x"], "data.NT"));
      expect(screen.getByRole("button", { name: "Turtle" })).toHaveAttribute("aria-pressed", "true");
      // The file is kept, and Import is ready
      expect(screen.getByRole("button", { name: "Import" })).toBeEnabled();
    });

    it("keeps a picked Format, whatever file is chosen", async () => {
      render(<ImportPanel formats={csv} onImport={vi.fn()} />);
      await userEvent.click(screen.getByRole("button", { name: "CSV" }));
      await userEvent.setup({ applyAccept: false }).upload(screen.getByLabelText("File to import"), new File(["x"], "data.nt"));
      expect(screen.getByRole("button", { name: "CSV" })).toHaveAttribute("aria-pressed", "true");
    });

    it("a text field left empty sends its default, shown as its placeholder", async () => {
      const onImport = vi.fn().mockResolvedValue({ ok: true, message: "Done." });
      const withDefaults = [{ ...csv[1], fields: csv[1].fields!.map((f) => (f.kind === "text" ? { ...f, default: f.id === "label" ? "Node" : "RELATED" } : f)) }];
      render(<ImportPanel formats={withDefaults} onImport={onImport} />);
      expect(screen.getByRole("textbox", { name: "Label" })).toHaveAttribute("placeholder", "Node");
      await userEvent.type(screen.getByRole("textbox", { name: "Label" }), "  ");
      const file = new File(["a,b"], "a.csv");
      await userEvent.upload(screen.getByLabelText("File to import"), file);
      await userEvent.click(screen.getByRole("button", { name: "Import" }));
      expect(onImport).toHaveBeenCalledWith({ format: "csv", file, fields: { mode: "Nodes", label: "Node" } });
    });

    it("keeps the format when the file matches it or nothing", async () => {
      render(<ImportPanel formats={csv} onImport={vi.fn()} />);
      await userEvent.click(screen.getByRole("button", { name: "CSV" }));
      await userEvent.setup({ applyAccept: false }).upload(screen.getByLabelText("File to import"), new File(["x"], "data.txt"));
      expect(screen.getByRole("button", { name: "CSV" })).toHaveAttribute("aria-pressed", "true");
    });
  });

  it("says so when there is no format to import from", () => {
    render(<ImportPanel formats={[]} onImport={vi.fn()} />);
    expect(screen.getByText("No formats to import from.")).toBeInTheDocument();
  });

  it("shows progress in the live region while importing", async () => {
    let finish!: (v: { ok: boolean; message: string }) => void;
    const onImport = vi.fn(() => new Promise<{ ok: boolean; message: string }>((r) => (finish = r)));
    const { rerender } = render(<ImportPanel formats={formats} onImport={onImport} />);
    await userEvent.type(screen.getByRole("textbox", { name: "Data to import" }), "x");
    await userEvent.click(screen.getByRole("button", { name: "Import" }));
    rerender(<ImportPanel formats={formats} onImport={onImport} progress="Executed 3/10 statements…" />);
    expect(screen.getByRole("status")).toHaveTextContent("Executed 3/10 statements…");
    finish({ ok: true, message: "Done." });
    await screen.findByText("Done.");
    expect(screen.getByRole("status")).not.toHaveTextContent("Executed");
  });
});

describe("VectorPanel", () => {
  const indexes = [
    { name: "doc_emb", label: "Doc", key: "emb", kind: "vector" as const, dims: 3 },
    { name: "doc_body", label: "Doc", key: "body", kind: "text" as const },
    { name: "doc_title", label: "Doc", key: "title", kind: "text" as const },
    { name: "tag_emb", label: "Tag", key: "vec", kind: "vector" as const, dims: 8 },
  ];
  const hits = [{ id: "n1", name: "Richard", score: 0.98765 }];
  type Props = React.ComponentProps<typeof VectorPanel>;

  function show(extra: Partial<Props> = {}) {
    const onSearch = vi.fn().mockResolvedValue(hits);
    const onCreateIndex = vi.fn().mockResolvedValue({ ok: true, statement: "CREATE VECTOR INDEX x" });
    render(<VectorPanel indexes={indexes} onSearch={onSearch} onCreateIndex={onCreateIndex} {...extra} />);
    return { onSearch, onCreateIndex };
  }
  const query = () => screen.getByRole("textbox", { name: "Query" });
  const search = () => userEvent.click(screen.getByRole("button", { name: "Search" }));

  it("has the named controls and a default of 10 results", () => {
    show();
    const mode = screen.getByRole("group", { name: "Search mode" });
    expect(within(mode).getAllByRole("button").map((b) => b.textContent)).toEqual(["Vector", "Text", "Hybrid"]);
    expect(screen.getByRole("combobox", { name: "Label" })).toBeInTheDocument();
    expect(query()).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Results" })).toHaveValue(10);
  });

  it("offers the labels of the indexes and the properties of the chosen label", async () => {
    show();
    const label = screen.getByRole("combobox", { name: "Label" });
    expect(within(label).getAllByRole("option").map((o) => o.textContent)).toEqual(["Doc", "Tag"]);
    expect(within(screen.getByRole("combobox", { name: "Vector property" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["emb"]);
    await userEvent.selectOptions(label, "Tag");
    expect(within(screen.getByRole("combobox", { name: "Vector property" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["vec"]);
  });

  it("shows the property selects the mode needs", async () => {
    show();
    expect(screen.getByRole("combobox", { name: "Vector property" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Text property" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Text" }));
    expect(screen.queryByRole("combobox", { name: "Vector property" })).toBeNull();
    expect(within(screen.getByRole("combobox", { name: "Text property" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["body", "title"]);
    await userEvent.click(screen.getByRole("button", { name: "Hybrid" }));
    expect(screen.getByRole("combobox", { name: "Vector property" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Text property" })).toBeInTheDocument();
  });

  it("searches by vector and shows scores with 4 decimals under Distance", async () => {
    const { onSearch } = show();
    await userEvent.type(query(), "[[1, 0, 0]");
    await search();
    expect(onSearch).toHaveBeenCalledWith({ mode: "vector", label: "Doc", vectorKey: "emb", query: "[1, 0, 0]", k: 10 });
    const table = await screen.findByRole("table", { name: "Search results" });
    expect(within(table).getByText("0.9877")).toBeInTheDocument();
    expect(within(table).getByText("Richard")).toBeInTheDocument();
    expect(within(table).getByRole("columnheader", { name: "Distance" })).toBeInTheDocument();
  });

  it("text and hybrid searches send the keys they need and head the column Score", async () => {
    const { onSearch } = show();
    await userEvent.click(screen.getByRole("button", { name: "Text" }));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Text property" }), "title");
    await userEvent.type(query(), "founder");
    await search();
    expect(onSearch).toHaveBeenLastCalledWith({ mode: "text", label: "Doc", textKey: "title", query: "founder", k: 10 });
    expect(await screen.findByRole("columnheader", { name: "Score" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Hybrid" }));
    await userEvent.type(query(), "x");
    await search();
    expect(onSearch).toHaveBeenLastCalledWith({ mode: "hybrid", label: "Doc", textKey: "title", vectorKey: "emb", query: "founderx", k: 10 });
  });

  it("refuses a search when the label has no index of the needed kind", async () => {
    const { onSearch } = show({ indexes: [{ name: "doc_body", label: "Doc", key: "body", kind: "text" }] });
    await userEvent.type(query(), "[[1]");
    await search();
    expect(screen.getByText("Doc has no vector index. Create one below.")).toBeInTheDocument();
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("refuses k outside 1 to 100, links the message and focuses Results", async () => {
    const { onSearch } = show();
    await userEvent.type(query(), "[[1]");
    const k = screen.getByRole("spinbutton", { name: "Results" });
    for (const value of ["0", "101", ""]) {
      fireEvent.change(k, { target: { value } });
      await search();
      const message = screen.getByText("Pick 1 to 100 results.");
      expect(k).toHaveAttribute("aria-invalid", "true");
      expect(k).toHaveAccessibleDescription("Pick 1 to 100 results.");
      expect(message).toBeInTheDocument();
      expect(k).toHaveFocus();
    }
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("an invalid field already has its message linked when it takes focus", async () => {
    show();
    await userEvent.type(query(), "[[1]");
    const k = screen.getByRole("spinbutton", { name: "Results" });
    fireEvent.change(k, { target: { value: "0" } });
    let described: string | null = "not focused";
    k.addEventListener("focus", () => (described = k.getAttribute("aria-describedby")));
    await search();
    expect(k).toHaveFocus();
    expect(described).toBe(k.getAttribute("aria-describedby"));
    expect(described).not.toBeNull();
  });

  it("an invalid index field already has its message linked when it takes focus", async () => {
    show();
    const label = screen.getByRole("textbox", { name: "Index label" });
    let described: string | null = "not focused";
    label.addEventListener("focus", () => (described = label.getAttribute("aria-describedby")));
    await userEvent.click(screen.getByRole("button", { name: "Create index" }));
    expect(label).toHaveFocus();
    expect(described).not.toBeNull();
    expect(described).toBe(label.getAttribute("aria-describedby"));
  });

  it("the status that says what ran is in the page, empty, before anything ran", async () => {
    show();
    const status = document.querySelector(".gu-panel-ran");
    expect(status).toHaveAttribute("role", "status");
    expect(status).toBeEmptyDOMElement();
    await userEvent.type(screen.getByRole("textbox", { name: "Index label" }), "Doc");
    await userEvent.type(screen.getByRole("textbox", { name: "Key" }), "body");
    await userEvent.click(screen.getByRole("button", { name: "Create index" }));
    await waitFor(() => expect(document.querySelector(".gu-panel-ran")).toBe(status));
    await waitFor(() => expect(status).toHaveTextContent("Ran: CREATE VECTOR INDEX x"));
  });

  it("checks the fields in their order: an empty Query before a bad Results count", async () => {
    show();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Results" }), { target: { value: "0" } });
    await search();
    expect(query()).toHaveFocus();
    expect(screen.getByText("Type a query.")).toBeInTheDocument();
  });

  it("the two label fields have names of their own: Label to search, Index label to create", () => {
    show();
    // Found by their names, not by the markup inside Field, which UI SDK's field draws
    expect(screen.getAllByLabelText(/label/i)).toEqual([screen.getByLabelText("Label"), screen.getByLabelText("Index label")]);
  });

  it("validates a vector query, links the message and focuses Query", async () => {
    const { onSearch } = show();
    await userEvent.type(query(), "[[1, x]");
    await search();
    expect(screen.getByText("Not a vector.")).toBeInTheDocument();
    expect(query()).toHaveAttribute("aria-invalid", "true");
    expect(query()).toHaveAccessibleDescription("Not a vector.");
    expect(query()).toHaveFocus();
    expect(screen.getByRole("spinbutton", { name: "Results" })).not.toHaveAttribute("aria-describedby");
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("clears the message and the results when the mode changes", async () => {
    show();
    await userEvent.type(query(), "[[1]");
    await search();
    await screen.findByRole("table", { name: "Search results" });
    await userEvent.click(screen.getByRole("button", { name: "Text" }));
    expect(screen.queryByRole("table", { name: "Search results" })).toBeNull();
    await search();
    await userEvent.click(screen.getByRole("button", { name: "Hybrid" }));
    expect(screen.queryByText("Type a query.")).toBeNull();
  });

  it("a search still running when the mode changes shows neither its results nor its failure", async () => {
    const pending: ((rows: typeof hits) => void)[] = [];
    const fails: ((error: Error) => void)[] = [];
    const onSearch = vi.fn(() => new Promise<typeof hits>((resolve, reject) => (pending.push(resolve), fails.push(reject))));
    show({ onSearch });
    await userEvent.type(query(), "[[1]");
    await search();
    await userEvent.click(screen.getByRole("button", { name: "Text" }));
    await act(async () => pending[0](hits));
    expect(screen.queryByRole("table", { name: "Search results" })).toBeNull();
    await userEvent.type(query(), "x");
    await search();
    await userEvent.click(screen.getByRole("button", { name: "Hybrid" }));
    await act(async () => fails[1](new Error("Index is building.")));
    expect(screen.queryByText("Index is building.")).toBeNull();
    // The panel takes a new search once the old one is done
    expect(screen.getByRole("button", { name: "Search" })).toBeEnabled();
  });

  it("says so when nothing matches and when the search fails", async () => {
    const onSearch = vi.fn().mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Index is building."));
    show({ onSearch });
    await userEvent.click(screen.getByRole("button", { name: "Text" }));
    await userEvent.type(query(), "q");
    await search();
    expect(await screen.findByText("No matches.")).toBeInTheDocument();
    await search();
    expect(await screen.findByText("Index is building.")).toBeInTheDocument();
  });

  it("View in graph sends the ids of the results", async () => {
    const onViewInGraph = vi.fn();
    show({ onViewInGraph, onSearch: vi.fn().mockResolvedValue([...hits, { id: "n2", name: "Dinesh", score: 0.5 }]) });
    expect(screen.queryByRole("button", { name: "View in graph" })).toBeNull();
    await userEvent.type(query(), "[[1]");
    await search();
    await userEvent.click(await screen.findByRole("button", { name: "View in graph" }));
    expect(onViewInGraph).toHaveBeenCalledWith(["n1", "n2"]);
  });

  it("has no View in graph without onViewInGraph, or without results", async () => {
    show({ onSearch: vi.fn().mockResolvedValue([]) });
    await userEvent.type(query(), "[[1]");
    await search();
    // A written state, not an empty table
    expect((await screen.findByText("No matches.")).closest(".gu-state-note")).not.toBeNull();
    expect(screen.queryByRole("table", { name: "Search results" })).toBeNull();
    expect(screen.queryByRole("button", { name: "View in graph" })).toBeNull();
  });

  describe("create index", () => {
    const create = () => userEvent.click(screen.getByRole("button", { name: "Create index" }));

    it("creates a text index with label, key and kind only", async () => {
      const { onCreateIndex } = show();
      await userEvent.type(screen.getByRole("textbox", { name: "Index label" }), "Doc");
      await userEvent.type(screen.getByRole("textbox", { name: "Key" }), "body");
      await userEvent.selectOptions(screen.getByRole("combobox", { name: "Kind" }), "text");
      expect(screen.queryByRole("spinbutton", { name: "Dimensions" })).toBeNull();
      await create();
      expect(onCreateIndex).toHaveBeenCalledWith({ label: "Doc", key: "body", kind: "text" });
      expect(await screen.findByText("Ran: CREATE VECTOR INDEX x")).toBeInTheDocument();
    });

    it("a vector index asks for dimensions, metric and quantization", async () => {
      const { onCreateIndex } = show();
      const metric = screen.getByRole("combobox", { name: "Metric" });
      expect(within(metric).getAllByRole("option").map((o) => o.textContent)).toEqual(["cosine", "euclidean", "dot product", "manhattan"]);
      expect(within(screen.getByRole("combobox", { name: "Quantization" })).getAllByRole("option").map((o) => o.textContent)).toEqual([
        "none (full precision)", "scalar", "binary", "product",
      ]);
      await userEvent.type(screen.getByRole("textbox", { name: "Index label" }), "Doc");
      await userEvent.type(screen.getByRole("textbox", { name: "Key" }), "emb");
      await userEvent.type(screen.getByRole("spinbutton", { name: "Dimensions" }), "384");
      await userEvent.selectOptions(metric, "dot product");
      await userEvent.selectOptions(screen.getByRole("combobox", { name: "Quantization" }), "scalar");
      await create();
      expect(onCreateIndex).toHaveBeenCalledWith({
        label: "Doc", key: "emb", kind: "vector", dims: 384, metric: "dot_product", quantization: "scalar",
      });
    });

    it("full precision sends no quantization", async () => {
      const { onCreateIndex } = show();
      await userEvent.type(screen.getByRole("textbox", { name: "Index label" }), "Doc");
      await userEvent.type(screen.getByRole("textbox", { name: "Key" }), "emb");
      await userEvent.type(screen.getByRole("spinbutton", { name: "Dimensions" }), "4");
      await create();
      expect(onCreateIndex).toHaveBeenCalledWith({ label: "Doc", key: "emb", kind: "vector", dims: 4, metric: "cosine" });
    });

    it("refuses missing label or key, linking the message to and focusing the first empty field", async () => {
      const { onCreateIndex } = show();
      await create();
      const label = screen.getByRole("textbox", { name: "Index label" });
      expect(label).toHaveAttribute("aria-invalid", "true");
      expect(label).toHaveAccessibleDescription("A label and a key are needed.");
      expect(label).toHaveFocus();
      await userEvent.type(label, "Doc");
      await create();
      const key = screen.getByRole("textbox", { name: "Key" });
      expect(key).toHaveAccessibleDescription("A label and a key are needed.");
      expect(key).toHaveFocus();
      expect(label).not.toHaveAttribute("aria-describedby");
      expect(onCreateIndex).not.toHaveBeenCalled();
    });

    it("empty dimensions create the index with no dims, taken from the data", async () => {
      const { onCreateIndex } = show();
      await userEvent.type(screen.getByRole("textbox", { name: "Index label" }), "Doc");
      await userEvent.type(screen.getByRole("textbox", { name: "Key" }), "emb");
      await create();
      expect(onCreateIndex).toHaveBeenCalledWith({ label: "Doc", key: "emb", kind: "vector", metric: "cosine" });
      expect(screen.getByRole("spinbutton", { name: "Dimensions" })).not.toHaveAttribute("aria-invalid");
    });

    it("refuses dimensions that are not a positive whole number", async () => {
      const { onCreateIndex } = show();
      await userEvent.type(screen.getByRole("textbox", { name: "Index label" }), "Doc");
      await userEvent.type(screen.getByRole("textbox", { name: "Key" }), "emb");
      const dims = screen.getByRole("spinbutton", { name: "Dimensions" });
      for (const value of ["0", "-3", "2.5"]) {
        fireEvent.change(dims, { target: { value } });
        await create();
        expect(dims).toHaveAccessibleDescription("Dimensions must be a whole number above 0. Leave empty to take it from the data.");
        expect(dims).toHaveFocus();
      }
      expect(onCreateIndex).not.toHaveBeenCalled();
    });

    it("refuses text the browser cannot read as a number, which a number field reports as empty", async () => {
      const { onCreateIndex } = show();
      await userEvent.type(screen.getByRole("textbox", { name: "Index label" }), "Doc");
      await userEvent.type(screen.getByRole("textbox", { name: "Key" }), "emb");
      const dims = screen.getByRole("spinbutton", { name: "Dimensions" }) as HTMLInputElement;
      // "abc" typed into a number field: the value reads "" and validity.badInput is set (jsdom does not flag it itself)
      fireEvent.change(dims, { target: { value: "abc" } });
      expect(dims.value).toBe("");
      Object.defineProperty(dims, "validity", { configurable: true, value: { ...dims.validity, badInput: true } });
      await create();
      expect(dims).toHaveAttribute("aria-invalid", "true");
      expect(dims).toHaveAccessibleDescription("Dimensions must be a whole number above 0. Leave empty to take it from the data.");
      expect(dims).toHaveFocus();
      expect(onCreateIndex).not.toHaveBeenCalled();
    });

    it("Dimensions is described as optional", () => {
      show();
      expect(screen.getByRole("spinbutton", { name: "Dimensions" })).toHaveAccessibleDescription("Leave empty to take it from the data.");
    });

    it("shows a failed or thrown outcome as an error", async () => {
      const onCreateIndex = vi.fn().mockResolvedValueOnce({ ok: false, message: "Already exists." }).mockRejectedValueOnce(new Error("Worker gone."));
      show({ onCreateIndex });
      await userEvent.type(screen.getByRole("textbox", { name: "Index label" }), "Doc");
      await userEvent.type(screen.getByRole("textbox", { name: "Key" }), "body");
      await userEvent.selectOptions(screen.getByRole("combobox", { name: "Kind" }), "text");
      await create();
      await waitFor(() => expect(screen.getByText("Already exists.")).toBeInTheDocument());
      await create();
      await waitFor(() => expect(screen.getByText("Worker gone.")).toBeInTheDocument());
    });
  });
});
