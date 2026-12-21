import { describe, expect, it } from "vitest";
import { parseInput, pointOf, pointText, readPoint, valueText, valueType } from "../../src/index.js";
import { coordinateOf } from "../../src/result/point.js";

// grafeo 0.6.4's own cases (crates/bindings/common/src/json.rs, points_round_trip_as_point_tags and
// maps_shaped_like_points_stay_maps): what it writes, what it reads, and the maps it keeps as maps
const WRITTEN = [
  { $point: { crs: "wgs-84", longitude: 4.9041, latitude: 52.3676 } },
  { $point: { crs: "wgs-84-3d", longitude: 6.8652, latitude: 45.8326, height: 4805.59 } },
  { $point: { crs: "cartesian", x: 3.0, y: -0.5 } },
  { $point: { crs: "cartesian-3d", x: 0.1, y: 0.2, z: 0.3 } },
];

const MAPS = [
  { crs: "cartesian", x: 1.0, y: 2.0 },
  { $point: { x: 1.0, y: 2.0 }, name: "Paris" },
  { $point: { x: 1.0 } },
  { $point: { x: 1.0, y: null } },
  { $point: { x: 1.0, y: 2.0, note: "a" } },
  { $point: { x: 1.0, latitude: 2.0 } },
  { $point: { crs: "cartesian", longitude: 1.0, latitude: 2.0 } },
  { $point: { crs: "wgs-84", x: 1.0, y: 2.0, z: 3.0 } },
  { $point: { longitude: 4.9, latitude: 95.0 } },
  { $point: [1.0, 2.0] },
  { $point: "1 2" },
];

describe("points as grafeo writes them", () => {
  it("each system reads as a point and writes back the same tag", () => {
    for (const tag of WRITTEN) {
      expect(readPoint(tag.$point), JSON.stringify(tag)).toEqual({ ok: true, value: tag });
      expect(valueType(tag)).toBe("point");
      expect(JSON.parse(valueText(tag))).toEqual(tag);
      expect(parseInput(valueText(tag), "point")).toEqual({ ok: true, value: tag });
    }
  });

  it("writes each system as the kit writes it", () => {
    expect(WRITTEN.map((tag) => pointText(pointOf(tag)!))).toEqual([
      "52.3676, 4.9041",
      "45.8326, 6.8652, 4805.59 m",
      "x 3, y -0.5",
      "x 0.1, y 0.2, z 0.3",
    ]);
  });

  it("a point inside a list is a list, its point a tag", () => {
    expect(valueType([WRITTEN[0], null])).toBe("list");
    expect(JSON.parse(valueText([WRITTEN[0], null]))).toEqual([WRITTEN[0], null]);
  });

  it("reads the looser input and writes it strict, under the system's own names", () => {
    expect(readPoint({ x: 1, y: 2 })).toEqual({ ok: true, value: { $point: { crs: "cartesian", x: 1, y: 2 } } });
    expect(readPoint({ latitude: 52, longitude: 5 })).toEqual({ ok: true, value: { $point: { crs: "wgs-84", longitude: 5, latitude: 52 } } });
    for (const content of [{ x: 5, y: 52, crs: "wgs-84" }, { x: 5, y: 52, srid: 4326 }]) {
      expect(readPoint(content), JSON.stringify(content)).toEqual({ ok: true, value: { $point: { crs: "wgs-84", longitude: 5, latitude: 52 } } });
    }
    expect(readPoint({ crs: "WGS-84-3D", longitude: 5, latitude: 52, height: 1 })).toEqual({
      ok: true,
      value: { $point: { crs: "wgs-84-3d", longitude: 5, latitude: 52, height: 1 } },
    });
    expect(valueText({ $point: { x: 1, y: 2 } })).toBe('{"$point":{"crs":"cartesian","x":1,"y":2}}');
  });
});

describe("maps shaped like points stay maps", () => {
  it("none of grafeo's eleven is read, typed or written as a point", () => {
    for (const map of MAPS) {
      expect(pointOf(map), JSON.stringify(map)).toBeNull();
      expect(valueType(map), JSON.stringify(map)).not.toBe("point");
      expect(parseInput(JSON.stringify(map), "point").ok, JSON.stringify(map)).toBe(false);
    }
  });

  it("each refused tag's content gets its reason", () => {
    const reasons = MAPS.slice(2).map((map) => readPoint((map as { $point: unknown }).$point));
    expect(reasons).toEqual([
      { ok: false, message: "y is missing.", field: "y" },
      { ok: false, message: "y is missing.", field: "y" },
      { ok: false, message: 'A point has no "note"; it takes x, y, z, longitude, latitude, height, crs and srid.' },
      { ok: false, message: "A point takes x, y and z, or longitude, latitude and height, not both.", field: "latitude" },
      { ok: false, message: "A cartesian point takes x and y, not a longitude and a latitude.", field: "crs" },
      { ok: false, message: "A wgs-84 point has no z.", field: "z" },
      { ok: false, message: "Latitude is outside -90 to 90.", field: "latitude" },
      { ok: false, message: "A point is a map of coordinates." },
      { ok: false, message: "A point is a map of coordinates." },
    ]);
  });
});

