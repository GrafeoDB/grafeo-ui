import { useMemo } from "react";
import { Timeline as ViewTimeline, type GraphEdge, type GraphNode, type TimelineProps as ViewTimelineProps } from "kosmeo-view";
import type { QueryResult } from "../result/types.js";

export interface TimelineProps extends Omit<ViewTimelineProps, "nodes" | "edges"> {
  result: QueryResult | null;
}

// shortcut: grafeo-server writes a TIMESTAMP as its Debug text; drop this once it sends { "$timestamp_us" }
const DEBUG_TIMESTAMP = /^Timestamp\((-?\d+)μs\)$/;
const TAGGED_TEXT = ["$date", "$datetime", "$zoned_datetime"];

/**
 * A Grafeo temporal value as the kit's timeline reads dates: the tagged objects of the HTTP server (`$date`, `$datetime`)
 * and the bindings (`$date`, `$zoned_datetime`, `$timestamp_us`) become their ISO 8601 text or a Date; the WASM
 * binding's ISO strings and every other value stay as they are. A tag is an object with that one key, as Grafeo writes it.
 */
export function grafeoTimeValue(value: unknown): unknown {
  if (typeof value === "string") {
    const micros = DEBUG_TIMESTAMP.exec(value)?.[1];
    return micros === undefined ? value : new Date(Number(micros) / 1000);
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
  const keys = Object.keys(value);
  if (keys.length !== 1) return value;
  const inner = (value as Record<string, unknown>)[keys[0]];
  if (TAGGED_TEXT.includes(keys[0]) && typeof inner === "string") return inner;
  if (keys[0] === "$timestamp_us" && (typeof inner === "number" || typeof inner === "bigint")) return new Date(Number(inner) / 1000);
  return value;
}

/** The item with its temporal properties as the timeline reads them; the same object when none needs it. */
function readable<T extends GraphNode | GraphEdge>(item: T): T {
  let properties: Record<string, unknown> | null = null;
  for (const [key, value] of Object.entries(item.properties)) {
    const read = grafeoTimeValue(value);
    if (read !== value) (properties ??= { ...item.properties })[key] = read;
  }
  return properties ? { ...item, properties } : item;
}

/**
 * The kit's timeline over a query result: a histogram of a date property, a range brush and play. Grafeo's temporal
 * values count as dates however the transport sends them, so "auto" picks a DATE or DATETIME property from a result.
 * Pass `onShownChange`'s value to the graph view's `shown`.
 */
export function Timeline({ result, ...timeline }: TimelineProps) {
  const { nodes, edges } = useMemo(
    () => ({ nodes: (result?.nodes ?? []).map(readable), edges: (result?.edges ?? []).map(readable) }),
    [result],
  );
  return <ViewTimeline {...timeline} nodes={nodes} edges={edges} />;
}
