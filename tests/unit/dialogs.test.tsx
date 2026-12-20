import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog, Dialog, ShortcutHelp, TextInput, type FinalFocus } from "../../src/index.js";

afterEach(cleanup);

function Opener({ finalFocus, inner }: { finalFocus?: "heading" | "none" | "nothing"; inner?: boolean }) {
  const [open, setOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const final: FinalFocus | undefined =
    finalFocus === "heading" ? () => heading.current : finalFocus === "none" ? false : finalFocus === "nothing" ? () => null : undefined;
  return (
    <>
      <h2 tabIndex={-1} ref={heading}>
        Databases
      </h2>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Vector index" finalFocus={final} footer={<button type="button">Done</button>}>
        {inner ? (
          // An app's own popup that takes an Escape marks it handled
          <div role="listbox" aria-label="Own popup" tabIndex={0} onKeyDown={(e) => e.key === "Escape" && e.preventDefault()} />
        ) : (
          <input aria-label="Index name" />
        )}
      </Dialog>
    </>
  );
}

const open = async () => {
  const button = screen.getByRole("button", { name: "Open" });
  button.focus();
  fireEvent.click(button);
  const dialog = await screen.findByRole("dialog", { name: "Vector index" });
  await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
  return dialog;
};

describe("Dialog", () => {
  it("is a modal dialog named by its title, with the classes an app's CSS may target", async () => {
    render(<Opener />);
    const dialog = await open();
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveClass("gu-dialog");
    expect(dialog.querySelector(".gu-dialog-frame > .gu-dialog-title")).toHaveTextContent("Vector index");
    expect(dialog.querySelector(".gu-dialog-body")).toContainElement(screen.getByRole("textbox", { name: "Index name" }));
    expect(dialog.querySelector(".gu-dialog-footer")).toContainElement(screen.getByRole("button", { name: "Done" }));
  });

  it("Escape closes it and hands focus back to whatever opened it", async () => {
    render(<Opener />);
    await open();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: "Open" })).toHaveFocus());
  });

  it("an Escape a popup inside marked handled leaves it open", async () => {
    render(<Opener inner />);
    const dialog = await open();
    screen.getByRole("listbox", { name: "Own popup" }).focus();
    await userEvent.keyboard("{Escape}");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Vector index" })).toBeVisible();
  });

  it("finalFocus sends focus to an element a function finds, to the opener when it finds none, and nowhere for false", async () => {
    for (const [finalFocus, expected] of [
      ["heading", "Databases"],
      ["nothing", "Open"],
    ] as const) {
      const { unmount } = render(<Opener finalFocus={finalFocus} />);
      await open();
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(screen.getByRole(expected === "Open" ? "button" : "heading", { name: expected })).toHaveFocus());
      unmount();
    }
    render(<Opener finalFocus="none" />);
    await open();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByRole("button", { name: "Open" })).not.toHaveFocus();
  });
});

