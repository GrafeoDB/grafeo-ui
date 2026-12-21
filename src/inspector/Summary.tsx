import { useMemo } from "react";
import type { HideChoice } from "kosmeo-view";
import { categoryOf as firstLabel, OTHER_LABEL, useOptionalCategories } from "kosmeo-view/parts";
import type { QueryResult, ResultNode } from "../result/types.js";
import { selectedText } from "../states.js";
import { LabelChip } from "./LabelChip.js";
import { summarize, type SelectionIds } from "./selection-summary.js";

const asList = (types: string | string[] | undefined) => (types === undefined ? [] : Array.isArray(types) ? types : [types]);
// As the values are, every digit kept (a bigint sum past 2^53 too)
const figure = (n: number | bigint) => String(n);

/** A multi-selection summed up: nodes by label, relationships by type within, out and into it, and its numbers. */
export function Summary({
  result, selection, hiddenCategories, hide, level,
}: {
  result: QueryResult;
  selection: SelectionIds;
  hiddenCategories?: (string | null)[];
  hide?: HideChoice | null;
  level: 2 | 3 | 4 | 5;
}) {
  const categories = useOptionalCategories();
  const summary = useMemo(() => {
    const hidden = new Set(hiddenCategories);
    const categoryOf = categories?.categoryOf ?? firstLabel;
    // The Other bucket also holds a category past the colour slots, as the views draw it (the kit's inOtherBucket)
    const inOther = (c: string | null) => c === null || (categories !== null && categories.registry.slot(c) === null && categories.styles[c]?.slot !== "other");
    const lowered = typeof hide === "object" && hide !== null ? hide : {};
    const loweredNodes = new Set(asList(lowered.node));
    const loweredEdges = new Set(asList(lowered.edge));
    const isHidden = (n: ResultNode) => {
      const c = categoryOf(n);
      return (c !== null && hidden.has(c)) || (hidden.has(null) && inOther(c)) || n.labels.some((l) => loweredNodes.has(l));
    };
    return summarize(result, selection, { hidden: isHidden, lowered: (type) => loweredEdges.has(type) });
  }, [result, selection, hiddenCategories, hide, categories]);
  const Name = `h${level}` as const;
  const Section = `h${Math.min(level + 1, 6)}` as "h3";
  return (
    <div className="gu-summary">
      <Name className="gu-inspector-name">{selectedText(selection.nodes.length)}</Name>
      <Section className="gu-eyebrow">Labels</Section>
      <ul className="gu-summary-labels" aria-label="Nodes by label">
        {summary.labels.map(({ label, count }) => (
          <li key={label ?? ""} className="gu-summary-label">
            {label === null ? <span className="gu-label-chip gu-summary-other">{OTHER_LABEL}</span> : <LabelChip label={label} interactive={false} />}
            <span className="gu-summary-count">{count.toLocaleString("en")}</span>
          </li>
        ))}
      </ul>
      {summary.types.length > 0 ? (
        <>
          <Section className="gu-eyebrow">Relationships</Section>
          <table className="gu-summary-table" aria-label="Relationships by type">
            <thead>
              <tr>
                <th scope="col">Type</th>
                <th scope="col">Within</th>
                <th scope="col">Out</th>
                <th scope="col">In</th>
              </tr>
            </thead>
            <tbody>
              {summary.types.map((t) => (
                <tr key={t.type}>
                  <th scope="row" title={t.type}>
                    {t.type}
                  </th>
                  <td>{figure(t.within)}</td>
                  <td>{figure(t.out)}</td>
                  <td>{figure(t.into)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {summary.numbers.length > 0 ? (
        <>
          <Section className="gu-eyebrow">Numbers</Section>
          <table className="gu-summary-table" aria-label="Numeric properties">
            <thead>
              <tr>
                <th scope="col">Property</th>
                <th scope="col">Count</th>
                <th scope="col">Sum</th>
                <th scope="col">Min</th>
                <th scope="col">Max</th>
              </tr>
            </thead>
            <tbody>
              {summary.numbers.map((n) => (
                <tr key={n.key}>
                  <th scope="row" title={n.key}>
                    {n.key}
                    {n.skipped > 0 ? <span className="gu-summary-skipped">{n.skipped.toLocaleString("en")} not numbers</span> : null}
                  </th>
                  <td>{figure(n.count)}</td>
                  <td>{figure(n.sum)}</td>
                  <td>{figure(n.min)}</td>
                  <td>{figure(n.max)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </div>
  );
}
