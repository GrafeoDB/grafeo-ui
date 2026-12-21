import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  EMPTY_NOTE, ERROR_TITLE, FORBIDDEN_NOTE, NO_GRAPH_NOTE, RUNNING_NOTE, StateNote, UNAUTHENTICATED_NOTE,
} from "../../src/index.js";

afterEach(cleanup);

describe("StateNote", () => {
  it("a plain note needs its text, so it never renders an empty status", () => {
    // Type-checked by `npm run typecheck`, never rendered
    const typed = () => [
      // @ts-expect-error: kind "note" without a message
      <StateNote key="note" kind="note" />,
      <StateNote key="error" kind="error" />,
      // @ts-expect-error: the fixed notes take no message
      <StateNote key="empty" kind="empty" message="Nothing" />,
    ];
    expect(typed).toBeTypeOf("function");
  });

  it("refusals show their note, never the empty note", () => {
    for (const [kind, note] of [["unauthenticated", UNAUTHENTICATED_NOTE], ["forbidden", FORBIDDEN_NOTE]] as const) {
      const { container, unmount } = render(<StateNote kind={kind} />);
      expect(screen.getByRole("status")).toHaveTextContent(note);
      expect(screen.queryByText(EMPTY_NOTE)).toBeNull();
      expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
      unmount();
    }
  });

  it("the running note is announced: it is not marked busy, which would hold its own announcement back", () => {
    render(<StateNote kind="running" />);
    expect(screen.getByRole("status")).not.toHaveAttribute("aria-busy");
  });

  it("empty and running show their notes", () => {
    const { unmount } = render(<StateNote kind="empty" />);
    expect(screen.getByRole("status")).toHaveTextContent(EMPTY_NOTE);
    unmount();
    render(<StateNote kind="running" />);
    expect(screen.getByRole("status")).toHaveTextContent(RUNNING_NOTE);
  });

  it("a plain note shows its message as a status", () => {
    render(<StateNote kind="note" message={NO_GRAPH_NOTE} />);
    expect(screen.getByRole("status")).toHaveTextContent(NO_GRAPH_NOTE);
    expect(screen.queryByText(EMPTY_NOTE)).toBeNull();
  });

  it("error has role alert and the title", () => {
    render(<StateNote kind="error" message="Syntax error at 1:5" />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(ERROR_TITLE);
    expect(alert).toHaveTextContent("Syntax error at 1:5");
  });

  it("a syntax error's source line and marker keep their columns: the lines after the first are one mono block", () => {
    const message = "Syntax error: expected RETURN\n  --> query:1:10\n   |\n 1 | MATCH (n) RETRN n\n   |           ^^^^^";
    const { container } = render(<StateNote kind="error" message={message} />);
    const alert = screen.getByRole("alert");
    expect(alert.querySelector(".gu-state-note-text")).toHaveTextContent("Syntax error: expected RETURN");
    const code = container.querySelector("pre.gu-state-note-code")!;
    // As written, spaces included: the marker stands under RETRN
    expect(code.textContent).toBe("  --> query:1:10\n   |\n 1 | MATCH (n) RETRN n\n   |           ^^^^^");
    expect(code).toHaveAttribute("tabindex", "0");
    // Once, not again in a paragraph
    expect(alert.textContent!.split("^^^^^")).toHaveLength(2);
  });
});
