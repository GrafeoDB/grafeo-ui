// Query parameters as grafeo 0.6.4 reads them from JSON: plain JSON plus its tags (`{"$point": ...}`,
// `{"$timestamp_us": n}`, `{"$float": "NaN"}`, `{"$decimal": "..."}`), the shape grafeo-server's HTTP `params` takes.
// grafeo reads a JSON integer as a 64-bit integer when it fits, a number with a fraction or exponent as a float.
import { EMPTY_POINT, pointDraft, readPointDraft, type PointDraft, type PointField } from "../result/point.js";
import { tagOf, temporalText } from "../result/temporal.js";

/** The types a parameter row offers; `json` holds anything else (lists, maps, other tags). */
export type ParamType = "string" | "integer" | "float" | "boolean" | "null" | "point" | "timestamp" | "json";

/** A parameter's value as a row holds it: the type and the text as typed (a point's system and coordinates). */
export interface ParamDraft {
  type: ParamType;
  text: string;
  point: PointDraft;
}

export type ParamReading = { ok: true; value: unknown } | { ok: false; message: string; field?: PointField };

const MAX_I64 = 2n ** 63n - 1n;
const MIN_I64 = -(2n ** 63n);
const SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const INTEGER = /^[+-]?\d+$/;
// A decimal as typed, nothing read with the page's locale
const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const FLOAT_NAMES = ["NaN", "Infinity", "-Infinity"];

/** A number JSON writes as digits alone (as `String` does), which grafeo reads as an integer: 2, not 2.5 or 1e+300. */
const writtenAsInteger = (n: number) => /^-?\d+$/.test(String(n));

/** A whole number as a JSON value: a number while exact, a bigint up to 64 bits, past that grafeo's `$decimal`. */
function integerValue(n: bigint): unknown {
  if (n >= -SAFE && n <= SAFE) return Number(n);
  return n >= MIN_I64 && n <= MAX_I64 ? n : { $decimal: n.toString() };
}

/**
 * JSON text as grafeo reads it, with an integer past 2^53 kept exact as a bigint (`JSON.parse` would round it).
 * Throws a SyntaxError on text that is no JSON.
 */
export function parseParamsJson(text: string): unknown {
  // Integers past 2^53 travel through JSON.parse as marked strings; the mark is one the text does not hold
  let mark = "gu-integer:";
  while (text.includes(mark)) mark = `#${mark}`;
  const marked = text.replace(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (token) => {
    if (token.startsWith('"') || !INTEGER.test(token)) return token;
    const n = BigInt(token);
    return n >= -SAFE && n <= SAFE ? token : `"${mark}${token}"`;
  });
  return JSON.parse(marked, (_key, value: unknown) =>
    typeof value === "string" && value.startsWith(mark) ? BigInt(value.slice(mark.length)) : value,
  );
}

