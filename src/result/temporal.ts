// Grafeo's temporal values as the bindings and grafeo-server write them: `{ "$timestamp_us": 1797767203123456 }`,
// `{ "$date": "2026-12-20" }` and the other tags below, each the object's one key.

// shortcut: grafeo-server before 0.6.4 wrote a TIMESTAMP as its Debug text; drop this once no app reads an older server
const DEBUG_TIMESTAMP = /^Timestamp\((-?\d+)μs\)$/;
const TAGGED_TEXT = ["$date", "$datetime", "$zoned_datetime"];
/** The tags whose text the tables show: the timeline's, and the times of day and durations it has no axis for. */
const SHOWN_TEXT = [...TAGGED_TEXT, "$time", "$duration"];

/** The one key and its value of an object Grafeo tags; undefined for anything else. */
export function tagOf(value: unknown): [string, unknown] | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return undefined;
  const keys = Object.keys(value);
  return keys.length === 1 ? [keys[0], (value as Record<string, unknown>)[keys[0]]] : undefined;
}

/**
 * A Grafeo temporal value as the kit's timeline reads dates: the tagged objects of the HTTP server (`$date`, `$datetime`)
 * and the bindings (`$date`, `$zoned_datetime`, `$timestamp_us`) become their ISO 8601 text or a Date; the WASM
 * binding's ISO strings and every other value stay as they are. A tag is an object with that one key, as Grafeo writes it.
 */
export function grafeoTimeValue(value: unknown): unknown {
  if (typeof value === "string") {
    const micros = DEBUG_TIMESTAMP.exec(value)?.[1];
    return micros === undefined ? value : new Date(Number(micros) / 1000);
  }
  const tag = tagOf(value);
  if (!tag) return value;
  const [key, inner] = tag;
  if (TAGGED_TEXT.includes(key) && typeof inner === "string") return inner;
  if (key === "$timestamp_us" && (typeof inner === "number" || typeof inner === "bigint")) return new Date(Number(inner) / 1000);
  return value;
}

const pad = (n: number, width: number) => String(n).padStart(width, "0");

/** Microseconds since 1970 in UTC as ISO 8601, every digit from the integer (a Date keeps only milliseconds). */
function isoMicros(micros: bigint): string {
  const MICROS_PER_DAY = 86_400_000_000n;
  // Floor division, so a moment before 1970 counts back from the day's start
  let days = micros / MICROS_PER_DAY;
  if (days * MICROS_PER_DAY > micros) days -= 1n;
  const ofDay = Number(micros - days * MICROS_PER_DAY);
  // The civil date of a day number (Howard Hinnant's days_from_civil, inverted), proleptic Gregorian
  const z = Number(days) + 719_468;
  const era = Math.floor(z / 146_097);
  const doe = z - era * 146_097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  // Years past 9999 or before 0 in ISO 8601's expanded form, as Date#toISOString writes them
  const yearText = year >= 0 && year <= 9999 ? pad(year, 4) : `${year < 0 ? "-" : "+"}${pad(Math.abs(year), 6)}`;
  const seconds = Math.floor(ofDay / 1_000_000);
  const time = `${pad(Math.floor(seconds / 3600), 2)}:${pad(Math.floor(seconds / 60) % 60, 2)}:${pad(seconds % 60, 2)}`;
  // A whole second has no fraction
  const fraction = ofDay % 1_000_000 === 0 ? "" : `.${pad(ofDay % 1_000_000, 6)}`;
  return `${yearText}-${pad(month, 2)}-${pad(day, 2)}T${time}${fraction}Z`;
}

/**
 * A Grafeo temporal value's text, for a cell: `{ "$timestamp_us": n }` as ISO 8601 in UTC with every microsecond
 * (`2026-12-20T11:46:43.123456Z`, a whole second without a fraction, `n` a whole number or a bigint), and `$date`,
 * `$datetime`, `$zoned_datetime`, `$time` and `$duration` as the ISO text they hold. Undefined for any other value, so
 * it passes as it is to `formatCell`.
 */
export function temporalText(value: unknown): string | undefined {
  const tag = tagOf(value);
  if (!tag) return undefined;
  const [key, inner] = tag;
  if (SHOWN_TEXT.includes(key) && typeof inner === "string") return inner;
  if (key !== "$timestamp_us") return undefined;
  if (typeof inner === "bigint") return isoMicros(inner);
  return typeof inner === "number" && Number.isInteger(inner) ? isoMicros(BigInt(inner)) : undefined;
}
