// Grafeo's point values: `{ "$point": { "crs": "wgs-84", "longitude": 4.9041, "latitude": 52.3676 } }`.
// Grafeo 0.6.4 marks the tag experimental: what is a point and its text are the kit's (pointOf, pointText), and the
// checking and writing are here, so a change to the shape touches only these two places.
import { pointOf, pointText, type GraphPoint } from "kosmeo-view/parts";

export { pointOf, pointText, type GraphPoint };

/** A point as grafeo writes it: the one key `$point`, holding its system's name and coordinates. */
export interface PointTag {
  $point: GraphPoint;
}

/** A coordinate's key, or `crs` or `srid`, as named in the content a reading refused. */
export type PointField = "x" | "y" | "z" | "longitude" | "latitude" | "height" | "crs" | "srid";

/** What `readPoint` made of a map: the point as grafeo writes it, or why grafeo would refuse it. */
export type PointReading = { ok: true; value: PointTag } | { ok: false; message: string; field?: PointField };

const KEYS: readonly PointField[] = ["x", "y", "z", "longitude", "latitude", "height", "crs", "srid"];
const SYSTEMS = ["wgs-84", "wgs-84-3d", "cartesian", "cartesian-3d"];
const SRIDS: Record<number, string> = { 4326: "wgs-84", 4979: "wgs-84-3d", 7203: "cartesian", 9157: "cartesian-3d" };
/** A coordinate as the forms label it. */
const LABELS: Record<string, string> = { longitude: "Longitude", latitude: "Latitude", height: "Height", x: "x", y: "y", z: "z" };

const refuse = (message: string, field?: PointField): PointReading => (field ? { ok: false, message, field } : { ok: false, message });

/**
 * What grafeo's `point({...})` makes of a map: the point in the strict shape grafeo writes, or a refusal in the forms'
 * words with the key at fault. It reads what the kit's `pointOf` reads inside a `$point` tag, and refuses the rest:
 * an unknown key, a missing coordinate, a third one a 2D system lacks, mixed names, a Cartesian system named beside a
 * longitude and latitude, an unknown or conflicting `crs` and `srid`, a coordinate that is no finite number, and
 * degrees out of range.
 */
export function readPoint(content: unknown): PointReading {
  const point = pointOf({ $point: content });
  if (point) return { ok: true, value: { $point: point } };
  if (typeof content !== "object" || content === null || Array.isArray(content)) return refuse("A point is a map of coordinates.");
  const map = content as Record<string, unknown>;
  const unknown = Object.keys(map).find((key) => !(KEYS as readonly string[]).includes(key));
  if (unknown !== undefined) return refuse(`A point has no "${unknown}"; it takes x, y, z, longitude, latitude, height, crs and srid.`);
  const has = (key: string) => map[key] !== undefined;
  const plane = (["x", "y", "z"] as const).find(has);
  const earth = (["longitude", "latitude", "height"] as const).find(has);
  if (plane && earth) return refuse("A point takes x, y and z, or longitude, latitude and height, not both.", earth);
  if (!plane && !earth) return refuse("A point needs a longitude and a latitude, or an x and a y.");
  const [first, second, third] = earth ? (["longitude", "latitude", "height"] as const) : (["x", "y", "z"] as const);
  for (const key of [first, second]) if (map[key] === undefined || map[key] === null) return refuse(`${LABELS[key]} is missing.`, key);
  const name = map.crs;
  if (has("crs") && typeof name !== "string") return refuse("The crs is the name of a system, such as wgs-84.", "crs");
  const named = typeof name === "string" ? SYSTEMS.find((crs) => crs === name.toLowerCase()) : null;
  if (named === undefined) return refuse(`"${name as string}" is no system; the systems are wgs-84, wgs-84-3d, cartesian and cartesian-3d.`, "crs");
  const srid = map.srid;
  if (has("srid") && !Number.isInteger(srid)) return refuse("The srid is a whole number, such as 4326.", "srid");
  const numbered = typeof srid === "number" ? SRIDS[srid] : null;
  if (numbered === undefined) return refuse(`${String(srid)} is no SRID; the SRIDs are 4326, 4979, 7203 and 9157.`, "srid");
  if (named && numbered && named !== numbered) return refuse(`The crs names ${named}, but the srid names ${numbered}.`, "srid");
  const crs = named ?? numbered ?? (earth ? (has("height") ? "wgs-84-3d" : "wgs-84") : has("z") ? "cartesian-3d" : "cartesian");
  const geographic = crs.startsWith("wgs-84");
  if (earth && !geographic) return refuse(`A ${crs} point takes x and y, not a longitude and a latitude.`, named ? "crs" : "srid");
  if (crs.endsWith("-3d") && !has(third)) return refuse(`${LABELS[third]} is missing.`, third);
  if (!crs.endsWith("-3d") && has(third)) return refuse(`A ${crs} point has no ${earth ? "height" : "z"}.`, third);
  for (const key of [first, second, third]) {
    const value = map[key];
    if (value === undefined) continue;
    if (typeof value !== "number") return refuse(`${LABELS[key]} is not a number.`, key);
    if (!Number.isFinite(value)) return refuse(`${LABELS[key]} is not a finite number.`, key);
  }
  if (geographic && Math.abs(map[first] as number) > 180) return refuse("Longitude is outside -180 to 180.", first);
  if (geographic && Math.abs(map[second] as number) > 90) return refuse("Latitude is outside -90 to 90.", second);
  // shortcut: a map the kit refuses for a reason not listed above gets a plain message; add the reason when one turns up
  return refuse("Not a point.");
}

