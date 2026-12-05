import type { EditorView } from "@codemirror/view";

/**
 * A CodeMirror input handler (`EditorView.inputHandler.of(selectAllInput)`) for @codemirror/view 6.44, which reads a
 * word typed over a selection that reaches the end of a multi-line document as "word\n", so Ctrl+A then typing leaves
 * a stray line break: it inserts the word alone. Drop it once a @codemirror/view release after 6.44.2 reads
 * select-all + typing as the typed text.
 *
 * A composition never reads that way, checked on desktop Chrome with an IME commit over a select-all (not on Android,
 * whose keyboards compose every word); CodeMirror's own path keeps its composition bookkeeping, so the handler stays
 * out of one.
 */
export function selectAllInput(view: EditorView, from: number, to: number, text: string): boolean {
  if (view.composing) return false;
  const sel = view.state.selection.main;
  if (from !== sel.from || to !== sel.to || from >= to || to !== view.state.doc.length || !/^[^\n]+\n$/.test(text)) return false;
  const typed = text.slice(0, -1);
  view.dispatch({
    changes: { from, to, insert: typed },
    selection: { anchor: from + typed.length },
    userEvent: "input.type",
    scrollIntoView: true,
  });
  return true;
}
