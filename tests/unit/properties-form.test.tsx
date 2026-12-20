import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CategoryProvider, ERROR_TITLE, Inspector, PropertiesForm, ThemeProvider,
  type EditOutcome, type GraphEditing, type InspectorProps, type PropertyDraft, type QueryResult,
} from "../../src/index.js";
import { chooseOption } from "../../src/testing/index.js";

afterEach(cleanup);

const result: QueryResult = {
  columns: [],
  rows: [],
  nodes: [
    { id: "a", labels: ["Person", "Founder"], properties: { name: "Richard", age: 30 } },
    { id: "b", labels: ["Company"], properties: { name: "Pied Piper" } },
  ],
  edges: [{ id: "e1", type: "WORKS_AT", source: "a", target: "b", properties: { since: 2014 } }],
};

const ran: EditOutcome = { ok: true, statement: "MATCH (n) WHERE id(n) = 'a' SET n.age = 31" };

function editing(outcome: EditOutcome = ran): GraphEditing {
  const done = () => Promise.resolve(outcome);
  return {
    createNode: vi.fn(done), updateNode: vi.fn(done), deleteNode: vi.fn(done),
    createEdge: vi.fn(done), updateEdge: vi.fn(done), deleteEdge: vi.fn(done),
  };
}

function show(props: Partial<InspectorProps> = {}) {
  return render(
    <ThemeProvider>
      <CategoryProvider>
        <Inspector result={result} selectedId="a" onSelect={() => {}} {...props} />
      </CategoryProvider>
    </ThemeProvider>,
  );
}

const edit = () => fireEvent.click(screen.getByRole("button", { name: "Edit" }));
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));
const change31 = () => fireEvent.input(screen.getByRole("textbox", { name: "Value of age" }), { target: { value: "31" } });

