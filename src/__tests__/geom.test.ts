import { describe, expect, it } from "vitest";
import { parseGeom } from "@/lib/api";

describe("parseGeom", () => {
  it("parses PostGIS EWKB point hex", () => {
    const point = parseGeom("0101000020E6100000B1506B9A77A45240728A8EE4F26F4540");
    expect(point?.type).toBe("Point");
    expect(point?.coordinates[0]).toBeCloseTo(74.5698, 4);
    expect(point?.coordinates[1]).toBeCloseTo(42.8746, 4);
  });

  it("parses WKT point", () => {
    expect(parseGeom("POINT(74.5698 42.8746)")).toEqual({
      type: "Point",
      coordinates: [74.5698, 42.8746],
    });
  });

  it("passes GeoJSON through", () => {
    const geo = { type: "Point" as const, coordinates: [1, 2] as [number, number] };
    expect(parseGeom(geo)).toEqual(geo);
  });

  it("returns null for empty/invalid values", () => {
    expect(parseGeom(null)).toBeNull();
    expect(parseGeom("not-geometry")).toBeNull();
  });
});
