import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

function dataFile(name: string) {
  return JSON.parse(readFileSync(`public/data/${name}`, "utf8"));
}

it("keeps additional NYC history separate from trained categories and inside the map", () => {
  const original = dataFile("records-2025.json") as { types: string[] };
  const geo = dataFile("nyc-zipcodes.geojson") as { features: { properties: { zipcode: string } }[] };
  const history = dataFile("nyc311-history-2023-2025.json") as Record<string, [string, ...number[]][]>;
  const trained = new Set(original.types.map(type => type.toLowerCase()));
  const zips = new Set(geo.features.map(f => f.properties.zipcode));
  expect(Object.keys(history).length).toBeGreaterThan(original.types.length);
  for (const [type, rows] of Object.entries(history)) {
    expect(trained.has(type.toLowerCase())).toBe(false);
    expect(new Set(rows.map(([zip]) => zip)).size).toBe(rows.length);
    expect(rows.some(row => row[3]! > 0)).toBe(true);
    expect(rows.every(([zip, ...counts]) =>
      zips.has(zip) && counts.length === 3 && counts.every(n => Number.isInteger(n) && n >= 0)
    )).toBe(true);
  }
});
