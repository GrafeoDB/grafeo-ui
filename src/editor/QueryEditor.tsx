import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { bracketMatching, indentOnInput } from "@codemirror/language";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers,
} from "@codemirror/view";
import { useContext, useEffect, useRef, type ReactNode } from "react";
import { selectAllInput } from "./select-all-input.js";
import {
  DATABASE_PREFIX, EXPLAIN_LABEL, LANGUAGE_LABEL, QUERY_EDITOR_NAME, RUN_LABEL, RUNNING_LABEL, SAVE_LABEL,
} from "../states.js";
import { Button, Select } from "kosmeo-view/parts";
import { grafeoEditorTheme } from "./grafeo-theme.js";
import { getLanguageExtension, LANGUAGES, type LanguageId } from "./language-modes.js";
import { isApple, type PlatformHints } from "./platform.js";
import { isSlotContent } from "../page/slot.js";
import { ShellRootContext } from "../shell/context.js";

export interface QueryEditorProps {
  value: string;
  onChange: (value: string) => void;
  language: LanguageId;
  /** The languages the picker offers, in this order; all six when left out. */
  languages?: LanguageId[];
  /** Without it the picker shows the language but cannot change it. */
  onLanguageChange?: (language: LanguageId) => void;
  onRun: () => void;
  /** Shows Explain when given. Like Run, it waits while a query runs: one query at a time. */
  onExplain?: () => void;
  /** Shows Save when given. */
  onSave?: () => void;
  running?: boolean;
  /** Shown on the right of the toolbar as `database: <name>`. */
  database?: string;
  /** Controls of the app's own at the toolbar's end, such as a mode choice or a Compare menu; they wrap under it on a narrow editor. */
  actions?: ReactNode;
  /**
   * Steps through the app's query history: Ctrl+Up or Cmd+Up gives 1 (an older query), Ctrl+Down or Cmd+Down gives -1.
   * Without it those keys move the cursor as CodeMirror's do.
   */
  onHistoryStep?: (step: 1 | -1) => void;
}

const IS_MAC = isApple(typeof navigator !== "undefined" ? (navigator as PlatformHints) : undefined);
const RUN_HINT = IS_MAC ? "⌘ ↵" : "Ctrl ↵";

export function QueryEditor({
  value, onChange, language, languages, onLanguageChange, onRun, onExplain, onSave, running = false, database, actions, onHistoryStep,
}: QueryEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const languageSlot = useRef(new Compartment());
  // The editor is built once; the keymap and the change listener read the latest props from here
  const latest = useRef({ onChange, onRun, running, onHistoryStep });
  useEffect(() => {
    latest.current = { onChange, onRun, running, onHistoryStep };
  });
  // The language the editor holds, so a state built for a new value keeps it
  const shownLanguage = useRef(language);
  // The extensions every state is built with; the language sits in its compartment
  const extensions = useRef<Extension[] | null>(null);

  useEffect(() => {
    const run = () => {
      if (!latest.current.running) latest.current.onRun();
      return true;
    };
    // Unhandled without onHistoryStep, so CodeMirror's own binding of the key runs
    const step = (by: 1 | -1) => () => {
      latest.current.onHistoryStep?.(by);
      return latest.current.onHistoryStep !== undefined;
    };
    extensions.current = [
      keymap.of([
        { key: "Ctrl-Enter", run, preventDefault: true },
        { key: "Meta-Enter", run, preventDefault: true },
        { key: "Ctrl-ArrowUp", run: step(1) },
        { key: "Meta-ArrowUp", run: step(1) },
        { key: "Ctrl-ArrowDown", run: step(-1) },
        { key: "Meta-ArrowDown", run: step(-1) },
      ]),
      lineNumbers(),
      highlightActiveLineGutter(),
      history(),
      drawSelection(),
      indentOnInput(),
      bracketMatching(),
      highlightActiveLine(),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      grafeoEditorTheme,
      EditorView.lineWrapping,
      // Ctrl+A then typing in @codemirror/view 6.44: see selectAllInput
      EditorView.inputHandler.of(selectAllInput),
      EditorView.contentAttributes.of({ "aria-label": QUERY_EDITOR_NAME }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) latest.current.onChange(update.state.doc.toString());
      }),
    ];
    const created = new EditorView({ parent: host.current!, state: stateFor(value) });
    view.current = created;
    return () => {
      created.destroy();
      view.current = null;
    };
    // Built once per mount: value and language reach the editor through the effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stateFor(doc: string): EditorState {
    return EditorState.create({
      doc,
      extensions: [...extensions.current!, languageSlot.current.of(getLanguageExtension(shownLanguage.current))],
    });
  }

  // In an AppShell, Ctrl+Enter or Cmd+Enter runs the query from anywhere in the shell, as the editor's own key does,
  // while the editor shows (not under a page); a key a part handled is left to it
  const root = useContext(ShellRootContext);
  useEffect(() => {
    if (!root) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.defaultPrevented) return;
      if (!host.current || host.current.closest("[hidden], [inert]")) return;
      event.preventDefault();
      if (!latest.current.running) latest.current.onRun();
    };
    root.addEventListener("keydown", onKey);
    return () => root.removeEventListener("keydown", onKey);
  }, [root]);

  useEffect(() => {
    const v = view.current;
    if (!v || v.state.doc.toString() === value) return;
    // A value from the app (another tab's query) starts a fresh state: undo cannot reach the text it replaced,
    // and setState does not run the update listener, so the value does not echo back through onChange
    v.setState(stateFor(value));
  }, [value]);

  useEffect(() => {
    if (shownLanguage.current === language) return;
    shownLanguage.current = language;
    view.current?.dispatch({ effects: languageSlot.current.reconfigure(getLanguageExtension(language)) });
  }, [language]);

  const offered = languages ? LANGUAGES.filter((l) => languages.includes(l.id)).sort((a, b) => languages.indexOf(a.id) - languages.indexOf(b.id)) : LANGUAGES;

  return (
    <section className="gu-editor">
      <div className="gu-editor-toolbar">
        <Select
          aria-label={LANGUAGE_LABEL}
          options={offered.map((l) => ({ value: l.id, label: l.name }))}
          value={language}
          disabled={!onLanguageChange}
          onChange={(next) => onLanguageChange?.(next as LanguageId)}
        />
        {/* aria-disabled, not disabled, while running: a disabled button drops keyboard focus */}
        <Button
          variant="primary"
          aria-keyshortcuts="Control+Enter"
          aria-disabled={running || undefined}
          onClick={() => {
            if (!running) onRun();
          }}
        >
          {running ? RUNNING_LABEL : RUN_LABEL}
          {!running && <kbd aria-hidden="true">{RUN_HINT}</kbd>}
        </Button>
        {onExplain && (
          <Button
            aria-disabled={running || undefined}
            onClick={() => {
              if (!running) onExplain();
            }}
          >
            {EXPLAIN_LABEL}
          </Button>
        )}
        {onSave && <Button onClick={() => onSave()}>{SAVE_LABEL}</Button>}
        {database !== undefined && (
          <span className="gu-editor-database" title={`${DATABASE_PREFIX} ${database}`}>
            {DATABASE_PREFIX} {database}
          </span>
        )}
        {isSlotContent(actions) ? <div className="gu-editor-actions">{actions}</div> : null}
      </div>
      <div className="gu-editor-code" ref={host} />
    </section>
  );
}
