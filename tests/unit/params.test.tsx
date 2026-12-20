import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { paramsJson, parseParamsJson, QueryParameters } from "../../src/index.js";
import { nameProblem, paramDraft, readParam, readTimestamp, retypedParam } from "../../src/editor/params.js";
import { temporalText } from "../../src/result/temporal.js";
import { chooseOption } from "../../src/testing/index.js";

afterEach(cleanup);

const AMSTERDAM = { $point: { crs: "wgs-84", longitude: 4.9041, latitude: 52.3676 } };

// Every value a row types, as grafeo 0.6.4's JSON writes it (crates/bindings/common/src/json.rs)
const VALUES: [string, unknown, string][] = [
  ["string", "Pied Piper", '"Pied Piper"'],
  ["empty string", "", '""'],
  ["boolean", true, "true"],
  ["null", null, "null"],
  ["integer", -7, "-7"],
  ["integer past 2^53", 9007199254740993n, "9007199254740993"],
  ["largest integer", 9223372036854775807n, "9223372036854775807"],
  ["smallest integer", -9223372036854775808n, "-9223372036854775808"],
  ["integer past 64 bits", { $decimal: "9223372036854775808" }, '{"$decimal":"9223372036854775808"}'],
  ["38 digits", { $decimal: "9".repeat(38) }, `{"$decimal":"${"9".repeat(38)}"}`],
  ["float", -0.25, "-0.25"],
  ["large float", 1e300, "1e+300"],
  ["whole float", { $float: 2 }, '{"$float":2}'],
  ["NaN", { $float: "NaN" }, '{"$float":"NaN"}'],
  ["Infinity", { $float: "Infinity" }, '{"$float":"Infinity"}'],
  ["-Infinity", { $float: "-Infinity" }, '{"$float":"-Infinity"}'],
  ["point", AMSTERDAM, '{"$point":{"crs":"wgs-84","longitude":4.9041,"latitude":52.3676}}'],
  ["point with height", { $point: { crs: "wgs-84-3d", longitude: -122.0839, latitude: 37.3861, height: 32.5 } }, ""],
  ["cartesian point", { $point: { crs: "cartesian", x: 3, y: -0.5 } }, ""],
  ["cartesian 3D point", { $point: { crs: "cartesian-3d", x: 0.1, y: 0.2, z: 0.3 } }, ""],
  ["timestamp", { $timestamp_us: 1797767203123456 }, '{"$timestamp_us":1797767203123456}'],
  ["timestamp before 1970", { $timestamp_us: -1 }, '{"$timestamp_us":-1}'],
  ["last timestamp", { $timestamp_us: 9223372036854775807n }, '{"$timestamp_us":9223372036854775807}'],
  ["first timestamp", { $timestamp_us: -9223372036854775808n }, '{"$timestamp_us":-9223372036854775808}'],
  ["list", [1, "a", null, [9007199254740993n]], '[1,"a",null,[9007199254740993]]'],
  ["map", { m: { big: 9007199254740993n }, "say \"hi\"": true }, '{"m":{"big":9007199254740993},"say \\"hi\\"":true}'],
  ["decimal", { $decimal: "-1.50" }, '{"$decimal":"-1.50"}'],
  ["date", { $date: "2026-12-20" }, '{"$date":"2026-12-20"}'],
  ["bytes", { $bytes: "AQID/w==" }, '{"$bytes":"AQID/w=="}'],
  ["term", { $term: { type: "literal", value: "chat", "xml:lang": "fr" } }, '{"$term":{"type":"literal","value":"chat","xml:lang":"fr"}}'],
];

