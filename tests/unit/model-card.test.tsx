import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelCard, type EditOutcome, type ModelCardProps, type ModelEditing } from "../../src/index.js";
import { chooseOption } from "../../src/testing/index.js";

afterEach(cleanup);

const ran: EditOutcome = { ok: true, statement: "MATCH (n:Person) REMOVE n.age" };

function editing(outcome: EditOutcome = ran): ModelEditing {
  const done = () => Promise.resolve(outcome);
  return {
    rename: vi.fn(done), fillProperty: vi.fn(done), removeProperty: vi.fn(done), deleteAll: vi.fn(done),
    createIndex: vi.fn(done), dropIndex: vi.fn(done), renameProperty: vi.fn(done), addProperty: vi.fn(done),
    createConstraint: vi.fn(done), dropConstraint: vi.fn(done),
  };
}

const props: ModelCardProps = {
  kind: "label",
  name: "Person",
  count: 13,
  properties: [
    { key: "name", types: ["string"], filled: 13 },
    { key: "age", types: ["number", "string"], filled: 9 },
  ],
  indexes: [{ name: "person_name", property: "name" }],
  constraints: [{ name: "person_name_unique", property: "name", kind: "unique" }],
  existingNames: ["Person", "Company"],
};

const show = (extra: Partial<ModelCardProps> = {}) => render(<ModelCard {...props} {...extra} />);
const button = (name: string) => screen.getByRole("button", { name });