describe("the edges of the Earth", () => {
  it("takes the poles, the 180th meridian both ways, and a height of 0 or below", () => {
    for (const content of [
      { longitude: 0, latitude: 90 },
      { longitude: 0, latitude: -90 },
      { longitude: 180, latitude: 0 },
      { longitude: -180, latitude: 0 },
      { longitude: 4.9, latitude: 52.4, height: 0 },
      { longitude: 35.5, latitude: 31.5, height: -430.5 },
    ]) {
      expect(readPoint(content).ok, JSON.stringify(content)).toBe(true);
    }
    expect(pointText(pointOf({ $point: { longitude: 35.5, latitude: 31.5, height: -430.5 } })!)).toBe("31.5, 35.5, -430.5 m");
  });

  it("refuses degrees past them, under either name", () => {
    expect(readPoint({ longitude: 180.0001, latitude: 0 })).toEqual({ ok: false, message: "Longitude is outside -180 to 180.", field: "longitude" });
    expect(readPoint({ longitude: 0, latitude: -90.5 })).toEqual({ ok: false, message: "Latitude is outside -90 to 90.", field: "latitude" });
    expect(readPoint({ crs: "wgs-84", x: 200, y: 0 })).toEqual({ ok: false, message: "Longitude is outside -180 to 180.", field: "x" });
  });

  it("keeps every digit typed", () => {
    const read = readPoint({ crs: "wgs-84", longitude: coordinateOf("4.90412345"), latitude: coordinateOf("52.36761234") });
    expect(read).toEqual({ ok: true, value: { $point: { crs: "wgs-84", longitude: 4.90412345, latitude: 52.36761234 } } });
    expect(read.ok && valueText(read.value)).toBe('{"$point":{"crs":"wgs-84","longitude":4.90412345,"latitude":52.36761234}}');
    expect(read.ok && pointText(read.value.$point)).toBe("52.36761234, 4.90412345");
  });
});

describe("every refusal has its message", () => {
  it.each([
    [{ x: Number.NaN, y: 0 }, "x is not a finite number.", "x"],
    [{ x: 0, y: Number.POSITIVE_INFINITY }, "y is not a finite number.", "y"],
    [{ longitude: Number.NEGATIVE_INFINITY, latitude: 0 }, "Longitude is not a finite number.", "longitude"],
    [{ x: "1", y: 2 }, "x is not a number.", "x"],
    [{}, "A point needs a longitude and a latitude, or an x and a y.", undefined],
    [{ crs: "cartesian" }, "A point needs a longitude and a latitude, or an x and a y.", undefined],
    [{ longitude: 5 }, "Latitude is missing.", "latitude"],
    [{ x: 1, y: 2, crs: "cartesian-3d" }, "z is missing.", "z"],
    [{ longitude: 5, latitude: 52, crs: "wgs-84-3d" }, "Height is missing.", "height"],
    [{ x: 1, y: 2, z: 3, crs: "cartesian" }, "A cartesian point has no z.", "z"],
    [{ longitude: 5, latitude: 52, height: 3, srid: 4326 }, "A wgs-84 point has no height.", "height"],
    [{ x: 1, y: 2, crs: "mercator" }, '"mercator" is no system; the systems are wgs-84, wgs-84-3d, cartesian and cartesian-3d.', "crs"],
    [{ x: 1, y: 2, crs: 4326 }, "The crs is the name of a system, such as wgs-84.", "crs"],
    [{ x: 1, y: 2, srid: 3857 }, "3857 is no SRID; the SRIDs are 4326, 4979, 7203 and 9157.", "srid"],
    [{ x: 1, y: 2, srid: "4326" }, "The srid is a whole number, such as 4326.", "srid"],
    [{ x: 1, y: 2, crs: "cartesian", srid: 4326 }, "The crs names cartesian, but the srid names wgs-84.", "srid"],
    [{ longitude: 1, latitude: 2, srid: 7203 }, "A cartesian point takes x and y, not a longitude and a latitude.", "srid"],
  ] as const)("%j", (content, message, field) => {
    expect(readPoint(content)).toEqual(field ? { ok: false, message, field } : { ok: false, message });
    expect(pointOf({ $point: content })).toBeNull();
  });

  it("a point's text that is no tag, or no JSON, is no point", () => {
    expect(parseInput("52.3676, 4.9041", "point")).toEqual({ ok: false, message: "Not a point." });
    expect(parseInput('{"crs":"wgs-84","longitude":4.9,"latitude":52.4}', "point")).toEqual({ ok: false, message: "Not a point." });
    expect(parseInput('{"$point":{"longitude":4.9,"latitude":95}}', "point")).toEqual({ ok: false, message: "Latitude is outside -90 to 90." });
  });
});

describe("coordinateOf", () => {
  it("reads a decimal as typed and nothing in the page's locale", () => {
    expect(coordinateOf(" 52.3676 ")).toBe(52.3676);
    expect(coordinateOf("-0.5")).toBe(-0.5);
    expect(coordinateOf("1e3")).toBe(1000);
    expect(coordinateOf("")).toBeUndefined();
    expect(coordinateOf("52,3676")).toBe("52,3676");
    expect(coordinateOf("0x10")).toBe("0x10");
    expect(coordinateOf("NaN")).toBeNaN();
    expect(coordinateOf("-Infinity")).toBe(Number.NEGATIVE_INFINITY);
  });
});
