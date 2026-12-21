// ?part=forms, below the form: the Studio's New database, New token, Back up and Restore dialogs and its restore-to-epoch
// row, built from package parts only. Each dialog's submit is shown in "Submitted". Demo only.
import { useState } from "react";
import {
  Button, Checkbox, CheckboxGroup, Choice, Dialog, Field, FieldSet, FileInput, Fold, NumberInput, Select, TextInput,
} from "../src/index.js";

const fmt = (n: number) => n.toLocaleString("en");
const TYPES = [
  { value: "Lpg", label: "LPG", detail: "labeled property graph" },
  { value: "Rdf", label: "RDF", detail: "triple store, queried with SPARQL" },
  { value: "JsonSchema", label: "JSON Schema", detail: "LPG with JSON Schema constraints" },
];
const MODES = [
  { value: "InMemory", label: "In memory" },
  { value: "Persistent", label: "Persistent" },
];
const SECTIONS = ["LpgStore", "VectorStore", "TextIndex", "Catalog"];
/** Sections the engine cannot memory-map, so keeping them on disk is not offered. */
const NON_SPILLABLE = new Set(["Catalog", "LpgStore"]);
const tierOptions = (section: string) => [
  { value: "auto", label: "Automatic" },
  { value: "force_ram", label: "Keep in RAM" },
  ...(NON_SPILLABLE.has(section) ? [] : [{ value: "force_disk", label: "Keep on disk" }]),
];
const DURABILITY = [
  { value: "sync", label: "sync", detail: "every commit is on disk before it returns" },
  { value: "batch", label: "batch", detail: "commits are written in groups" },
  { value: "adaptive", label: "adaptive", detail: "batch under load, sync when quiet" },
];
const ROLES = [
  { value: "read-only", label: "read-only", detail: "queries only" },
  { value: "read-write", label: "read-write", detail: "queries and changes" },
  { value: "admin", label: "admin", detail: "everything" },
];
const DATABASES = ["movies", "papers", "silicon-valley"];
const BACKUPS = [
  { name: "pre-import", kind: "full", epoch: 1240 },
  { name: "#3", kind: "incremental", epoch: 1198 },
  { name: "#2", kind: "incremental", epoch: 1102 },
];
const LABEL = /^[A-Za-z0-9_-]*$/;

type Open = "database" | "token" | "backup" | "restore" | null;

export function StudioDialogs() {
  const [open, setOpen] = useState<Open>(null);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [epoch, setEpoch] = useState("1240");
  const done = (what: string) => {
    setSubmitted(what);
    setOpen(null);
  };
  const close = () => setOpen(null);
  const at = Number(epoch);
  const picked = BACKUPS.find((b) => String(b.epoch) === epoch.trim());

  return (
    <section className="demo-studio" aria-label="The Studio's dialogs">
      <h2 className="gu-eyebrow">The Studio's dialogs</h2>
      <div className="gu-panel-actions demo-studio-openers">
        <Button size="sm" onClick={() => setOpen("database")}>New database</Button>
        <Button size="sm" onClick={() => setOpen("token")}>New token</Button>
        <Button size="sm" onClick={() => setOpen("backup")}>Back up</Button>
        <Button size="sm" onClick={() => setOpen("restore")}>Restore</Button>
      </div>
      <div className="gu-panel-form demo-studio-epoch">
        <Field label="Epoch" hint="Backups reach epoch 1,240; the database is at 1,284.">
          <NumberInput value={epoch} onChange={setEpoch} min={0} max={1240} step={1} />
        </Field>
        <Choice
          label="Backups"
          value={picked ? String(picked.epoch) : null}
          options={BACKUPS.map((b) => ({ id: String(b.epoch), name: b.name, detail: `${b.kind} · e${fmt(b.epoch)}` }))}
          onChange={setEpoch}
        />
        <div className="gu-panel-actions">
          <Button size="sm" disabled={!Number.isInteger(at) || at < 0 || at > 1240} onClick={() => setSubmitted(`Restore to epoch ${fmt(at)}`)}>
            Restore to epoch {Number.isInteger(at) ? fmt(at) : "…"}
          </Button>
        </div>
      </div>
      {submitted !== null ? <output aria-label="Submitted">{submitted}</output> : null}
      {open === "database" ? <NewDatabase onClose={close} onDone={done} /> : null}
      {open === "token" ? <NewToken onClose={close} onDone={done} /> : null}
      {open === "backup" ? <BackUp onClose={close} onDone={done} /> : null}
      {open === "restore" ? <Restore onClose={close} onDone={done} /> : null}
    </section>
  );
}

interface DialogDemoProps {
  onClose(): void;
  onDone(what: string): void;
}

