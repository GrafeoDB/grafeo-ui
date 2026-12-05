import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { deleteQuestion, isEditableTarget, NARROW_QUERY, useNarrow, vectorCell, type QueryResult } from "../../src/index.js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("vectorCell", () => {
  it("a numeric vector longer than max is its length; anything else is undefined, for the table's own text", () => {
    const long = Array.from({ length: 21 }, (_, i) => i / 10);
    expect(vectorCell(long)).toBe("vector (21)");
    expect(vectorCell(new Float32Array(384))).toBe("vector (384)");
    expect(vectorCell(new Float64Array(3), 2)).toBe("vector (3)");
    expect(vectorCell(Array.from({ length: 20 }, () => 1))).toBeUndefined();
    expect(vectorCell([...long.slice(0, 20), "x"])).toBeUndefined();
    expect(vectorCell("a string of 30 characters long")).toBeUndefined();
    expect(vectorCell(null)).toBeUndefined();
    expect(vectorCell({ length: 30 })).toBeUndefined();
  });
});

describe("deleteQuestion", () => {
  const result: QueryResult = {
    columns: [],
    rows: [],
    nodes: [
      { id: "a", labels: ["Person"], properties: { name: "Richard" } },
      { id: "b", labels: ["Company"], properties: { name: "Pied Piper" } },
      { id: "c", labels: ["Person"], properties: {} },
    ],
    edges: [
      { id: "e1", type: "WORKS_AT", source: "a", target: "b", properties: {} },
      { id: "e2", type: "KNOWS", source: "a", target: "c", properties: {} },
    ],
  };

  it("a node: its name and how many relationships go with it", () => {
    expect(deleteQuestion({ kind: "node", id: "a" }, result)).toEqual({
      title: "Delete Richard?",
      body: "Richard and its 2 relationships go from the database.",
    });
    expect(deleteQuestion({ kind: "node", id: "b" }, result).body).toBe("Pied Piper and its 1 relationship go from the database.");
    const alone: QueryResult = { ...result, edges: [] };
    expect(deleteQuestion({ kind: "node", id: "c" }, alone)).toEqual({ title: "Delete c?", body: "c goes from the database." });
  });

  it("an edge: its type and the names at its ends; one not in the result is a relationship", () => {
    expect(deleteQuestion({ kind: "edge", id: "e1" }, result)).toEqual({
      title: "Delete this WORKS_AT?",
      body: "The relationship from Richard to Pied Piper goes from the database.",
    });
    expect(deleteQuestion({ kind: "edge", id: "gone" }, result)).toEqual({
      title: "Delete this relationship?",
      body: "The relationship goes from the database.",
    });
  });
});

describe("isEditableTarget", () => {
  it("is true where a key belongs to the element: text fields, editable text, dialogs, menus and listboxes", () => {
    document.body.innerHTML = `
      <input id="input" /><textarea id="textarea"></textarea><select id="select"></select>
      <div id="editable" contenteditable="true"></div>
      <div role="dialog"><button id="in-dialog"></button></div>
      <dialog open><button id="in-native-dialog"></button></dialog>
      <div role="alertdialog"><button id="in-alert"></button></div>
      <div role="menu"><div id="in-menu" role="menuitem"></div></div>
      <div role="listbox"><div id="in-listbox" role="option"></div></div>
      <button id="button"></button><div id="plain"></div>`;
    const at = (id: string) => document.getElementById(id);
    // jsdom has no isContentEditable: the attribute stands in for it
    Object.defineProperty(at("editable")!, "isContentEditable", { value: true });
    for (const id of ["input", "textarea", "select", "editable", "in-dialog", "in-native-dialog", "in-alert", "in-menu", "in-listbox"]) {
      expect(isEditableTarget(at(id)), id).toBe(true);
    }
    for (const id of ["button", "plain"]) expect(isEditableTarget(at(id)), id).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
    expect(isEditableTarget(window)).toBe(false);
  });
});

describe("NARROW_QUERY and useNarrow", () => {
  it("is the width below which AppShell's sidebar and inspector are drawers", () => {
    expect(NARROW_QUERY).toBe("(max-width: 899.98px)");
  });

  it("follows the query", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === NARROW_QUERY,
      addEventListener() {},
      removeEventListener() {},
    }));
    function Probe() {
      return <p>{useNarrow() ? "narrow" : "wide"}</p>;
    }
    render(<Probe />);
    expect(screen.getByText("narrow")).toBeInTheDocument();
  });
});
