import { tagText } from "./cells.js";
import { toJson } from "./json.js";

/**
 * A property value as the inspector and the selection table write it: an empty string as `""`, a point, a temporal
 * value or another of grafeo's tags as its text, any other object as JSON (bigints as digits, never `[object Object]`).
 */
export function propertyText(value: unknown): string {
  // An empty string shows as "", so the row does not look like a missing value
  if (typeof value === "string") return value === "" ? '""' : value;
  if (value === null || value === undefined) return String(value);
  const tagged = tagText(value);
  if (tagged !== undefined) return tagged;
  // toJson writes nested bigints and never throws, so no value can crash the panel
  if (typeof value === "object") return toJson(value);
  return String(value);
}
