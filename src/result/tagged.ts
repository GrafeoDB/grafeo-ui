// Grafeo's other tagged values, as grafeo's JSON writes them (bindings/common/src/json.rs): `{ "$float": "NaN" }`,
// `{ "$decimal": "-1.50" }`, `{ "$bytes": "AQID/w==" }`, `{ "$term": {...} }`, the counters and `{ "$path": {...} }`.
// A tag grafeo would not read as its type (`{ "$decimal": "1.2.3" }`) is a map there, so it gets no text here either.
import { tagOf } from "./temporal.js";

type Json = Record<string, unknown>;

const FLOAT_NAMES = ["NaN", "Infinity", "-Infinity"];
// Decimal::parse: [+-]digits[.digits], so "1.50", "-0.5", ".5" and "5."
const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)$/;
// Standard base64 with its padding
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const XSD_STRING = "http://www.w3.org/2001/XMLSchema#string";

const isMap = (value: unknown): value is Json => value !== null && typeof value === "object" && !Array.isArray(value);
const hasOnly = (map: Json, keys: string[]) => Object.keys(map).every((key) => keys.includes(key));
const plural = (n: number, one: string) => `${n.toLocaleString("en")} ${one}${n === 1 ? "" : "s"}`;

/** The bytes a `$bytes` tag holds, counted from its base64; undefined for text that is no base64. */
function byteCount(base64: unknown): number | undefined {
  if (typeof base64 !== "string" || !BASE64.test(base64)) return undefined;
  return (base64.length / 4) * 3 - (base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0);
}

/** A counter's replicas summed exactly (they are u64, past 2^53 as bigints); undefined unless every count is one. */
function total(counts: unknown): bigint | undefined {
  if (!isMap(counts)) return undefined;
  let sum = 0n;
  for (const count of Object.values(counts)) {
    if (typeof count === "bigint" && count >= 0n) sum += count;
    else if (typeof count === "number" && Number.isSafeInteger(count) && count >= 0) sum += BigInt(count);
    else return undefined;
  }
  return sum;
}

/** An RDF term as N-Triples writes it: `<iri>`, `_:label`, `"text"`, `"text"@lang` or `"text"^^<datatype>`. */
function termText(term: unknown): string | undefined {
  if (!isMap(term) || !hasOnly(term, ["type", "value", "xml:lang", "datatype"]) || typeof term.value !== "string") return undefined;
  const { type, value, "xml:lang": lang, datatype } = term;
  const keys = Object.keys(term).length;
  if (type === "uri" && keys === 2) return `<${value}>`;
  if (type === "bnode" && keys === 2) return `_:${value}`;
  if (type !== "literal") return undefined;
  // JSON's string escapes are N-Triples' own (\", \\, \n, \uXXXX)
  const text = JSON.stringify(value);
  if (typeof lang === "string" && datatype === undefined) return `${text}@${lang.toLowerCase()}`;
  if (typeof datatype === "string" && lang === undefined) return datatype === XSD_STRING ? text : `${text}^^<${datatype}>`;
  return keys === 2 ? text : undefined;
}

/**
 * The text of one of grafeo's other tagged values: a float JSON can't write as its name (`NaN`, `Infinity`,
 * `-Infinity`), a decimal as its digits, bytes as `3 bytes`, an RDF term as N-Triples writes it, a counter as its total
 * and a path as its length (`path (2 relationships)`). Undefined for any other value, a tag grafeo would read as a map
 * included.
 */
export function taggedText(value: unknown): string | undefined {
  const tag = tagOf(value);
  if (!tag) return undefined;
  const [key, inner] = tag;
  switch (key) {
    case "$float":
      if (typeof inner === "string") return FLOAT_NAMES.includes(inner) ? inner : undefined;
      // A whole float JSON writes as an integer (`{"$float": 2}`), past 2^53 read as a bigint
      return typeof inner === "number" || typeof inner === "bigint" ? String(inner) : undefined;
    case "$decimal":
      return typeof inner === "string" && DECIMAL.test(inner) ? inner : undefined;
    case "$bytes": {
      const n = byteCount(inner);
      return n === undefined ? undefined : plural(n, "byte");
    }
    case "$term":
      return termText(inner);
    case "$gcounter":
      return total(inner)?.toString();
    case "$pncounter": {
      if (!isMap(inner) || !hasOnly(inner, ["pos", "neg"])) return undefined;
      const [pos, neg] = [total(inner.pos), total(inner.neg)];
      return pos === undefined || neg === undefined ? undefined : (pos - neg).toString();
    }
    case "$path":
      if (!isMap(inner) || !hasOnly(inner, ["nodes", "edges"]) || !Array.isArray(inner.nodes) || !Array.isArray(inner.edges)) return undefined;
      return `path (${plural(inner.edges.length, "relationship")})`;
    default:
      return undefined;
  }
}

/** The whole value behind a shortened text, for a cell's title: bytes' base64; undefined for the rest. */
export function taggedTitle(value: unknown): string | undefined {
  const tag = tagOf(value);
  return tag?.[0] === "$bytes" && byteCount(tag[1]) !== undefined ? (tag[1] as string) : undefined;
}