describe("ModelCard read-only", () => {
  it("shows the model in a named region and has no buttons", () => {
    show();
    const region = screen.getByRole("region", { name: "Person model" });
    expect(within(region).getByText("age")).toBeInTheDocument();
    expect(within(region).getByText("number, string")).toBeInTheDocument();
    expect(within(region).getByText("9 of 13")).toBeInTheDocument();
    expect(within(region).getByText("person_name")).toBeInTheDocument();
    expect(within(region).getByText("person_name_unique")).toBeInTheDocument();
    expect(within(region).getByText("unique")).toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("says so when there are no properties, indexes or constraints", () => {
    show({ properties: [], indexes: [], constraints: [] });
    expect(screen.getByText("No properties yet.")).toBeInTheDocument();
  });
});

describe("ModelCard editing", () => {
  it("offers Rename, Fill and Remove per property, and Delete all", () => {
    show({ editing: editing() });
    for (const name of ["Rename", "Fill property name", "Fill property age", "Remove property name", "Remove property age", "Delete all Person"]) {
      expect(button(name)).toBeInTheDocument();
    }
    expect(button("Fill property name")).toBeDisabled();
    expect(button("Fill property age")).toBeEnabled();
  });

  it("refuses renaming to an existing name without writing", () => {
    const e = editing();
    show({ editing: e });
    fireEvent.click(button("Rename"));
    fireEvent.input(screen.getByRole("textbox", { name: "New name for Person" }), { target: { value: "Company" } });
    fireEvent.click(button("Rename"));
    expect(screen.getByText("That name is already used.")).toBeInTheDocument();
    expect(e.rename).not.toHaveBeenCalled();
  });

  it("renames, shows the statement and returns focus to Rename", async () => {
    const e = editing({ ok: true, statement: "MATCH (n:Person) SET n:Human REMOVE n:Person" });
    const onEdited = vi.fn();
    show({ editing: e, onEdited });
    button("Rename").focus();
    fireEvent.click(button("Rename"));
    fireEvent.input(screen.getByRole("textbox", { name: "New name for Person" }), { target: { value: "Human" } });
    fireEvent.click(button("Rename"));
    await waitFor(() => expect(screen.getByText(/^Ran: MATCH \(n:Person\) SET/)).toBeInTheDocument());
    expect(e.rename).toHaveBeenCalledWith("label", "Person", "Human");
    expect(onEdited).toHaveBeenCalledWith({ ok: true, statement: expect.any(String) });
    // The form closes after the statement shows, and focus returns in an effect after that
    await waitFor(() => expect(button("Rename")).toHaveFocus());
  });

  it("Cancel in the rename form closes it and returns focus", () => {
    show({ editing: editing() });
    button("Rename").focus();
    fireEvent.click(button("Rename"));
    fireEvent.click(button("Cancel"));
    expect(screen.queryByRole("textbox", { name: "New name for Person" })).toBeNull();
    expect(button("Rename")).toHaveFocus();
  });

  it("fills a property with a typed value, checked by its type", async () => {
    const e = editing({ ok: true, statement: "MATCH (n:Person) WHERE n.age IS NULL SET n.age = 0" });
    show({ editing: e });
    fireEvent.click(button("Fill property age"));
    await chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "Type for age" }), "number");
    fireEvent.input(screen.getByRole("textbox", { name: "Value for age" }), { target: { value: "abc" } });
    fireEvent.click(button("Fill"));
    expect(screen.getByText("Not a number.")).toBeInTheDocument();
    expect(e.fillProperty).not.toHaveBeenCalled();
    fireEvent.input(screen.getByRole("textbox", { name: "Value for age" }), { target: { value: "0" } });
    fireEvent.click(button("Fill"));
    await waitFor(() => expect(screen.getByText(/^Ran: /)).toBeInTheDocument());
    expect(e.fillProperty).toHaveBeenCalledWith("label", "Person", "age", "0", "number");
  });

  it("Delete all asks first, naming the count; Cancel calls nothing", () => {
    const e = editing();
    show({ editing: e });
    fireEvent.click(button("Delete all Person"));
    expect(screen.getByRole("heading", { name: "Delete all 13 Person nodes?" })).toBeInTheDocument();
    fireEvent.click(button("Cancel"));
    expect(e.deleteAll).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("names relationships for an edge type and a single one in the singular", () => {
    show({ editing: editing(), kind: "type", name: "KNOWS", count: 1 });
    fireEvent.click(button("Delete all KNOWS"));
    expect(screen.getByRole("heading", { name: "Delete all 1 KNOWS relationship?" })).toBeInTheDocument();
  });

  it("Escape in the confirm returns focus to the button that opened it", async () => {
    show({ editing: editing() });
    const opener = button("Delete all Person");
    opener.focus();
    fireEvent.click(opener);
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(opener).toHaveFocus();
  });

  it("confirming Delete all and Remove run the write and show its statement", async () => {
    const e = editing();
    show({ editing: e });
    fireEvent.click(button("Remove property age"));
    expect(screen.getByRole("heading", { name: "Remove age from 9 Person nodes?" })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove age" }));
    await waitFor(() => expect(e.removeProperty).toHaveBeenCalledWith("label", "Person", "age"));
    await waitFor(() => expect(screen.getByText(/^Ran: /)).toBeInTheDocument());
    fireEvent.click(button("Delete all Person"));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete all" }));
    await waitFor(() => expect(e.deleteAll).toHaveBeenCalledWith("label", "Person"));
  });

  it("a failed write shows the error and no statement", async () => {
    show({ editing: editing({ ok: false, message: "No access." }) });
    fireEvent.click(button("Remove property age"));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove age" }));
    await waitFor(() => expect(screen.getByText("No access.")).toBeInTheDocument());
    expect(screen.queryByText(/^Ran: /)).toBeNull();
  });
});

describe("ModelCard indexes", () => {
  it("badges an indexed key and offers Drop index there, Index elsewhere", () => {
    show({ editing: editing() });
    expect(screen.getByText("index")).toBeInTheDocument();
    expect(button("Drop index on property name")).toBeInTheDocument();
    expect(button("Index property age")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Index property name" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Drop index on property age" })).toBeNull();
  });

  it("Index calls createIndex and shows the statement", async () => {
    const e = editing({ ok: true, statement: "CREATE INDEX person_age FOR (n:Person) ON (n.age)" });
    show({ editing: e });
    fireEvent.click(button("Index property age"));
    await waitFor(() => expect(screen.getByText(/^Ran: CREATE INDEX/)).toBeInTheDocument());
    expect(e.createIndex).toHaveBeenCalledWith("label", "Person", "age");
  });

  it("Drop index asks first; Cancel calls nothing; confirming drops by index name", async () => {
    const e = editing();
    show({ editing: e });
    fireEvent.click(button("Drop index on property name"));
    expect(screen.getByRole("heading", { name: "Drop the index on name?" })).toBeInTheDocument();
    fireEvent.click(button("Cancel"));
    expect(e.dropIndex).not.toHaveBeenCalled();
    fireEvent.click(button("Drop index on property name"));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Drop index" }));
    await waitFor(() => expect(e.dropIndex).toHaveBeenCalledWith("label", "Person", "person_name"));
  });

  it("a failed index write shows the error", async () => {
    show({ editing: editing({ ok: false, message: "No access." }) });
    fireEvent.click(button("Index property age"));
    await waitFor(() => expect(screen.getByText("No access.")).toBeInTheDocument());
  });

  it("a type card, or an editing without the methods, has no index controls", () => {
    const { unmount } = show({ editing: editing(), kind: "type" });
    expect(screen.queryByRole("button", { name: /index/i })).toBeNull();
    unmount();
    const { createIndex, dropIndex, ...rest } = editing();
    void createIndex; void dropIndex;
    show({ editing: rest });
    expect(screen.queryByRole("button", { name: /index/i })).toBeNull();
    expect(screen.getByText("index")).toBeInTheDocument();
  });
});

