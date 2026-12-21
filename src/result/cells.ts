import { pointOf, pointText } from "./point.js";
import { taggedText, taggedTitle } from "./tagged.js";
import { temporalText } from "./temporal.js";

/**
 * A cell's text for a numeric vector longer than `max` values, `vector (n)`, for `formatCell`; undefined for anything
 * else, so the table keeps its own text. A vector is an array of numbers or a typed array of numbers.
 */
export function vectorCell(value: unknown, max = 20): string | undefined {
  const numbers = Array.isArray(value)
    ? value.every((x) => typeof x === "number")
    : ArrayBuffer.isView(value) && !(value instanceof DataView) && !(value instanceof BigInt64Array) && !(value instanceof BigUint64Array);
  if (!numbers) return undefined;
  const length = (value as ArrayLike<number>).length;
  return length > max ? `vector (${length})` : undefined;
}

/**
 * A value the tables and the inspector show as text of its own: a point as the kit writes it, a temporal value as its ISO
 * text, grafeo's other tags as `taggedText` writes them; undefined for the rest.
 */
export function tagText(value: unknown): string | undefined {
  const point = pointOf(value);
  return point ? pointText(point) : (temporalText(value) ?? taggedText(value));
}

/** A cell's title for a value: bytes' base64 behind their "3 bytes", else the text the cell shows. */
export function tagTitle(value: unknown, text: string): string {
  return taggedTitle(value) ?? text;
}
