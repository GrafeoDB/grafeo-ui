import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Checkbox, CheckboxGroup, Choice, Field, FieldSet, FileInput, NumberInput, TextInput, type NumberInputProps,
} from "../../src/index.js";

afterEach(cleanup);

/** A form whose submit is read back as its entries. */
function submitted(form: HTMLFormElement) {
  return [...new FormData(form).entries()].map(([k, v]) => [k, typeof v === "string" ? v : (v as File).name]);
}

function InForm({ children }: { children: ReactNode }) {
  return (
    <form aria-label="Form" onSubmit={(e) => e.preventDefault()}>
      {children}
    </form>
  );
}

describe("TextInput", () => {
  it("is a styled text field with the native attributes, and reports each change as text", async () => {
    const seen: string[] = [];
    function Name() {
      const [v, setV] = useState("");
      return (
        <TextInput
          aria-label="Label"
          value={v}
          onChange={(next) => {
            seen.push(next);
            setV(next);
          }}
          maxLength={32}
          pattern="[A-Za-z0-9_-]*"
          placeholder="nightly"
          autoComplete="off"
          spellCheck={false}
          className="gu-mono"
        />
      );
    }
    render(<Name />);
    const input = screen.getByRole("textbox", { name: "Label" });
    expect(input).toHaveClass("gu-input", "gu-mono");
    expect(input).toHaveAttribute("maxlength", "32");
    expect(input).toHaveAttribute("pattern", "[A-Za-z0-9_-]*");
    expect(input).toHaveAttribute("placeholder", "nightly");
    expect(input).toHaveAttribute("autocomplete", "off");
    expect(input).toHaveAttribute("spellcheck", "false");
    await userEvent.type(input, "ab");
    expect(seen).toEqual(["a", "ab"]);
    expect(input).toHaveValue("ab");
  });

  it("submits under its name", () => {
    render(
      <InForm>
        <TextInput aria-label="Name" name="name" value="movies" onChange={() => {}} />
      </InForm>,
    );
    expect(submitted(screen.getByRole("form"))).toEqual([["name", "movies"]]);
  });
});

function Num({ initial = "", onSeen, ...props }: Partial<NumberInputProps> & { initial?: string; onSeen?: (v: string) => void }) {
  const [v, setV] = useState(initial);
  return (
    <NumberInput
      aria-label="Memory limit"
      {...props}
      value={v}
      onChange={(next) => {
        onSeen?.(next);
        setV(next);
      }}
    />
  );
}

