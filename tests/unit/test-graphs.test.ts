import { describe, expect, it } from "vitest";
import { gnmResult, largeResult } from "../../demo/sample.js";
import type { QueryResult } from "../../src/index.js";

// The shared ladder's vectors from kosmeo's docs/test-graphs.md: both repos lay out the same graphs
const LADDER: [number, number, string, string][] = [
  [1000, 4000, "7a7f965fbf68d05b", "f88ad827966d51da"],
  [3000, 12000, "4ec6cd0e77510208", "7d695617992cfba8"],
  [5000, 20000, "9740dea2284515a7", "705fd5758b97af51"],
  [9001, 36004, "89253b3df025b685", "db46c7ee0fc845d5"],
  [1000, 25000, "1a0177b06faae555", "8f1f62471975379d"],
  [20000, 80000, "c6e1d521741bdf01", "02130cec8026be49"],
];

const index = (id: string) => id.slice(1);

/** FNV-1a 64 over one line per edge, as the spec writes it. */
function edgeHash(result: QueryResult, typed: boolean): string {
  const text = result.edges.map((e) => `${index(e.source)},${index(e.target)}${typed ? `,${e.type}` : ""}\n`).join("");
  let h = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) h = ((h ^ BigInt(byte)) * 0x100000001b3n) & ((1n << 64n) - 1n);
  return h.toString(16).padStart(16, "0");
}

describe("the shared test graphs", () => {
  for (const [nodes, edges, gnm, clustered] of LADDER) {
    it(`${nodes} / ${edges} gives kosmeo's edge lists in both families`, () => {
      expect(edgeHash(gnmResult(nodes, edges), false)).toBe(gnm);
      expect(edgeHash(largeResult(nodes, edges), true)).toBe(clustered);
    });
  }

  it("gnm has exactly the edges asked for, distinct and without loops, starting as the spec's vectors", () => {
    const { nodes, edges } = gnmResult(1000, 4000);
    expect(nodes).toHaveLength(1000);
    expect(edges).toHaveLength(4000);
    expect(new Set(edges.map((e) => [index(e.source), index(e.target)].sort().join("-"))).size).toBe(4000);
    expect(edges.some((e) => e.source === e.target)).toBe(false);
    expect(edges.slice(0, 3).map((e) => `${index(e.source)}-${index(e.target)}`)).toEqual(["435-668", "552-276", "107-639"]);
  });
});