describe("ModelCard switching", () => {
  it("another label starts clean: no form, statement, error or confirm", async () => {
    const e = editing();
    const { rerender } = show({ editing: e });
    fireEvent.click(button("Remove property age"));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove age" }));
    await waitFor(() => expect(screen.getByText(/^Ran: /)).toBeInTheDocument());
    fireEvent.click(button("Fill property age"));
    fireEvent.click(button("Delete all Person"));
    rerender(<ModelCard {...props} editing={e} name="Company" />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Value for age" })).toBeNull();
    expect(screen.queryByText(/^Ran: /)).toBeNull();
    expect(screen.getByRole("region", { name: "Company model" })).toBeInTheDocument();
  });

  it("a write still running when the label changes leaves the new card alone", async () => {
    for (const outcome of [ran, { ok: false, message: "No access." } satisfies EditOutcome]) {
      const e = editing();
      let finish: (outcome: EditOutcome) => void = () => {};
      e.rename = vi.fn(() => new Promise<EditOutcome>((resolve) => (finish = resolve)));
      const onEdited = vi.fn();
      const { rerender, unmount } = show({ editing: e, onEdited });
      fireEvent.click(button("Rename"));
      fireEvent.input(screen.getByRole("textbox", { name: "New name for Person" }), { target: { value: "Human" } });
      fireEvent.click(button("Rename"));
      rerender(<ModelCard {...props} editing={e} onEdited={onEdited} name="Company" />);
      await act(async () => finish(outcome));
      // The write happened, so the caller hears of it; the card it was for is gone
      expect(onEdited).toHaveBeenCalledWith(outcome);
      expect(screen.queryByText(/^Ran: /)).toBeNull();
      expect(screen.queryByText("No access.")).toBeNull();
      expect(button("Rename")).toBeEnabled();
      unmount();
    }
  });

  it("Fill of a null value passes an empty text", async () => {
    const e = editing();
    show({ editing: e });
    fireEvent.click(button("Fill property age"));
    fireEvent.input(screen.getByRole("textbox", { name: "Value for age" }), { target: { value: "7" } });
    await chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "Type for age" }), "null");
    fireEvent.click(button("Fill"));
    await waitFor(() => expect(e.fillProperty).toHaveBeenCalledWith("label", "Person", "age", "", "null"));
  });
});

