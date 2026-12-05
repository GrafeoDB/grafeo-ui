import { toJson } from "./json.js";
import { displayName } from "./display.js";
import { isResultEdge, isResultNode } from "./types.js";

function field(value: unknown): string {
  let text: string;
  if (value === null || value === undefined) text = "";
  else if (isResultNode(value)) text = displayName(value);
  else if (isResultEdge(value)) text = value.type;
  else if (typeof value === "object") text = toJson(value);
  else text = String(value);
  // A spreadsheet runs a cell that starts with = + - @ (or a tab or CR) as a formula; a leading quote mark keeps it text.
  // Numbers are left alone, so -5 stays a number
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The rows as CSV (RFC 4180): a node is its display name, an edge its type, objects and arrays are JSON, lines end in
 * CRLF. A text cell that a spreadsheet would run as a formula gets a leading `'`.
 */
export function toCsv(columns: string[], rows: unknown[][]): string {
  return [columns, ...rows].map((row) => row.map(field).join(",")).join("\r\n");
}