describe("NumberInput", () => {
  it("is a spin button with its bounds, numeric for a whole step, decimal otherwise, and text when it can go below 0", () => {
    render(
      <>
        <Num aria-label="Whole" initial="300" min={256} max={4096} step={64} />
        <Num aria-label="Any" initial="0.5" min={0} />
        <Num aria-label="Tenths" min={0} step={0.1} />
        <Num aria-label="Unbounded" step={1} />
        <Num aria-label="Below zero" min={-90} max={90} />
      </>,
    );
    const whole = screen.getByRole("spinbutton", { name: "Whole" });
    expect(whole).toHaveAttribute("inputmode", "numeric");
    expect(whole).toHaveAttribute("aria-valuenow", "300");
    expect(whole).toHaveAttribute("aria-valuemin", "256");
    expect(whole).toHaveAttribute("aria-valuemax", "4096");
    expect(whole).toHaveAttribute("type", "text");
    expect(whole).toHaveClass("gu-input");
    expect(screen.getByRole("spinbutton", { name: "Any" })).toHaveAttribute("inputmode", "decimal");
    const tenths = screen.getByRole("spinbutton", { name: "Tenths" });
    expect(tenths).toHaveAttribute("inputmode", "decimal");
    expect(tenths).not.toHaveAttribute("aria-valuenow");
    // iOS's numeric and decimal keypads have no minus key
    expect(screen.getByRole("spinbutton", { name: "Unbounded" })).toHaveAttribute("inputmode", "text");
    expect(screen.getByRole("spinbutton", { name: "Below zero" })).toHaveAttribute("inputmode", "text");
  });

  it("keeps every digit typed after Enter and blur", async () => {
    render(
      <InForm>
        <Num aria-label="Latitude" name="lat" />
        <Num aria-label="Weight" />
      </InForm>,
    );
    const lat = screen.getByRole("spinbutton", { name: "Latitude" });
    const weight = screen.getByRole("spinbutton", { name: "Weight" });
    await userEvent.type(lat, "52.3676{Enter}");
    await userEvent.type(weight, "0.1234567891{Enter}");
    await userEvent.tab();
    expect(lat).toHaveValue("52.3676");
    expect(weight).toHaveValue("0.1234567891");
    expect(submitted(screen.getByRole("form"))).toEqual([["lat", "52.3676"]]);
  });

  it("takes 300 with min 256 and step 64 as typed, and the app's error shows for 255", async () => {
    function Memory() {
      const [v, setV] = useState("");
      const n = Number(v);
      const error = v !== "" && (!Number.isInteger(n) || n < 256) ? "A whole number from 256." : undefined;
      return (
        <Field label="Memory limit" error={error}>
          <NumberInput value={v} onChange={setV} min={256} step={64} />
        </Field>
      );
    }
    render(<Memory />);
    const input = screen.getByRole("spinbutton", { name: "Memory limit" });
    await userEvent.type(input, "255");
    await userEvent.tab();
    expect(input).toHaveValue("255");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("A whole number from 256.");
    await userEvent.clear(input);
    await userEvent.type(input, "300");
    await userEvent.tab();
    expect(input).toHaveValue("300");
    expect(input).not.toHaveAttribute("aria-invalid", "true");
  });

  it("steps Up and Down to the step's grid, Page Up and Down by ten steps, from the number the text reads as", async () => {
    render(<Num initial="300" min={256} step={64} />);
    const input = screen.getByRole("spinbutton", { name: "Memory limit" });
    input.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(input).toHaveValue("320");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(input).toHaveValue("256");
    await userEvent.keyboard("{PageUp}");
    expect(input).toHaveValue("896");
    await userEvent.keyboard("{PageDown}");
    expect(input).toHaveValue("256");
  });

  it("writes stepped decimals without float noise, grouping or the page's locale", async () => {
    render(
      <div lang="de">
        <Num aria-label="Ratio" initial="0.2" step={0.1} />
        <Num aria-label="Rows" initial="9999" max={20000} />
      </div>,
    );
    const ratio = screen.getByRole("spinbutton", { name: "Ratio" });
    ratio.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(ratio).toHaveValue("0.3");
    const rows = screen.getByRole("spinbutton", { name: "Rows" });
    rows.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(rows).toHaveValue("10000");
  });

  it("leaves 1.000 as typed on a German page, and reads it with a dot as the decimal sign", async () => {
    render(
      <div lang="de">
        <Num aria-label="Factor" />
      </div>,
    );
    const input = screen.getByRole("spinbutton", { name: "Factor" });
    await userEvent.type(input, "1.000{Enter}");
    await userEvent.tab();
    expect(input).toHaveValue("1.000");
    input.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(input).toHaveValue("2");
  });

  it("leaves Home, End, Left, Right and Ctrl or Cmd with an arrow alone", () => {
    const seen = vi.fn();
    render(<Num initial="300" min={256} step={64} onSeen={seen} />);
    const input = screen.getByRole("spinbutton", { name: "Memory limit" });
    for (const key of ["Home", "End", "ArrowLeft", "ArrowRight"]) {
      expect(fireEvent.keyDown(input, { key })).toBe(true);
    }
    expect(fireEvent.keyDown(input, { key: "ArrowUp", ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(input, { key: "ArrowDown", metaKey: true })).toBe(true);
    expect(seen).not.toHaveBeenCalled();
    expect(input).toHaveValue("300");
  });

  it("starts an empty field at 0 within the bounds, and keeps an app's own key handler", async () => {
    const own = vi.fn();
    render(
      <>
        <Num aria-label="Memory" min={256} step={64} />
        <Num aria-label="Epoch" min={0} max={12} onKeyDown={own} />
      </>,
    );
    const memory = screen.getByRole("spinbutton", { name: "Memory" });
    memory.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(memory).toHaveValue("256");
    const epoch = screen.getByRole("spinbutton", { name: "Epoch" });
    epoch.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(epoch).toHaveValue("0");
    await userEvent.keyboard("{ArrowUp}");
    expect(epoch).toHaveValue("1");
    expect(own).toHaveBeenCalledTimes(2);
  });
});

describe("Checkbox", () => {
  function Wal({ name, hint }: { name?: string; hint?: string }) {
    const [on, setOn] = useState(false);
    return <Checkbox label="Write-ahead log" hint={hint} checked={on} onChange={setOn} name={name} value="yes" />;
  }

  it("is named by its text, described by its hint, and a press on the text or Space toggles it", async () => {
    render(<Wal hint="Survives a crash." />);
    const box = screen.getByRole("checkbox", { name: "Write-ahead log" });
    await waitFor(() => expect(box).toHaveAccessibleDescription("Survives a crash."));
    expect(box).toHaveClass("gu-checkbox");
    expect(box).not.toBeChecked();
    await userEvent.click(screen.getByText("Write-ahead log"));
    expect(box).toBeChecked();
    expect(box).toHaveFocus();
    await userEvent.keyboard(" ");
    expect(box).not.toBeChecked();
  });

  it("submits its value under its name while checked, and nothing while unchecked", async () => {
    render(
      <InForm>
        <Wal name="wal" />
      </InForm>,
    );
    expect(submitted(screen.getByRole("form"))).toEqual([]);
    await userEvent.click(screen.getByRole("checkbox", { name: "Write-ahead log" }));
    expect(submitted(screen.getByRole("form"))).toEqual([["wal", "yes"]]);
  });

  it("a disabled one ignores presses", async () => {
    const change = vi.fn();
    render(<Checkbox label="Backward edges" checked={false} onChange={change} disabled />);
    await userEvent.click(screen.getByText("Backward edges"));
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox", { name: "Backward edges" })).toBeDisabled();
  });
});

describe("CheckboxGroup", () => {
  const DATABASES = [
    { value: "movies", label: "movies" },
    { value: "ldbc", label: "ldbc", hint: "Read only." },
    { value: "social", label: "social" },
  ];

  function Databases({ name, label }: { name?: string; label?: string }) {
    const [v, setV] = useState<string[]>(["social"]);
    return <CheckboxGroup label={label} options={DATABASES} value={v} onChange={setV} name={name} />;
  }

  it("is a named group of options with their hints, whose value keeps the options' order", async () => {
    const seen: string[][] = [];
    function Seen() {
      const [v, setV] = useState<string[]>(["social"]);
      return (
        <CheckboxGroup
          label="Databases"
          options={DATABASES}
          value={v}
          onChange={(next) => {
            seen.push(next);
            setV(next);
          }}
        />
      );
    }
    render(<Seen />);
    const group = screen.getByRole("group", { name: "Databases" });
    expect(group).toHaveClass("gu-check-group");
    expect(screen.getByRole("checkbox", { name: "social" })).toBeChecked();
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "ldbc" })).toHaveAccessibleDescription("Read only."));
    await userEvent.click(screen.getByRole("checkbox", { name: "movies" }));
    expect(seen.at(-1)).toEqual(["movies", "social"]);
    await userEvent.click(screen.getByText("social"));
    expect(seen.at(-1)).toEqual(["movies"]);
  });

  it("submits every checked value under its name, and a FieldSet's legend names it", async () => {
    render(
      <InForm>
        <FieldSet legend="Databases">
          <Databases name="db" />
        </FieldSet>
      </InForm>,
    );
    await userEvent.click(screen.getByRole("checkbox", { name: "movies" }));
    expect(submitted(screen.getByRole("form"))).toEqual([
      ["db", "movies"],
      ["db", "social"],
    ]);
    expect(screen.getByRole("group", { name: "Databases" }).tagName).toBe("FIELDSET");
  });
});

