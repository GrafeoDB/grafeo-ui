import { ViewNote } from "kosmeo-view/parts";
import { EMPTY_NOTE, ERROR_TITLE, FORBIDDEN_NOTE, RUNNING_NOTE, UNAUTHENTICATED_NOTE, type Refusal } from "./states.js";

/** A plain note needs its text; an error may add a detail under its title; the other kinds have fixed text. */
export type StateNoteProps =
  | { kind: "note"; /** The text of the note. */ message: string }
  | { kind: "error"; /** The detail under the error title. */ message?: string }
  | { kind: "empty" | "running" | Refusal; message?: undefined };

function Lock() {
  return (
    <svg
      className="gu-state-note-icon"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

/**
 * A centred note for a part that has nothing to draw: empty, running, failed, refused, or a plain note. An error's
 * lines after its first (a syntax error's source line and the `^^^` under it) keep their columns, in mono.
 */
export function StateNote({ kind, message }: StateNoteProps) {
  if (kind === "error") {
    const [head, ...lines] = message?.split("\n") ?? [];
    if (lines.length === 0) return <ViewNote kind="error" title={ERROR_TITLE} message={message} />;
    return (
      <div className="gu-state-note gu-state-note-error" role="alert">
        <p className="gu-state-note-title">{ERROR_TITLE}</p>
        <p className="gu-state-note-text">{head}</p>
        {/* Focusable, so a keyboard can scroll a line wider than the note */}
        <pre className="gu-state-note-code" tabIndex={0}>
          {lines.join("\n")}
        </pre>
      </div>
    );
  }
  if (kind === "note") return <ViewNote kind="note" message={message} />;
  const refused = kind === "unauthenticated" || kind === "forbidden";
  const text =
    kind === "empty"
      ? EMPTY_NOTE
      : kind === "running"
        ? RUNNING_NOTE
        : kind === "unauthenticated"
          ? UNAUTHENTICATED_NOTE
          : FORBIDDEN_NOTE;
  return (
    <div className="gu-state-note" role="status">
      {refused ? <Lock /> : null}
      <p className="gu-state-note-text">{text}</p>
    </div>
  );
}
