import { useEffect, useState } from "react";
import { Button } from "../page/Button.js";

export interface TransactionLogItem {
  /** Epoch milliseconds. */
  at: number;
  statement: string;
  ok: boolean;
}

export interface TransactionPanelProps {
  state: "idle" | "open";
  log: TransactionLogItem[];
  onBegin(): void;
  onCommit(): void;
  onRollback(): void;
  /** When the transaction began (epoch milliseconds): while open, the panel counts the seconds since. */
  openedAt?: number;
  /** Adds Clear log under a log that has items. */
  onClearLog?(): void;
  /** A request is running: every button is disabled. */
  busy?: boolean;
}

const clock = (at: number) => new Date(at).toLocaleTimeString("en-GB", { hour12: false });

/** Begin, Commit and Roll back for the open transaction, and the statements it has run, newest first. */
export function TransactionPanel({ state, log, onBegin, onCommit, onRollback, busy, openedAt, onClearLog }: TransactionPanelProps) {
  const open = state === "open";
  // The host appends in order, so reversed first a stable sort keeps entries of the same millisecond newest first too
  const newest = [...log].reverse().sort((a, b) => b.at - a.at);
  const [now, setNow] = useState(() => Date.now());
  const counting = open && openedAt !== undefined;
  useEffect(() => {
    if (!counting) return;
    // Catches up when the transaction opens after the panel was shown
    queueMicrotask(() => setNow(Date.now()));
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [counting]);
  return (
    <section className="gu-panel" aria-label="Transaction">
      <p className="gu-panel-state">{open ? "A transaction is open." : "No transaction is open."}</p>
      {counting ? <p className="gu-panel-state gu-tx-elapsed">Open for {Math.max(0, Math.floor((now - openedAt) / 1000))} s</p> : null}
      <div className="gu-panel-actions">
        <Button size="sm" variant="primary" disabled={busy || open} onClick={onBegin}>
          Begin
        </Button>
        {open ? (
          <>
            <Button size="sm" disabled={busy} onClick={onCommit}>
              Commit
            </Button>
            <Button size="sm" disabled={busy} onClick={onRollback}>
              Roll back
            </Button>
          </>
        ) : null}
      </div>
      <h4 className="gu-eyebrow">Log</h4>
      {newest.length === 0 ? (
        <p className="gu-panel-empty">No statements yet.</p>
      ) : (
        <ol className="gu-tx-log" role="list" aria-label="Transaction log">
          {newest.map((item, i) => (
            <li key={`${item.at}-${i}`} className="gu-tx-item" data-ok={item.ok}>
              <time className="gu-tx-time" dateTime={new Date(item.at).toISOString()}>
                {clock(item.at)}
              </time>
              {item.ok ? null : <span className="gu-tx-failed">failed</span>}
              <code className="gu-tx-statement">{item.statement}</code>
            </li>
          ))}
        </ol>
      )}
      {onClearLog && newest.length > 0 ? (
        <div className="gu-panel-actions">
          <Button size="sm" variant="ghost" disabled={busy} onClick={onClearLog}>
            Clear log
          </Button>
        </div>
      ) : null}
    </section>
  );
}
