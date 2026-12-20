import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CategoryProvider, Inspector, ModelCard, parseInput, PropertiesForm, ThemeProvider,
  type EditOutcome, type GraphEditing, type ModelEditing, type NodePatch, type PropertyDraft, type PropertyType,
} from "../../src/index.js";
import { chooseOption } from "../../src/testing/index.js";

afterEach(cleanup);

const ran: EditOutcome = { ok: true, statement: "SET n.location = point(...)" };
const POINTS: PropertyType[] = ["string", "number", "boolean", "null", "list", "vector", "date", "point"];
const AMSTERDAM = { $point: { crs: "wgs-84", longitude: 4.9041, latitude: 52.3676 } };

function form(properties: Record<string, unknown>, types?: PropertyType[]) {
  const onSave = vi.fn<(patch: NodePatch) => Promise<EditOutcome>>(() => Promise.resolve(ran));
  const onCancel = vi.fn();
  render(<PropertiesForm heading="h4" labels={["City"]} properties={properties} types={types} onSave={onSave} onCancel={onCancel} />);
  return { onSave, onCancel };
}

const field = (name: string) => screen.getByRole("textbox", { name });
const type = (into: HTMLElement, text: string) => fireEvent.input(into, { target: { value: text } });
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

async function offered(combobox: HTMLElement): Promise<string[]> {
  await userEvent.setup().click(combobox);
  const list = document.getElementById(combobox.getAttribute("aria-controls") ?? "");
  const names = [...(list?.querySelectorAll('[role="option"]') ?? [])].map((o) => o.textContent ?? "");
  await userEvent.setup().keyboard("{Escape}");
  return names;
}

/** Adds a row, keys it and types it as a point in `system`. */
async function addPoint(key: string, system: string) {
  const user = userEvent.setup();
  fireEvent.click(screen.getByRole("button", { name: "Add property" }));
  type(screen.getAllByRole("textbox", { name: "Key" }).at(-1)!, key);
  await chooseOption(user, screen.getByRole("combobox", { name: `Type of ${key}` }), "point");
  if (system !== "WGS 84") await chooseOption(user, screen.getByRole("combobox", { name: `System of ${key}` }), system);
}