describe("FileInput", () => {
  function Schema({ name, accept }: { name?: string; accept?: string }) {
    const [file, setFile] = useState<File | null>(null);
    return <FileInput aria-label="Schema file" value={file} onChange={setFile} name={name} accept={accept} />;
  }
  const picker = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;
  // The picker's input is hidden from the pointer: a press on the button opens it
  const user = userEvent.setup({ pointerEventsCheck: 0 });

  it("shows the chosen file's name beside its button, and a remove button that hands focus back", async () => {
    render(<Schema accept=".json" />);
    const trigger = screen.getByRole("button", { name: "Schema file" });
    expect(trigger).toHaveTextContent("Choose a file");
    expect(screen.getByText("No file chosen")).toBeInTheDocument();
    expect(picker()).toHaveAttribute("accept", ".json");
    await user.upload(picker(), new File(["{}"], "schema.json", { type: "application/json" }));
    expect(screen.getByText("schema.json")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove schema.json" }));
    expect(screen.getByText("No file chosen")).toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("never takes a file accept rules out", async () => {
    render(<Schema accept=".json" />);
    // As a drop would bring it: the picker's own filter left out
    await userEvent.setup({ pointerEventsCheck: 0, applyAccept: false }).upload(picker(), new File(["x"], "photo.png", { type: "image/png" }));
    expect(screen.getByText("No file chosen")).toBeInTheDocument();
  });

  it("gives its name to the input a form submits (the file itself in tests/e2e/forms.spec.ts: jsdom has no DataTransfer)", () => {
    render(<Schema name="schema" />);
    expect(picker()).toHaveAttribute("name", "schema");
  });

  it("in a Field, the label names its button with the button's own text", () => {
    render(
      <Field label="Schema" hint="A JSON file.">
        <FileInput value={null} onChange={() => {}} />
      </Field>,
    );
    const trigger = screen.getByRole("button", { name: "Schema Choose a file" });
    expect(trigger).toHaveAccessibleDescription("A JSON file.");
  });
});

describe("Choice", () => {
  const BACKUPS = [
    { id: "1240", name: "pre-import", detail: "full · e1,240" },
    { id: "1198", name: "#3", detail: "incremental · e1,198" },
  ];

  it("presses none for a null value, and a press chooses one", async () => {
    const onChange = vi.fn();
    function Picks() {
      const [value, setValue] = useState<string | null>(null);
      return (
        <Choice
          label="Backups"
          value={value}
          options={BACKUPS}
          onChange={(next) => {
            setValue(next);
            onChange(next);
          }}
        />
      );
    }
    render(<Picks />);
    const group = screen.getByRole("group", { name: "Backups" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
    await userEvent.click(screen.getByRole("button", { name: "#3 incremental · e1,198" }));
    expect(onChange).toHaveBeenCalledWith("1198");
    expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
  });

  it("shows each option's detail under its name, read as part of it", () => {
    render(<Choice label="Backups" value="1240" options={BACKUPS} onChange={() => {}} />);
    const first = screen.getByRole("button", { name: "pre-import full · e1,240" });
    expect(first).toHaveClass("gu-choice-detailed");
    expect(first.querySelector(".gu-choice-name")).toHaveTextContent("pre-import");
    expect(first.querySelector(".gu-choice-detail")).toHaveTextContent("full · e1,240");
  });
});
