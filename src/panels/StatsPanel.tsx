import { Button } from "../page/Button.js";
import { StateNote } from "../StateNote.js";
import type { Refusal } from "../states.js";

export interface Stat {
  label: string;
  /** A missing value hides the stat. */
  value?: number | string | null;
  unit?: string;
  /** With a number value, draws a meter of the value against this maximum, such as a storage quota. */
  max?: number;
  /** Stats with the same group sit under one heading, in order of first appearance. */
  group?: string;
}

export interface StatsPanelProps {
  /** `null` while the stats are being read. */
  stats: Stat[] | null;
  refused?: Refusal;
  /** Reading the stats failed: the error shows instead of the stats. */
  error?: string;
  /** Adds a Refresh button. */
  onRefresh?(): void;
}

export const STATS_LOADING_NOTE = "Reading stats…";
export const STATS_EMPTY_NOTE = "No stats to show.";

const withUnit = (value: number | string | null | undefined, unit?: string) =>
  `${typeof value === "number" ? value.toLocaleString("en") : value}${unit ? ` ${unit}` : ""}`;
// A meter's maximum is in the text too, so it is read and not only drawn: "25 MB of 100 MB"
const text = (s: Stat) => withUnit(s.value, s.unit) + (s.max !== undefined && typeof s.value === "number" ? ` of ${withUnit(s.max, s.unit)}` : "");

function List({ items }: { items: Stat[] }) {
  return (
    <dl className="gu-stats">
      {items.map((s) => (
        <div className="gu-stats-row" key={s.label}>
          <dt>{s.label}</dt>
          <dd>
            {text(s)}
            {s.max !== undefined && typeof s.value === "number" ? (
              <meter className="gu-stats-meter" aria-label={s.label} min={0} max={s.max} value={s.value} />
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Database figures as description lists: numbers grouped and in tabular figures, the unit after the value. */
export function StatsPanel({ stats, refused, error, onRefresh }: StatsPanelProps) {
  if (refused) return <StateNote kind={refused} />;
  const known = stats?.filter((s) => s.value !== undefined && s.value !== null) ?? [];
  // Buckets by group, in order of first appearance; stats without a group get no heading
  const groups = new Map<string | undefined, Stat[]>();
  for (const s of known) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
  return (
    <section className="gu-panel" aria-label="Stats">
      {onRefresh ? (
        <div className="gu-panel-actions">
          <Button size="sm" onClick={onRefresh}>
            Refresh
          </Button>
        </div>
      ) : null}
      {error !== undefined ? (
        <StateNote kind="error" message={error} />
      ) : stats === null ? (
        <StateNote kind="note" message={STATS_LOADING_NOTE} />
      ) : known.length === 0 ? (
        <StateNote kind="note" message={STATS_EMPTY_NOTE} />
      ) : (
        [...groups].map(([group, items]) => (
          <div key={group === undefined ? "none" : `group:${group}`}>
            {group !== undefined ? <h4 className="gu-eyebrow">{group}</h4> : null}
            <List items={items} />
          </div>
        ))
      )}
    </section>
  );
}