describe("PropertiesForm without points", () => {
  it("offers today's seven types, and a loaded point is a read-only map row that Save leaves alone", async () => {
    const { onSave, onCancel } = form({ name: "Amsterdam", location: AMSTERDAM });
    expect(await offered(screen.getByRole("combobox", { name: "Type of name" }))).toEqual(["string", "number", "boolean", "null", "list", "vector", "date"]);
    const keys = screen.getAllByRole("textbox", { name: "Key" });
    expect(keys[1]).toHaveAttribute("readonly");
    expect(field("Value of location")).toHaveAttribute("readonly");
    expect(field("Value of location")).toHaveValue(JSON.stringify(AMSTERDAM));
    expect(screen.queryByRole("combobox", { name: "Type of location" })).toBeNull();
    save();
    await waitFor(() => expect(onCancel).toHaveBeenCalled());
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("PropertiesForm with points", () => {
  it("loads a stored point as a point row, and saves nothing when it is untouched", async () => {
    const { onSave, onCancel } = form({ name: "Amsterdam", location: AMSTERDAM }, POINTS);
    expect(screen.getByRole("combobox", { name: "Type of location" })).toHaveTextContent("point");
    expect(screen.getByRole("combobox", { name: "System of location" })).toHaveTextContent("WGS 84");
    expect(field("Latitude of location")).toHaveValue("52.3676");
    expect(field("Longitude of location")).toHaveValue("4.9041");
    save();
    await waitFor(() => expect(onCancel).toHaveBeenCalled());
    expect(onSave).not.toHaveBeenCalled();
  });

  it("asks for a keyboard with a minus in every coordinate and number field", async () => {
    form({ name: "Amsterdam", height: 2, location: { $point: { crs: "wgs-84-3d", longitude: -4.9, latitude: -52.3, height: -3 } } }, POINTS);
    // iOS's decimal and numeric keypads have no minus: a western longitude, a southern latitude or a depth can't be typed
    const fields = [field("Latitude of location"), field("Longitude of location"), field("Height (m) of location"), field("Value of height")];
    for (const input of fields) expect(input.getAttribute("inputmode") ?? "text").toBe("text");
  });

  it("offers point after the others", async () => {
    form({ name: "Amsterdam" }, POINTS);
    expect((await offered(screen.getByRole("combobox", { name: "Type of name" }))).at(-1)).toBe("point");
  });

  it.each([
    ["WGS 84", { "Latitude of where": "52.3676", "Longitude of where": "4.9041" }, { crs: "wgs-84", longitude: 4.9041, latitude: 52.3676 }],
    [
      "WGS 84 with height",
      { "Latitude of where": "45.8326", "Longitude of where": "6.8652", "Height (m) of where": "4805.59" },
      { crs: "wgs-84-3d", longitude: 6.8652, latitude: 45.8326, height: 4805.59 },
    ],
    ["Cartesian", { "x of where": "3", "y of where": "-0.5" }, { crs: "cartesian", x: 3, y: -0.5 }],
    ["Cartesian 3D", { "x of where": "0.1", "y of where": "0.2", "z of where": "0.3" }, { crs: "cartesian-3d", x: 0.1, y: 0.2, z: 0.3 }],
  ])("types and saves a point in %s as its strict tag", async (system, fields, point) => {
    const { onSave } = form({ name: "Amsterdam" }, POINTS);
    await addPoint("where", system);
    for (const [name, text] of Object.entries(fields)) type(field(name), text);
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const [{ set }] = onSave.mock.calls[0];
    expect(set).toEqual([{ key: "where", raw: JSON.stringify({ $point: point }), type: "point" }]);
    expect(parseInput(set[0].raw, "point")).toEqual({ ok: true, value: { $point: point } });
  });

  it("keeps 52.36761234 to the last digit", async () => {
    const { onSave } = form({ name: "Amsterdam", location: AMSTERDAM }, POINTS);
    type(field("Latitude of location"), "52.36761234");
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].set).toEqual([
      { key: "location", raw: '{"$point":{"crs":"wgs-84","longitude":4.9041,"latitude":52.36761234}}', type: "point" },
    ]);
  });

  it.each([
    ["Latitude of location", "95", "Latitude is outside -90 to 90."],
    ["Longitude of location", "-180.5", "Longitude is outside -180 to 180."],
    ["Longitude of location", "", "Longitude is missing."],
    ["Latitude of location", "52,3676", "Latitude is not a number."],
    ["Latitude of location", "NaN", "Latitude is not a finite number."],
  ])("marks %s typed as %j with its message, and Save focuses it", async (name, text, message) => {
    const { onSave } = form({ name: "Amsterdam", location: AMSTERDAM }, POINTS);
    type(field(name), text);
    save();
    const bad = field(name);
    await waitFor(() => expect(bad).toHaveFocus());
    expect(bad).toHaveAttribute("aria-invalid", "true");
    expect(bad).toHaveAccessibleDescription(message);
    const others = screen.getAllByRole("textbox").filter((box) => box !== bad && box.getAttribute("aria-invalid") === "true");
    expect(others).toEqual([]);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("marks a Cartesian coordinate that is no number on its own field", async () => {
    form({ name: "Amsterdam" }, POINTS);
    await addPoint("desk", "Cartesian");
    type(field("x of desk"), "three");
    type(field("y of desk"), "1");
    save();
    await waitFor(() => expect(field("x of desk")).toHaveFocus());
    expect(field("x of desk")).toHaveAccessibleDescription("x is not a number.");
    expect(field("y of desk")).not.toHaveAttribute("aria-invalid");
  });

  it("a new point row starts empty and names its first field when saved so", async () => {
    form({ name: "Amsterdam" }, POINTS);
    await addPoint("where", "WGS 84");
    expect(field("Latitude of where")).toHaveValue("");
    expect(field("Longitude of where")).toHaveValue("");
    save();
    await waitFor(() => expect(field("Latitude of where")).toHaveFocus());
    expect(field("Latitude of where")).toHaveAccessibleDescription("Latitude is missing.");
  });

  it("a type change to or from point starts the value empty", async () => {
    const user = userEvent.setup();
    form({ name: "Amsterdam", location: AMSTERDAM }, POINTS);
    await chooseOption(user, screen.getByRole("combobox", { name: "Type of location" }), "string");
    expect(field("Value of location")).toHaveValue("");
    type(field("Value of location"), "somewhere");
    await chooseOption(user, screen.getByRole("combobox", { name: "Type of location" }), "point");
    expect(field("Latitude of location")).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "System of location" })).toHaveTextContent("WGS 84");
  });

  it("a map shaped like a point stays a read-only map row", () => {
    form({ name: "Paris", location: { $point: { x: 1, y: 2 }, name: "Paris" } }, POINTS);
    expect(field("Value of location")).toHaveAttribute("readonly");
    expect(screen.queryByRole("combobox", { name: "Type of location" })).toBeNull();
  });

  it("create mode hands the point row to onSubmit as its tag", async () => {
    const onSubmit = vi.fn<(labels: string[], properties: PropertyDraft[]) => Promise<EditOutcome>>(() => Promise.resolve(ran));
    render(<PropertiesForm mode="create" heading="h4" labels={["City"]} properties={{}} types={POINTS} onSubmit={onSubmit} onCancel={() => {}} />);
    await addPoint("where", "Cartesian");
    type(field("x of where"), "1");
    type(field("y of where"), "2");
    save();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][1]).toEqual([{ key: "where", raw: '{"$point":{"crs":"cartesian","x":1,"y":2}}', type: "point" }]);
  });
});