describe("parameter values", () => {
  it.each(VALUES)("a %s goes into a row and comes out the same", (_name, value, json) => {
    const read = readParam(paramDraft(value));
    expect(read).toEqual({ ok: true, value });
    if (json) expect(paramsJson((read as { value: unknown }).value)).toBe(json);
  });

  it("loads each value as the type that writes it back", () => {
    const types = Object.fromEntries(VALUES.map(([name, value]) => [name, paramDraft(value).type]));
    expect(types).toMatchObject({
      string: "string", boolean: "boolean", null: "null", integer: "integer", "integer past 2^53": "integer",
      "integer past 64 bits": "integer", float: "float", "whole float": "float", NaN: "float", point: "point",
      "cartesian 3D point": "point", timestamp: "timestamp", "last timestamp": "timestamp", list: "json", map: "json",
      decimal: "json", date: "json", bytes: "json", term: "json",
    });
    expect(paramDraft({ $timestamp_us: 1797767203123456 }).text).toBe("2026-12-20T11:46:43.123456Z");
    expect(paramDraft(9007199254740993n).text).toBe("9007199254740993");
    // A map shaped like a point but refused by grafeo stays a map, in JSON
    expect(paramDraft({ $point: { longitude: 4.9, latitude: 95 } }).type).toBe("json");
  });

  it("reads typed text as grafeo reads it", () => {
    const read = (type: Parameters<typeof retypedParam>[1], text: string) => readParam({ ...paramDraft(""), type, text });
    expect(read("integer", " 42 ")).toEqual({ ok: true, value: 42 });
    expect(read("integer", "+9223372036854775808")).toEqual({ ok: true, value: { $decimal: "9223372036854775808" } });
    expect(read("integer", "1".repeat(39))).toEqual({ ok: false, message: "A whole number has at most 38 digits." });
    expect(read("integer", "1.0")).toEqual({ ok: false, message: "Not a whole number." });
    expect(read("integer", "")).toEqual({ ok: false, message: "A value is needed." });
    expect(read("float", "2.0")).toEqual({ ok: true, value: { $float: 2 } });
    expect(read("float", ".5")).toEqual({ ok: true, value: 0.5 });
    expect(read("float", "1e400")).toEqual({ ok: false, message: "Outside the float range." });
    expect(read("float", "1,5")).toEqual({ ok: false, message: "Not a number." });
    expect(read("json", "[1,")).toEqual({ ok: false, message: "Not JSON." });
    expect(read("string", "  spaced  ")).toEqual({ ok: true, value: "  spaced  " });
    expect(read("boolean", "false")).toEqual({ ok: true, value: false });
  });

  it("reads a timestamp in UTC unless the text names an offset", () => {
    const micros = (text: string) => {
      const read = readTimestamp(text);
      return read.ok ? read.micros : read.message;
    };
    expect(micros("2026-12-20T11:46:43.123456Z")).toBe(1797767203123456n);
    expect(micros("2026-12-20 12:46:43.123456+01:00")).toBe(1797767203123456n);
    expect(micros("2026-12-20T11:46:43.123456")).toBe(1797767203123456n);
    expect(micros("1970-01-01")).toBe(0n);
    expect(micros("1969-12-31T23:59:59.999999Z")).toBe(-1n);
    expect(micros("2024-02-29T00:00Z")).toBe(1709164800000000n);
    expect(micros("2026-02-29T00:00Z")).toBe("No such date.");
    expect(micros("2026-12-20T24:00Z")).toBe("No such time of day.");
    expect(micros("2026-12-20T11:46:43.1234567Z")).toBe("A timestamp keeps at most 6 digits after the second.");
    expect(micros("+294248-01-01T00:00Z")).toBe("Outside the timestamps grafeo keeps.");
    expect(micros("20 December 2026")).toBe("A timestamp is a date and time, such as 2026-12-20T11:46:43Z.");
    // The tables' text reads back to the same microsecond, across the range
    for (const n of [0n, 1n, -1n, 951782400000000n, -62135596800000001n, 253402300799999999n, 9223372036854775807n, -9223372036854775808n]) {
      expect(micros(temporalText({ $timestamp_us: n })!), String(n)).toBe(n);
    }
  });

  it("keeps an integer past 2^53 exact in JSON, and only outside strings", () => {
    expect(parseParamsJson('{"a": "9007199254740993", "b": 9007199254740993, "c": 1.5e3, "d": -12, "e": "gu-integer:1"}')).toEqual({
      a: "9007199254740993",
      b: 9007199254740993n,
      c: 1500,
      d: -12,
      e: "gu-integer:1",
    });
    expect(parseParamsJson("[9223372036854775808]")).toEqual([9223372036854775808n]);
    expect(() => parseParamsJson("{")).toThrow(SyntaxError);
    expect(paramsJson({ a: undefined, b: [undefined], c: "x" })).toBe('{"b":[null],"c":"x"}');
  });

  it("checks names as the query languages write them", () => {
    const taken = new Map([["city", 2]]);
    expect(nameProblem("", taken)).toBe("A name is needed.");
    expect(nameProblem("$city", taken)).toBe("Leave out the $: the query writes it.");
    expect(nameProblem("1city", taken)).toBe("A name starts with a letter or _, then letters, digits and _.");
    expect(nameProblem("my-city", taken)).toBe("A name starts with a letter or _, then letters, digits and _.");
    expect(nameProblem("city", taken)).toBe("Another parameter has this name.");
    expect(nameProblem("_stad_2", taken)).toBeUndefined();
    expect(nameProblem("Straße", taken)).toBeUndefined();
  });
});

