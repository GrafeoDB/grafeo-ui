import { StateNote } from "../StateNote.js";
import { NO_PLAN_NOTE } from "../states.js";

/** The query plan as preformatted mono text, or the note that there is none. */
export interface PlanViewProps {
  /** The query plan as text; without one, a note says there is none. */
  plan?: string;
}

export function PlanView({ plan }: PlanViewProps) {
  if (!plan) return <StateNote kind="note" message={NO_PLAN_NOTE} />;
  return (
    <div className="gu-results-scroll">
      <pre className="gu-results-pre">{plan}</pre>
    </div>
  );
}
