import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { Checkbox, Choice, Field, FieldSet, Select, TextInput } from "../../src/index.js";

const METRICS = [
  { value: "cosine", label: "Cosine" },
  { value: "euclidean", label: "Euclidean" },
];

afterEach(cleanup);

describe("Field", () => {
  it("names a native input by its label, which a click focuses, and keeps the input's own id", async () => {
    render(
      <Field label="Batch size">
        <input className="gu-input" id="batch" />
      </Field>,
    );
    const input = screen.getByRole("textbox", { name: "Batch size" });
    expect(input).toHaveAttribute("id", "batch");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).not.toHaveAttribute("aria-describedby");
    await userEvent.click(screen.getByText("Batch size"));
    expect(input).toHaveFocus();
  });

  it("describes a native control by its error, then its own description, then the hint, and marks it invalid", () => {
    render(
      <>
        <p id="form-note">The form's note.</p>
        <Field label="Batch size" hint="Rows per transaction." error="A whole number is needed.">
          <input className="gu-input" aria-describedby="form-note" />
        </Field>
      </>,
    );
    const input = screen.getByRole("textbox", { name: "Batch size" });
    expect(input).toHaveAccessibleDescription("A whole number is needed. The form's note. Rows per transaction.");
    expect(input).toHaveAttribute("aria-invalid", "true");
    // The classes an app's CSS may target stay
    expect(document.querySelector(".gu-panel-field-group .gu-panel-field")).toContainElement(input);
    expect(screen.getByText("A whole number is needed.")).toHaveClass("gu-props-error");
    expect(screen.getByText("Rows per transaction.")).toHaveClass("gu-panel-hint");
  });

  it("keeps a native control's own aria-invalid when the field has no error of its own", () => {
    render(
      <Field label="Results">
        <input className="gu-input" type="number" aria-invalid="true" />
      </Field>,
    );
    expect(screen.getByRole("spinbutton", { name: "Results" })).toHaveAttribute("aria-invalid", "true");
  });

  it("names a native select by its label", () => {
    render(
      <Field label="Kind">
        <select className="gu-input" defaultValue="text">
          <option value="vector">vector</option>
          <option value="text">text</option>
        </select>
      </Field>,
    );
    expect(screen.getByRole("combobox", { name: "Kind" })).toHaveValue("text");
  });

  it("names the kit's Select by its label, describes it by error and hint, and marks it invalid", () => {
    render(
      <Field label="Metric" hint="How distances are measured." error="Pick a metric.">
        <Select options={METRICS} value={null} onChange={() => {}} placeholder="None" />
      </Field>,
    );
    const select = screen.getByRole("combobox", { name: "Metric" });
    expect(select).toHaveAccessibleDescription("Pick a metric. How distances are measured.");
    expect(select).toHaveAttribute("aria-invalid", "true");
  });

  it("the kit's Select without an error is not invalid and keeps its own description after the error's place", () => {
    render(
      <>
        <p id="own">Chosen for the index.</p>
        <Field label="Metric" hint="How distances are measured.">
          <Select options={METRICS} value="cosine" onChange={() => {}} aria-describedby="own" />
        </Field>
      </>,
    );
    const select = screen.getByRole("combobox", { name: "Metric" });
    expect(select).toHaveAccessibleDescription("Chosen for the index. How distances are measured.");
    expect(select).not.toHaveAttribute("aria-invalid", "true");
  });

  it("names a Checkbox by its label, describes it by error and hint, marks it invalid, and a click on the label toggles it", async () => {
    function Wal() {
      const [on, setOn] = useState(false);
      return (
        <Field label="Write-ahead log" hint="Survives a crash." error="Needed for backups.">
          <Checkbox checked={on} onChange={setOn} />
        </Field>
      );
    }
    render(<Wal />);
    const box = screen.getByRole("checkbox", { name: "Write-ahead log" });
    expect(box).toHaveAccessibleDescription("Needed for backups. Survives a crash.");
    expect(box).toHaveAttribute("aria-invalid", "true");
    await userEvent.click(screen.getByText("Write-ahead log"));
    expect(box).toBeChecked();
  });

  it("a Checkbox without an error is not invalid", () => {
    render(
      <Field label="Backward edges">
        <Checkbox checked onChange={() => {}} />
      </Field>,
    );
    const box = screen.getByRole("checkbox", { name: "Backward edges" });
    expect(box).toBeChecked();
    expect(box).not.toHaveAttribute("aria-invalid", "true");
  });

  it("names a TextInput by its label, which a click focuses, and describes it by error, its own description and hint", async () => {
    render(
      <>
        <p id="own">Shown in the list.</p>
        <Field label="Name" hint="Letters and digits." error="A name is needed.">
          <TextInput value="" onChange={() => {}} aria-describedby="own" />
        </Field>
      </>,
    );
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input).toHaveAccessibleDescription("A name is needed. Shown in the list. Letters and digits.");
    expect(input).toHaveAttribute("aria-invalid", "true");
    await userEvent.click(screen.getByText("Name"));
    expect(input).toHaveFocus();
  });

  it("a click on the label of a Choice in a Field leaves the choice as it was", async () => {
    let chosen = "";
    render(
      <Field label="Layout">
        <Choice label="Layout" value="force" options={[{ id: "force", name: "Force" }, { id: "grid", name: "Grid" }]} onChange={(id) => (chosen = id)} />
      </Field>,
    );
    await userEvent.click(screen.getAllByText("Layout")[0]!);
    expect(chosen).toBe("");
  });
});

describe("FieldSet", () => {
  it("is a group named by its legend and described by its hint, and disables what it holds", async () => {
    render(
      <FieldSet legend="Durability" hint="How commits reach the disk." disabled>
        <Field label="Name">
          <TextInput value="" onChange={() => {}} />
        </Field>
      </FieldSet>,
    );
    const set = screen.getByRole("group", { name: "Durability" });
    expect(set.tagName).toBe("FIELDSET");
    // UI SDK links the description a microtask after it mounts
    await waitFor(() => expect(set).toHaveAccessibleDescription("How commits reach the disk."));
    expect(screen.getByRole("textbox", { name: "Name" })).toBeDisabled();
  });
});