// A decimal as typed: digits with an optional point and exponent, nothing read with the page's locale
const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/**
 * A coordinate field's text as `readPoint` takes it: empty as missing, a decimal (or `NaN` and `Infinity`, which
 * `readPoint` refuses as no finite number) as its number, anything else as the text, which it refuses as no number.
 */
export function coordinateOf(text: string): number | string | undefined {
  const typed = text.trim();
  if (typed === "") return undefined;
  return DECIMAL.test(typed) || /^[+-]?(Infinity|NaN)$/.test(typed) ? Number(typed) : typed;
}

type System = GraphPoint["crs"];
type Coordinate = "x" | "y" | "z" | "longitude" | "latitude" | "height";

/** The systems a point input offers, each with its coordinates as the fields label them, latitude first as the text. */
export const POINT_SYSTEMS: readonly { crs: System; label: string; coordinates: readonly { key: Coordinate; label: string }[] }[] = [
  { crs: "wgs-84", label: "WGS 84", coordinates: [{ key: "latitude", label: "Latitude" }, { key: "longitude", label: "Longitude" }] },
  {
    crs: "wgs-84-3d",
    label: "WGS 84 with height",
    coordinates: [{ key: "latitude", label: "Latitude" }, { key: "longitude", label: "Longitude" }, { key: "height", label: "Height (m)" }],
  },
  { crs: "cartesian", label: "Cartesian", coordinates: [{ key: "x", label: "x" }, { key: "y", label: "y" }] },
  { crs: "cartesian-3d", label: "Cartesian 3D", coordinates: [{ key: "x", label: "x" }, { key: "y", label: "y" }, { key: "z", label: "z" }] },
];

/** A point as a form holds it: the chosen system and each coordinate's text as typed. */
export interface PointDraft {
  crs: System;
  text: Partial<Record<Coordinate, string>>;
}

/** A new point's draft: WGS 84, nothing typed. */
export const EMPTY_POINT: PointDraft = { crs: "wgs-84", text: {} };

const systemOf = (crs: System) => POINT_SYSTEMS.find((s) => s.crs === crs)!;

/** A stored point's draft: its system, and each coordinate as `String` writes it, which reads back to the same number. */
export function pointDraft(value: unknown): PointDraft | undefined {
  const point = pointOf(value);
  if (!point) return undefined;
  const coordinates = point as unknown as Record<Coordinate, number>;
  return { crs: point.crs, text: Object.fromEntries(systemOf(point.crs).coordinates.map(({ key }) => [key, String(coordinates[key])])) };
}

/** A draft read as grafeo reads a point: the system's coordinates only, each field's text by `coordinateOf`. */
export function readPointDraft(draft: PointDraft): PointReading {
  const system = systemOf(draft.crs);
  const coordinates = system.coordinates.map(({ key }) => [key, coordinateOf(draft.text[key] ?? "")]);
  // Nothing typed yet: the first field is the one to fill
  if (coordinates.every(([, value]) => value === undefined)) return refuse(`${LABELS[system.coordinates[0].key]} is missing.`, system.coordinates[0].key);
  return readPoint({ crs: draft.crs, ...Object.fromEntries(coordinates.filter(([, value]) => value !== undefined)) });
}
