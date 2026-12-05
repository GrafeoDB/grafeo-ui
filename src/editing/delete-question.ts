import type { GraphTarget } from "../graph/interaction.js";
import { displayName } from "../result/display.js";
import type { QueryResult } from "../result/types.js";

/**
 * The confirmation's title and body for deleting a node or an edge of `result`: a node by its name, with how many
 * relationships go with it; an edge by its type and the names at its ends.
 */
export function deleteQuestion(target: Exclude<GraphTarget, { kind: "stage" }>, result: QueryResult): { title: string; body: string } {
  const nameOf = (id: string) => {
    const node = result.nodes.find((n) => n.id === id);
    return node ? displayName(node) : id;
  };
  if (target.kind === "node") {
    const degree = result.edges.filter((e) => e.source === target.id || e.target === target.id).length;
    const name = nameOf(target.id);
    return {
      title: `Delete ${name}?`,
      body: degree > 0 ? `${name} and its ${degree} relationship${degree === 1 ? "" : "s"} go from the database.` : `${name} goes from the database.`,
    };
  }
  const edge = result.edges.find((e) => e.id === target.id);
  return {
    title: `Delete this ${edge?.type || "relationship"}?`,
    body: edge ? `The relationship from ${nameOf(edge.source)} to ${nameOf(edge.target)} goes from the database.` : "The relationship goes from the database.",
  };
}
