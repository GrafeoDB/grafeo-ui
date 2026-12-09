import { describe, expect, it } from "vitest";
import { applyStyles, buildGraph, CategoryRegistry, countBy } from "../../src/index.js";
import { readFileSync } from "node:fs";
import path from "node:path";
import { computeLayout, HASH_LINE, inputsHash, measureLayout, measurePhone } from "../../scripts/sample-layout.ts";
import {
  SAMPLE_VIEW, sampleEdgeTone, sampleGraph, sampleMatch, samplePositions, sampleQueries, sampleResult, sampleStyles, toInserts,
} from "../../src/sample/index.js";

describe("the sample graph", () => {
  it("has 34 nodes with unique keys and 67 relationships between known keys", () => {
    expect(sampleGraph.nodes).toHaveLength(34);
    const keys = new Set(sampleGraph.nodes.map((n) => n.key));
    expect(keys.size).toBe(34);
    expect(sampleGraph.edges).toHaveLength(67);
    for (const e of sampleGraph.edges) {
      expect(keys.has(e.source), e.source).toBe(true);
      expect(keys.has(e.target), e.target).toBe(true);
    }
    const count = (label: string) => sampleGraph.nodes.filter((n) => n.label === label).length;
    expect([count("Person"), count("Company"), count("City"), count("AI")]).toEqual([18, 6, 6, 4]);
  });

  it("toInserts creates every node and relationship once", () => {
    const statements = toInserts();
    const nodes = statements.filter((s) => /^INSERT \(:/.test(s));
    expect(nodes).toHaveLength(34);
    expect(statements.filter((s) => /^MATCH /.test(s))).toHaveLength(67);
    for (const n of sampleGraph.nodes) expect(nodes.filter((s) => s.includes(`key: '${n.key}'`))).toHaveLength(1);
    // A quote in a name is escaped
    expect(nodes.find((s) => s.includes("jian-yangs-fridge"))).toContain("name: 'Jian-Yang\\'s fridge'");
  });

  it("every key has a position inside the view box, room kept for captions on the right, from the generator as it is", () => {
    const { positions, viewBox } = samplePositions;
    expect(viewBox).toEqual({ x: 0, y: 0, width: 620, height: 400 });
    expect(Object.keys(positions).sort()).toEqual(sampleGraph.nodes.map((n) => n.key).sort());
    for (const [key, at] of Object.entries(positions)) {
      expect(at.x, key).toBeGreaterThanOrEqual(0);
      expect(at.x, key).toBeLessThanOrEqual(SAMPLE_VIEW.width - SAMPLE_VIEW.padRight);
      expect(at.y, key).toBeGreaterThanOrEqual(0);
      expect(at.y, key).toBeLessThanOrEqual(SAMPLE_VIEW.height);
    }
    // The positions are the generator's for this graph and view: its hash covers them and every input (the generator
    // itself is too slow to run here). Run `node scripts/sample-layout.ts` after a change to the graph
    const file = readFileSync(path.resolve(import.meta.dirname, "../../src/sample/positions.ts"), "utf8").replace(/\r\n/g, "\n");
    const stamped = HASH_LINE.exec(file);
    expect(stamped, "positions.ts has no inputs hash: run node scripts/sample-layout.ts").not.toBeNull();
    expect(inputsHash(file.slice(stamped![0].length)), "the sample's inputs changed: run node scripts/sample-layout.ts").toBe(stamped![1]);
  });

  it("the generator lays an empty graph out as no places", async () => {
    expect(await computeLayout({ nodes: [], edges: [] })).toEqual({});
  });

  it("the generator places a single node inside the view box, where its extent is zero", async () => {
    const at = await computeLayout({ nodes: [{ key: "solo", label: "Person", name: "Solo" }], edges: [] });
    expect(at.solo.x).toBeGreaterThanOrEqual(SAMPLE_VIEW.pad);
    expect(at.solo.x).toBeLessThanOrEqual(SAMPLE_VIEW.width - SAMPLE_VIEW.padRight);
    expect(at.solo.y).toBeGreaterThanOrEqual(SAMPLE_VIEW.pad);
    expect(at.solo.y).toBeLessThanOrEqual(SAMPLE_VIEW.height - SAMPLE_VIEW.pad);
  });

  it("the places keep the graph readable: no captions on top of each other, nodes apart, few crossings, short lines", () => {
    const m = measureLayout(sampleGraph, samplePositions.positions);
    expect(m.clashes).toBe(0);
    expect(m.close).toBe(0);
    expect(m.overlap).toBeLessThanOrEqual(1);
    expect(m.crossings).toBeLessThanOrEqual(30);
    expect(m.hidden).toBeLessThanOrEqual(5);
    expect(m.length).toBeLessThan(7000);
  });

  it("the places fill the view box, so the home page's panel has no empty band", () => {
    const at = Object.values(samplePositions.positions);
    const { width, height, pad, padRight } = SAMPLE_VIEW;
    expect(Math.min(...at.map((p) => p.x))).toBe(pad);
    expect(Math.max(...at.map((p) => p.x))).toBe(width - padRight);
    expect(Math.min(...at.map((p) => p.y))).toBe(pad);
    expect(Math.max(...at.map((p) => p.y))).toBe(height - pad);
  });

  it("on a phone no captions are on top of each other and none runs past the view box", () => {
    const phone = measurePhone(sampleGraph, samplePositions.positions);
    expect(phone.clashes).toBe(0);
    expect(phone.past).toBe(0);
  });

  it("measurePhone counts a caption past the view box's edge", () => {
    const at = { ...samplePositions.positions, "mountain-view": { x: SAMPLE_VIEW.width - SAMPLE_VIEW.padRight, y: 200 } };
    expect(measurePhone(sampleGraph, at).past).toBeGreaterThanOrEqual(1);
  });

  it("the styles give the four labels the first four data colours, the home page's shapes and radii", () => {
    expect(sampleStyles).toEqual({
      Person: { slot: 0, shape: "circle", size: 6 },
      Company: { slot: 1, shape: "circle", size: 8 },
      City: { slot: 2, shape: "square", size: 8 },
      AI: { slot: 3, shape: "diamond", size: 7 },
    });
  });

  it("KNOWS is drawn in the stronger tone and every other type in the input grey", () => {
    expect([...new Set(sampleGraph.edges.map((e) => e.type))].map((t) => [t, sampleEdgeTone(t)])).toEqual([
      ["KNOWS", "edge-strong"], ["WORKS_AT", "input"], ["LIVES_IN", "input"], ["BASED_IN", "input"], ["BUILT", "input"], ["OWNS", "input"],
    ]);
  });

  it("the five queries each return _keys", () => {
    expect(sampleQueries.map((q) => q.label)).toEqual(["Who Richard knows", "Friends of friends", "Who works at Pied Piper", "Shortest path", "People per city"]);
    for (const q of sampleQueries) expect(q.query, q.id).toContain("_keys");
  });

  it("the KNOWS queries follow KNOWS either way, as the graph draws two people joined", () => {
    const query = (id: string) => sampleQueries.find((q) => q.id === id)!.query;
    for (const id of ["knows", "fof", "path"]) expect(query(id), id).not.toMatch(/KNOWS\]->|<-\[:KNOWS/);
    // A friend of a friend is someone not known already
    expect(query("fof")).toContain("NOT EXISTS { MATCH (a)-[:KNOWS]-(fof) }");
  });

  it("sampleMatch turns _keys and _path columns into nodes and the edges along the path, both ways", () => {
    // "Who Richard knows", as the engine returns it
    const knows = sampleMatch(["name", "_keys", "_path"], [
      ["Big Head", ["richard", "big-head"], ["richard", "big-head"]],
      ["Jared", ["richard", "jared"], ["richard", "jared"]],
    ]);
    expect(new Set(knows.nodes)).toEqual(new Set(["richard", "big-head", "jared"]));
    expect(new Set(knows.edges)).toEqual(new Set(["richard>big-head", "big-head>richard", "richard>jared", "jared>richard"]));
    // Every one of those edges the sample has is lit: richard>big-head and richard>jared
    const ids = new Set(sampleResult().edges.map((e) => e.id));
    expect(knows.edges.filter((e) => ids.has(e)).sort()).toEqual(["richard>big-head", "richard>jared"]);
    // "People per city": a list of keys, and a single one in a further _keys column; no path, no edges
    const perCity = sampleMatch(["city", "people", "_keys", "_keys_city"], [["Palo Alto", 2, ["richard", "gilfoyle"], "palo-alto"]]);
    expect(new Set(perCity.nodes)).toEqual(new Set(["richard", "gilfoyle", "palo-alto"]));
    expect(perCity.edges).toEqual([]);
    expect(sampleMatch(["name"], [])).toEqual({ nodes: [], edges: [] });
  });

  it("sampleResult is the whole sample for GraphView: ids are keys, each node at its position, edges named source>target", () => {
    const result = sampleResult();
    expect(result.nodes).toHaveLength(34);
    expect(result.nodes.find((n) => n.id === "richard")).toMatchObject({ labels: ["Person"], properties: { name: "Richard" }, position: samplePositions.positions.richard });
    expect(result.edges.find((e) => e.id === "richard>big-head")).toMatchObject({ type: "KNOWS", source: "richard", target: "big-head" });
    expect(new Set(result.edges.map((e) => e.id)).size).toBe(67);
    // Every node and relationship makes it into the graph, drawn with the sample's styles
    const graph = buildGraph(result);
    expect([graph.order, graph.size]).toEqual([34, 67]);
    const registry = new CategoryRegistry();
    registry.assign(countBy(graph.nodes(), (id) => graph.getNodeAttribute(id, "category") ?? undefined));
    applyStyles(graph, result, sampleStyles);
    expect(["richard", "palo-alto", "anton"].map((id) => graph.getNodeAttribute(id, "shape"))).toEqual(["circle", "square", "diamond"]);
  });
});
