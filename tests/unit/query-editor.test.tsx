import { language } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isApple } from "../../src/editor/platform.js";
import {
  getLanguageExtension, QueryEditor, ThemeProvider, ThemeSwitch, type LanguageId, type QueryEditorProps,
} from "../../src/index.js";
import { chooseOption } from "../../src/testing/index.js";

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
afterEach(cleanup);

type Partial_ = Partial<QueryEditorProps>;

/** The languages the picker offers, read from its list, which closes again. */
async function offered() {
  await userEvent.click(screen.getByRole("combobox", { name: "Query language" }));
  const names = within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent);
  await userEvent.keyboard("{Escape}");
  return names;
}

/** A QueryEditor that owns its value, like an app would. */
function Harness(props: Partial_) {
  const [value, setValue] = useState(props.value ?? "MATCH (n) RETURN n");
  const [language, setLanguage] = useState<LanguageId>(props.language ?? "gql");
  return (
    <ThemeProvider>
      <ThemeSwitch />
      <QueryEditor
        onRun={() => {}}
        {...props}
        value={value}
        onChange={(v) => {
          setValue(v);
          props.onChange?.(v);
        }}
        language={language}
        onLanguageChange={(l) => {
          setLanguage(l);
          props.onLanguageChange?.(l);
        }}
      />
    </ThemeProvider>
  );
}

function editorView(): EditorView {
  const dom = document.querySelector<HTMLElement>(".cm-editor");
  if (!dom) throw new Error("no editor");
  const view = EditorView.findFromDOM(dom);
  if (!view) throw new Error("no editor view");
  return view;
}

