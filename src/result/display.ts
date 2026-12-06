import type { ResultEdge, ResultNode } from "./types.js";

const NAME_KEYS = ["name", "title", "label"];

/**
 * The first non-empty string among the name, title and label properties, else the id: for an http(s) IRI, its local
 * name (its fragment, else its path's last segment, never its query), the whole IRI when that is empty.
 */
export function displayName(node: ResultNode): string {
  for (const key of NAME_KEYS) {
    const v = node.properties[key];
    if (typeof v === "string" && v.trim() !== "") return v;
  }
  // Scheme and host, then the path, the query and the fragment; kept as written, where URL would percent-encode them
  const iri = /^https?:\/\/[^/?#]*([^?#]*)(?:\?[^#]*)?(?:#(.*))?$/i.exec(node.id);
  if (!iri) return node.id;
  const [, path, fragment] = iri;
  const local = fragment || path.slice(path.lastIndexOf("/") + 1);
  return local === "" ? node.id : local;
}

/**
 * A relationship as it is read out: its type and both ends, "WORKS_AT, Richard Hendricks to Pied Piper". An end
 * `nodeOf` does not find is named by its id, and a relationship without a type is "Relationship".
 */
export function relationshipName(edge: ResultEdge, nodeOf: (id: string) => ResultNode | undefined): string {
  const end = (id: string) => {
    const node = nodeOf(id);
    return node ? displayName(node) : id;
  };
  return `${edge.type || "Relationship"}, ${end(edge.source)} to ${end(edge.target)}`;
}

/** What puts a node in a category: a category name, or null for uncategorised (the "Other" category). */
export type CategoryOf = (node: ResultNode) => string | null;

/** The node's first label, or null when it has none (the "Other" category). The default `CategoryOf`. */
export function categoryOf(node: ResultNode): string | null {
  return node.labels[0] ?? null;
}
