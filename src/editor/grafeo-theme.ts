/**
 * The Grafeo look for CodeMirror. Every colour is a `--gu-*` variable, so a theme switch
 * is pure CSS: the editor is never rebuilt or reconfigured.
 */

import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";

export const grafeoHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: "var(--gu-link)", fontWeight: "500" },
  { tag: t.typeName, color: "var(--gu-data-3)" },
  { tag: t.string, color: "var(--gu-syntax-string)" },
  { tag: t.number, color: "var(--gu-syntax-number)" },
  { tag: t.comment, color: "var(--gu-muted-foreground)", fontStyle: "italic" },
  { tag: t.variableName, color: "var(--gu-foreground)" },
  { tag: t.punctuation, color: "var(--gu-muted-foreground)" },
]);

const chrome = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "var(--gu-surface)",
    color: "var(--gu-foreground)",
    fontSize: "13px",
  },
  ".cm-scroller": {
    fontFamily: "var(--gu-font-mono)",
    lineHeight: "1.6",
    // A query shows the characters typed: no `->` arrow or `!=` sign ligatures
    fontVariantLigatures: "none",
  },
  ".cm-content": {
    padding: "4px 0 12px",
    caretColor: "var(--gu-foreground)",
  },
  ".cm-line": {
    padding: "0 12px",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "var(--gu-foreground)",
  },
  ".cm-gutters": {
    backgroundColor: "var(--gu-surface)",
    color: "var(--gu-muted-foreground)",
    border: "none",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "24px",
    padding: "0 0 0 12px",
    fontVariantNumeric: "tabular-nums",
  },
  ".cm-activeLine": {
    backgroundColor: "var(--gu-selected)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "var(--gu-selected)",
    color: "var(--gu-foreground)",
  },
  // The active line marks where typing goes, so it shows only while the editor has focus
  "&:not(.cm-focused) .cm-activeLine, &:not(.cm-focused) .cm-activeLineGutter": {
    backgroundColor: "transparent",
    color: "inherit",
  },
  ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, ::selection": {
    backgroundColor: "var(--gu-accent)",
  },
  ".cm-matchingBracket, &.cm-focused .cm-matchingBracket": {
    backgroundColor: "var(--gu-accent)",
    color: "var(--gu-foreground)",
    outline: "1px solid var(--gu-border-strong)",
  },
  ".cm-placeholder": {
    color: "var(--gu-muted-foreground)",
    fontStyle: "italic",
  },
  // The ring marks keyboard focus on the whole code area; CodeMirror's dotted default goes
  "&.cm-focused": {
    outline: "var(--gu-focus-width) solid var(--gu-ring)",
    outlineOffset: "calc(-1 * var(--gu-focus-width))",
  },
});

/** The Grafeo editor chrome and syntax colours, for both themes at once. */
export const grafeoEditorTheme: Extension = [chrome, syntaxHighlighting(grafeoHighlightStyle)];