function NewDatabase({ onClose, onDone }: DialogDemoProps) {
  const [name, setName] = useState("");
  const [type, setType] = useState("Lpg");
  const [schema, setSchema] = useState<File | null>(null);
  const [storage, setStorage] = useState("Persistent");
  const [memory, setMemory] = useState("512");
  const [tiers, setTiers] = useState<Record<string, string>>({});
  const [wal, setWal] = useState(true);
  const [durability, setDurability] = useState("batch");
  const [backward, setBackward] = useState(true);
  const n = Number(memory);
  const memoryError = memory.trim() !== "" && (!Number.isInteger(n) || n < 256) ? "A whole number of MB, from 256." : undefined;
  const ready = name.trim() !== "" && (type !== "JsonSchema" || schema !== null) && !memoryError;
  return (
    <Dialog
      open
      onClose={onClose}
      title="New database"
      onSubmit={() => ready && onDone(`New database: ${name.trim()}`)}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!ready}>
            Create database
          </Button>
        </>
      }
    >
      <div className="gu-panel-form">
        <Field label="Name">
          <TextInput value={name} onChange={setName} placeholder="my-graph" autoComplete="off" spellCheck={false} />
        </Field>
        <Fold title="More options">
          <div className="gu-panel-form demo-studio-more">
            <FieldSet legend="Graph model">
              <Field label="Type">
                <Select options={TYPES} value={type} onChange={setType} />
              </Field>
              {type === "JsonSchema" ? (
                <Field label="Schema file" hint="This type needs its schema. The database is created with it loaded.">
                  <FileInput value={schema} onChange={setSchema} accept=".json" />
                </Field>
              ) : null}
            </FieldSet>
            <FieldSet legend="Storage">
              <Field label="Mode">
                <Select options={MODES} value={storage} onChange={setStorage} />
              </Field>
              <Field label="Memory limit (MB)" hint="At least 256 MB. 12 GB available on the server." error={memoryError}>
                <NumberInput value={memory} onChange={setMemory} min={256} step={64} />
              </Field>
              {storage === "Persistent" ? (
                <FieldSet legend="Section tiers" hint="Where each section lives; Automatic follows the memory limit.">
                  <div className="demo-studio-tiers">
                    {SECTIONS.map((section) => (
                      <Select
                        key={section}
                        label={<span className="gu-mono">{section}</span>}
                        options={tierOptions(section)}
                        value={tiers[section] ?? "auto"}
                        onChange={(tier) => setTiers({ ...tiers, [section]: tier })}
                      />
                    ))}
                  </div>
                </FieldSet>
              ) : null}
            </FieldSet>
            <FieldSet legend="Durability">
              <Checkbox label="Write-ahead log" checked={wal} onChange={setWal} />
              {wal ? (
                <Field label="Commit durability">
                  <Select options={DURABILITY} value={durability} onChange={setDurability} />
                </Field>
              ) : null}
            </FieldSet>
            <FieldSet legend="Traversal">
              <Checkbox
                label="Backward edges"
                hint="Incoming relationships are found as fast as outgoing ones, for more memory."
                checked={backward}
                onChange={setBackward}
              />
            </FieldSet>
          </div>
        </Fold>
      </div>
    </Dialog>
  );
}

function NewToken({ onClose, onDone }: DialogDemoProps) {
  const [name, setName] = useState("");
  const [role, setRole] = useState("read-only");
  const [dbs, setDbs] = useState<string[]>([]);
  return (
    <Dialog
      open
      onClose={onClose}
      title="New token"
      onSubmit={() => name.trim() !== "" && onDone(`New token: ${name.trim()}, ${role}`)}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={name.trim() === ""}>
            Create token
          </Button>
        </>
      }
    >
      <div className="gu-panel-form">
        <Field label="Name">
          <TextInput value={name} onChange={setName} placeholder="ci-pipeline" autoComplete="off" spellCheck={false} />
        </Field>
        <Field label="Role">
          <Select options={ROLES} value={role} onChange={setRole} />
        </Field>
        <FieldSet legend="Databases" hint="None ticked gives access to all of them.">
          <CheckboxGroup options={DATABASES.map((db) => ({ value: db, label: db }))} value={dbs} onChange={setDbs} />
        </FieldSet>
      </div>
    </Dialog>
  );
}

function BackUp({ onClose, onDone }: DialogDemoProps) {
  const [label, setLabel] = useState("");
  const error = LABEL.test(label) ? undefined : "Letters, digits, - and _ only.";
  return (
    <Dialog
      open
      onClose={onClose}
      title="Back up movies"
      onSubmit={() => !error && onDone(`Back up: ${label || "the next number"}`)}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!!error}>
            Back up now
          </Button>
        </>
      }
    >
      <p className="gu-dialog-text">
        Takes a full snapshot of <strong>movies</strong> at epoch <strong>1,284</strong>.
      </p>
      <Field label="Label (optional)" hint="Letters, digits, - and _, up to 32 characters. Without a label the backup gets the next number." error={error}>
        <TextInput value={label} onChange={setLabel} placeholder="pre-migration" maxLength={32} pattern="[A-Za-z0-9_-]*" autoComplete="off" spellCheck={false} />
      </Field>
    </Dialog>
  );
}

function Restore({ onClose, onDone }: DialogDemoProps) {
  const [target, setTarget] = useState("movies");
  return (
    <Dialog
      open
      onClose={onClose}
      title="Restore from pre-import"
      onSubmit={() => onDone(`Restore into ${target}`)}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger">
            Restore
          </Button>
        </>
      }
    >
      <p className="gu-dialog-text">Replaces the data in the target database with this snapshot. A safety backup of the target is taken first.</p>
      <Field label="Target database">
        <Select options={DATABASES.map((db) => ({ value: db, label: db }))} value={target} onChange={setTarget} />
      </Field>
    </Dialog>
  );
}
