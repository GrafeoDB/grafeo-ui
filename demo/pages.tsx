// The studio's four full-page screens from the approved mockup, built from the page primitives with
// sample data shaped like the server's responses. Demo only; the studio wires the real data.
import { useState, type ReactNode } from "react";
import { Button, ConfirmDialog, DataTable, Dialog, Page, PageSection, type DataColumn, type Refusal } from "../src/index.js";
import "./pages.css";

type Db = { name: string; type: string; nodes: number; edges: number; persistent: boolean; mem: string; disk: string | null };
type Backup = { name: string; label: boolean; kind: "full" | "incremental"; created: string; size: string; epoch: number };
type Token = { name: string; role: string; dbs: string[]; created: string; fresh?: boolean };
type Saved = { name: string; lang: string; line: string };

const DBS: Db[] = [
  { name: "default", type: "LPG", nodes: 0, edges: 0, persistent: false, mem: "96.0 KB", disk: null },
  { name: "movies", type: "LPG", nodes: 171, edges: 253, persistent: true, mem: "1.8 MB", disk: "4.6 MB" },
  { name: "silicon-valley", type: "LPG", nodes: 34, edges: 67, persistent: false, mem: "212.0 KB", disk: null },
  { name: "airline-routes", type: "LPG", nodes: 10, edges: 18, persistent: true, mem: "148.0 KB", disk: "392.0 KB" },
  { name: "papers", type: "RDF", nodes: 31, edges: 52, persistent: true, mem: "88.0 KB", disk: "260.0 KB" },
];
const BACKUPS: Backup[] = [
  { name: "pre-import", label: true, kind: "full", created: "2026-11-14 08:40", size: "4.1 MB", epoch: 1240 },
  { name: "#3", label: false, kind: "incremental", created: "2026-11-13 22:00", size: "220.4 KB", epoch: 1198 },
  { name: "#2", label: false, kind: "incremental", created: "2026-11-12 22:00", size: "180.1 KB", epoch: 1102 },
  { name: "weekly", label: true, kind: "full", created: "2026-11-10 22:00", size: "3.9 MB", epoch: 1020 },
];
const TOKENS: Token[] = [
  { name: "backup-job", role: "read-write", dbs: [], created: "2026-11-14 10:02", fresh: true },
  { name: "ci-pipeline", role: "read-write", dbs: ["movies", "silicon-valley"], created: "2026-11-02 10:14" },
  { name: "dashboard-readonly", role: "read-only", dbs: [], created: "2026-10-21 16:03" },
  { name: "analytics-notebook", role: "read-only", dbs: ["papers"], created: "2026-10-08 13:37" },
  { name: "ops-admin", role: "admin", dbs: [], created: "2026-09-30 08:55" },
];
const SAVED: Saved[] = [
  { name: "friends of Richard", lang: "GQL", line: "MATCH (p:Person {name: 'Richard'})-[:KNOWS]->(f) RETURN p, f" },
  { name: "AIs and their builders", lang: "Cypher", line: "MATCH (p:Person)-[r:BUILT|OWNS]->(a:AI) RETURN p.name, type(r), a.name ORDER BY p.name" },
  { name: "films with Keanu Reeves", lang: "GQL", line: "MATCH (p:Person {name: 'Keanu Reeves'})-[:ACTED_IN]->(m:Movie) RETURN m.title, m.released" },
  { name: "two hops from AMS", lang: "Gremlin", line: "g.V().has('code', 'AMS').repeat(out('ROUTE')).times(2).path().limit(25)" },
  { name: "paper authors", lang: "SPARQL", line: "SELECT ?paper ?author WHERE { ?paper dc:creator ?author } LIMIT 50" },
  { name: "count nodes", lang: "GQL", line: "MATCH (n) RETURN count(n)" },
];

const fmt = (n: number) => n.toLocaleString("en-US");

function Chip({ children, tone }: { children: ReactNode; tone?: "strong" | "ram" | "disk" | "none" }) {
  return <span className={tone ? `demo-chip demo-chip-${tone}` : "demo-chip"}>{children}</span>;
}