describe("ModelCard property rename and add", () => {
  it("Rename property <key> renames a property, refusing a key already used, and returns focus", async () => {
    const e = editing({ ok: true, statement: "MATCH (n:Person) SET n.years = n.age REMOVE n.age" });
    show({ editing: e });
    const opener = button("Rename property age");
    opener.focus();
    fireEvent.click(opener);
    const field = screen.getByRole("textbox", { name: "New name for age" });
    expect(field).toHaveValue("age");
    fireEvent.input(field, { target: { value: "name" } });
    fireEvent.click(button("Rename key"));
    expect(screen.getByText("That key is already used.")).toBeInTheDocument();
    expect(field).toHaveAttribute("aria-invalid", "true");
    fireEvent.input(field, { target: { value: " " } });
    fireEvent.click(button("Rename key"));
    expect(screen.getByText("A key is needed.")).toBeInTheDocument();
    expect(e.renameProperty).not.toHaveBeenCalled();
    fireEvent.input(field, { target: { value: " years " } });
    fireEvent.click(button("Rename key"));
    await waitFor(() => expect(screen.getByText(/^Ran: MATCH \(n:Person\) SET n.years/)).toBeInTheDocument());
    expect(e.renameProperty).toHaveBeenCalledWith("label", "Person", "age", "years");
    // The renamed key's row goes away with the next model, so focus goes to the card's heading
    await waitFor(() => expect(screen.getByRole("heading", { name: "Person" })).toHaveFocus());
  });

  it("Escape closes the key rename without writing", () => {
    const e = editing();
    show({ editing: e });
    fireEvent.click(button("Rename property name"));
    fireEvent.keyDown(screen.getByRole("textbox", { name: "New name for name" }), { key: "Escape" });
    expect(screen.queryByRole("textbox", { name: "New name for name" })).toBeNull();
    expect(e.renameProperty).not.toHaveBeenCalled();
  });

  it("Add property adds a new key with a typed value to every element, checked first", async () => {
    const e = editing({ ok: true, statement: "MATCH (n:Person) SET n.city = 3" });
    const onEdited = vi.fn();
    show({ editing: e, onEdited });
    const opener = button("Add property");
    opener.focus();
    fireEvent.click(opener);
    const key = screen.getByRole("textbox", { name: "New property key" });
    expect(key).toHaveFocus();
    fireEvent.click(button("Add"));
    expect(screen.getByText("A key is needed.")).toBeInTheDocument();
    fireEvent.input(key, { target: { value: "name" } });
    fireEvent.click(button("Add"));
    expect(screen.getByText("That key is already used.")).toBeInTheDocument();
    fireEvent.input(key, { target: { value: "city" } });
    await chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "New property type" }), "number");
    fireEvent.input(screen.getByRole("textbox", { name: "New property value" }), { target: { value: "x" } });
    fireEvent.click(button("Add"));
    expect(screen.getByText("Not a number.")).toBeInTheDocument();
    expect(e.addProperty).not.toHaveBeenCalled();
    fireEvent.input(screen.getByRole("textbox", { name: "New property value" }), { target: { value: "3" } });
    fireEvent.click(button("Add"));
    await waitFor(() => expect(screen.getByText(/^Ran: MATCH \(n:Person\) SET n.city = 3/)).toBeInTheDocument());
    expect(e.addProperty).toHaveBeenCalledWith("label", "Person", "city", "3", "number");
    expect(onEdited).toHaveBeenCalledWith({ ok: true, statement: expect.any(String) });
    await waitFor(() => expect(button("Add property")).toHaveFocus());
  });

  it("Add property of a null value passes an empty text; a failed add shows the error and keeps the form", async () => {
    const e = editing({ ok: false, message: "No access." });
    show({ editing: e, kind: "type", name: "KNOWS" });
    fireEvent.click(button("Add property"));
    fireEvent.input(screen.getByRole("textbox", { name: "New property key" }), { target: { value: "since" } });
    fireEvent.input(screen.getByRole("textbox", { name: "New property value" }), { target: { value: "7" } });
    await chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "New property type" }), "null");
    fireEvent.click(button("Add"));
    await waitFor(() => expect(screen.getByText("No access.")).toBeInTheDocument());
    expect(e.addProperty).toHaveBeenCalledWith("type", "KNOWS", "since", "", "null");
    expect(screen.getByRole("textbox", { name: "New property key" })).toHaveValue("since");
    expect(screen.queryByText(/^Ran: /)).toBeNull();
  });

  it("Fill focuses the value's control: the true / false choice for a boolean, the type for a null", async () => {
    const extra: ModelCardProps["properties"] = [{ key: "active", types: ["boolean"], filled: 3 }, { key: "gone", types: ["null"], filled: 2 }];
    show({ editing: editing(), properties: [...props.properties, ...extra] });
    fireEvent.click(button("Fill property active"));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Value for active" })).toHaveFocus());
    fireEvent.click(button("Cancel"));
    fireEvent.click(button("Fill property gone"));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Type for gone" })).toHaveFocus());
  });

  it("Escape in an open type list closes the list only, and the next Escape closes the form", async () => {
    show({ editing: editing() });
    fireEvent.click(button("Fill property age"));
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: "Type for age" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(button("Fill")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: "Fill" })).toBeNull();
  });

  it("a boolean value starts as false, in Fill and in Add property, so it is never sent empty", async () => {
    const e = editing();
    show({ editing: e, properties: [...props.properties, { key: "active", types: ["boolean"], filled: 3 }] });
    fireEvent.click(button("Fill property active"));
    expect(screen.getByRole("combobox", { name: "Value for active" })).toHaveTextContent("false");
    fireEvent.click(button("Fill"));
    await waitFor(() => expect(e.fillProperty).toHaveBeenCalledWith("label", "Person", "active", "false", "boolean"));
    await waitFor(() => expect(button("Add property")).toBeEnabled());
    fireEvent.click(button("Add property"));
    fireEvent.input(screen.getByRole("textbox", { name: "New property key" }), { target: { value: "vip" } });
    await chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "New property type" }), "boolean");
    fireEvent.click(button("Add"));
    await waitFor(() => expect(e.addProperty).toHaveBeenCalledWith("label", "Person", "vip", "false", "boolean"));
  });

  it("a new label closes the add form", () => {
    const e = editing();
    const { rerender } = show({ editing: e });
    fireEvent.click(button("Add property"));
    fireEvent.input(screen.getByRole("textbox", { name: "New property key" }), { target: { value: "city" } });
    rerender(<ModelCard {...props} editing={e} name="Company" />);
    expect(screen.queryByRole("textbox", { name: "New property key" })).toBeNull();
    fireEvent.click(button("Add property"));
    expect(screen.getByRole("textbox", { name: "New property key" })).toHaveValue("");
  });
});

