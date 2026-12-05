import { describe, expect, it } from "vitest";
import { toCsv } from "../../src/index.js";

describe("toCsv", () => {
  it("quotes commas, quotes and newlines", () => {
    const csv = toCsv(["v"], [["a,b"], ['say "hi"'], ["one\ntwo"]]);
    expect(csv).toBe('v\r\n"a,b"\r\n"say ""hi"""\r\n"one\ntwo"');
  });

  it("nodes and edges", () => {
    const node = { id: "n1", labels: ["Person"], properties: { name: "Richard" } };
    const edge = { id: "e1", type: "KNOWS", source: "n1", target: "n2", properties: {} };
    expect(toCsv(["a", "r"], [[node, edge]])).toBe("a,r\r\nRichard,KNOWS");
  });

  it("null is empty", () => {
    expect(toCsv(["a", "b", "c"], [[null, undefined, 0]])).toBe("a,b,c\r\n,,0");
  });

  it("CRLF rows", () => {
    expect(toCsv(["a"], [[1], [2]])).toBe("a\r\n1\r\n2");
  });

  it("a text cell that a spreadsheet would run as a formula starts with a quote mark", () => {
    const csv = toCsv(["v"], [["=1+1"], ["+cmd"], ["-2+3"], ["@SUM(A1)"], ["\tx"], ["=a,b"]]);
    expect(csv.split("\r\n")).toEqual(["v", "'=1+1", "'+cmd", "'-2+3", "'@SUM(A1)", "'\tx", `"'=a,b"`]);
  });

  it("numbers stay numbers, negative ones too", () => {
    expect(toCsv(["n"], [[-5], [1.5]])).toBe("n\r\n-5\r\n1.5");
  });

  it("writes objects and arrays as JSON", () => {
    expect(toCsv(["a"], [[{ k: 1 }], [[1, 2]]])).toBe('a\r\n"{""k"":1}"\r\n"[1,2]"');
  });
});
