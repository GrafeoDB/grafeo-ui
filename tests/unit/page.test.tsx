import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import path from "node:path";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Button, ConfirmDialog, DataTable, Dialog, FORBIDDEN_NOTE, Page, PageSection, QueryEditor, ShortcutHelp,
  UNAUTHENTICATED_NOTE, type DataColumn,
} from "../../src/index.js";

afterEach(cleanup);

const css = readFileSync(path.resolve(import.meta.dirname, "../../src/page/page.css"), "utf8");

/** The declarations of the first rule whose selector list is exactly `selector`. */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // A rule starts the file, or follows another rule's } or a comment's */
  const found = css.match(new RegExp(`(?:^|\\}|\\*/)\\s*${escaped}\\s*\\{([^}]*)\\}`));
  if (!found) throw new Error(`no rule for ${selector}`);
  return found[1];
}

const SHORTCUTS = [
  { keys: ["Ctrl", "Enter"], action: "Run the query" },
  { keys: ["?"], action: "Show keyboard shortcuts" },
];

describe("Button", () => {
  it("is a 28px control with the control radius", () => {
    expect(rule(".gu-button")).toMatch(/height:\s*var\(--gu-density-compact-control\)/);
    expect(rule(".gu-button")).toMatch(/border-radius:\s*var\(--gu-radius-control\)/);
  });

  it("danger button uses the destructive token, outlined on the surface", () => {
    render(<Button variant="danger">Delete database</Button>);
    expect(screen.getByRole("button", { name: "Delete database" })).toHaveClass("gu-button", "gu-button-danger");
    const danger = rule(".gu-button-danger");
    expect(danger).toMatch(/color:\s*var\(--gu-destructive\)/);
    expect(danger).toMatch(/border-color:\s*var\(--gu-destructive\)/);
    expect(danger).toMatch(/background:\s*var\(--gu-surface\)/);
    // Never a red fill, on hover either
    expect(css).not.toMatch(/background(-color)?:\s*var\(--gu-destructive\)/);
  });

  it("defaults to type=button and the secondary look", () => {
    render(<Button>Copy</Button>);
    const button = screen.getByRole("button", { name: "Copy" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("gu-button-secondary");
  });
});

describe("Page", () => {
  it("shows the title as the page heading, with its actions", () => {
    render(
      <Page title="Databases" meta="5 databases on localhost:7474" actions={<Button variant="primary">New database</Button>}>
        <PageSection title="Overview" description="Counts and sizes.">body</PageSection>
      </Page>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Databases" })).toBeInTheDocument();
    expect(screen.getByText("5 databases on localhost:7474")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New database" })).toBeInTheDocument();
    // A section is a region named by its eyebrow
    const section = screen.getByRole("region", { name: "Overview" });
    expect(within(section).getByText("body")).toBeInTheDocument();
  });

  it("a zero meta or description still shows", () => {
    render(
      <Page title="Databases" meta={0}>
        <PageSection title="Backups" description={0}>body</PageSection>
      </Page>,
    );
    expect(screen.getAllByText("0")).toHaveLength(2);
  });

  it("the section eyebrow is mono uppercase over a hairline", () => {
    expect(rule(".gu-page-eyebrow")).toMatch(/font:.*var\(--gu-font-mono\)/);
    expect(rule(".gu-page-eyebrow")).toMatch(/text-transform:\s*uppercase/);
    expect(rule(".gu-page-section")).toMatch(/border-bottom:\s*1px solid var\(--gu-border\)/);
  });
});

type Db = { name: string; nodes: number };
const COLUMNS: DataColumn<Db>[] = [
  { key: "name", header: "Name" },
  { key: "nodes", header: "Nodes", align: "end" },
];

describe("DataTable", () => {
  it("renders the rows", () => {
    render(<DataTable label="Databases" columns={COLUMNS} rows={[{ name: "movies", nodes: 171 }]} />);
    const table = screen.getByRole("table", { name: "Databases" });
    expect(within(table).getByRole("cell", { name: "movies" })).toBeInTheDocument();
    expect(within(table).getByRole("cell", { name: "171" })).toBeInTheDocument();
  });

  it("DataTable shows the empty text", () => {
    render(<DataTable label="Databases" columns={COLUMNS} rows={[]} empty="No databases yet." />);
    expect(screen.getByRole("status")).toHaveTextContent("No databases yet.");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("the refusal note is sized by its caller, not by a fixed height", () => {
    expect(rule(".gu-data-table-note")).not.toMatch(/min-height/);
  });

  it("a refused DataTable shows the refusal, not the empty text", () => {
    const { rerender } = render(
      <DataTable label="Databases" columns={COLUMNS} rows={[]} empty="No databases yet." refused="unauthenticated" />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(UNAUTHENTICATED_NOTE);
    expect(screen.queryByText("No databases yet.")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();

    // Rows that are somehow present are not shown either
    rerender(<DataTable label="Databases" columns={COLUMNS} rows={[{ name: "movies", nodes: 171 }]} refused="forbidden" />);
    expect(screen.getByRole("status")).toHaveTextContent(FORBIDDEN_NOTE);
    expect(screen.queryByText("movies")).toBeNull();
  });

  it("end-aligned columns use tabular figures", () => {
    render(<DataTable label="Databases" columns={COLUMNS} rows={[{ name: "movies", nodes: 171 }]} />);
    expect(screen.getByRole("columnheader", { name: "Nodes" })).toHaveClass("gu-data-table-end");
    expect(screen.getByRole("cell", { name: "171" })).toHaveClass("gu-data-table-end");
    expect(screen.getByRole("cell", { name: "movies" })).not.toHaveClass("gu-data-table-end");
    const end = rule(".gu-data-table-end");
    expect(end).toMatch(/text-align:\s*right/);
    expect(end).toMatch(/font-variant-numeric:\s*tabular-nums/);
  });

  it("a long value truncates with an ellipsis and the full value in title", () => {
    const long = "very-long-database-name-".repeat(20);
    render(<DataTable label="Databases" columns={COLUMNS} rows={[{ name: long, nodes: 171 }]} />);
    const text = within(screen.getByRole("cell", { name: long })).getByText(long);
    expect(text).toHaveClass("gu-data-table-text");
    expect(text).toHaveAttribute("title", long);
    const decl = rule(".gu-data-table-text");
    expect(decl).toMatch(/max-width:/);
    expect(decl).toMatch(/(?:^|;)\s*overflow:\s*hidden/);
    expect(decl).toMatch(/text-overflow:\s*ellipsis/);
    expect(decl).toMatch(/white-space:\s*nowrap/);
  });

  it("render() draws a cell and onRowClick makes rows open", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const onRowClick = vi.fn();
    render(
      <DataTable
        label="Databases"
        columns={[{ key: "name", header: "Name", render: (r: Db) => <strong>{r.name.toUpperCase()}</strong> }]}
        rows={[{ name: "movies", nodes: 171 }]}
        onRowClick={onRowClick}
      />,
    );
    await userEvent.click(screen.getByText("MOVIES"));
    expect(onRowClick).toHaveBeenCalledWith({ name: "movies", nodes: 171 });
    warn.mockRestore();
  });

  it("a button or link in a row runs its own action, not the row's", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const onRowClick = vi.fn();
    const onBackup = vi.fn();
    const onLink = vi.fn((e: React.MouseEvent) => e.preventDefault());
    render(
      <DataTable
        label="Databases"
        columns={[
          { key: "name", header: "Name", render: (r: Db) => <a href="#movies" onClick={onLink}>{r.name}</a> },
          { key: "actions", header: "Actions", render: () => <Button onClick={onBackup}><span>Back up</span></Button> },
        ]}
        rows={[{ name: "movies", nodes: 171 }]}
        onRowClick={onRowClick}
      />,
    );
    await userEvent.click(screen.getByText("Back up"));
    await userEvent.click(screen.getByRole("link", { name: "movies" }));
    expect(onBackup).toHaveBeenCalledTimes(1);
    expect(onLink).toHaveBeenCalledTimes(1);
    expect(onRowClick).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("a first column the app draws gets no row button around it, so a link in it stays a link and not a control inside one", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <DataTable
        label="Databases"
        columns={[{ key: "name", header: "Name", render: (r: Db) => <a href="#movies">{r.name}</a> }]}
        rows={[{ name: "movies", nodes: 171 }]}
        onRowClick={() => {}}
      />,
    );
    const link = screen.getByRole("link", { name: "movies" });
    expect(link.closest("button")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    // As in 0.2.0, without its keyboard part: no tab stop on the row
    expect(screen.getAllByRole("row")[1]).not.toHaveAttribute("tabindex");
    // The app hears in development that the row action has no keyboard path
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toMatch(/Databases.*no keyboard path.*first column/);
    warn.mockRestore();
  });

  it("the warning waits for rows: an empty or refused table has no row action to reach", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const columns = [{ key: "name", header: "Name", render: (r: Db) => <a href="#x">{r.name}</a> }];
    const ui = (rows: Db[], refused?: "forbidden") => (
      <DataTable label="Databases" columns={columns} rows={rows} empty="No databases yet." refused={refused} onRowClick={() => {}} />
    );
    const { rerender } = render(ui([]));
    rerender(ui([{ name: "movies", nodes: 171 }], "forbidden"));
    expect(warn).not.toHaveBeenCalled();
    rerender(ui([{ name: "movies", nodes: 171 }]));
    expect(warn).toHaveBeenCalledTimes(1);
    // Once per table: rows that go and come back do not repeat it
    rerender(ui([]));
    rerender(ui([{ name: "movies", nodes: 171 }]));
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("no warning for a first column of plain text, or for rows without an action", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { unmount } = render(<DataTable label="A" columns={[{ key: "name", header: "Name" }]} rows={[{ name: "movies", nodes: 171 }]} onRowClick={() => {}} />);
    unmount();
    render(<DataTable label="B" columns={[{ key: "name", header: "Name", render: (r: Db) => <b>{r.name}</b> }]} rows={[{ name: "movies", nodes: 171 }]} />);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("a row that opens has a button in its first cell, named by the cell, that Enter and Space press; the row itself is no tab stop", async () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        label="Databases"
        columns={[
          { key: "name", header: "Name" },
          { key: "nodes", header: "Nodes", align: "end" },
          { key: "actions", header: "", label: "Actions", render: () => <Button size="sm">Back up</Button> },
        ]}
        rows={[{ name: "movies", nodes: 171 }, { name: "social", nodes: 12 }]}
        onRowClick={onRowClick}
      />,
    );
    const row = screen.getAllByRole("row")[1];
    expect(row).not.toHaveAttribute("tabindex");
    expect(row).not.toHaveAttribute("aria-keyshortcuts");
    const open = within(row).getByRole("button", { name: "movies" });
    expect(open.closest("td")).toBe(row.querySelector("td"));
    open.focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    expect(onRowClick).toHaveBeenCalledTimes(2);
    expect(onRowClick).toHaveBeenCalledWith({ name: "movies", nodes: 171 });
    // A click on the button opens the row once, a click on the rest of the row too
    await userEvent.click(open);
    await userEvent.click(within(row).getByText("171"));
    expect(onRowClick).toHaveBeenCalledTimes(4);
    // The action column without a header still has a name
    expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();
  });

  it("a row without an action has no button of its own", () => {
    render(<DataTable label="Databases" columns={[{ key: "name", header: "Name" }]} rows={[{ name: "movies", nodes: 171 }]} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getAllByRole("row")[1]).not.toHaveAttribute("tabindex");
  });

  it("a boolean header counts as empty, so the column still has its name", () => {
    render(
      <DataTable
        label="Databases"
        columns={[{ key: "name", header: "Name" }, { key: "actions", header: false, label: "Actions" }]}
        rows={[{ name: "movies", nodes: 171 }]}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();
  });

  it("only body rows of a clickable table show the pointer", () => {
    expect(css).not.toMatch(/\.gu-data-table-links tr\s*\{/);
    expect(rule(".gu-data-table-links tbody tr")).toMatch(/cursor:\s*pointer/);
  });
});

function DialogHarness({ onClose }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Back up now</button>
      <Dialog
        open={open}
        title="Back up movies"
        onClose={() => {
          setOpen(false);
          onClose?.();
        }}
      >
        <input aria-label="Label" />
      </Dialog>
    </>
  );
}

describe("Dialog", () => {
  it("opens with its title as the name", async () => {
    render(<DialogHarness />);
    await userEvent.click(screen.getByRole("button", { name: "Back up now" }));
    expect(screen.getByRole("dialog", { name: "Back up movies" })).toBeInTheDocument();
  });

  it("Escape closes the dialog and focus returns", async () => {
    const onClose = vi.fn();
    render(<DialogHarness onClose={onClose} />);
    const opener = screen.getByRole("button", { name: "Back up now" });
    await userEvent.click(opener);
    await userEvent.click(screen.getByRole("textbox", { name: "Label" }));
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });

  it("a native close, from a form with method=dialog, reports onClose", async () => {
    const onClose = vi.fn();
    render(<DialogHarness onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Back up now" }));
    // As the browser closes it: the dialog is shut, then told
    screen.getByRole("dialog").removeAttribute("open");
    fireEvent(screen.getByRole("dialog", { hidden: true }), new Event("close"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a drag that starts in the dialog and ends on the backdrop does not close it", async () => {
    const onClose = vi.fn();
    render(<DialogHarness onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Back up now" }));
    const dialog = screen.getByRole("dialog");
    // Selecting the typed text and letting go past the edge: the click lands on the dialog element itself
    fireEvent.pointerDown(screen.getByRole("textbox", { name: "Label" }));
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
    // A press and release both on the backdrop still closes it
    fireEvent.pointerDown(dialog);
    fireEvent.pointerUp(dialog);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("a drag that starts on the backdrop and ends in the dialog does not close it", async () => {
    const onClose = vi.fn();
    render(<DialogHarness onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Back up now" }));
    const dialog = screen.getByRole("dialog");
    // The click of such a drag lands on the dialog element, the common ancestor of where it began and ended
    fireEvent.pointerDown(dialog);
    fireEvent.pointerUp(screen.getByRole("textbox", { name: "Label" }));
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closing from React does not report onClose a second time", async () => {
    const onClose = vi.fn();
    render(<DialogHarness onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Back up now" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.keyboard("{Escape}");
    // The close event the cleanup's close() queues reaches a dialog that is already closing
    fireEvent(dialog, new Event("close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("the backdrop is a mix of the background", () => {
    expect(css).toMatch(
      /\.gu-dialog::backdrop\s*\{[^}]*background:\s*color-mix\(in srgb, var\(--gu-background\) 70%, transparent\)/,
    );
  });
});

function ConfirmHarness(props: { confirmText?: string; onConfirm?: () => void; onCancel?: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <ConfirmDialog
      open={open}
      title="Delete movies?"
      body="This deletes movies. It can't be undone."
      confirmLabel="Delete database"
      danger
      confirmText={props.confirmText}
      onConfirm={() => props.onConfirm?.()}
      onCancel={() => {
        setOpen(false);
        props.onCancel?.();
      }}
    />
  );
}

describe("ConfirmDialog", () => {
  it("confirm stays disabled until the name matches", async () => {
    const onConfirm = vi.fn();
    render(<ConfirmHarness confirmText="movies" onConfirm={onConfirm} />);
    const confirm = screen.getByRole("button", { name: "Delete database" });
    const field = screen.getByRole("textbox", { name: "Type movies to confirm" });
    expect(confirm).toBeDisabled();
    await userEvent.type(field, "movi");
    expect(confirm).toBeDisabled();
    await userEvent.type(field, "es ");
    expect(confirm).toBeDisabled();
    await userEvent.type(field, "{Backspace}");
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    // The confirm button of a danger dialog is the outlined danger button
    expect(confirm).toHaveClass("gu-button-danger");
  });

  it("without confirmText, confirm is enabled at once", () => {
    render(<ConfirmHarness />);
    expect(screen.getByRole("button", { name: "Delete database" })).toBeEnabled();
  });

  it("an empty confirmText keeps confirm disabled", () => {
    render(<ConfirmHarness confirmText="" />);
    expect(screen.getByRole("button", { name: "Delete database" })).toBeDisabled();
  });

  it("Escape cancels", async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(<ConfirmHarness confirmText="movies" onCancel={onCancel} onConfirm={onConfirm} />);
    await userEvent.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Cancel cancels", async () => {
    const onCancel = vi.fn();
    render(<ConfirmHarness onCancel={onCancel} />);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("finalFocus takes focus on close: an element, a function's find, the opener when it finds none, nowhere for false", async () => {
    function Harness({ finalFocus }: { finalFocus: (target: HTMLElement | null) => HTMLElement | (() => HTMLElement | null) | false | undefined }) {
      const [open, setOpen] = useState(false);
      const [target, setTarget] = useState<HTMLElement | null>(null);
      return (
        <>
          <button onClick={() => setOpen(true)}>Ask</button>
          <button ref={setTarget}>Graph</button>
          <ConfirmDialog open={open} title="Delete?" body="Gone for good." confirmLabel="Delete" onConfirm={() => setOpen(false)}
            onCancel={() => setOpen(false)} finalFocus={finalFocus(target)} />
        </>
      );
    }
    const cases: [(t: HTMLElement | null) => HTMLElement | (() => HTMLElement | null) | false | undefined, string | null][] = [
      [() => undefined, "Ask"],
      [(t) => t!, "Graph"],
      [(t) => () => t, "Graph"],
      [() => () => null, "Ask"],
      [() => false, null],
    ];
    for (const [finalFocus, expected] of cases) {
      const { unmount } = render(<Harness finalFocus={finalFocus} />);
      const ask = screen.getByRole("button", { name: "Ask" });
      ask.focus();
      await userEvent.click(ask);
      const inside = screen.getByRole("button", { name: "Delete" });
      await userEvent.click(inside);
      if (expected) expect(screen.getByRole("button", { name: expected })).toHaveFocus();
      else expect(document.activeElement === ask || document.activeElement?.textContent === "Graph").toBe(false);
      unmount();
    }
  });
});

describe("ShortcutHelp", () => {
  it("? does nothing while another dialog is open", async () => {
    render(
      <>
        <ConfirmHarness />
        <ShortcutHelp shortcuts={SHORTCUTS} />
      </>,
    );
    // The confirm dialog has no field, so focus sits on a button: not typing, but a dialog is open
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await userEvent.keyboard("?");
    expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("opens from its help button and lists the shortcuts", async () => {
    render(<ShortcutHelp shortcuts={SHORTCUTS} />);
    await userEvent.click(screen.getByRole("button", { name: "Keyboard shortcuts" }));
    const dialog = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
    expect(within(dialog).getByText("Run the query")).toBeInTheDocument();
    expect(within(dialog).getByText("Enter")).toBeInTheDocument();
  });

  it("? opens shortcut help, not while typing in a text field or the editor", async () => {
    render(
      <>
        <input aria-label="Name" />
        <QueryEditor value="" onChange={() => {}} language="gql" onRun={() => {}} />
        <ShortcutHelp shortcuts={SHORTCUTS} />
      </>,
    );
    // In a text field: the ? is typed, no dialog
    await userEvent.click(screen.getByRole("textbox", { name: "Name" }));
    await userEvent.keyboard("?");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("?");

    // In the query editor: no dialog either
    await userEvent.click(screen.getByRole("textbox", { name: "Query editor" }));
    await userEvent.keyboard("?");
    expect(screen.queryByRole("dialog")).toBeNull();

    // Elsewhere: ? opens it
    (document.activeElement as HTMLElement).blur();
    await userEvent.keyboard("?");
    expect(screen.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeInTheDocument();
  });
});

describe("DataTable vector values", () => {
  it("a Float32Array cell shows as a list of numbers", () => {
    const columns: DataColumn<{ v: Float32Array }>[] = [{ key: "v", header: "Vector" }];
    render(<DataTable label="Vectors" columns={columns} rows={[{ v: new Float32Array([0.5, 0.1]) }]} />);
    expect(screen.getByRole("cell", { name: "[0.5,0.1]" })).toBeInTheDocument();
  });

  it("a DataView cell keeps its own text, as it is no list of numbers", () => {
    const columns: DataColumn<{ v: DataView }>[] = [{ key: "v", header: "Bytes" }];
    render(<DataTable label="Bytes" columns={columns} rows={[{ v: new DataView(new ArrayBuffer(2)) }]} />);
    expect(screen.getByRole("cell", { name: "[object DataView]" })).toBeInTheDocument();
  });
});