describe("ModelCard constraints", () => {
  const both: ModelCardProps["constraints"] = [
    { name: "person_name_unique", property: "name", kind: "unique" },
    { name: "person_age_required", property: "age", kind: "required" },
  ];

  it("badges constrained keys and offers Unique and Required where missing, Drop where set", () => {
    show({ editing: editing(), constraints: both });
    const rows = within(screen.getByRole("region", { name: "Person model" })).getAllByRole("listitem");
    expect(within(rows[0]).getByText("unique")).toBeInTheDocument();
    expect(within(rows[1]).getByText("required")).toBeInTheDocument();
    expect(button("Drop unique constraint on property name")).toBeInTheDocument();
    expect(button("Required property name")).toBeInTheDocument();
    expect(button("Unique property age")).toBeInTheDocument();
    expect(button("Drop required constraint on property age")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Unique property name" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Required property age" })).toBeNull();
  });

  it("Unique and Required create the constraint and show the statement", async () => {
    const e = editing({ ok: true, statement: "CREATE CONSTRAINT FOR (n:Person) REQUIRE n.age IS UNIQUE" });
    show({ editing: e, constraints: [] });
    fireEvent.click(button("Unique property age"));
    await waitFor(() => expect(screen.getByText(/^Ran: CREATE CONSTRAINT/)).toBeInTheDocument());
    expect(e.createConstraint).toHaveBeenCalledWith("label", "Person", "age", "unique");
    fireEvent.click(button("Required property name"));
    await waitFor(() => expect(e.createConstraint).toHaveBeenLastCalledWith("label", "Person", "name", "required"));
  });

  it("Drop asks first; Cancel calls nothing; confirming drops by constraint name", async () => {
    const e = editing();
    show({ editing: e, constraints: both });
    fireEvent.click(button("Drop required constraint on property age"));
    expect(screen.getByRole("heading", { name: "Drop the required constraint on age?" })).toBeInTheDocument();
    fireEvent.click(button("Cancel"));
    expect(e.dropConstraint).not.toHaveBeenCalled();
    fireEvent.click(button("Drop unique constraint on property name"));
    expect(screen.getByRole("heading", { name: "Drop the unique constraint on name?" })).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Drop constraint" }));
    await waitFor(() => expect(e.dropConstraint).toHaveBeenCalledWith("label", "Person", "person_name_unique"));
    await waitFor(() => expect(screen.getByText(/^Ran: /)).toBeInTheDocument());
  });

  it("a failed constraint write shows the error", async () => {
    show({ editing: editing({ ok: false, message: "Duplicate values." }), constraints: [] });
    fireEvent.click(button("Unique property name"));
    await waitFor(() => expect(screen.getByText("Duplicate values.")).toBeInTheDocument());
  });

  it("no controls without the methods, and none for constraints on a type card; badges stay", () => {
    const { renameProperty, addProperty, createConstraint, dropConstraint, ...rest } = editing();
    void renameProperty; void addProperty; void createConstraint; void dropConstraint;
    const { unmount } = show({ editing: rest, constraints: both });
    for (const name of [/^Rename property /, /^(Unique|Required) /, /^Drop (unique|required) /, /^Add property$/]) {
      expect(screen.queryByRole("button", { name })).toBeNull();
    }
    expect(screen.getByText("unique")).toBeInTheDocument();
    expect(button("Fill property age")).toBeInTheDocument();
    unmount();
    show({ editing: editing(), kind: "type", name: "KNOWS", constraints: [] });
    expect(screen.queryByRole("button", { name: /^(Unique|Required|Drop (unique|required)) /i })).toBeNull();
    expect(button("Rename property age")).toBeInTheDocument();
    expect(button("Add property")).toBeInTheDocument();
  });
});