describe("Dialog with onSubmit", () => {
  function Backup({ onSubmit }: { onSubmit(label: string): void }) {
    const [label, setLabel] = useState("");
    return (
      <Dialog
        open
        onClose={() => {}}
        title="Back up movies"
        onSubmit={() => onSubmit(label)}
        footer={
          <button type="submit" className="gu-button">
            Back up now
          </button>
        }
      >
        <TextInput aria-label="Label" value={label} onChange={setLabel} />
        <TextInput aria-label="Note" value="" onChange={() => {}} />
      </Dialog>
    );
  }

  it("holds body and footer in one form: Enter in a field and the footer's submit button both submit", async () => {
    const onSubmit = vi.fn();
    render(<Backup onSubmit={onSubmit} />);
    const dialog = await screen.findByRole("dialog", { name: "Back up movies" });
    expect(dialog.querySelector("form.gu-dialog-frame")).toContainElement(screen.getByRole("button", { name: "Back up now" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Label" }), "nightly{Enter}");
    expect(onSubmit).toHaveBeenLastCalledWith("nightly");
    await userEvent.click(screen.getByRole("button", { name: "Back up now" }));
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });

  it("without onSubmit holds no form", async () => {
    render(<Opener />);
    const dialog = await open();
    expect(dialog.querySelector("form")).toBeNull();
  });
});

describe("ConfirmDialog", () => {
  function Ask({ typed, onConfirm = () => {}, onCancel = () => {} }: { typed?: string; onConfirm?: () => void; onCancel?: () => void }) {
    const [isOpen, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Delete database
        </button>
        <ConfirmDialog
          open={isOpen}
          title="Delete movies?"
          body="It is deleted for good."
          confirmLabel="Delete"
          danger
          confirmText={typed}
          onConfirm={() => {
            onConfirm();
            setOpen(false);
          }}
          onCancel={() => {
            onCancel();
            setOpen(false);
          }}
        />
      </>
    );
  }

  it("is an alert dialog named by its question; Cancel and Escape cancel", async () => {
    const cancel = vi.fn();
    render(<Ask onCancel={cancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete database" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete movies?" });
    expect(dialog).toHaveClass("gu-dialog");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(cancel).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Delete database" }));
    await screen.findByRole("alertdialog");
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(cancel).toHaveBeenCalledTimes(2);
  });

  it("a press on its backdrop leaves it open", async () => {
    const cancel = vi.fn();
    render(<Ask onCancel={cancel} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete database" }));
    await screen.findByRole("alertdialog");
    const backdrop = document.querySelector<HTMLElement>(".gu-dialog-backdrop")!;
    fireEvent.pointerDown(backdrop);
    fireEvent.pointerUp(backdrop);
    fireEvent.click(backdrop);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(cancel).not.toHaveBeenCalled();
  });

  it("a typed name enables the confirm only when it matches, and every opening starts empty", async () => {
    const confirm = vi.fn();
    render(<Ask typed="movies" onConfirm={confirm} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete database" }));
    const field = await screen.findByRole("textbox", { name: "Type movies to confirm" });
    const go = screen.getByRole("button", { name: "Delete" });
    expect(go).toBeDisabled();
    await userEvent.type(field, "movie");
    expect(go).toBeDisabled();
    await userEvent.type(field, "s");
    expect(go).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Delete database" }));
    expect(await screen.findByRole("textbox", { name: "Type movies to confirm" })).toHaveValue("");
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe("ShortcutHelp", () => {
  const SHORTCUTS = [{ keys: ["Ctrl", "Enter"], action: "Run the query" }];

  it("opens on ?, with or without Shift as the layout gives it, and its button names the key", async () => {
    render(<ShortcutHelp shortcuts={SHORTCUTS} />);
    expect(screen.getByRole("button", { name: "Keyboard shortcuts" })).toHaveAttribute("aria-keyshortcuts", "?");
    fireEvent.keyDown(document.body, { key: "?", shiftKey: true });
    expect(await screen.findByRole("dialog", { name: "Keyboard shortcuts" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.keyDown(document.body, { key: "?" });
    expect(await screen.findByRole("dialog", { name: "Keyboard shortcuts" })).toBeInTheDocument();
  });

  it("? typed in a text field is text", async () => {
    function Typed() {
      const [v, setV] = useState("");
      return (
        <>
          <TextInput aria-label="Query name" value={v} onChange={setV} />
          <ShortcutHelp shortcuts={SHORTCUTS} />
        </>
      );
    }
    render(<Typed />);
    await userEvent.type(screen.getByRole("textbox", { name: "Query name" }), "why?");
    expect(screen.getByRole("textbox", { name: "Query name" })).toHaveValue("why?");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("never opens over an open dialog", async () => {
    render(
      <>
        <ConfirmDialog open title="Delete movies?" body="Gone for good." confirmLabel="Delete" onConfirm={() => {}} onCancel={() => {}} />
        <ShortcutHelp shortcuts={SHORTCUTS} />
      </>,
    );
    await screen.findByRole("alertdialog");
    fireEvent.keyDown(document.body, { key: "?", shiftKey: true });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).toBeNull();
  });
});
