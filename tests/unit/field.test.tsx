import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { Field, Select } from "../../src/index.js";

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
});
