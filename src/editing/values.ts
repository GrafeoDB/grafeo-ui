import { replace, toJson } from "../result/json.js";
import { pointOf, readPoint } from "../result/point.js";
import type { PropertyType } from "./types.js";

/** A date the form writes back as a GQL DATE literal. */
export interface FormDate {
  $date: string;
}

export function isFormDate(value: unknown): value is FormDate {
  return typeof value === "object" && value !== null && typeof (value as FormDate).$date === "string";
}

// shortcut: a string in exactly YYYY-MM-DD is edited as a date; read the type from the engine's cell types when it reports them.
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * What `parseInput` read. A JavaScript number cannot tell 2.0 from 2, so the typing is reported for an app that writes
 * typed literals: `float` is set on a number typed with a point or an exponent (`2.0`, `1e3`), and `floatPaths` lists
 * the index paths of such numbers inside a list (`[[0], [2, 0]]` for `[2.0, 3, [1e3, 4]]`). Either is absent when
 * there is none.
 */
export type ParsedInput =
  | { ok: true; value: unknown; float?: true; floatPaths?: number[][] }
  | { ok: false; message: string };

const fail = (message: string): ParsedInput => ({ ok: false, message });

// shortcut: a hex integer past 2^53 still rounds; the forms take decimal digits, so widen this if hex ever matters
const INTEGER = /^[+-]?\d+$/;
/** A decimal number written as a float; a hex literal's digits can hold an e. */
const isFloatText = (text: string) => /[.eE]/.test(text) && !/x/i.test(text);

/** An integer literal past a number's safe range as a bigint, so it keeps every digit; anything else as read. */
function exact(value: unknown, source: string | undefined): unknown {
  return typeof value === "number" && !Number.isSafeInteger(value) && source !== undefined && INTEGER.test(source) ? BigInt(source) : value;
}

/** JSON read with big integers kept, and the index paths of the numbers inside arrays that were written as floats. */
function json(raw: string): { value: unknown; floatPaths: number[][] } | undefined {
  // The reviver sees each element with its array as the holder; the paths are read off once the value is built
  const floats = new Map<unknown, Set<string>>();
  try {
    // shortcut: the reviver's source text (Chrome 114, Firefox 135, Safari 18.4) keeps big integers and float points;
    // older browsers round big integers and report no float paths, as before
    const value: unknown = JSON.parse(raw, function (this: unknown, key: string, v: unknown, context?: { source?: string }) {
      if (typeof v === "number" && Array.isArray(this) && context?.source !== undefined && isFloatText(context.source)) {
        floats.set(this, (floats.get(this) ?? new Set<string>()).add(key));
      }
      return exact(v, context?.source);
    });
    const floatPaths: number[][] = [];
    const walk = (node: unknown, path: number[]) => {
      if (!Array.isArray(node)) return;
      node.forEach((item, i) => {
        if (floats.get(node)?.has(String(i))) floatPaths.push([...path, i]);
        walk(item, [...path, i]);
      });
    };
    walk(value, []);
    return { value, floatPaths };
  } catch {
    return undefined;
  }
}

/**
 * A form value read by its type; a vector comes back as a plain number array, for the app to convert. An integer
 * past a number's safe range comes back as a bigint, also inside a list. A point is its `$point` tag as JSON text,
 * read as grafeo reads it and written in the strict shape grafeo writes.
 */
export function parseInput(raw: string, type: PropertyType): ParsedInput {
  switch (type) {
    case "number": {
      const text = raw.trim();
      const n = Number(text);
      // An integer of any length reads as a bigint, also one past a float's range
      if (INTEGER.test(text) && !Number.isSafeInteger(n)) return { ok: true, value: BigInt(text) };
      if (text === "" || !Number.isFinite(n)) return fail("Not a number.");
      return isFloatText(text) ? { ok: true, value: n, float: true } : { ok: true, value: n };
    }
    case "boolean":
      return { ok: true, value: raw === "true" };
    case "date": {
      const d = raw.trim();
      // Date.parse reads a date-only string as UTC and rolls a day past the month's end over, so it must read back the same
      const t = ISO_DATE.test(d) ? Date.parse(d) : NaN;
      return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d
        ? { ok: true, value: { $date: d } satisfies FormDate }
        : fail("Not a date.");
    }
    case "null":
      return { ok: true, value: null };
    case "point": {
      let tag: unknown;
      try {
        // Plain JSON: grafeo reads an integer coordinate as a float, so a long one rounds there too
        tag = JSON.parse(raw);
      } catch {
        return fail("Not a point.");
      }
      if (typeof tag !== "object" || tag === null || Object.keys(tag).length !== 1 || !("$point" in tag)) return fail("Not a point.");
      const read = readPoint(tag.$point);
      return read.ok ? { ok: true, value: read.value } : fail(read.message);
    }
    case "list": {
      const read = json(raw);
      if (!read || !Array.isArray(read.value)) return fail("Not a list.");
      return read.floatPaths.length > 0 ? { ok: true, value: read.value, floatPaths: read.floatPaths } : { ok: true, value: read.value };
    }
    case "vector": {
      const value = json(raw)?.value;
      if (!Array.isArray(value)) return fail("Not a vector.");
      return value.every((n) => typeof n === "number") ? { ok: true, value } : fail("A vector holds numbers only.");
    }
    default:
      return { ok: true, value: raw };
  }
}

/** A vector as the engine hands it over. */
function isVector(value: unknown): value is Float32Array | Float64Array {
  return value instanceof Float32Array || value instanceof Float64Array;
}

/** The form type for a stored value: a Float32Array or Float64Array is a vector, a plain array a list, a `$point` tag a point. */
export function valueType(value: unknown): PropertyType {
  if (value === null || value === undefined) return "null";
  if (pointOf(value)) return "point";
  if (typeof value === "number" || typeof value === "bigint" || (typeof value === "object" && "$decimal" in value)) return "number";
  if (typeof value === "boolean") return "boolean";
  if (isVector(value)) return "vector";
  if (Array.isArray(value)) return "list";
  if (isFormDate(value) || (typeof value === "string" && ISO_DATE.test(value))) return "date";
  return "string";
}

const rawJson = (JSON as { rawJSON?: (text: string) => unknown }).rawJSON;

/** A list as JSON text, a bigint as its bare digits where the browser can write them (`JSON.rawJSON`). */
function listText(list: unknown[]): string {
  if (!rawJson) return toJson(list);
  try {
    // A typed array (a vector in the list) as its numbers, as toJson writes it
    return JSON.stringify(list, (key, v: unknown) => (typeof v === "bigint" ? rawJson(v.toString()) : replace(key, v)));
  } catch {
    // A value JSON cannot write (a circular one): toJson never throws
    return toJson(list);
  }
}

/** A stored value as text for an input. */
export function valueText(value: unknown): string {
  const point = pointOf(value);
  if (point) return JSON.stringify({ $point: point });
  if (value !== null && typeof value === "object" && "$decimal" in value) return String((value as { $decimal: unknown }).$decimal);
  if (isFormDate(value)) return value.$date;
  // A bigint inside a list as bare digits (where JSON.stringify throws), so the list reads back as numbers
  if (Array.isArray(value)) return listText(value);
  if (isVector(value)) return toJson(value);
  if (value === null || value === undefined) return "";
  return String(value);
}