describe("ModelCard row names", () => {
  // A property named "key" made the row's Rename ("Rename key") and the rename form's submit share a name
  const keyed: Partial<ModelCardProps> = {
    properties: [{ key: "key", types: ["string"], filled: 4 }, { key: "id", types: ["number"], filled: 13 }],
    indexes: [{ name: "person_id", property: "id" }],
    constraints: [{ name: "person_id_unique", property: "id", kind: "unique" }],
  };

  it("every per-row action is named by its property, apart from the forms' short submits", () => {
    show({ ...keyed, editing: editing() });
    for (const name of [
      "Fill property key", "Rename property key", "Index property key", "Unique property key", "Required property key",
      "Remove property key", "Rename property id", "Drop index on property id", "Drop unique constraint on property id",
      "Required property id", "Remove property id",
    ]) {
      expect(button(name)).toBeInTheDocument();
    }
    for (const old of ["Fill key", "Rename key", "Index key", "Unique key", "Required key", "Remove key", "Drop index id", "Drop unique constraint on id"]) {
      expect(screen.queryByRole("button", { name: old }), old).toBeNull();
    }
  });

  it("for a property named key, Rename property key opens the form whose submit alone is Rename key", async () => {
    const e = editing();
    show({ ...keyed, editing: e });
    fireEvent.click(button("Rename property key"));
    expect(screen.getAllByRole("button", { name: "Rename key" })).toHaveLength(1);
    fireEvent.input(screen.getByRole("textbox", { name: "New name for key" }), { target: { value: "code" } });
    await act(async () => fireEvent.click(button("Rename key")));
    expect(e.renameProperty).toHaveBeenCalledWith("label", "Person", "key", "code");
  });
});