describe("Inspector with points", () => {
  it("passes its types to the edit form", () => {
    const done = () => Promise.resolve(ran);
    const editing: GraphEditing = {
      createNode: vi.fn(done), updateNode: vi.fn(done), deleteNode: vi.fn(done),
      createEdge: vi.fn(done), updateEdge: vi.fn(done), deleteEdge: vi.fn(done),
    };
    const result = { columns: [], rows: [], nodes: [{ id: "a", labels: ["City"], properties: { name: "Amsterdam", location: AMSTERDAM } }], edges: [] };
    render(
      <ThemeProvider>
        <CategoryProvider>
          <Inspector result={result} selectedId="a" onSelect={() => {}} editing={editing} types={POINTS} />
        </CategoryProvider>
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(field("Latitude of location")).toHaveValue("52.3676");
  });
});

describe("ModelCard with points", () => {
  function card(types?: PropertyType[]) {
    const done = () => Promise.resolve(ran);
    const editing: ModelEditing = {
      rename: vi.fn(done), fillProperty: vi.fn(done), removeProperty: vi.fn(done), deleteAll: vi.fn(done), addProperty: vi.fn(done),
    };
    render(
      <ModelCard
        kind="label"
        name="City"
        count={3}
        properties={[{ key: "location", types: ["point"], filled: 1 }]}
        indexes={[]}
        constraints={[]}
        editing={editing}
        types={types}
      />,
    );
    return editing;
  }

  it("without points, Fill starts as a string and offers today's seven types", async () => {
    card();
    fireEvent.click(screen.getByRole("button", { name: "Fill property location" }));
    expect(screen.getByRole("combobox", { name: "Type for location" })).toHaveTextContent("string");
    expect(await offered(screen.getByRole("combobox", { name: "Type for location" }))).not.toContain("point");
  });

  it("Fill types a point and writes its tag", async () => {
    const editing = card(POINTS);
    fireEvent.click(screen.getByRole("button", { name: "Fill property location" }));
    expect(screen.getByRole("combobox", { name: "Type for location" })).toHaveTextContent("point");
    type(field("Latitude for location"), "52.3676");
    type(field("Longitude for location"), "4.9041");
    fireEvent.click(screen.getByRole("button", { name: "Fill" }));
    await waitFor(() => expect(editing.fillProperty).toHaveBeenCalled());
    expect(editing.fillProperty).toHaveBeenCalledWith("label", "City", "location", JSON.stringify(AMSTERDAM), "point");
  });

  it("Add property marks and focuses the coordinate a refusal names", async () => {
    const user = userEvent.setup();
    const editing = card(POINTS);
    fireEvent.click(screen.getByRole("button", { name: "Add property" }));
    type(field("New property key"), "spot");
    await chooseOption(user, screen.getByRole("combobox", { name: "New property type" }), "point");
    await chooseOption(user, screen.getByRole("combobox", { name: "New property system" }), "WGS 84 with height");
    type(field("New property latitude"), "52.3676");
    type(field("New property longitude"), "4.9041");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    const height = field("New property height (m)");
    await waitFor(() => expect(height).toHaveFocus());
    expect(height).toHaveAttribute("aria-invalid", "true");
    expect(height).toHaveAccessibleDescription("Height is missing.");
    expect(editing.addProperty).not.toHaveBeenCalled();
    type(height, "-2");
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(editing.addProperty).toHaveBeenCalled());
    expect(editing.addProperty).toHaveBeenCalledWith(
      "label", "City", "spot", '{"$point":{"crs":"wgs-84-3d","longitude":4.9041,"latitude":52.3676,"height":-2}}', "point",
    );
  });

  it("a type change from point starts the value empty", async () => {
    const user = userEvent.setup();
    card(POINTS);
    fireEvent.click(screen.getByRole("button", { name: "Fill property location" }));
    type(field("Latitude for location"), "52");
    await chooseOption(user, screen.getByRole("combobox", { name: "Type for location" }), "string");
    expect(field("Value for location")).toHaveValue("");
    await chooseOption(user, screen.getByRole("combobox", { name: "Type for location" }), "point");
    expect(field("Latitude for location")).toHaveValue("");
    expect(within(screen.getByRole("group", { name: "Value for location" })).getAllByRole("textbox")).toHaveLength(2);
  });
});