describe("Inspector editing", () => {
  it("without editing there is no Edit button", () => {
    show();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("Edit opens a form with label chips and one row per property", () => {
    show({ editing: editing() });
    edit();
    expect(screen.getByRole("button", { name: "Remove Person" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Founder" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Add label" })).toBeInTheDocument();
    expect(screen.getAllByRole("textbox", { name: "Key" }).map((k) => (k as HTMLInputElement).value)).toEqual(["name", "age"]);
    expect(screen.getByRole("textbox", { name: "Value of name" })).toHaveValue("Richard");
    expect(screen.getByRole("textbox", { name: "Value of age" })).toHaveValue("30");
    expect(screen.getByRole("combobox", { name: "Type of age" })).toHaveTextContent("number");
    fireEvent.click(screen.getByRole("combobox", { name: "Type of name" }));
    const types = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(types.map((o) => o.textContent)).toEqual(["string", "number", "boolean", "null", "list", "vector", "date"]);
    expect(screen.getByRole("button", { name: "Remove age" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add property" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("a changed value is the only property sent to updateNode, without labels, and the statement shows in mono", async () => {
    const e = editing();
    const onEdited = vi.fn();
    show({ editing: e, onEdited });
    edit();
    fireEvent.input(screen.getByRole("textbox", { name: "Value of age" }), { target: { value: "31" } });
    save();
    expect(e.updateNode).toHaveBeenCalledWith("a", { set: [{ key: "age", raw: "31", type: "number" }], remove: [] });
    const statement = await screen.findByText(`Ran: ${ran.statement}`);
    expect(statement).toHaveClass("gu-inspector-ran");
    expect(onEdited).toHaveBeenCalledWith(ran);
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    // Focus returns in an effect after the commit that shows the statement: a moment later under load
    await waitFor(() => expect(screen.getByRole("button", { name: "Edit" })).toHaveFocus());
  });

  it("the status that says what ran is in the page, empty, before the first write", async () => {
    show({ editing: editing() });
    const status = document.querySelector(".gu-inspector-ran");
    expect(status).toHaveAttribute("role", "status");
    expect(status).toBeEmptyDOMElement();
    edit();
    change31();
    save();
    await waitFor(() => expect(status).toHaveTextContent(`Ran: ${ran.statement}`));
    expect(document.querySelector(".gu-inspector-ran")).toBe(status);
  });

  it("labels are added and removed; a typed label not yet added is saved too", () => {
    const e = editing();
    show({ editing: e });
    edit();
    fireEvent.click(screen.getByRole("button", { name: "Remove Founder" }));
    const add = screen.getByRole("textbox", { name: "Add label" });
    fireEvent.input(add, { target: { value: "CEO" } });
    fireEvent.keyDown(add, { key: "Enter" });
    expect(screen.getByRole("button", { name: "Remove CEO" })).toBeInTheDocument();
    expect(add).toHaveValue("");
    fireEvent.input(add, { target: { value: "Coder" } });
    save();
    expect(e.updateNode).toHaveBeenCalledWith("a", { labels: ["Person", "CEO", "Coder"], set: [], remove: [] });
  });

  it("the last label has no remove button", () => {
    show({ editing: editing() });
    edit();
    fireEvent.click(screen.getByRole("button", { name: "Remove Founder" }));
    expect(screen.queryByRole("button", { name: "Remove Person" })).toBeNull();
  });

  it("Save with nothing changed writes nothing and closes the form without a statement", () => {
    const e = editing();
    const onEdited = vi.fn();
    show({ editing: e, onEdited });
    edit();
    fireEvent.input(screen.getByRole("textbox", { name: "Value of age" }), { target: { value: "31" } });
    fireEvent.input(screen.getByRole("textbox", { name: "Value of age" }), { target: { value: "30" } });
    save();
    expect(e.updateNode).not.toHaveBeenCalled();
    expect(onEdited).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByText(/^Ran:/)).toBeNull();
    expect(screen.getByRole("button", { name: "Edit" })).toHaveFocus();
  });

  it("a removed key goes to remove; a renamed key is a remove and a set", () => {
    const e = editing();
    show({ editing: e });
    edit();
    fireEvent.click(screen.getByRole("button", { name: "Remove age" }));
    fireEvent.input(screen.getAllByRole("textbox", { name: "Key" })[0], { target: { value: "fullName" } });
    save();
    expect(e.updateNode).toHaveBeenCalledWith("a", {
      set: [{ key: "fullName", raw: "Richard", type: "string" }],
      remove: ["name", "age"],
    });
  });

  it("a map value is read-only, shown as JSON, and never sent unless removed", () => {
    const r: QueryResult = { ...result, nodes: [{ id: "a", labels: ["Person"], properties: { name: "Richard", meta: { a: 1 } } }] };
    const e = editing();
    show({ editing: e, result: r });
    edit();
    const meta = screen.getByRole("textbox", { name: "Value of meta" });
    expect(meta).toHaveValue('{"a":1}');
    expect(meta).toHaveAttribute("readonly");
    expect(screen.queryByRole("combobox", { name: "Type of meta" })).toBeNull();
    expect(screen.getByText("map")).toBeInTheDocument();
    fireEvent.input(screen.getByRole("textbox", { name: "Value of name" }), { target: { value: "Rich" } });
    save();
    expect(e.updateNode).toHaveBeenLastCalledWith("a", { set: [{ key: "name", raw: "Rich", type: "string" }], remove: [] });
  });

  it("bigints open without a crash: a list of them as text, a single one as a number; unchanged, nothing is sent", () => {
    const r: QueryResult = { ...result, nodes: [{ id: "a", labels: ["Person"], properties: { ids: [1n, 2n], big: 5n } }] };
    const e = editing();
    show({ editing: e, result: r });
    edit();
    expect(screen.getByRole("textbox", { name: "Value of ids" })).toHaveValue("[1,2]");
    expect(screen.getByRole("combobox", { name: "Type of big" })).toHaveTextContent("number");
    expect(screen.getByRole("textbox", { name: "Value of big" })).toHaveValue("5");
    save();
    expect(e.updateNode).not.toHaveBeenCalled();
  });

  it("an untouched stored value the form cannot read back does not block saving another change", async () => {
    const r: QueryResult = { ...result, nodes: [{ id: "a", labels: ["Person"], properties: { big: 10n ** 400n, age: 30 } }] };
    const e = editing();
    show({ editing: e, result: r });
    edit();
    change31();
    save();
    await waitFor(() => expect(e.updateNode).toHaveBeenCalledOnce());
    expect(e.updateNode).toHaveBeenLastCalledWith("a", { set: [{ key: "age", raw: "31", type: "number" }], remove: [] });
  });

  it("renaming a key to one in use marks the edited field at once", () => {
    show({ editing: editing() });
    edit();
    const key = screen.getAllByRole("textbox", { name: "Key" })[0];
    fireEvent.input(key, { target: { value: "age" } });
    expect(key).toHaveAttribute("aria-invalid", "true");
    expect(key).toHaveAccessibleDescription("This key is already used.");
    screen.getByRole("button", { name: "Cancel" }).focus();
    save();
    expect(key).toHaveFocus();
  });

  it("a property that arrives while the form is open is not removed", () => {
    const e = editing();
    const { rerender } = show({ editing: e });
    edit();
    const refreshed: QueryResult = {
      ...result,
      nodes: [{ id: "a", labels: ["Person", "Founder"], properties: { name: "Richard", age: 30, city: "Palo Alto" } }, ...result.nodes.slice(1)],
    };
    rerender(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={refreshed} selectedId="a" onSelect={() => {}} editing={e} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    change31();
    save();
    expect(e.updateNode).toHaveBeenCalledWith("a", { set: [{ key: "age", raw: "31", type: "number" }], remove: [] });
  });

  it("a removed map property goes to remove", () => {
    const r: QueryResult = { ...result, nodes: [{ id: "a", labels: ["Person"], properties: { meta: { a: 1 } } }] };
    const e = editing();
    show({ editing: e, result: r });
    edit();
    fireEvent.click(screen.getByRole("button", { name: "Remove meta" }));
    save();
    expect(e.updateNode).toHaveBeenCalledWith("a", { set: [], remove: ["meta"] });
  });

  it("Add property adds an empty row and focuses its key; Remove drops a row", () => {
    const e = editing();
    show({ editing: e });
    edit();
    fireEvent.click(screen.getByRole("button", { name: "Add property" }));
    const keys = screen.getAllByRole("textbox", { name: "Key" });
    expect(keys).toHaveLength(3);
    expect(keys[2]).toHaveFocus();
    fireEvent.input(keys[2], { target: { value: "city" } });
    fireEvent.input(screen.getByRole("textbox", { name: "Value of city" }), { target: { value: "Palo Alto" } });
    fireEvent.click(screen.getByRole("button", { name: "Remove name" }));
    save();
    expect(e.updateNode).toHaveBeenCalledWith("a", { set: [{ key: "city", raw: "Palo Alto", type: "string" }], remove: ["name"] });
  });

  it("a bad number shows its message inline, blocks Save and focuses the bad field", () => {
    const e = editing();
    show({ editing: e });
    edit();
    const age = screen.getByRole("textbox", { name: "Value of age" });
    fireEvent.input(age, { target: { value: "thirty" } });
    expect(age).toHaveAttribute("aria-invalid", "true");
    expect(age).toHaveAccessibleDescription("Not a number.");
    screen.getByRole("button", { name: "Cancel" }).focus();
    save();
    expect(e.updateNode).not.toHaveBeenCalled();
    expect(age).toHaveFocus();
  });

  it("a duplicate key is rejected with its message", () => {
    const e = editing();
    show({ editing: e });
    edit();
    fireEvent.click(screen.getByRole("button", { name: "Add property" }));
    const key = screen.getAllByRole("textbox", { name: "Key" })[2];
    fireEvent.input(key, { target: { value: "age" } });
    expect(key).toHaveAttribute("aria-invalid", "true");
    expect(key).toHaveAccessibleDescription("This key is already used.");
    save();
    expect(e.updateNode).not.toHaveBeenCalled();
    expect(key).toHaveFocus();
  });

  it("an empty key blocks Save once Save is tried", () => {
    const e = editing();
    show({ editing: e });
    edit();
    fireEvent.click(screen.getByRole("button", { name: "Add property" }));
    const key = screen.getAllByRole("textbox", { name: "Key" })[2];
    expect(key).not.toHaveAttribute("aria-invalid");
    save();
    expect(e.updateNode).not.toHaveBeenCalled();
    expect(key).toHaveAttribute("aria-invalid", "true");
    expect(key).toHaveAccessibleDescription("A key is needed.");
  });

  it("Cancel restores the values and returns focus to Edit", () => {
    const e = editing();
    show({ editing: e });
    edit();
    fireEvent.input(screen.getByRole("textbox", { name: "Value of age" }), { target: { value: "99" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Edit" })).toHaveFocus();
    expect(screen.getByText("30")).toBeInTheDocument();
    edit();
    expect(screen.getByRole("textbox", { name: "Value of age" })).toHaveValue("30");
    expect(e.updateNode).not.toHaveBeenCalled();
  });

  it("Escape cancels like Cancel", () => {
    show({ editing: editing() });
    edit();
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Value of age" }), { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.getByRole("button", { name: "Edit" })).toHaveFocus();
  });

  it("an ok: false outcome keeps the form and shows the error title and message", async () => {
    const onEdited = vi.fn();
    const failed: EditOutcome = { ok: false, message: "Constraint violated." };
    show({ editing: editing(failed), onEdited });
    edit();
    change31();
    save();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(ERROR_TITLE);
    expect(alert).toHaveTextContent("Constraint violated.");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(screen.getByRole("textbox", { name: "Value of age" })).toBeInTheDocument();
    expect(onEdited).toHaveBeenCalledWith(failed);
  });

  it("a write that throws shows its message and keeps the form", async () => {
    const e = editing();
    vi.mocked(e.updateNode).mockRejectedValue(new Error("Connection lost."));
    show({ editing: e });
    edit();
    change31();
    save();
    expect(await screen.findByRole("alert")).toHaveTextContent("Connection lost.");
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
  });

  it("a selected edge shows its properties and is saved through updateEdge, without labels", async () => {
    const e = editing({ ok: true, statement: "SET r.since = 2015" });
    show({ editing: e, selectedId: "e1" });
    expect(screen.getByRole("heading", { name: "WORKS_AT" })).toBeInTheDocument();
    edit();
    expect(screen.queryByRole("textbox", { name: "Add label" })).toBeNull();
    fireEvent.input(screen.getByRole("textbox", { name: "Value of since" }), { target: { value: "2015" } });
    save();
    expect(e.updateEdge).toHaveBeenCalledWith("e1", { set: [{ key: "since", raw: "2015", type: "number" }], remove: [] });
    expect(await screen.findByText("Ran: SET r.since = 2015")).toBeInTheDocument();
  });

  it("a boolean value is a true / false choice; a null value has no text", async () => {
    const r: QueryResult = { ...result, nodes: [{ id: "a", labels: [], properties: { active: true, gone: null } }] };
    const e = editing();
    show({ editing: e, result: r });
    edit();
    const active = screen.getByRole("combobox", { name: "Value of active" });
    expect(active).toHaveTextContent("true");
    await chooseOption(userEvent.setup(), active, "false");
    expect(screen.getByRole("textbox", { name: "Value of gone" })).toBeDisabled();
    save();
    expect(e.updateNode).toHaveBeenCalledWith("a", { set: [{ key: "active", raw: "false", type: "boolean" }], remove: [] });
  });

  it("selecting another node closes the form and clears the statement", async () => {
    const { rerender } = show({ editing: editing() });
    edit();
    change31();
    save();
    await screen.findByText(`Ran: ${ran.statement}`);
    edit();
    rerender(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={result} selectedId="b" onSelect={() => {}} editing={editing()} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByText(/^Ran:/)).toBeNull();
  });
});

describe("PropertiesForm in create mode", () => {
  function create(onSubmit = vi.fn<(labels: string[], drafts: PropertyDraft[]) => Promise<EditOutcome>>(() => Promise.resolve(ran)), properties: Record<string, unknown> = { name: "" }) {
    const onCancel = vi.fn();
    render(
      <ThemeProvider>
        <CategoryProvider>
          <PropertiesForm mode="create" heading="h3" labels={["Person"]} properties={properties} onSubmit={onSubmit} onCancel={onCancel} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    return { onSubmit, onCancel };
  }

  it("Save hands the labels and every property to onSubmit", async () => {
    const { onSubmit } = create();
    fireEvent.input(screen.getByRole("textbox", { name: "Value of name" }), { target: { value: "Jared" } });
    fireEvent.input(screen.getByRole("textbox", { name: "Add label" }), { target: { value: "Employee" } });
    fireEvent.click(screen.getByRole("button", { name: "Add property" }));
    const keys = screen.getAllByRole("textbox", { name: "Key" });
    fireEvent.input(keys[1], { target: { value: "age" } });
    fireEvent.input(screen.getByRole("textbox", { name: "Value of age" }), { target: { value: "33" } });
    await chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "Type of age" }), "number");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(["Person", "Employee"], [
      { key: "name", raw: "Jared", type: "string" },
      { key: "age", raw: "33", type: "number" },
    ]);
  });

  it("the given keys have no Remove and a read-only Key; added ones have both", () => {
    create();
    expect(screen.queryByRole("button", { name: "Remove name" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Key" })).toHaveAttribute("readonly");
    fireEvent.click(screen.getByRole("button", { name: "Add property" }));
    expect(screen.getByRole("button", { name: "Remove new property" })).toBeInTheDocument();
    expect(screen.getAllByRole("textbox", { name: "Key" })[1]).not.toHaveAttribute("readonly");
  });

  it("Save with nothing typed still submits: a node with only its label", async () => {
    const { onSubmit, onCancel } = create(undefined, {});
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(["Person"], []));
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("a given key left empty is a shortcut not taken: it is not sent", async () => {
    const { onSubmit } = create();
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(["Person"], []));
  });

  it("fields given as children sit inside the form, first: Enter there submits, and they take the first focus", async () => {
    const onSubmit = vi.fn(() => Promise.resolve(ran));
    render(
      <ThemeProvider>
        <CategoryProvider>
          <PropertiesForm mode="create" heading="h3" properties={{}} autoFocus onSubmit={onSubmit} onCancel={() => {}}>
            <label>
              Type <input className="gu-input" />
            </label>
          </PropertiesForm>
        </CategoryProvider>
      </ThemeProvider>,
    );
    const type = screen.getByRole("textbox", { name: "Type" });
    await waitFor(() => expect(type).toHaveFocus());
    expect(type.closest("form")).not.toBeNull();
    await userEvent.type(type, "KNOWS{Enter}");
    await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce());
  });

  it("checks the rows like the edit form, and shows a failed outcome", async () => {
    const { onSubmit } = create(vi.fn(() => Promise.resolve<EditOutcome>({ ok: false, message: "Label is reserved." })));
    fireEvent.click(screen.getByRole("button", { name: "Add property" }));
    save();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("A key is needed.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove new property" }));
    save();
    expect(await screen.findByText("Label is reserved.")).toBeInTheDocument();
  });
});

describe("Inspector editRequest", () => {
  function ui(props: Partial<InspectorProps>) {
    return (
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={result} selectedId="a" onSelect={() => {}} editing={editing()} {...props} />
        </CategoryProvider>
      </ThemeProvider>
    );
  }

  it("a new value opens the form for the selection and focuses its first field; the first value opens nothing", () => {
    const { rerender } = render(ui({ editRequest: 0 }));
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    rerender(ui({ editRequest: 1 }));
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Add label" })).toHaveFocus();
  });

  it("each change opens it again, also for a selection made with the request", () => {
    const { rerender } = render(ui({ editRequest: 0 }));
    rerender(ui({ editRequest: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    rerender(ui({ editRequest: 2 }));
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    // The edge is selected with the request: its form opens on its first field
    rerender(ui({ editRequest: 3, selectedId: "e1" }));
    expect(screen.getByRole("textbox", { name: "Key" })).toHaveFocus();
    // A later selection starts closed
    rerender(ui({ editRequest: 3, selectedId: "b" }));
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("with a controlled tab, asks for the Inspector tab through onTabChange", () => {
    const tabs = [{ id: "more", name: "More", content: <p>more</p> }];
    const onTabChange = vi.fn();
    const { rerender } = render(ui({ editRequest: 0, tabs, tab: "more", onTabChange }));
    rerender(ui({ editRequest: 1, tabs, tab: "more", onTabChange }));
    expect(onTabChange).toHaveBeenCalledWith("inspector");
    rerender(ui({ editRequest: 1, tabs, tab: "inspector", onTabChange }));
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("brings the Inspector tab forward, and does nothing without editing", () => {
    const tabs = [{ id: "more", name: "More", content: <p>more</p> }];
    const { rerender } = render(ui({ editRequest: 0, tabs }));
    fireEvent.click(screen.getByRole("tab", { name: "More" }));
    rerender(ui({ editRequest: 1, tabs }));
    expect(screen.getByRole("tab", { name: "Inspector" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    cleanup();
    const plain = render(ui({ editRequest: 0, editing: undefined }));
    plain.rerender(ui({ editRequest: 1, editing: undefined }));
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });
});

describe("Inspector form value types", () => {
  it("an engine vector edits as a vector, and a list of numbers stays a list", () => {
    const typed: QueryResult = {
      ...result,
      nodes: [{ id: "a", labels: ["Paper"], properties: { years: [2019, 2020], embedding: new Float32Array([0.5, 1]) } }],
    };
    render(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={typed} selectedId="a" onSelect={() => {}} editing={editing()} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    edit();
    expect(screen.getByRole("combobox", { name: "Type of years" })).toHaveTextContent("list");
    expect(screen.getByRole("combobox", { name: "Type of embedding" })).toHaveTextContent("vector");
    expect(screen.getByRole("textbox", { name: "Value of embedding" })).toHaveValue("[0.5,1]");
    expect(screen.getByRole("textbox", { name: "Value of embedding" })).not.toHaveAttribute("readonly");
  });
});

describe("PropertiesForm kept mounted", () => {
  it("after a saved edit it can save again", async () => {
    const onSave = vi.fn(() => Promise.resolve(ran));
    render(
      <ThemeProvider>
        <CategoryProvider>
          <PropertiesForm heading="h3" properties={{ age: 30 }} onSave={onSave} onCancel={() => {}} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    change31();
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
    fireEvent.input(screen.getByRole("textbox", { name: "Value of age" }), { target: { value: "32" } });
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
  });
});

describe("Inspector editRequest on an open form", () => {
  it("focuses its first field again and keeps the unsaved edits", () => {
    const ui = (editRequest: number) => (
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={result} selectedId="a" onSelect={() => {}} editing={editing()} editRequest={editRequest} />
        </CategoryProvider>
      </ThemeProvider>
    );
    const { rerender } = render(ui(0));
    rerender(ui(1));
    change31();
    screen.getByRole("textbox", { name: "Value of age" }).focus();
    rerender(ui(2));
    expect(screen.getByRole("textbox", { name: "Value of age" })).toHaveValue("31");
    expect(screen.getByRole("textbox", { name: "Add label" })).toHaveFocus();
  });
});

describe("PropertiesForm writes and types", () => {
  it("a thrown write still reaches onEdited as a failed outcome, and the form shows it", async () => {
    const e = editing();
    vi.mocked(e.updateNode).mockRejectedValueOnce(new Error("The engine went away."));
    const onEdited = vi.fn();
    show({ editing: e, onEdited });
    edit();
    change31();
    save();
    await waitFor(() => expect(onEdited).toHaveBeenCalledWith({ ok: false, message: "The engine went away." }));
    expect(await screen.findByText("The engine went away.")).toBeInTheDocument();
  });

  it("Cancel and Escape wait while a write runs, so its failure is shown and not lost", async () => {
    let finish!: (o: EditOutcome) => void;
    const e = editing();
    vi.mocked(e.updateNode).mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    show({ editing: e });
    edit();
    change31();
    save();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    await waitFor(() => expect(cancel).toBeDisabled());
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Value of age" }), { key: "Escape" });
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    finish({ ok: false, message: "Not allowed." });
    expect(await screen.findByText("Not allowed.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });

  it("a type change to boolean or null leaves no stale text behind, and back again starts empty", async () => {
    const e = editing();
    show({ editing: e });
    edit();
    const user = userEvent.setup();
    const type = screen.getByRole("combobox", { name: "Type of name" });
    await chooseOption(user, type, "boolean");
    expect(screen.getByRole("combobox", { name: "Value of name" })).toHaveTextContent("false");
    await chooseOption(user, type, "string");
    expect(screen.getByRole("textbox", { name: "Value of name" })).toHaveValue("");
    await chooseOption(user, type, "null");
    save();
    await waitFor(() => expect(e.updateNode).toHaveBeenCalledOnce());
    expect(e.updateNode).toHaveBeenLastCalledWith("a", { set: [{ key: "name", raw: "", type: "null" }], remove: [] });
  });

  it("Escape in an open select closes its list only, and the next Escape cancels the form", async () => {
    show({ editing: editing() });
    edit();
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: "Type of age" }));
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("a type-only change is sent with the text kept", async () => {
    const e = editing();
    show({ editing: e });
    edit();
    await chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "Type of age" }), "string");
    save();
    await waitFor(() => expect(e.updateNode).toHaveBeenCalledOnce());
    expect(e.updateNode).toHaveBeenLastCalledWith("a", { set: [{ key: "age", raw: "30", type: "string" }], remove: [] });
  });
});