describe("ModelCard focus and counts", () => {
  const heading = () => screen.getByRole("heading", { name: "Person" });

  it("formats the fill counts as the other counts", () => {
    show({ count: 12000, properties: [{ key: "age", types: ["number"], filled: 9000 }] });
    expect(screen.getByText("9,000 of 12,000")).toBeInTheDocument();
  });

  it("after a confirmed Remove, Drop index, Drop constraint or Delete all, focus is on the card's heading", async () => {
    for (const [opener, confirm] of [
      ["Remove property age", "Remove age"],
      ["Drop index on property name", "Drop index"],
      ["Drop unique constraint on property name", "Drop constraint"],
      ["Delete all Person", "Delete all"],
    ]) {
      const e = editing();
      const { unmount } = show({ editing: e });
      button(opener).focus();
      fireEvent.click(button(opener));
      // Focus goes into the dialog as it opens, as before any press a person can make
      await waitFor(() => expect(screen.getByRole("alertdialog")).toContainElement(document.activeElement as HTMLElement));
      fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: confirm }));
      await waitFor(() => expect(screen.getByText(/^Ran: /)).toBeInTheDocument());
      // UI SDK hands focus on once the dialog has gone, a microtask after it closes
      await waitFor(() => expect(heading()).toHaveFocus());
      unmount();
    }
  });

  it("after a successful Fill, whose button is then disabled, focus is on the card's heading", async () => {
    const { rerender } = show({ editing: editing() });
    fireEvent.click(button("Fill property age"));
    fireEvent.input(screen.getByRole("textbox", { name: "Value for age" }), { target: { value: "0" } });
    fireEvent.click(button("Fill"));
    await waitFor(() => expect(screen.getByText(/^Ran: /)).toBeInTheDocument());
    rerender(<ModelCard {...props} editing={editing()} properties={[props.properties[0], { ...props.properties[1], filled: 13 }]} />);
    expect(heading()).toHaveFocus();
    expect(heading()).toHaveAttribute("tabindex", "-1");
  });

  it("another label does not hand focus back to the last label's trigger", () => {
    const { rerender } = show({ editing: editing() });
    fireEvent.click(button("Fill property age"));
    const field = screen.getByRole("textbox", { name: "Value for age" });
    expect(field).toHaveFocus();
    rerender(<ModelCard {...props} editing={editing()} name="Company" />);
    expect(button("Fill property age")).not.toHaveFocus();
  });

  it("a write still running for the last label does not keep the new card busy", async () => {
    const e = editing();
    let finish: (outcome: EditOutcome) => void = () => {};
    e.removeProperty = vi.fn(() => new Promise<EditOutcome>((resolve) => (finish = resolve)));
    const { rerender } = show({ editing: e });
    fireEvent.click(button("Remove property age"));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove age" }));
    await waitFor(() => expect(button("Delete all Person")).toBeDisabled());
    rerender(<ModelCard {...props} editing={e} name="Company" />);
    expect(button("Delete all Company")).toBeEnabled();
    await act(async () => finish(ran));
    expect(button("Delete all Company")).toBeEnabled();
  });
});