function Stats({ items }: { items: [string, ReactNode, string?][] }) {
  return (
    <div className="demo-stats">
      {items.map(([label, value, unit]) => (
        <div className="demo-stat" key={label}>
          <span className="demo-stat-label">{label}</span>
          <div className="demo-stat-value">
            {value}
            {unit ? <small>{unit}</small> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

type Ask = { title: string; body: ReactNode; confirmLabel: string; danger?: boolean; confirmText?: string };

/** One ConfirmDialog for every question on the pages. */
function useAsk() {
  const [ask, setAsk] = useState<Ask | null>(null);
  const dialog = (
    <ConfirmDialog
      open={ask !== null}
      title={ask?.title ?? ""}
      body={ask?.body ?? null}
      confirmLabel={ask?.confirmLabel ?? ""}
      danger={ask?.danger}
      confirmText={ask?.confirmText}
      onConfirm={() => setAsk(null)}
      onCancel={() => setAsk(null)}
    />
  );
  return { open: setAsk, dialog };
}

function DatabasesScreen({ refused, onOpen }: { refused?: Refusal; onOpen: (db: Db) => void }) {
  const [creating, setCreating] = useState(false);
  const columns: DataColumn<Db>[] = [
    // Plain text: with onRowClick the name becomes the row's button, which opens the database's screen
    { key: "name", header: "Name" },
    { key: "type", header: "Type", render: (d) => <Chip>{d.type}</Chip> },
    { key: "nodes", header: "Nodes", align: "end", render: (d) => fmt(d.nodes) },
    { key: "edges", header: "Edges", align: "end", render: (d) => fmt(d.edges) },
    { key: "storage", header: "Storage", render: (d) => (d.persistent ? "Persistent" : "In memory") },
    { key: "mem", header: "Memory", align: "end" },
    {
      key: "disk", header: "Disk", align: "end",
      render: (d) => d.disk ?? <span className="demo-muted" title="In-memory databases keep nothing on disk">none</span>,
    },
  ];
  return (
    <Page
      title="Databases"
      meta={refused ? "localhost:7474" : "5 databases on localhost:7474"}
      actions={
        <Button
          variant="primary"
          disabled={!!refused}
          title={refused ? "The server refused the database list, so a new database can't be made from here." : undefined}
          onClick={() => setCreating(true)}
        >
          New database
        </Button>
      }
    >
      {refused ? null : (
        <div className="demo-stats-wide">
          <Stats items={[["Databases", "5"], ["Nodes", "246"], ["Edges", "390"], ["Memory", "2.3", "MB"], ["Sessions", "2"], ["Server", "0.6.2", "persistent"]]} />
        </div>
      )}
      <DataTable
        label="Databases"
        columns={columns}
        rows={DBS}
        rowKey={(d) => d.name}
        onRowClick={onOpen}
        empty="No databases yet. New database creates one."
        refused={refused}
      />
      <Dialog
        open={creating}
        onClose={() => setCreating(false)}
        title="New database"
        footer={
          <>
            <Button onClick={() => setCreating(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => setCreating(false)}>Create database</Button>
          </>
        }
      >
        <div className="gu-field">
          <label htmlFor="demo-db-name">Name</label>
          <input id="demo-db-name" className="gu-input" placeholder="my-graph" />
        </div>
      </Dialog>
    </Page>
  );
}

/** One database's screen; the demo's backups, tiers and stats other than the counts are movies' for every database. */
function DetailsScreen({ db = DBS[1] }: { db?: Db }) {
  const ask = useAsk();
  const [epoch, setEpoch] = useState(1240);
  const backupColumns: DataColumn<Backup>[] = [
    { key: "name", header: "Name", render: (b) => <span className={b.label ? "demo-strong" : "demo-seq"} title={`${db.name}_${b.epoch}.grafeo`}>{b.name}</span> },
    { key: "kind", header: "Kind", render: (b) => <Chip>{b.kind}</Chip> },
    { key: "created", header: "Created", align: "end" },
    { key: "size", header: "Size", align: "end" },
    { key: "epoch", header: "Epoch", align: "end", render: (b) => fmt(b.epoch) },
    {
      key: "actions", header: "",
      render: (b) => (
        <span className="demo-row-actions">
          <Button variant="ghost" size="sm">Download</Button>
          <Button
            variant="ghost" size="sm" disabled={b.kind !== "full"}
            title={b.kind === "full" ? undefined : "An incremental backup restores through a point in time"}
            onClick={() => ask.open({
              title: `Restore from ${b.name}`, confirmLabel: "Restore", danger: true,
              body: `Replaces the data in ${db.name} with this snapshot. A safety backup is taken first.`,
            })}
          >
            Restore
          </Button>
          <Button
            variant="ghost" size="sm"
            onClick={() => ask.open({
              title: `Delete backup ${b.name}?`, confirmLabel: "Delete backup", danger: true,
              body: "Removes the file from the server. Restoring to a point in time can no longer use it.",
            })}
          >
            Delete
          </Button>
        </span>
      ),
    },
  ];
  const tiers: [string, "ram" | "disk" | "none"][] = [
    ["LpgStore", "ram"], ["PropertyIndex", "ram"], ["TextIndex", "disk"], ["VectorStore", "none"], ["Catalog", "ram"],
  ];
  const tierName = { ram: "In RAM", disk: "On disk", none: "Not loaded" };
  return (
    <Page
      breadcrumb={<><span className="demo-link">Databases</span><span>/</span><span>{db.name}</span></>}
      title={<>{db.name} <Chip>{db.type}</Chip><Chip>{db.persistent ? "Persistent" : "In memory"}</Chip></>}
      meta="Memory limit 512 MB · WAL on, batch durability · backward edges on"
    >
      <PageSection title="Overview" description="Counts and sizes as the engine reports them now.">
        <Stats items={[["Nodes", fmt(db.nodes)], ["Edges", fmt(db.edges)], ["Labels", "2"], ["Edge types", "6"], ["Property keys", "9"], ["Indexes", "2"]]} />
        <Stats items={[["Memory", "1.8", "MB"], ["Disk", "4.6", "MB"], ["WAL size", "312.0", "KB"], ["WAL pending", "48", "records"], ["Epoch", "1,284"], ["Last checkpoint", <span className="demo-stat-date" key="d">2026-11-14 09:12</span>]]} />
      </PageSection>
      <PageSection
        title="Storage tiers"
        description="Where each section of the store lives. A section spills to disk when memory runs past the limit."
        action={<Button size="sm" title="Bring spilled sections back into RAM, up to the server's memory target">Reload spilled sections</Button>}
      >
        <div className="demo-narrow">
          <DataTable
            label="Storage tiers"
            columns={[
              { key: "section", header: "Section", render: ([s]: [string, string]) => <span className="gu-mono">{s}</span> },
              { key: "tier", header: "Tier", render: ([, t]: [string, "ram" | "disk" | "none"]) => <Chip tone={t}>{tierName[t]}</Chip> },
            ]}
            rows={tiers}
            rowKey={([s]) => s}
          />
        </div>
      </PageSection>
      <PageSection
        title="Backups"
        description={`Snapshots of ${db.name} on the server. The database stays available while one is taken.`}
        action={<Button size="sm">Back up now</Button>}
      >
        <DataTable label="Backups" columns={backupColumns} rows={BACKUPS} rowKey={(b) => b.name} empty={`No backups of ${db.name} yet. Back up now makes the first one.`} />
      </PageSection>
      <PageSection title="Restore to a point in time" description={`Replays the backup chain up to an epoch. The current state of ${db.name} is replaced.`}>
        <div className="gu-field">
          <label htmlFor="demo-epoch">Epoch</label>
          <div className="demo-field-row">
            <input id="demo-epoch" className="gu-input demo-epoch" type="number" min={0} max={1240} value={epoch} onChange={(e) => setEpoch(Number(e.target.value))} />
            <Button
              onClick={() => ask.open({
                title: `Restore ${db.name} to epoch ${fmt(epoch)}?`, confirmLabel: "Restore", danger: true,
                body: `Replays the backups up to this epoch and swaps the result in. Changes to ${db.name} after it are lost.`,
              })}
            >
              Restore to epoch {fmt(epoch)}
            </Button>
          </div>
          <span className="demo-hint">Backups reach epoch <span className="demo-num">1,240</span>; the database is at <span className="demo-num">1,284</span>. Later changes are in no backup yet.</span>
          <div className="demo-picks">
            {[...BACKUPS].reverse().map((b) => (
              <button type="button" key={b.name} className={b.epoch === epoch ? "demo-pick demo-pick-on" : "demo-pick"} onClick={() => setEpoch(b.epoch)}>
                <b>{b.name}</b>{b.kind} · e{fmt(b.epoch)}
              </button>
            ))}
          </div>
        </div>
      </PageSection>
      <PageSection title="Danger zone" tone="danger">
        <div className="demo-danger-row">
          <p><strong>Delete database.</strong> <span className="demo-muted">Deletes {db.name} and every node, edge and index in it. Backups stay on the server. This can't be undone.</span></p>
          <Button
            variant="danger"
            onClick={() => ask.open({
              title: `Delete ${db.name}?`, confirmLabel: "Delete database", danger: true, confirmText: db.name,
              body: <>This deletes <strong>{db.name}</strong> with its <strong>{fmt(db.nodes)}</strong> nodes and <strong>{fmt(db.edges)}</strong> edges. Backups stay on the server. It can't be undone.</>,
            })}
          >
            Delete database
          </Button>
        </div>
      </PageSection>
      {ask.dialog}
    </Page>
  );
}

function TokensScreen() {
  const ask = useAsk();
  const [revealed, setRevealed] = useState(true);
  const columns: DataColumn<Token>[] = [
    { key: "name", header: "Name", render: (t) => <span className="demo-strong">{t.name}</span> },
    { key: "role", header: "Role", render: (t) => <Chip tone={t.role === "admin" ? "strong" : undefined}>{t.role}</Chip> },
    { key: "dbs", header: "Databases", render: (t) => (t.dbs.length ? <span className="gu-mono">{t.dbs.join(", ")}</span> : <span className="demo-muted">all databases</span>) },
    { key: "created", header: "Created", align: "end" },
    {
      key: "actions", header: "",
      render: (t) => (
        <span className="demo-row-actions">
          <Button
            variant="ghost" size="sm"
            onClick={() => ask.open({
              title: `Revoke ${t.name}?`, confirmLabel: "Revoke token", danger: true,
              body: "Requests with this token fail from now on. A new token is needed to restore access.",
            })}
          >
            Revoke
          </Button>
        </span>
      ),
    },
  ];
  return (
    <Page
      title="API tokens"
      meta="Bearer tokens for the HTTP API. A token's role and databases limit what it can do."
      actions={<Button variant="primary">New token</Button>}
    >
      {revealed ? (
        <div className="demo-reveal">
          <div className="demo-reveal-head">
            <strong>backup-job</strong><Chip>read-write</Chip><Chip>all databases</Chip>
            <span className="demo-spacer" />
            <Button variant="ghost" size="sm" onClick={() => setRevealed(false)}>Done</Button>
          </div>
          <p>Copy the token now. It is shown only this once.</p>
          <div className="demo-secret"><code>grafeo_****</code><Button>Copy</Button></div>
          <p className="demo-usage">Send it in a header: <code>Authorization: Bearer &lt;token&gt;</code></p>
        </div>
      ) : null}
      <div className="demo-after-reveal">
        <DataTable label="API tokens" columns={columns} rows={TOKENS} rowKey={(t) => t.name} isMarked={(t) => revealed && !!t.fresh} empty="No tokens yet. New token creates one and shows it once." />
      </div>
      {ask.dialog}
    </Page>
  );
}

function SavedScreen() {
  const columns: DataColumn<Saved>[] = [
    { key: "name", header: "Name", render: (q) => <span className="demo-strong demo-qname" title={q.name}>{q.name}</span> },
    { key: "lang", header: "Language", render: (q) => <Chip>{q.lang}</Chip> },
    { key: "line", header: "First line", render: (q) => <span className="demo-qline" title={q.line}>{q.line}</span> },
    {
      key: "actions", header: "",
      render: () => (
        <span className="demo-row-actions">
          <Button size="sm">Open</Button>
          <Button variant="ghost" size="sm">Remove</Button>
        </span>
      ),
    },
  ];
  return (
    <Page title="Saved queries" meta="6 queries, kept in this browser. Save in the query toolbar adds one.">
      <div className="demo-saved">
        <DataTable label="Saved queries" columns={columns} rows={SAVED} rowKey={(q) => q.name} empty="No saved queries yet. Save in the query toolbar adds the current query here." />
      </div>
    </Page>
  );
}

export type PagesScreen = "databases" | "details" | "tokens" | "saved";

/** `screen` shows one screen; without it the four stand one under the other. */
export function PagesPart({ screen, refused }: { screen?: PagesScreen; refused?: Refusal }) {
  const [shown, setShown] = useState<PagesScreen | undefined>(screen);
  const [opened, setOpened] = useState<Db | undefined>(undefined);
  // How often a database was opened, for the e2e: a click opens it once
  const [opens, setOpens] = useState(0);
  const all: PagesScreen[] = shown ? [shown] : ["databases", "details", "tokens", "saved"];
  return (
    <div className={shown ? "demo-pages demo-pages-one" : "demo-pages"} data-opens={opens}>
      {all.map((s) => (
        <div className="demo-pages-screen" key={s} data-screen={s}>
          {s === "databases" ? <DatabasesScreen refused={refused} onOpen={(db) => { setOpened(db); setOpens((n) => n + 1); setShown("details"); }} />
            : s === "details" ? <DetailsScreen db={opened} />
            : s === "tokens" ? <TokensScreen />
            : <SavedScreen />}
        </div>
      ))}
    </div>
  );
}
