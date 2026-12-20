// ?part=forms: the form parts in one native form (each named, so a submit lists what it sends), a dialog holding a text
// field and the kit's Select, and the Studio's dialogs rebuilt from the parts. Demo only.
import { useState } from "react";
import {
  Button, Checkbox, CheckboxGroup, Dialog, Field, FieldSet, FileInput, NumberInput, Select, TextInput,
} from "../src/index.js";
import { StudioDialogs } from "./studio-dialogs.js";

const TYPES = [
  { value: "lpg", label: "LPG", detail: "Nodes and relationships with properties." },
  { value: "rdf", label: "RDF", detail: "Triples, queried with SPARQL." },
];
const DATABASES = [
  { value: "movies", label: "movies" },
  { value: "papers", label: "papers", hint: "Read only." },
  { value: "silicon-valley", label: "silicon-valley" },
];
const METRICS = [
  { value: "cosine", label: "Cosine" },
  { value: "euclidean", label: "Euclidean" },
  { value: "dot", label: "Dot product" },
];

export function FormsPart() {
  const [name, setName] = useState("");
  const [type, setType] = useState<string | null>("lpg");
  const [schema, setSchema] = useState<File | null>(null);
  const [memory, setMemory] = useState("512");
  const [wal, setWal] = useState(true);
  const [backward, setBackward] = useState(false);
  const [dbs, setDbs] = useState<string[]>(["movies"]);
  const [sent, setSent] = useState<string | null>(null);
  const [open, setOpen] = useState(new URLSearchParams(location.search).get("dialog") === "1");
  const [metric, setMetric] = useState<string | null>("cosine");
  const [index, setIndex] = useState("embedding_idx");
  const n = Number(memory);
  const memoryError = memory.trim() === "" || !Number.isInteger(n) || n < 256 ? "A whole number of MB, from 256." : undefined;

  return (
    <div className="demo-forms">
      <form
        className="gu-panel-form demo-forms-form"
        aria-label="New database"
        onSubmit={(e) => {
          e.preventDefault();
          const entries = [...new FormData(e.currentTarget)].map(([k, v]) => `${k}=${typeof v === "string" ? v : v.name}`);
          setSent(entries.join("&"));
        }}
      >
        <Field label="Name">
          <TextInput name="name" value={name} onChange={setName} placeholder="movies" autoComplete="off" spellCheck={false} maxLength={64} />
        </Field>
        <Field label="Type">
          <Select options={TYPES} value={type} onChange={setType} />
        </Field>
        <Field label="Schema file" hint="A JSON schema, optional.">
          <FileInput name="schema" value={schema} onChange={setSchema} accept=".json,application/json" />
        </Field>
        <Field label="Memory limit (MB)" error={memoryError}>
          <NumberInput name="memory" value={memory} onChange={setMemory} min={256} step={64} />
        </Field>
        <FieldSet legend="Durability" hint="How commits reach the disk.">
          <Checkbox label="Write-ahead log" name="wal" checked={wal} onChange={setWal} />
          <Checkbox label="Backward edges" hint="Faster reverse traversals, more memory." name="backward" checked={backward} onChange={setBackward} />
        </FieldSet>
        <FieldSet legend="Databases">
          <CheckboxGroup name="databases" options={DATABASES} value={dbs} onChange={setDbs} />
        </FieldSet>
        <div className="gu-panel-actions">
          <Button type="submit" size="sm" variant="primary">
            Create
          </Button>
          <Button type="button" size="sm" onClick={() => setOpen(true)}>
            Open dialog
          </Button>
        </div>
        {sent !== null ? <output aria-label="Sent">{sent || "Nothing"}</output> : null}
      </form>
      <StudioDialogs />
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Vector index"
        footer={
          <Button size="sm" variant="primary" onClick={() => setOpen(false)}>
            Done
          </Button>
        }
      >
        <div className="gu-panel-form">
          <Field label="Index name">
            <TextInput value={index} onChange={setIndex} autoComplete="off" spellCheck={false} />
          </Field>
          <Field label="Metric" hint="How distances are measured.">
            <Select options={METRICS} value={metric} onChange={setMetric} />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
