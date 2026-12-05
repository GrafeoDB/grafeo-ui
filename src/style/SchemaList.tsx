import { useLayoutEffect, useMemo } from "react";
import { useCategories } from "../colour/CategoryProvider.js";
import type { Refusal } from "../states.js";
import { SCHEMA_EMPTY_NOTE } from "../states.js";
import { StateNote } from "../StateNote.js";
import { LabelSwatch } from "./LabelSwatch.js";

export interface SchemaEntry {
  name: string;
  count: number;
}

export interface SchemaListProps {
  /** The node labels with their node counts. */
  labels: SchemaEntry[];
  /** The relationship types with their counts. */
  edgeTypes: SchemaEntry[];
  /** The server refused the schema: the refusal shows in place of the lists. */
  refused?: Refusal;
  /**
   * Makes each name a button, named by the label or type, that calls this (such as to query that label's nodes).
   * The swatch still opens the style popover. Without it the names are text.
   */
  onOpen?(entry: SchemaEntry, kind: "label" | "type"): void;
}

/** The entry's name: a button that opens it when the list has `onOpen`, else text. */
function Name({ entry, kind, onOpen }: { entry: SchemaEntry; kind: "label" | "type"; onOpen?: SchemaListProps["onOpen"] }) {
  if (!onOpen) {
    return (
      <span className="gu-schema-name" title={entry.name}>
        {entry.name}
      </span>
    );
  }
  return (
    <button type="button" className="gu-schema-name gu-schema-open" title={entry.name} onClick={() => onOpen(entry, kind)}>
      {entry.name}
    </button>
  );
}

/**
 * The labels and relationship types of a graph, for a sidebar section. Each label row is its colour swatch (the
 * one control: it opens the label's style popover), the name and a mono count; a relationship type has a hairline
 * swatch. With `onOpen` each name is a button too. Labels not yet seen in a result get their colours from these counts.
 */
export function SchemaList({ labels, edgeTypes, refused, onOpen }: SchemaListProps) {
  const { assignCounts } = useCategories();
  // One map per labels array, so the provider recognises the old database's schema after a scope change
  const counts = useMemo(() => new Map(labels.map((l) => [l.name, l.count])), [labels]);
  useLayoutEffect(() => {
    if (!refused && counts.size > 0) assignCounts(counts);
  }, [counts, refused, assignCounts]);

  if (refused) return <StateNote kind={refused} />;
  if (labels.length === 0 && edgeTypes.length === 0) {
    // A status note, as every empty or refused note is, in the sidebar's quiet line
    return (
      <p className="gu-schema-empty" role="status">
        {SCHEMA_EMPTY_NOTE}
      </p>
    );
  }
  return (
    <div className="gu-schema">
      {labels.length > 0 ? (
        <ul className="gu-schema-list" role="list" aria-label="Labels">
          {labels.map((l) => (
            <li className="gu-schema-row" key={l.name}>
              <LabelSwatch category={l.name} />
              <Name entry={l} kind="label" onOpen={onOpen} />
              <span className="gu-schema-count">{l.count.toLocaleString("en")}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {edgeTypes.length > 0 ? (
        <ul className="gu-schema-list" role="list" aria-label="Relationship types">
          {edgeTypes.map((t) => (
            <li className="gu-schema-row" key={t.name}>
              <LabelSwatch category={t.name} kind="edge" />
              <Name entry={t} kind="type" onOpen={onOpen} />
              <span className="gu-schema-count">{t.count.toLocaleString("en")}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