describe("QueryParameters", () => {
  const typeInto = (field: HTMLElement, text: string) => fireEvent.input(field, { target: { value: text } });
  const last = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.lastCall?.[0] as Record<string, unknown> | null;

  function show(defaultValue?: Record<string, unknown>) {
    const onChange = vi.fn();
    render(<QueryParameters defaultValue={defaultValue} onChange={onChange} />);
    return onChange;
  }

  it("loads a saved query's parameters as rows and gives them back as grafeo's JSON", () => {
    const saved = { city: AMSTERDAM, at: { $timestamp_us: 1797767203123456 }, big: 9007199254740993n, tags: ["a", "b"], ok: true };
    const onChange = show(saved);
    expect(screen.getAllByRole("textbox", { name: /^Name of parameter/ }).map((f) => (f as HTMLInputElement).value)).toEqual(["city", "at", "big", "tags", "ok"]);
    expect(screen.getByRole("combobox", { name: "Type of $at" })).toHaveTextContent("timestamp");
    expect(screen.getByRole("textbox", { name: "Latitude of $city" })).toHaveValue("52.3676");
    expect(screen.getByRole("textbox", { name: "Value of $at" })).toHaveValue("2026-12-20T11:46:43.123456Z");
    expect(screen.getByRole("spinbutton", { name: "Value of $big" })).toHaveValue("9007199254740993");
    expect(screen.getByRole("textbox", { name: "Value of $tags" })).toHaveValue('["a","b"]');
    // A change gives the whole object, the rest exactly as loaded
    typeInto(screen.getByRole("textbox", { name: "Value of $tags" }), '["a", "b", "c"]');
    expect(last(onChange)).toEqual({ ...saved, tags: ["a", "b", "c"] });
    expect(Object.keys(last(onChange)!)).toEqual(["city", "at", "big", "tags", "ok"]);
  });

  it("adds a row with the focus in its name, and leaves an empty row out", async () => {
    const onChange = show();
    expect(screen.getByText("No parameters.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add parameter" }));
    const name = screen.getByRole("textbox", { name: "Name of parameter 1" });
    await waitFor(() => expect(name).toHaveFocus());
    expect(last(onChange)).toEqual({});
    typeInto(name, "limit");
    expect(last(onChange)).toEqual({ limit: "" });
    await chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "Type of $limit" }), "integer");
    expect(last(onChange)).toBeNull();
    expect(screen.getByRole("spinbutton", { name: "Value of $limit" })).toHaveAccessibleDescription("A value is needed.");
    typeInto(screen.getByRole("spinbutton", { name: "Value of $limit" }), "25");
    expect(last(onChange)).toEqual({ limit: 25 });
  });

  it("marks a name that is taken or not a parameter name on its field", () => {
    const onChange = show({ city: "Amsterdam", year: 2026 });
    const year = screen.getByRole("textbox", { name: "Name of parameter 2" });
    typeInto(year, "city");
    expect(last(onChange)).toBeNull();
    for (const field of screen.getAllByRole("textbox", { name: /^Name of parameter/ })) {
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveAccessibleDescription("Another parameter has this name.");
    }
    typeInto(year, "$year");
    expect(year).toHaveAccessibleDescription("Leave out the $: the query writes it.");
    typeInto(year, "year");
    expect(year).not.toHaveAttribute("aria-invalid");
    expect(last(onChange)).toEqual({ city: "Amsterdam", year: 2026 });
  });

  it("moves a row with its buttons, keeps the focus on the button pressed and says where the row went", async () => {
    const onChange = show({ a: 1, b: 2, c: 3 });
    const down = screen.getByRole("button", { name: "Move $a down" });
    down.focus();
    fireEvent.click(down);
    expect(Object.keys(last(onChange)!)).toEqual(["b", "a", "c"]);
    await waitFor(() => expect(screen.getByRole("button", { name: "Move $a down" })).toHaveFocus());
    expect(screen.getByRole("status")).toHaveTextContent("Moved $a to 2 of 3.");
    // The first row can't go up: the button says so and does nothing
    const up = screen.getByRole("button", { name: "Move $b up" });
    expect(up).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(up);
    expect(Object.keys(last(onChange)!)).toEqual(["b", "a", "c"]);
    fireEvent.click(screen.getByRole("button", { name: "Move $c up" }));
    expect(Object.keys(last(onChange)!)).toEqual(["b", "c", "a"]);
  });

  it("removes a row and gives the focus to Add parameter", async () => {
    const onChange = show({ a: 1, b: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Remove $a" }));
    expect(last(onChange)).toEqual({ b: 2 });
    await waitFor(() => expect(screen.getByRole("button", { name: "Add parameter" })).toHaveFocus());
    expect(screen.getByRole("status")).toHaveTextContent("Removed $a.");
  });

  it("types a point through its system and coordinates, with a refusal on the coordinate at fault", async () => {
    const onChange = show({ place: "" });
    await chooseOption(userEvent.setup(), screen.getByRole("combobox", { name: "Type of $place" }), "point");
    typeInto(screen.getByRole("textbox", { name: "Latitude of $place" }), "52.3676");
    expect(screen.getByRole("textbox", { name: "Longitude of $place" })).toHaveAccessibleDescription("Longitude is missing.");
    typeInto(screen.getByRole("textbox", { name: "Longitude of $place" }), "4.9041");
    expect(last(onChange)).toEqual({ place: AMSTERDAM });
    typeInto(screen.getByRole("textbox", { name: "Latitude of $place" }), "95");
    expect(screen.getByRole("textbox", { name: "Latitude of $place" })).toHaveAccessibleDescription("Latitude is outside -90 to 90.");
  });

  it("steps a whole number past 2^53 exactly with the arrow keys", () => {
    const onChange = show({ id: 9007199254740993n });
    const field = screen.getByRole("spinbutton", { name: "Value of $id" });
    fireEvent.keyDown(field, { key: "ArrowUp" });
    expect(last(onChange)).toEqual({ id: 9007199254740994n });
    fireEvent.keyDown(field, { key: "PageDown" });
    // Back within 2^53 it is a plain number again
    expect(last(onChange)).toEqual({ id: 9007199254740984 });
  });

  it("keeps a parameter named __proto__ a parameter", () => {
    const onChange = show({ a: 1 });
    typeInto(screen.getByRole("textbox", { name: "Name of parameter 1" }), "__proto__");
    const params = last(onChange)!;
    expect(Object.keys(params)).toEqual(["__proto__"]);
    expect(paramsJson(params)).toBe('{"__proto__":1}');
  });
});