describe("QueryEditor", () => {
  it("Ctrl+Enter runs", async () => {
    const onRun = vi.fn();
    render(<Harness onRun={onRun} />);
    await userEvent.click(screen.getByRole("textbox", { name: "Query editor" }));
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("Cmd+Enter runs", async () => {
    const onRun = vi.fn();
    render(<Harness onRun={onRun} />);
    await userEvent.click(screen.getByRole("textbox", { name: "Query editor" }));
    await userEvent.keyboard("{Meta>}{Enter}{/Meta}");
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it("Ctrl+Up and Cmd+Up step back through the history, Ctrl+Down and Cmd+Down forward", async () => {
    const onHistoryStep = vi.fn();
    render(<Harness onHistoryStep={onHistoryStep} />);
    await userEvent.click(screen.getByRole("textbox", { name: "Query editor" }));
    await userEvent.keyboard("{Control>}{ArrowUp}{/Control}");
    await userEvent.keyboard("{Meta>}{ArrowUp}{/Meta}");
    await userEvent.keyboard("{Control>}{ArrowDown}{/Control}");
    await userEvent.keyboard("{Meta>}{ArrowDown}{/Meta}");
    expect(onHistoryStep.mock.calls).toEqual([[1], [1], [-1], [-1]]);
  });

  it("without onHistoryStep, the editor leaves Ctrl+Up to CodeMirror's keys and the browser", () => {
    const { rerender } = render(<QueryEditor value="" onChange={() => {}} language="gql" onRun={() => {}} />);
    const editor = screen.getByRole("textbox", { name: "Query editor" });
    // fireEvent answers false when a handler took the key (preventDefault)
    expect(fireEvent.keyDown(editor, { key: "ArrowUp", code: "ArrowUp", keyCode: 38, ctrlKey: true })).toBe(true);
    rerender(<QueryEditor value="" onChange={() => {}} language="gql" onRun={() => {}} onHistoryStep={() => {}} />);
    expect(fireEvent.keyDown(editor, { key: "ArrowUp", code: "ArrowUp", keyCode: 38, ctrlKey: true })).toBe(false);
  });

  it("Ctrl+Enter does nothing while running", async () => {
    const onRun = vi.fn();
    render(<Harness onRun={onRun} running />);
    await userEvent.click(screen.getByRole("textbox", { name: "Query editor" }));
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    expect(onRun).not.toHaveBeenCalled();
  });

  it("typing calls onChange", async () => {
    const onChange = vi.fn();
    render(<Harness value="" onChange={onChange} />);
    // jsdom drops characters when typing into a contenteditable (no layout, no real selection), so the
    // edit goes in as the user input transaction CodeMirror's input handler sends. Real key presses are
    // covered in the browser by tests/e2e/parts.spec.ts ("typing in the editor").
    act(() => {
      editorView().dispatch({ changes: { from: 0, insert: "RETURN 1" }, userEvent: "input.type" });
    });
    expect(onChange).toHaveBeenLastCalledWith("RETURN 1");
  });

  it("a new value from the app replaces the text without echoing onChange", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <QueryEditor value="RETURN 1" onChange={onChange} language="gql" onRun={() => {}} />,
    );
    rerender(<QueryEditor value="RETURN 2" onChange={onChange} language="gql" onRun={() => {}} />);
    expect(editorView().state.doc.toString()).toBe("RETURN 2");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("undo after a new value from the app does not bring back the old text", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <QueryEditor value="RETURN 1" onChange={onChange} language="gql" onRun={() => {}} />,
    );
    const before = document.querySelector(".cm-editor");
    // A tab switch: the app hands in another tab's query
    rerender(<QueryEditor value="RETURN 2" onChange={onChange} language="gql" onRun={() => {}} />);
    await userEvent.click(screen.getByRole("textbox", { name: "Query editor" }));
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(editorView().state.doc.toString()).toBe("RETURN 2");
    expect(onChange).not.toHaveBeenCalledWith("RETURN 1");
    expect(document.querySelector(".cm-editor")).toBe(before);
  });

  it("the language and the keymap stay after a new value from the app", async () => {
    const onRun = vi.fn();
    const { rerender } = render(<QueryEditor value="RETURN 1" onChange={() => {}} language="cypher" onRun={onRun} />);
    rerender(<QueryEditor value="RETURN 2" onChange={() => {}} language="cypher" onRun={onRun} />);
    await userEvent.click(screen.getByRole("textbox", { name: "Query editor" }));
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(editorView().state.facet(language)).toBe(getLanguageExtension("cypher"));
  });

  it("the Run button runs", async () => {
    const onRun = vi.fn();
    render(<Harness onRun={onRun} />);
    await userEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(onRun).toHaveBeenCalledTimes(1);
  });

  it('Run is aria-disabled and says "Running…" while running', () => {
    render(<Harness running />);
    const run = screen.getByRole("button", { name: "Running…" });
    expect(run).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByRole("button", { name: "Run" })).toBeNull();
  });

  it("Run and Explain keep keyboard focus while running and ignore activation", async () => {
    const onRun = vi.fn();
    const onExplain = vi.fn();
    const props = { value: "RETURN 1", onChange: () => {}, language: "gql" as const, onRun, onExplain };
    const { rerender } = render(<QueryEditor {...props} />);
    const run = screen.getByRole("button", { name: "Run" });
    run.focus();
    rerender(<QueryEditor {...props} running />);
    const running = screen.getByRole("button", { name: "Running…" });
    expect(running).toBe(run);
    expect(running).not.toBeDisabled();
    expect(running).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await userEvent.click(running);
    const explain = screen.getByRole("button", { name: "Explain" });
    expect(explain).toHaveAttribute("aria-disabled", "true");
    expect(explain).not.toBeDisabled();
    await userEvent.click(explain);
    expect(onRun).not.toHaveBeenCalled();
    expect(onExplain).not.toHaveBeenCalled();
  });

  it("Explain and Save show only when their callbacks are given", async () => {
    const { unmount } = render(<Harness />);
    expect(screen.queryByRole("button", { name: "Explain" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    unmount();

    const onExplain = vi.fn();
    const onSave = vi.fn();
    render(<Harness onExplain={onExplain} onSave={onSave} />);
    await userEvent.click(screen.getByRole("button", { name: "Explain" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onExplain).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("the language select lists the given languages and changes the language", async () => {
    const onLanguageChange = vi.fn();
    render(<Harness languages={["gql", "cypher"]} onLanguageChange={onLanguageChange} />);
    const select = screen.getByRole("combobox", { name: "Query language" });
    expect(await offered()).toEqual(["GQL", "Cypher"]);
    await chooseOption(userEvent, select, "Cypher");
    expect(onLanguageChange).toHaveBeenCalledWith("cypher");
    expect(select).toHaveTextContent("Cypher");
  });

  it("the language select lists all six languages by default", async () => {
    render(<Harness />);
    expect(await offered()).toHaveLength(6);
  });

  it("shows the database in the toolbar", () => {
    render(<Harness database="social" />);
    expect(screen.getByText("database: social")).toBeInTheDocument();
  });

  it("the theme switch keeps the editor", async () => {
    render(<Harness value="MATCH (n) RETURN n" />);
    const before = document.querySelector(".cm-editor");
    act(() => {
      editorView().dispatch({ selection: { anchor: 6 } });
    });
    await userEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.querySelector(".cm-editor")).toBe(before);
    expect(editorView().state.selection.main.head).toBe(6);
  });

  it("a language change keeps the editor and its text", async () => {
    render(<Harness value="MATCH (n) RETURN n" />);
    const before = document.querySelector(".cm-editor");
    await chooseOption(userEvent, screen.getByRole("combobox", { name: "Query language" }), "Cypher");
    expect(document.querySelector(".cm-editor")).toBe(before);
    expect(editorView().state.doc.toString()).toBe("MATCH (n) RETURN n");
  });

  it("Run, Explain and Save are the shared Button", async () => {
    render(<Harness onExplain={() => {}} onSave={() => {}} />);
    expect(screen.getByRole("button", { name: "Run" })).toHaveClass("gu-button", "gu-button-primary");
    expect(screen.getByRole("button", { name: "Explain" })).toHaveClass("gu-button", "gu-button-secondary");
    expect(screen.getByRole("button", { name: "Save" })).toHaveClass("gu-button", "gu-button-secondary");
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const editorCss = readFileSync(resolve(import.meta.dirname, "../../src/editor/editor.css"), "utf8");
    expect(editorCss).not.toMatch(/\.gu-editor-button/);
  });

  it("test contract names", () => {
    const { rerender } = render(<QueryEditor value="" onChange={() => {}} language="gql" onRun={() => {}} />);
    expect(screen.getByRole("textbox", { name: "Query editor" })).toBeInTheDocument();
    const run = screen.getByRole("button", { name: "Run" });
    expect(run).toHaveAttribute("aria-keyshortcuts", "Control+Enter");
    rerender(<QueryEditor value="" onChange={() => {}} language="gql" onRun={() => {}} running />);
    expect(screen.getByRole("button", { name: "Running…" })).toHaveAttribute("aria-keyshortcuts", "Control+Enter");
  });
});

describe("the shortcut hint's platform", () => {
  it("reads userAgentData first, then platform, then the user agent", () => {
    expect(isApple({ userAgentData: { platform: "macOS" }, platform: "Win32" })).toBe(true);
    expect(isApple({ userAgentData: { platform: "Windows" }, platform: "MacIntel" })).toBe(false);
    expect(isApple({ platform: "MacIntel" })).toBe(true);
    expect(isApple({ platform: "", userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" })).toBe(true);
    expect(isApple({ platform: "Linux x86_64", userAgent: "Mozilla/5.0 (X11; Linux x86_64)" })).toBe(false);
    expect(isApple(undefined)).toBe(false);
  });
});

describe("QueryEditor languages order", () => {
  it("the picker follows the order of the languages prop", async () => {
    render(<Harness language="sparql" languages={["sparql", "graphql"]} />);
    expect(await offered()).toEqual(["SPARQL", "GraphQL"]);
  });
});
