import { describe, expect, it } from "vitest";
import { isFormDate, parseInput, valueText, valueType, type LayoutName, type ParsedInput } from "../../src/index.js";

describe("parseInput", () => {
  it("reads a form value by its type", () => {
    expect(parseInput("Utrecht", "string")).toEqual({ ok: true, value: "Utrecht" });
    expect(parseInput(" 42 ", "number")).toEqual({ ok: true, value: 42 });
    expect(parseInput("1.5", "number")).toEqual({ ok: true, value: 1.5, float: true });
    expect(parseInput("true", "boolean")).toEqual({ ok: true, value: true });
    expect(parseInput("", "null")).toEqual({ ok: true, value: null });
    expect(parseInput('["a", 1]', "list")).toEqual({ ok: true, value: ["a", 1] });
    expect(parseInput("2026-11-27", "date")).toEqual({ ok: true, value: { $date: "2026-11-27" } });
    expect(parseInput("[1, 2]", "vector")).toEqual({ ok: true, value: [1, 2] });
  });

  it("rejects what does not fit the type", () => {
    expect(parseInput("forty", "number")).toEqual({ ok: false, message: "Not a number." });
    expect(parseInput("abc", "number")).toEqual({ ok: false, message: "Not a number." });
    expect(parseInput("", "number")).toEqual({ ok: false, message: "Not a number." });
    expect(parseInput('{"a": 1}', "list")).toEqual({ ok: false, message: "Not a list." });
    expect(parseInput('[1, "a"]', "vector")).toEqual({ ok: false, message: "A vector holds numbers only." });
    expect(parseInput("tomorrow", "date")).toEqual({ ok: false, message: "Not a date." });
    expect(parseInput("2026-13-45", "date")).toEqual({ ok: false, message: "Not a date." });
    // A day past the month's end is no date, though Date.parse rolls it into the next month
    expect(parseInput("2024-02-31", "date")).toEqual({ ok: false, message: "Not a date." });
    expect(parseInput("2023-02-29", "date")).toEqual({ ok: false, message: "Not a date." });
    expect(parseInput("2024-02-29", "date")).toEqual({ ok: true, value: { $date: "2024-02-29" } });
    expect(parseInput("nope", "vector")).toEqual({ ok: false, message: "Not a vector." });
  });
});

describe("valueType", () => {
  it("picks the form type of a stored value", () => {
    expect(valueType("x")).toBe("string");
    expect(valueType(3)).toBe("number");
    expect(valueType(false)).toBe("boolean");
    expect(valueType(null)).toBe("null");
    expect(valueType(["a"])).toBe("list");
    // A plain array of numbers is a list (years, scores); the engine hands a vector over as a typed array
    expect(valueType([0.1, 0.2])).toBe("list");
    expect(valueType([2019, 2020])).toBe("list");
    expect(valueType(new Float32Array([0.5]))).toBe("vector");
    expect(valueType(new Float64Array([0.5, 1]))).toBe("vector");
    expect(valueType([])).toBe("list");
    expect(valueType(undefined)).toBe("null");
    expect(valueType({ $date: "2026-11-27" })).toBe("date");
    expect(valueType("2026-11-27")).toBe("date");
    expect(valueType({ $decimal: "1.50" })).toBe("number");
  });
});

describe("valueText", () => {
  it("shows a stored value in an input", () => {
    expect(valueText(["a", 1])).toBe('["a",1]');
    expect(valueText(new Float32Array([0.5, 1]))).toBe("[0.5,1]");
    expect(valueText([0.5, 1])).toBe("[0.5,1]");
    expect(valueText(30)).toBe("30");
    expect(valueText(null)).toBe("");
    expect(valueText({ $decimal: "1.50" })).toBe("1.50");
    expect(valueText({ $date: "2026-11-27" })).toBe("2026-11-27");
    expect(isFormDate({ $date: "2026-11-27" })).toBe(true);
    expect(isFormDate("2026-11-27")).toBe(false);
  });
});

describe("bigints", () => {
  it("a bigint is a number, written as its digits; a list of bigints is text instead of a throw", () => {
    expect(valueType(5n)).toBe("number");
    expect(valueText(5n)).toBe("5");
    // Bare digits, so the list reads back as numbers and not as strings
    expect(valueText([1n, 2n])).toBe("[1,2]");
    expect(valueText([12345678901234567890n, "a"])).toBe('[12345678901234567890,"a"]');
  });

  it("an integer past a number's safe range is read back as a bigint, alone or in a list", () => {
    expect(parseInput("12345678901234567890", "number")).toEqual({ ok: true, value: 12345678901234567890n });
    expect(parseInput("-9007199254740993", "number")).toEqual({ ok: true, value: -9007199254740993n });
    expect(parseInput("9007199254740991", "number")).toEqual({ ok: true, value: 9007199254740991 });
    expect(parseInput(valueText([12345678901234567890n, 1n]), "list")).toEqual({ ok: true, value: [12345678901234567890n, 1] });
  });
});

describe("floats", () => {
  it("a number typed with a point or an exponent is flagged as a float, so 2.0 can stay a float", () => {
    const two: ParsedInput = parseInput("2.0", "number");
    expect(two).toEqual({ ok: true, value: 2, float: true });
    expect(parseInput("1e3", "number")).toEqual({ ok: true, value: 1000, float: true });
    expect(parseInput("2", "number")).not.toHaveProperty("float");
  });

  it("list elements typed as floats are named by their path, nested lists too; whole numbers alone have none", () => {
    expect(parseInput("[2.0, 3, [1e3, 4]]", "list")).toEqual({ ok: true, value: [2, 3, [1000, 4]], floatPaths: [[0], [2, 0]] });
    expect(parseInput("[2, 3]", "list")).toEqual({ ok: true, value: [2, 3] });
    expect(parseInput('["2.0", 3.5]', "list")).toEqual({ ok: true, value: ["2.0", 3.5], floatPaths: [[1]] });
  });

  it("a signed integer past the safe range keeps every digit", () => {
    expect(parseInput("+9007199254740993", "number")).toEqual({ ok: true, value: 9007199254740993n });
    expect(parseInput("[+1]", "list")).toEqual({ ok: false, message: "Not a list." });
  });

  it("a typed array inside a list is edited as a list of numbers, nested too", () => {
    expect(valueText([1, new Float32Array([0.5, 0.1])])).toBe("[1,[0.5,0.1]]");
    expect(valueText([new Float32Array([0.5]), 1n])).toBe("[[0.5],1]");
    expect(valueText([[new Float64Array([0.25])]])).toBe("[[[0.25]]]");
  });

  it("the layout names are a public type", () => {
    const names: LayoutName[] = ["classic", "circular", "random"];
    expect(names).toHaveLength(3);
  });
});
