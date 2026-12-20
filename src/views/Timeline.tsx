import { useMemo } from "react";
import { Timeline as ViewTimeline, type GraphEdge, type GraphNode, type TimelineProps as ViewTimelineProps } from "kosmeo-view";
import { grafeoTimeValue } from "../result/temporal.js";
import type { QueryResult } from "../result/types.js";

export interface TimelineProps extends Omit<ViewTimelineProps, "nodes" | "edges"> {
  result: QueryResult | null;
}

// Moved beside the result parts, so the table and the inspector read temporals without the views
export { grafeoTimeValue } from "../result/temporal.js";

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
