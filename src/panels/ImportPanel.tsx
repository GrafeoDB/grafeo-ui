import { useState } from "react";
import { Button } from "../page/Button.js";
import { StateNote } from "../StateNote.js";
import { Choice } from "./Choice.js";

/** An option of a format, such as the CSV mode or the label the rows get. */
export interface ImportField {
  id: string;
  name: string;
  kind: "text" | "choice";
  /** The options of a `choice`; the first is the default. */
  choices?: string[];
  /** Shows the field only while another field of the format has this value. */
  when?: { field: string; equals: string };
  /** A `text` field left empty sends this; it shows as the field's placeholder. */
  default?: string;
}

export interface ImportFormat {
  id: string;
  name: string;
  /** What the format takes, shown under the field; for a file format also the file input's `accept` (such as `.csv,.tsv`). */
  accepts: string;
  /** `text`: pasted into a text area; `file`: chosen as a file. */
  input: "text" | "file";
  fields?: ImportField[];
}

export interface ImportInput {
  format: string;
  text?: string;
  file?: File;
  /** The values of the format's shown fields, by field id. */
  fields: Record<string, string>;
}

export interface ImportOutcome {
  ok: boolean;
  message: string;
}

export interface ImportPanelProps {
  formats: ImportFormat[];
  onImport(input: ImportInput): Promise<ImportOutcome>;
  /** What the import is doing now, such as "Executed 3/10 statements"; shown while it runs. */
  progress?: string;
}

const extensionOf = (name: string) => (name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "");
const takes = (format: ImportFormat, ext: string) =>
  ext !== "" && format.accepts.split(",").some((a) => a.trim().toLowerCase() === ext);

/**
 * Import by format: pasted text or a chosen file, the format's options, and what happened in a live region. Until a
 * format is picked, a chosen file switches to the format whose `accepts` takes its extension.
 */
export function ImportPanel({ formats, onImport, progress }: ImportPanelProps) {
  const [id, setId] = useState(formats[0]?.id ?? "");
  // A format the user picked stays: only the first format follows the chosen file
  const [picked, setPicked] = useState(false);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  // A new key gives a file input with nothing chosen, so choosing the same file again fires a change
  const [fileKey, setFileKey] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  const format = formats.find((f) => f.id === id) ?? formats[0];
  if (!format) return <StateNote kind="note" message="No formats to import from." />;
  const ready = format.input === "file" ? file !== null : text.trim() !== "";

  const valueOf = (field: ImportField) => values[`${format.id}.${field.id}`] ?? (field.kind === "choice" ? (field.choices?.[0] ?? "") : "");
  // A field shows while its controlling field shows and has the value; `seen` stops a loop of conditions
  const isShown = (f: ImportField, seen: Set<string> = new Set()): boolean => {
    if (!f.when) return true;
    const other = format.fields?.find((o) => o.id === f.when!.field);
    if (other === undefined || seen.has(f.id)) return false;
    seen.add(f.id);
    return valueOf(other) === f.when.equals && isShown(other, seen);
  };
  const shown = (format.fields ?? []).filter((f) => isShown(f));

  async function run() {
    if (busy || !ready || !format) return;
    setBusy(true);
    setOutcome(null);
    const fields = Object.fromEntries(shown.map((f) => [f.id, f.kind === "text" && valueOf(f).trim() === "" && f.default !== undefined ? f.default : valueOf(f)]));
    let result: ImportOutcome;
    try {
      result = await onImport(
        format.input === "file" ? { format: format.id, file: file!, fields } : { format: format.id, text, fields },
      );
    } catch (error) {
      result = { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
    setBusy(false);
    setOutcome(result);
    // A failure keeps the input, so it can be fixed and sent again
    if (result.ok) {
      setText("");
      setFile(null);
      setFileKey((n) => n + 1);
    }
  }

  function choose(chosen: File | null) {
    setFile(chosen);
    if (!chosen) return;
    // A file that another format takes switches to it, keeping the file
    const ext = extensionOf(chosen.name);
    if (picked || takes(format!, ext)) return;
    const other = formats.find((f) => f.input === "file" && takes(f, ext));
    if (other) setId(other.id);
  }

  return (
    <section className="gu-panel" aria-label="Import">
      <Choice
        label="Format"
        value={format.id}
        options={formats}
        disabled={busy}
        onChange={(next) => {
          setId(next);
          setPicked(true);
          setFile(null);
          setFileKey((n) => n + 1);
          setOutcome(null);
        }}
      />
      {shown.map((f) => (
        <label className="gu-panel-field" key={f.id}>
          <span>{f.name}</span>
          {f.kind === "choice" ? (
            <select
              className="gu-input"
              disabled={busy}
              value={valueOf(f)}
              onChange={(e) => setValues({ ...values, [`${format.id}.${f.id}`]: e.target.value })}
            >
              {f.choices?.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          ) : (
            <input
              className="gu-input"
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
              placeholder={f.default}
              value={valueOf(f)}
              onChange={(e) => setValues({ ...values, [`${format.id}.${f.id}`]: e.target.value })}
            />
          )}
        </label>
      ))}
      {format.input === "file" ? (
        <input
          key={fileKey}
          className="gu-input gu-panel-file"
          type="file"
          aria-label="File to import"
          accept={format.accepts}
          disabled={busy}
          onChange={(e) => choose(e.target.files?.[0] ?? null)}
        />
      ) : (
        <textarea
          className="gu-input gu-panel-text"
          aria-label="Data to import"
          rows={8}
          spellCheck={false}
          disabled={busy}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      )}
      <p className="gu-panel-hint">
        Takes {format.accepts}.
      </p>
      <div className="gu-panel-actions">
        <Button size="sm" variant="primary" disabled={busy || !ready} onClick={() => void run()}>
          {busy ? "Importing…" : "Import"}
        </Button>
      </div>
      <div role="status" className="gu-panel-outcome">
        {busy && progress ? <p>{progress}</p> : null}
        {outcome ? (
          <p data-ok={outcome.ok}>
            {outcome.ok ? null : <strong>Import failed. </strong>}
            {outcome.message}
          </p>
        ) : null}
      </div>
    </section>
  );
}