/** JSON text of a parameters object, a bigint written as its digits (a JSON number), as grafeo reads an integer. */
export function paramsJson(value: unknown): string {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return `[${value.map((item) => paramsJson(item ?? null)).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined);
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${paramsJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

const daysIn = (year: number, month: number) =>
  month === 2 ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;

/** Days since 1970-01-01 of a proleptic Gregorian date (Howard Hinnant's days_from_civil). */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  return era * 146_097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719_468;
}

const TIMESTAMP = /^([+-]\d{6}|\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;
export const TIMESTAMP_EXAMPLE = "2026-12-20T11:46:43Z";

/**
 * ISO 8601 text as microseconds since 1970 in UTC: a date, optionally a time to the microsecond, and `Z` or an offset
 * (none is UTC), as the tables write a timestamp (`2026-12-20T11:46:43.123456Z`).
 */
export function readTimestamp(text: string): { ok: true; micros: bigint } | { ok: false; message: string } {
  const m = TIMESTAMP.exec(text.trim());
  if (!m) return { ok: false, message: `A timestamp is a date and time, such as ${TIMESTAMP_EXAMPLE}.` };
  const [, y, mo, d, h = "0", mi = "0", s = "0", fraction = "", zone = "Z"] = m;
  const [year, month, day, hour, minute, second] = [y, mo, d, h, mi, s].map(Number);
  if (month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) return { ok: false, message: "No such date." };
  if (hour > 23 || minute > 59 || second > 59) return { ok: false, message: "No such time of day." };
  if (fraction.length > 6) return { ok: false, message: "A timestamp keeps at most 6 digits after the second." };
  let offset = 0;
  if (zone.toUpperCase() !== "Z") {
    const [oh, om] = [Number(zone.slice(1, 3)), Number(zone.slice(-2))];
    if (oh > 23 || om > 59) return { ok: false, message: "No such offset." };
    offset = (zone[0] === "-" ? -1 : 1) * (oh * 60 + om);
  }
  const micros =
    BigInt(daysFromCivil(year, month, day)) * 86_400_000_000n +
    BigInt((hour * 60 + minute - offset) * 60 + second) * 1_000_000n +
    BigInt(fraction.padEnd(6, "0") || "0");
  if (micros < MIN_I64 || micros > MAX_I64) return { ok: false, message: "Outside the timestamps grafeo keeps." };
  return { ok: true, micros };
}

/** A draft as the value grafeo reads, or why it would not read it. */
export function readParam(draft: ParamDraft): ParamReading {
  const text = draft.text.trim();
  if (text === "" && ["integer", "float", "timestamp", "json"].includes(draft.type)) return { ok: false, message: "A value is needed." };
  switch (draft.type) {
    case "string":
      return { ok: true, value: draft.text };
    case "boolean":
      return { ok: true, value: draft.text === "true" };
    case "null":
      return { ok: true, value: null };
    case "integer": {
      if (!INTEGER.test(text)) return { ok: false, message: "Not a whole number." };
      const n = BigInt(text);
      if ((n < 0n ? -n : n).toString().length > 38) return { ok: false, message: "A whole number has at most 38 digits." };
      return { ok: true, value: integerValue(n) };
    }
    case "float": {
      if (FLOAT_NAMES.includes(text)) return { ok: true, value: { $float: text } };
      if (!DECIMAL.test(text)) return { ok: false, message: "Not a number." };
      const n = Number(text);
      if (!Number.isFinite(n)) return { ok: false, message: "Outside the float range." };
      // JSON writes 2.0 as 2, which grafeo reads as an integer: the tag keeps it a float
      return { ok: true, value: writtenAsInteger(n) ? { $float: n } : n };
    }
    case "timestamp": {
      const read = readTimestamp(text);
      return read.ok ? { ok: true, value: { $timestamp_us: integerValue(read.micros) } } : read;
    }
    case "point":
      return readPointDraft(draft.point);
    case "json":
      try {
        return { ok: true, value: parseParamsJson(text) };
      } catch {
        return { ok: false, message: "Not JSON." };
      }
  }
}

const draft = (type: ParamType, text = ""): ParamDraft => ({ type, text, point: EMPTY_POINT });

/** A value as the row that writes it back the same: grafeo's tags a row types load as that type, the rest as JSON. */
export function paramDraft(value: unknown): ParamDraft {
  if (typeof value === "string") return draft("string", value);
  if (typeof value === "boolean") return draft("boolean", String(value));
  if (value === null) return draft("null");
  if (typeof value === "bigint") return draft("integer", value.toString());
  if (typeof value === "number" && Number.isFinite(value)) return draft(writtenAsInteger(value) ? "integer" : "float", String(value));
  const [tag, inner] = tagOf(value) ?? [];
  if (tag === "$float" && (typeof inner === "number" ? Number.isInteger(inner) : FLOAT_NAMES.includes(inner as string))) {
    return draft("float", String(inner));
  }
  if (tag === "$decimal" && typeof inner === "string" && INTEGER.test(inner) && BigInt(inner).toString() === inner) {
    const n = BigInt(inner);
    if (n < MIN_I64 || n > MAX_I64) return draft("integer", inner);
  }
  if (tag === "$timestamp_us") {
    const text = temporalText(value);
    if (text !== undefined) return draft("timestamp", text);
  }
  if (tag === "$point") {
    const point = pointDraft(value);
    if (point && readPointDraft(point).ok) return { type: "point", text: "", point };
  }
  return draft("json", paramsJson(value));
}

/** The text a row keeps on a type change: a boolean, null or point has none to carry into another type. */
export function retypedParam(from: ParamDraft, type: ParamType): ParamDraft {
  if (type === "boolean") return draft(type, from.text === "true" ? "true" : "false");
  if (type === "null" || type === "point") return draft(type);
  return draft(type, from.type === "boolean" || from.type === "null" || from.type === "point" ? "" : from.text);
}

// A parameter's name as the query languages write it after `$`: a letter or _, then letters, digits and _
const NAME = /^[\p{L}_][\p{L}\p{N}_]*$/u;

/** Why a name can't name a parameter, or undefined; `taken` counts the rows with each name. */
export function nameProblem(name: string, taken: Map<string, number>): string | undefined {
  if (name === "") return "A name is needed.";
  if (name.startsWith("$")) return "Leave out the $: the query writes it.";
  if (!NAME.test(name)) return "A name starts with a letter or _, then letters, digits and _.";
  return (taken.get(name) ?? 0) > 1 ? "Another parameter has this name." : undefined;
}
