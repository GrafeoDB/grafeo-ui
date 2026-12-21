import type { GraphEdge, GraphNode } from "kosmeo-view/parts";

export type ResultNode = GraphNode;
export type ResultEdge = GraphEdge;

/** A warning as the engine reports it. Parts show `message`, with `code` as secondary text, and never branch on `code`. */
export interface QueryWarning {
  /** A GQLSTATUS code, such as 01X01. */
  code: string;
  /** A category name. */
  kind: string;
  message: string;
  position?: { line: number; column: number };
}

export interface QueryResult {
  columns: string[];
  /** A cell may be a ResultNode, a ResultEdge, or a scalar or JSON value. */
  rows: unknown[][];
  nodes: ResultNode[];
  edges: ResultEdge[];
  timeMs?: number;
  plan?: string;
  warnings?: QueryWarning[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function isResultNode(v: unknown): v is ResultNode {
  return (
    isRecord(v) &&
    typeof v.id === "string" &&
    Array.isArray(v.labels) &&
    v.labels.every((label) => typeof label === "string") &&
    isRecord(v.properties)
  );
}

export function isResultEdge(v: unknown): v is ResultEdge {
  return (
    isRecord(v) &&
    typeof v.id === "string" &&
    typeof v.type === "string" &&
    typeof v.source === "string" &&
    typeof v.target === "string" &&
    isRecord(v.properties)
  );
}
