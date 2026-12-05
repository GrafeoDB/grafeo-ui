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
